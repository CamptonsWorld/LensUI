@echo off
rem Switches from Lens Live back to the installed Lens (the signed release, which updates from
rem GitHub Releases). docs/plans/lens-live.md.
setlocal EnableExtensions
title Lens Stable
set "STABLE=%LOCALAPPDATA%\Lens UI\lens-ui.exe"
if not exist "%STABLE%" (
    echo [Lens] The installed Lens isn't at %STABLE%. Install it from https://github.com/CamptonsWorld/LensUI/releases/latest
    pause
    exit /b 1
)
echo [Lens] Closing Lens Live...
rem Ask Lens to quit the normal way first (it puts Windows back); force only what is left.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\dev\quit-lens.ps1" >nul 2>&1
taskkill /F /IM lens-ui.exe >nul 2>&1
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":1420" ^| findstr "LISTENING"') do (
    taskkill /F /PID %%a >nul 2>&1
)
echo [Lens] Starting your installed Lens...
start "" "%STABLE%"
endlocal
