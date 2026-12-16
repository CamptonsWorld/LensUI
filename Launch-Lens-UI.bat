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

rem --- This folder is source code: building it needs Bun and Rust ------------------------------
set "MISSING="
where bun >nul 2>&1 || set "MISSING=1"
where cargo >nul 2>&1 || set "MISSING=1"
set "BUILT=src-tauri\target\release\lens-ui.exe"
if defined MISSING if not exist "%BUILT%" goto :no_dev_tools
if not exist ".dev\" mkdir ".dev"

rem --- Dependencies: "bun install" only when bun.lock changed since the last install ---------
if defined MISSING goto :deps_done
set "NEED_INSTALL="
if not exist "node_modules\" set "NEED_INSTALL=1"
if not exist ".dev\bun.lock.installed" set "NEED_INSTALL=1"
if exist ".dev\bun.lock.installed" fc /b "bun.lock" ".dev\bun.lock.installed" >nul 2>&1 || set "NEED_INSTALL=1"
if defined NEED_INSTALL (
    echo [Lens] Installing dependencies ^(bun.lock changed^)...
    call bun install
    if errorlevel 1 goto :fail
    copy /y "bun.lock" ".dev\bun.lock.installed" >nul
)
:deps_done

rem --- Show Lens setup once after this folder was updated (it changes nothing until Finish) ---
set "LENS_SHOW_SETUP="
if exist ".dev\base" (
    if not exist ".dev\base.launched" set "LENS_SHOW_SETUP=1"
    if exist ".dev\base.launched" fc /b ".dev\base" ".dev\base.launched" >nul 2>&1 || set "LENS_SHOW_SETUP=1"
    copy /y ".dev\base" ".dev\base.launched" >nul
)
if defined LENS_SHOW_SETUP echo [Lens] This folder was updated: Lens setup and What's new will open. Skip keeps everything as it is.

rem --- Close a running Lens and this folder's dev server (nothing else) -----------------------
echo [Lens] Closing any running Lens...
rem Ask Lens to quit the normal way first (it puts Windows back); then force only a Lens started
rem from THIS folder, and only Lens's own dev server on port 1420.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\dev\quit-lens.ps1" >nul 2>&1
powershell -NoProfile -Command "$d = (Resolve-Path '.').Path; Get-Process lens-ui -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($d, [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\dev\free-dev-port.ps1"

rem --- Dev build, or the last Lens you built with Build-Lens-UI.bat --------------------------
if defined MISSING goto :built
if exist "%BUILT%" (
    choice /c DB /t 6 /d D /m "[Lens] Start the dev build (D) or your last built Lens (B)? Dev starts in 6 seconds"
    if errorlevel 2 goto :built
)

rem The build uses half the cores at below-normal priority, so a first compile never pins the
rem whole PC (docs/SAFETY_STANDARDS.md S2). Set CARGO_BUILD_JOBS yourself to change it.
if not defined CARGO_BUILD_JOBS set /a "CARGO_BUILD_JOBS=(NUMBER_OF_PROCESSORS + 1) / 2"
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

:no_dev_tools
echo.
echo   This folder is Lens's source code. Building it needs Bun and Rust, and this PC
echo   doesn't have them. Lens can install the ready-made version from GitHub instead.
echo.
set "OK="
set /p "OK=  Press Enter to download and install Lens, or type N and Enter to stop: "
if /i "%OK%"=="N" goto :no_install
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\dev\get-lens.ps1"
if errorlevel 1 goto :no_install
goto :end

:no_install
echo.
echo   Nothing was changed on this PC. To use Lens, install it from:
echo     https://github.com/CamptonsWorld/LensUI/releases/latest
echo   To build it yourself, see "Build from source" in README.md.
goto :end

:fail
echo.
echo [Lens] Something went wrong. The messages above say what.

:end
echo.
pause
endlocal
