<#
.SYNOPSIS
    Safely stops only the University Examination Portal processes started by start.ps1.
#>
$ErrorActionPreference = "SilentlyContinue"
$ProjectRoot = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$RuntimeDir  = Join-Path $ProjectRoot ".runtime"
$LogDir      = Join-Path $ProjectRoot "logs"
$LauncherLog = Join-Path $LogDir "launcher.log"

function Write-StopLog {
    param([string]$Message)
    if (Test-Path $LogDir) {
        $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        Add-Content -Path $LauncherLog -Value "[$ts] [INFO] $Message" -Encoding UTF8
    }
}

function Stop-TrackedTree {
    param([int]$RootPid)
    if (-not $RootPid) { return }
    $children = Get-CimInstance Win32_Process -Filter "ParentProcessId = $RootPid" -ErrorAction SilentlyContinue
    foreach ($child in $children) {
        Stop-TrackedTree -RootPid ([int]$child.ProcessId)
    }
    Stop-Process -Id $RootPid -Force -ErrorAction SilentlyContinue
}

$stoppedAny = $false
foreach ($name in @("backend.pid", "frontend.pid", "launcher.pid")) {
    $pidFile = Join-Path $RuntimeDir $name
    if (Test-Path $pidFile) {
        $raw = (Get-Content $pidFile | Select-Object -First 1)
        Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
        if ($raw -and $raw.Trim() -match "^\d+$") {
            $targetPid = [int]$raw.Trim()
            if ($targetPid -ne $PID) {
                Stop-TrackedTree -RootPid $targetPid
                Write-Host "Stopped $name (PID $targetPid)" -ForegroundColor Green
                Write-StopLog "stop.ps1 stopped $name (PID $targetPid)."
                $stoppedAny = $true
            }
        }
    }
}

if (-not $stoppedAny) {
    Write-Host "No tracked University Examination Portal processes are currently running." -ForegroundColor Yellow
}
