@echo off
setlocal EnableExtensions
title Lens
cd /d "%~dp0"
rem Starts Lens from this source folder (for developers). Safety rules: docs/SAFETY_STANDARDS.md.
rem To just use Lens, install it from https://github.com/CamptonsWorld/LensUI/releases/latest

rem --- Never as administrator: Lens runs as you, and nothing here needs more ------------------
net session >nul 2>&1
if not errorlevel 1 (
    echo [Lens] This window is running as administrator. Close it and double-click
    echo [Lens] Launch-Lens-UI.bat normally. Lens never needs administrator rights.
    goto :end
)

rem --- This folder is source code: it needs developer tools before anything runs -------------
set "MISSING="
where bun >nul 2>&1 || set "MISSING=1"
where cargo >nul 2>&1 || set "MISSING=1"
set "BUILT=src-tauri\target\release\lens-ui.exe"
if defined MISSING if not exist "%BUILT%" goto :not_a_dev_pc
echo.
echo   This folder is Lens's source code. Building it needs developer tools this PC doesn't
echo   have, so Lens can install the ready-made version instead: the official installer from
echo   GitHub, which also sets up anything Windows is missing (like WebView2).
echo.
set "OK="
set /p "OK=  Press Enter to download and install Lens, or type N and Enter to stop: "
if /i "%OK%"=="N" goto :end
powershell -NoProfile -ExecutionPolicy Bypass -File "tools\dev\get-lens.ps1"
if errorlevel 1 (
    echo.
    echo   Couldn't download it. Install Lens from:
    echo     https://github.com/CamptonsWorld/LensUI/releases/latest
)
goto :end

:fail
    copy /y "bun.lock" ".dev\bun.lock.installed" >nul
)

rem --- Show Lens setup once after this folder was updated (it changes nothing until Finish) ---
set "LENS_SHOW_SETUP="
if exist ".dev\base" (
    if not exist ".dev\base.launched" set "LENS_SHOW_SETUP=1"
    if exist ".dev\base.launched" fc /b ".dev\base" ".dev\base.launched" >nul 2>&1 || set "LENS_SHOW_SETUP=1"
    copy /y ".dev\base" ".dev\base.launched" >nul
)
if defined LENS_SHOW_SETUP echo [Lens] This folder was updated: Lens setup and What's new will open. Skip keeps everything as it is.

rem --- Close a Lens started from THIS folder and its dev server (nothing else) ----------------
echo [Lens] Closing any Lens started from this folder...
powershell -NoProfile -Command "$d = (Resolve-Path '.').Path; Get-Process lens-ui -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($d, [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force"
powershell -NoProfile -ExecutionPolicy Bypass -File "tools\dev\free-dev-port.ps1"

rem --- Dev build, or the last Lens you built with Build-Lens-UI.bat --------------------------
if defined MISSING goto :built
if exist "%BUILT%" (
    choice /c DB /t 6 /d D /m "[Lens] Start the dev build (D) or your last built Lens (B)? Dev starts in 6 seconds"
    if errorlevel 2 goto :built
)

rem Dev builds include Mission Control (docs/MISSION_CONTROL.md): the maintainer's admin window,
rem in the tray as "Mission Control (dev)". Release builds never have it.
set "LENS_ADMIN=1"
echo [Lens] Starting the dev build (%CARGO_BUILD_JOBS% build jobs, below-normal priority)...
start "Lens dev" /belownormal /b /wait cmd /d /c "bun run tauri dev --features admin"
goto :end

:built
echo [Lens] Starting your last built Lens: %BUILT%
start "" "%BUILT%"
goto :end

:not_a_dev_pc
echo.
echo   This folder is Lens's source code, for developers. It can't run on its own:
echo   it needs Bun and Rust to build Lens first, and this PC doesn't have them.
echo.
echo   To use Lens, install it instead:
echo     https://github.com/CamptonsWorld/LensUI/releases/latest
echo.
echo   To build it yourself, see "Build from source" in README.md (Build-Lens-UI.bat checks what's missing).
echo   Nothing was changed on this PC.
goto :end

:fail
echo.
echo [Lens] Something went wrong - see the messages above.

:end
echo.
pause
endlocal
