@echo off
rem Lens Live: runs this folder's Lens with the dev server, so interface changes show up in a
rem second or two and Rust changes rebuild and restart Lens by themselves. live-pull.ps1 brings
rem in new commits from this folder's branch every minute. Lens-Stable.bat switches back to the
rem installed Lens. docs/plans/lens-live.md has the whole picture.
setlocal EnableExtensions
title Lens Live
cd /d "%~dp0..\.."
if not exist ".dev\" mkdir ".dev"

for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%b"
if "%BRANCH%"=="" goto :nobranch
if "%BRANCH%"=="HEAD" goto :nobranch

rem --- Catch up with the branch first (only a fast-forward; local work is never touched) -------
echo [Lens Live] Getting the newest %BRANCH%...
git fetch origin %BRANCH% --quiet && git merge --ff-only --quiet origin/%BRANCH%
if errorlevel 1 echo [Lens Live] Couldn't move to the newest %BRANCH% ^(local commits or edits^). Starting with what's here.

rem --- Dependencies: "bun install" only when bun.lock changed since the last install ---------
set "NEED_INSTALL="
if not exist "node_modules\" set "NEED_INSTALL=1"
if not exist ".dev\bun.lock.installed" set "NEED_INSTALL=1"
if exist ".dev\bun.lock.installed" fc /b "bun.lock" ".dev\bun.lock.installed" >nul 2>&1 || set "NEED_INSTALL=1"
if defined NEED_INSTALL (
    echo [Lens Live] Installing dependencies ^(bun.lock changed^)...
    call bun install
    if errorlevel 1 goto :fail
    copy /y "bun.lock" ".dev\bun.lock.installed" >nul
)

rem --- Copy your settings aside before switching (keeps the newest 5 copies) -----------------
for /f "delims=" %%t in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%t"
if exist "%APPDATA%\LensUI\" (
    echo [Lens Live] Copying your settings to %APPDATA%\LensUI-backups\before-live-%STAMP%
    robocopy "%APPDATA%\LensUI" "%APPDATA%\LensUI-backups\before-live-%STAMP%" /E /MAX:52428800 /R:0 /W:0 /NFL /NDL /NJH /NJS /NP >nul
    powershell -NoProfile -Command "Get-ChildItem -Directory \"$env:APPDATA\LensUI-backups\" -Filter 'before-live-*' | Sort-Object Name -Descending | Select-Object -Skip 5 | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue"
)

rem --- Room to build: under 30 GB free, clear idle and merged worktrees' build folders first --
powershell -NoProfile -ExecutionPolicy Bypass -File "%CD%\tools\dev\rust-cleanup.ps1" -Apply -OnlyIfBelowGb 30
if errorlevel 2 echo [Lens Live] The disk is nearly full; the build may fail. See the cleanup report above.

rem --- Hidden features Campton develops with, on in Lens Live only (src/features.ts) ----------
rem Set one to 0 before starting to leave it out. Released builds never read this file.
if not defined LENS_BUDDY set "LENS_BUDDY=1"
if not defined LENS_PC_CONTROL set "LENS_PC_CONTROL=1"

rem --- Build first, while the current Lens keeps running, so the switch takes seconds ----------
rem (tauri dev below reuses this build. If Lens Live is already running its exe is locked and
rem this step fails; tauri dev then finishes the build after the switch.)
echo [Lens Live] Building (your current Lens keeps running; the first build takes a while)...
cargo build --release --manifest-path src-tauri\Cargo.toml
if errorlevel 1 echo [Lens Live] The early build didn't finish; Lens Live finishes it after the switch.

rem --- Keep following the branch while Lens Live runs -----------------------------------------
start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%CD%\tools\live\live-pull.ps1" -Repo "%CD%" -Branch "%BRANCH%"

rem --- Close any running Lens (stable or Live) and free the dev port ---------------------------
echo [Lens Live] Closing any running Lens...
rem Ask Lens to quit the normal way first (it puts Windows back); force only what is left.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\dev\quit-lens.ps1" >nul 2>&1
taskkill /F /IM lens-ui.exe >nul 2>&1
rem Only Lens's own dev server on port 1420, never whatever else holds it (docs/SAFETY_STANDARDS.md S3).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\dev\free-dev-port.ps1"

rem Release-speed Rust (smooth enough to use all day), interface from the dev server. No Mission
rem Control: the admin feature is for debug builds only (src-tauri/src/mission/mod.rs).
set "LENS_LIVE_BRANCH=%BRANCH%"
rem Lens leaves this note when it quits so Windows' display engine can come back cleanly
rem (src-tauri/src/app/fresh_start.rs): Lens Live then starts again, at most 3 times a session.
set "RESTART_NOTE=%LOCALAPPDATA%\LensUI\guardian\dev-restart"
set "LIVE_RESTARTS=0"
del /q "%RESTART_NOTE%" >nul 2>&1
:run
echo [Lens Live] Starting Lens Live on %BRANCH%. Leave this window open; closing it closes Lens Live.
call bun run tauri dev --release
if not exist "%RESTART_NOTE%" goto :end
del /q "%RESTART_NOTE%" >nul 2>&1
set /a LIVE_RESTARTS+=1
if %LIVE_RESTARTS% GTR 3 goto :end
echo [Lens Live] Windows' display engine restarted, so Lens closed to give your desktop back. Starting it again...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\dev\free-dev-port.ps1"
goto :run

:nobranch
echo [Lens Live] This folder isn't on a branch. Check out the release branch first, for example:
echo     git switch release/0.7.2
goto :fail

:fail
echo.
echo [Lens Live] Something went wrong - see the messages above. Lens-Stable.bat starts your installed Lens.
pause
:end
endlocal
