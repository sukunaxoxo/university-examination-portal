<#
.SYNOPSIS
    Automated setup, configuration, and process launcher for University Examination Portal.
#>
param(
    [switch]$Elevated,
    [switch]$NonInteractiveTest
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$BackendDir  = Join-Path $ProjectRoot "backend"
$FrontendDir = Join-Path $ProjectRoot "frontend"
$BackupDir   = Join-Path $ProjectRoot "database\backups"
$LogDir      = Join-Path $ProjectRoot "logs"
$RuntimeDir  = Join-Path $ProjectRoot ".runtime"

$LauncherLog = Join-Path $LogDir "launcher.log"
$BackendLog  = Join-Path $LogDir "backend.log"
$FrontendLog = Join-Path $LogDir "frontend.log"
$ErrorLog    = Join-Path $LogDir "startup-errors.log"

$UniConfigPath  = Join-Path $ProjectRoot "launcher\university.config.json"
$SqliteDbPath   = Join-Path $BackendDir "db.sqlite3"
$VenvDir        = Join-Path $BackendDir ".venv"
$VenvPython     = Join-Path $VenvDir "Scripts\python.exe"

$LauncherPidFile = Join-Path $RuntimeDir "launcher.pid"
$BackendPidFile  = Join-Path $RuntimeDir "backend.pid"
$FrontendPidFile = Join-Path $RuntimeDir "frontend.pid"

New-Item -ItemType Directory -Force -Path $BackupDir, $LogDir, $RuntimeDir | Out-Null

function Write-Log {
    param(
        [string]$Message,
        [string]$Level = "INFO",
        [string]$File = $LauncherLog
    )
    $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $line = "[$ts] [$Level] $Message"
    Add-Content -Path $File -Value $line -Encoding UTF8
    if ($Level -eq "ERROR") {
        Add-Content -Path $ErrorLog -Value $line -Encoding UTF8
    }
}

# ---------------------------------------------------------------------------
# 1. Administrator Privilege Check (with UAC relaunch & loop guard)
# ---------------------------------------------------------------------------
function Test-IsAdmin {
    $identity  = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

if (-not (Test-IsAdmin)) {
    if ($Elevated) {
        Write-Host "Administrator privileges could not be acquired. Exiting safely." -ForegroundColor Red
        Write-Log "Elevation failed after UAC relaunch." "ERROR"
        exit 1
    }
    Write-Host ""
    Write-Host "Administrator privileges are required to check/install missing system" -ForegroundColor Yellow
    Write-Host "dependencies (Python, Node.js, DB Browser) via winget and manage local" -ForegroundColor Yellow
    Write-Host "application ports cleanly." -ForegroundColor Yellow
    Write-Host ""
    $answer = Read-Host "Relaunch with Administrator privileges via Windows UAC? (Y/N)"
    if ($answer -match "^[Yy]") {
        try {
            $argList = "-NoProfile -ExecutionPolicy Bypass -File `"$($MyInvocation.MyCommand.Path)`" -Elevated"
            if ($NonInteractiveTest) { $argList += " -NonInteractiveTest" }
            Start-Process -FilePath "powershell.exe" -ArgumentList $argList -Verb RunAs | Out-Null
            exit 0
        } catch {
            Write-Host "UAC elevation was declined or cancelled. Exiting safely." -ForegroundColor Yellow
            Write-Log "User declined UAC elevation: $_" "WARN"
            exit 0
        }
    } else {
        Write-Host "Exiting safely without changes." -ForegroundColor Yellow
        exit 0
    }
}

# ---------------------------------------------------------------------------
# 2. Prevent Duplicate Launcher Instances
# ---------------------------------------------------------------------------
if (Test-Path $LauncherPidFile) {
    $existingPid = (Get-Content $LauncherPidFile -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
    if ($existingPid -match "^\d+$") {
        $proc = Get-Process -Id ([int]$existingPid) -ErrorAction SilentlyContinue
        if ($proc -and $proc.Id -ne $PID) {
            Write-Host "Another launcher instance is already running (PID $existingPid)." -ForegroundColor Yellow
            Write-Host "Run .\launcher\stop.ps1 first if you want to stop it." -ForegroundColor Yellow
            exit 1
        }
    }
}
Set-Content -Path $LauncherPidFile -Value $PID -Encoding ASCII
Write-Log "Launcher started (PID $PID)."

# ---------------------------------------------------------------------------
# 3. Helper: Refresh PATH & Dependency Detection / Installation
# ---------------------------------------------------------------------------
function Refresh-EnvPath {
    $machine = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $user    = [Environment]::GetEnvironmentVariable("Path", "User")
    $env:Path = "$machine;$user"
}

function Find-DbBrowser {
    $candidates = @(
        "C:\Program Files\DB Browser for SQLite\DB Browser for SQLite.exe",
        "C:\Program Files (x86)\DB Browser for SQLite\DB Browser for SQLite.exe",
        "$env:LOCALAPPDATA\Programs\DB Browser for SQLite\DB Browser for SQLite.exe"
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) { return $c }
    }
    $cmd = Get-Command "DB Browser for SQLite.exe" -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

function Install-WithWinget {
    param(
        [string]$PackageId,
        [string]$DisplayName,
        [int]$TimeoutSeconds = 120
    )
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if (-not $winget) {
        Write-Log "winget is not available to install $DisplayName." "ERROR"
        return $false
    }
    Write-Host "Installing $DisplayName via winget (please wait)..." -ForegroundColor Cyan
    Write-Log "Installing $DisplayName ($PackageId) via winget."
    $proc = Start-Process -FilePath $winget.Source `
        -ArgumentList "install", "--id", $PackageId, "-e", "--accept-package-agreements", "--accept-source-agreements", "--silent", "--disable-interactivity" `
        -NoNewWindow -PassThru
    if (-not $proc.WaitForExit($TimeoutSeconds * 1000)) {
        Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        Write-Log "winget install for $DisplayName timed out after ${TimeoutSeconds}s." "WARN"
        Write-Host "$DisplayName installation timed out; continuing..." -ForegroundColor Yellow
        return $false
    }
    Refresh-EnvPath
    return ($proc.ExitCode -eq 0)
}

function Ensure-Dependencies {
    $status = [ordered]@{
        Python    = "Missing"
        Pip       = "Missing"
        Node      = "Missing"
        Npm       = "Missing"
        DbBrowser = "Unavailable"
    }

    # Python >= 3.10
    $pyOk = $false
    $pyCmd = Get-Command python -ErrorAction SilentlyContinue
    if ($pyCmd) {
        $pyVer = (& python --version 2>&1) -join ""
        if ($pyVer -match "Python (\d+)\.(\d+)" -and ([int]$Matches[1] -gt 3 -or ([int]$Matches[1] -eq 3 -and [int]$Matches[2] -ge 10))) {
            $pyOk = $true
        }
    }
    if (-not $pyOk) {
        if (Install-WithWinget -PackageId "Python.Python.3.12" -DisplayName "Python 3.12") {
            $pyVer = (& python --version 2>&1) -join ""
            if ($pyVer -match "Python 3\.\d+") { $pyOk = $true }
        }
    }
    if (-not $pyOk) {
        Write-Log "Python 3.10+ is required but could not be verified." "ERROR"
        throw "Python 3.10+ is required. Please install Python from python.org and re-run."
    }
    $status.Python = "Installed"

    # pip
    & python -m pip --version *> $null
    if ($LASTEXITCODE -ne 0) {
        & python -m ensurepip --upgrade *> $null
    }
    & python -m pip --version *> $null
    if ($LASTEXITCODE -ne 0) {
        Write-Log "pip is not available." "ERROR"
        throw "pip is required but could not be verified."
    }
    $status.Pip = "Installed"

    # Node.js >= 18 & npm
    $nodeOk = $false
    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if ($nodeCmd) {
        $nodeVer = (& node --version 2>&1) -join ""
        if ($nodeVer -match "v(\d+)\." -and [int]$Matches[1] -ge 18) {
            $nodeOk = $true
        }
    }
    if (-not $nodeOk) {
        if (Install-WithWinget -PackageId "OpenJS.NodeJS.LTS" -DisplayName "Node.js LTS") {
            $nodeVer = (& node --version 2>&1) -join ""
            if ($nodeVer -match "v\d+\.") { $nodeOk = $true }
        }
    }
    if (-not $nodeOk) {
        Write-Log "Node.js 18+ is required but could not be verified." "ERROR"
        throw "Node.js 18+ is required. Please install Node.js LTS and re-run."
    }
    $status.Node = "Installed"

    $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $npmCmd) {
        Write-Log "npm is not available." "ERROR"
        throw "npm is required (included with Node.js) but could not be found."
    }
    $status.Npm = "Installed"

    # DB Browser for SQLite (optional)
    $dbBrowserPath = Find-DbBrowser
    if (-not $dbBrowserPath) {
        Install-WithWinget -PackageId "DBBrowserForSQLite.DBBrowserForSQLite" -DisplayName "DB Browser for SQLite" | Out-Null
        $dbBrowserPath = Find-DbBrowser
    }
    if ($dbBrowserPath) {
        $status.DbBrowser = "Available"
        $script:DbBrowserExe = $dbBrowserPath
    } else {
        Write-Log "DB Browser for SQLite not installed (optional). Continuing without it." "WARN"
        $script:DbBrowserExe = $null
    }

    return $status
}

# ---------------------------------------------------------------------------
# 4. Project Setup (Idempotent — skips reinstalls when unchanged)
# ---------------------------------------------------------------------------
function Initialize-Project {
    # Ensure backend/.env
    $backendEnv = Join-Path $BackendDir ".env"
    $backendEnvEx = Join-Path $BackendDir ".env.example"
    if (-not (Test-Path $backendEnv) -and (Test-Path $backendEnvEx)) {
        Copy-Item $backendEnvEx $backendEnv
        $bytes = New-Object byte[] 40
        [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
        $secret = [Convert]::ToBase64String($bytes) -replace '[+/=]', 'x'
        (Get-Content $backendEnv -Raw) -replace "replace-this-with-a-long-random-secret-at-least-50-chars", $secret | Set-Content $backendEnv -Encoding UTF8
        Write-Log "Created backend/.env from .env.example."
    }

    # Ensure frontend/.env
    $frontendEnv = Join-Path $FrontendDir ".env"
    if (-not (Test-Path $frontendEnv)) {
        @(
            "VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1"
            "VITE_USE_MOCK_DATA=false"
            "VITE_APP_NAME=University Examination Portal"
            "VITE_DEFAULT_TIMEZONE=Asia/Kolkata"
        ) | Set-Content -Path $frontendEnv -Encoding UTF8
        Write-Log "Created frontend/.env."
    }

    # Create Python venv if missing
    $venvCreated = $false
    if (-not (Test-Path $VenvPython)) {
        Write-Host "Creating Python virtual environment..." -ForegroundColor Cyan
        Write-Log "Creating Python virtual environment at $VenvDir."
        & python -m venv $VenvDir
        if ($LASTEXITCODE -ne 0) { throw "Failed to create Python virtual environment." }
        $venvCreated = $true
    }

    # Install Python requirements only if venv created or requirements.txt changed
    $reqFile = Join-Path $BackendDir "requirements.txt"
    $reqHashFile = Join-Path $RuntimeDir "requirements.sha256"
    $reqHash = (Get-FileHash $reqFile -Algorithm SHA256).Hash
    $prevReqHash = if (Test-Path $reqHashFile) { (Get-Content $reqHashFile -Raw).Trim() } else { "" }
    if ($venvCreated -or ($reqHash -ne $prevReqHash)) {
        Write-Host "Installing Python dependencies..." -ForegroundColor Cyan
        Write-Log "Installing backend/requirements.txt."
        & $VenvPython -m pip install -r $reqFile --quiet
        if ($LASTEXITCODE -ne 0) { throw "Failed to install Python dependencies." }
        Set-Content -Path $reqHashFile -Value $reqHash -Encoding ASCII
    }

    # Install frontend dependencies only if node_modules missing or package-lock.json changed
    $lockFile = Join-Path $FrontendDir "package-lock.json"
    $lockHashFile = Join-Path $RuntimeDir "package-lock.sha256"
    $nodeModules = Join-Path $FrontendDir "node_modules"
    $lockHash = (Get-FileHash $lockFile -Algorithm SHA256).Hash
    $prevLockHash = if (Test-Path $lockHashFile) { (Get-Content $lockHashFile -Raw).Trim() } else { "" }
    if (-not (Test-Path $nodeModules) -or ($lockHash -ne $prevLockHash)) {
        Write-Host "Installing frontend dependencies..." -ForegroundColor Cyan
        Write-Log "Installing frontend dependencies with npm ci."
        Push-Location $FrontendDir
        try {
            & npm.cmd ci --silent
            if ($LASTEXITCODE -ne 0) {
                & npm.cmd install --silent
                if ($LASTEXITCODE -ne 0) { throw "Failed to install frontend dependencies." }
            }
        } finally {
            Pop-Location
        }
        Set-Content -Path $lockHashFile -Value $lockHash -Encoding ASCII
    }

    # Run Django migrations (never resets an existing database)
    $dbExistedBefore = Test-Path $SqliteDbPath
    Write-Host "Checking database migrations..." -ForegroundColor Cyan
    Push-Location $BackendDir
    try {
        & $VenvPython manage.py migrate --noinput | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Django migrate failed." }
        if (-not $dbExistedBefore) {
            Write-Log "Initialized new SQLite database at backend/db.sqlite3."
        }
    } finally {
        Pop-Location
    }
}

# ---------------------------------------------------------------------------
# 5. University Name Configuration (Authoritative: university.config.json)
# ---------------------------------------------------------------------------
function Ensure-UniversityName {
    $configuredName = ""
    if (Test-Path $UniConfigPath) {
        try {
            $json = Get-Content $UniConfigPath -Raw | ConvertFrom-Json
            if ($json.university_name) {
                $configuredName = $json.university_name.Trim()
            }
        } catch {
            Write-Log "Could not parse university.config.json: $_" "WARN"
        }
    }

    if (-not $configuredName) {
        Write-Host ""
        while (-not $configuredName) {
            $inputName = Read-Host "Enter your university name"
            $configuredName = if ($inputName) { $inputName.Trim() } else { "" }
        }
        @{ university_name = $configuredName } | ConvertTo-Json | Set-Content -Path $UniConfigPath -Encoding UTF8
        Write-Log "Saved university name '$configuredName' to university.config.json."
    }

    # Sync configured university name into Django InstitutionSettings
    Push-Location $BackendDir
    try {
        & $VenvPython manage.py sync_university_name | Out-Null
    } finally {
        Pop-Location
    }

    return $configuredName
}

function Ensure-InitialDemoData {
    $seedFlag = Join-Path $RuntimeDir "seeded.flag"
    if (Test-Path $seedFlag) {
        return
    }
    Write-Host ""
    $ans = Read-Host "First-time setup: seed demo/mock data (matching frontend mock dataset) into SQLite? (Y/N)"
    if ($ans -match "^[Yy]") {
        Write-Host "Seeding initial demo data..." -ForegroundColor Cyan
        Write-Log "Seeding first-launch demo data via manage.py seed_demo_data."
        Push-Location $BackendDir
        try {
            & $VenvPython manage.py seed_demo_data
            if ($LASTEXITCODE -ne 0) { throw "seed_demo_data failed." }
            # Re-sync university name so seeded InstitutionSettings matches user's configured university name
            & $VenvPython manage.py sync_university_name | Out-Null
        } finally {
            Pop-Location
        }
        Set-Content -Path $seedFlag -Value "seeded:$(Get-Date -Format 'o')" -Encoding ASCII
    } else {
        Write-Log "User skipped first-launch demo data seeding."
        Set-Content -Path $seedFlag -Value "skipped:$(Get-Date -Format 'o')" -Encoding ASCII
    }
}

# ---------------------------------------------------------------------------
# 6. Process & Port Management
# ---------------------------------------------------------------------------
function Test-PortInUse {
    param([int]$Port)
    $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    return ($null -ne $conn)
}

function Wait-PortReady {
    param(
        [int]$Port,
        [int]$TimeoutSeconds = 30
    )
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        $client = New-Object System.Net.Sockets.TcpClient
        try {
            $iar = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
            if ($iar.AsyncWaitHandle.WaitOne(500, $false) -and $client.Connected) {
                $client.EndConnect($iar)
                return $true
            }
        } catch {
            # Port not ready yet
        } finally {
            $client.Close()
        }
        Start-Sleep -Milliseconds 400
    }
    return $false
}

function Start-PortalServers {
    if (Test-PortInUse -Port 8000) {
        Write-Log "Port 8000 is already occupied by another process." "ERROR"
        throw "Port 8000 is already in use. Stop the process using port 8000 or run .\launcher\stop.ps1 first."
    }
    if (Test-PortInUse -Port 5173) {
        Write-Log "Port 5173 is already occupied by another process." "ERROR"
        throw "Port 5173 is already in use. Stop the process using port 5173 or run .\launcher\stop.ps1 first."
    }

    $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Add-Content -Path $BackendLog  -Value "`n[$ts] === Starting Django backend on 127.0.0.1:8000 ===" -Encoding UTF8
    Add-Content -Path $FrontendLog -Value "`n[$ts] === Starting Vite frontend on 127.0.0.1:5173 ===" -Encoding UTF8

    $backendErrLog  = Join-Path $RuntimeDir "backend.stderr.log"
    $frontendErrLog = Join-Path $RuntimeDir "frontend.stderr.log"

    $backendProc = Start-Process -FilePath $VenvPython `
        -ArgumentList "-u", "manage.py", "runserver", "127.0.0.1:8000", "--noreload" `
        -WorkingDirectory $BackendDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $BackendLog `
        -RedirectStandardError $backendErrLog `
        -PassThru
    Set-Content -Path $BackendPidFile -Value $backendProc.Id -Encoding ASCII
    Write-Log "Started Django backend in background (PID $($backendProc.Id))."

    $frontendProc = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "npx vite --host 127.0.0.1 --port 5173 --strictPort" `
        -WorkingDirectory $FrontendDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $FrontendLog `
        -RedirectStandardError $frontendErrLog `
        -PassThru
    Set-Content -Path $FrontendPidFile -Value $frontendProc.Id -Encoding ASCII
    Write-Log "Started Vite frontend in background (PID $($frontendProc.Id))."

    Write-Host "Waiting for backend (http://127.0.0.1:8000) and frontend (http://127.0.0.1:5173)..." -ForegroundColor Cyan
    if (-not (Wait-PortReady -Port 8000 -TimeoutSeconds 30)) {
        Write-Log "Backend failed health check on port 8000." "ERROR"
        throw "Backend failed to start cleanly. Check logs/backend.log."
    }
    if (-not (Wait-PortReady -Port 5173 -TimeoutSeconds 30)) {
        Write-Log "Frontend failed health check on port 5173." "ERROR"
        throw "Frontend failed to start cleanly. Check logs/frontend.log."
    }

    Write-Log "Both backend and frontend are healthy."
}

function Stop-TrackedProcessTree {
    param([int]$RootPid)
    if (-not $RootPid) { return }
    # Stop child processes spawned by cmd.exe/python belonging ONLY to our tracked PID tree
    $children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $RootPid" -ErrorAction SilentlyContinue
    foreach ($child in $children) {
        Stop-TrackedProcessTree -RootPid ([int]$child.ProcessId)
    }
    Stop-Process -Id $RootPid -Force -ErrorAction SilentlyContinue
}

function Stop-PortalServers {
    foreach ($pidFile in @($BackendPidFile, $FrontendPidFile)) {
        if (Test-Path $pidFile) {
            $raw = (Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
            if ($raw -and $raw.Trim() -match "^\d+$") {
                Stop-TrackedProcessTree -RootPid ([int]$raw.Trim())
                Write-Log "Stopped tracked process tree (PID $($raw.Trim())) from $(Split-Path -Leaf $pidFile)."
            }
            Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
        }
    }
}

function Backup-Database {
    if (-not (Test-Path $SqliteDbPath)) {
        Write-Host "SQLite database not found at $SqliteDbPath." -ForegroundColor Red
        return
    }
    $stamp = Get-Date -Format "yyyyMMdd_HHmmss"
    $dest = Join-Path $BackupDir "db_backup_$stamp.sqlite3"
    Copy-Item -Path $SqliteDbPath -Destination $dest
    Write-Log "Database backup created: $dest"
    Write-Host "Backup saved to: database\backups\db_backup_$stamp.sqlite3" -ForegroundColor Green
}

function Open-DatabaseBrowser {
    if ($script:DbBrowserExe -and (Test-Path $script:DbBrowserExe)) {
        Start-Process -FilePath $script:DbBrowserExe -ArgumentList "`"$SqliteDbPath`"" | Out-Null
        Write-Log "Opened db.sqlite3 in DB Browser for SQLite."
    } else {
        Write-Host "DB Browser for SQLite is not installed on this machine." -ForegroundColor Yellow
    }
}

function Show-Dashboard {
    param(
        [string]$UniName,
        [hashtable]$DepStatus,
        [string]$BackendState,
        [string]$FrontendState
    )
    $dbState = if (Test-Path $SqliteDbPath) { "Connected" } else { "Not initialized" }
    Clear-Host
    Write-Host "==========================================" -ForegroundColor Cyan
    Write-Host "     UNIVERSITY EXAMINATION PORTAL" -ForegroundColor White
    Write-Host "==========================================" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "University: $UniName"
    Write-Host ""
    Write-Host "Python:       $($DepStatus.Python)"
    Write-Host "Node.js:      $($DepStatus.Node)"
    Write-Host "npm:          $($DepStatus.Npm)"
    Write-Host "DB Browser:   $($DepStatus.DbBrowser)"
    Write-Host ""
    Write-Host "Database:     $dbState"
    Write-Host "Backend:      $BackendState  (http://127.0.0.1:8000)"
    Write-Host "Frontend:     $FrontendState  (http://127.0.0.1:5173)"
    Write-Host ""
    Write-Host "Demo Credentials (if seeded):" -ForegroundColor DarkCyan
    Write-Host "  Admin:   admin.demo   / Demo@2026"
    Write-Host "  Faculty: faculty.demo / Demo@2026"
    Write-Host "  Student: student.demo / Demo@2026"
    Write-Host ""
    Write-Host "------------------------------------------" -ForegroundColor DarkGray
    Write-Host "D - Open Database"
    Write-Host "L - View Logs"
    Write-Host "B - Backup Database"
    Write-Host "R - Restart Servers"
    Write-Host "Q - Stop and Exit"
    Write-Host "==========================================" -ForegroundColor Cyan
}

# ---------------------------------------------------------------------------
# Main Execution Flow
# ---------------------------------------------------------------------------
try {
    $depStatus = Ensure-Dependencies
    Initialize-Project
    $uniName = Ensure-UniversityName
    Ensure-InitialDemoData
    Start-PortalServers

    if (-not $NonInteractiveTest) {
        Start-Process "http://127.0.0.1:5173" | Out-Null
        if ($script:DbBrowserExe) { Open-DatabaseBrowser }
    } else {
        Write-Log "NonInteractiveTest mode: servers started and verified healthy."
        Stop-PortalServers
        Remove-Item $LauncherPidFile -Force -ErrorAction SilentlyContinue
        exit 0
    }

    while ($true) {
        $bState = if (Test-PortInUse -Port 8000) { "RUNNING" } else { "STOPPED" }
        $fState = if (Test-PortInUse -Port 5173) { "RUNNING" } else { "STOPPED" }
        Show-Dashboard -UniName $uniName -DepStatus $depStatus -BackendState $bState -FrontendState $fState

        $choice = (Read-Host "Select an option (D/L/B/R/Q)").Trim().ToUpperInvariant()
        switch ($choice) {
            "D" {
                Open-DatabaseBrowser
                Start-Sleep -Seconds 1
            }
            "L" {
                Write-Host "`n--- launcher.log (last 15 lines) ---" -ForegroundColor Cyan
                if (Test-Path $LauncherLog) { Get-Content $LauncherLog -Tail 15 }
                Write-Host "`n--- backend.log / backend.stderr.log (last 15 lines) ---" -ForegroundColor Cyan
                if (Test-Path $BackendLog) { Get-Content $BackendLog -Tail 15 }
                $bErr = Join-Path $RuntimeDir "backend.stderr.log"
                if (Test-Path $bErr) { Get-Content $bErr -Tail 15 }
                Write-Host "`n--- frontend.log (last 15 lines) ---" -ForegroundColor Cyan
                if (Test-Path $FrontendLog) { Get-Content $FrontendLog -Tail 15 }
                Read-Host "`nPress Enter to return to dashboard"
            }
            "B" {
                Backup-Database
                Read-Host "Press Enter to return to dashboard"
            }
            "R" {
                Write-Host "Restarting project servers..." -ForegroundColor Cyan
                Write-Log "User requested server restart."
                Stop-PortalServers
                Start-Sleep -Seconds 1
                Start-PortalServers
            }
            "Q" {
                Write-Host "Stopping project servers and exiting..." -ForegroundColor Yellow
                Write-Log "User requested shutdown."
                Stop-PortalServers
                Remove-Item $LauncherPidFile -Force -ErrorAction SilentlyContinue
                exit 0
            }
        }
    }
} catch {
    Write-Host "`nStartup error: $_" -ForegroundColor Red
    Write-Log "Fatal startup error: $_" "ERROR"
    Stop-PortalServers
    Remove-Item $LauncherPidFile -Force -ErrorAction SilentlyContinue
    exit 1
}
