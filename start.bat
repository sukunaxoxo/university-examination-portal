@echo off
setlocal
set "SCRIPT_DIR=%~dp0"
set "PS_SCRIPT=%SCRIPT_DIR%launcher\start.ps1"

:: Check if already running with Administrator privileges
net session >nul 2>&1
if %errorlevel%==0 (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%PS_SCRIPT%" -Elevated
    exit /b %errorlevel%
)

:: Relaunch PowerShell elevated via Windows UAC
powershell.exe -NoProfile -Command "Start-Process -FilePath 'powershell.exe' -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File \"%PS_SCRIPT%\" -Elevated' -Verb RunAs"
exit /b %errorlevel%
