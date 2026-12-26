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
rem Ask Lens to quit the normal way first (it puts Windows back); force only a Lens that is left.
rem Not taskkill by name: the Claude app and the browsers run lens-ui.exe helpers of their own.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\dev\quit-lens.ps1" -Force >nul 2>&1
rem Only Lens's own dev server on port 1420, never whatever else holds it (docs/SAFETY_STANDARDS.md S3).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\dev\free-dev-port.ps1"
echo [Lens] Starting your installed Lens...
start "" "%STABLE%"
endlocal
