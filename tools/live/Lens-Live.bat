@echo off
rem Lens Live: runs this folder's Lens with the dev server, so interface changes show up in a
rem second or two. GitHub builds the program and Lens restarts into it by itself. live-pull.ps1
rem brings in new commits from this folder's branch every minute. Lens-Stable.bat switches back to the
rem installed Lens. docs/plans/lens-live.md has the whole picture.
setlocal EnableExtensions
title Lens Live
cd /d "%~dp0..\.."
if not exist ".dev\" mkdir ".dev"

for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%b"
if "%BRANCH%"=="" goto :nobranch
if "%BRANCH%"=="HEAD" goto :nobranch

rem --- Get the newest version's program from GitHub (nothing is compiled on this PC) ----------
rem Then catch up with the branch: only a fast-forward; local work is never touched.
where bun >nul 2>&1 || goto :nobun
echo [Lens Live] Getting the newest %BRANCH%...
git fetch origin %BRANCH% --quiet
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0live-exe.ps1" -Repo "%CD%" -Commit "origin/%BRANCH%" -WaitMinutes 45
if errorlevel 1 goto :oldprogram
git merge --ff-only --quiet origin/%BRANCH%
if errorlevel 1 goto :local
goto :haveprogram
:oldprogram
echo [Lens Live] The newest version isn't ready. Trying the one in this folder...
:local
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0live-exe.ps1" -Repo "%CD%" -Commit HEAD
if errorlevel 1 goto :fail
:haveprogram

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

rem --- Hidden features Campton develops with, on in Lens Live only (src/features.ts) ----------
rem The program has them from live-build.yml. Released builds never read this file.
if not defined LENS_BUDDY set "LENS_BUDDY=1"
if not defined LENS_PC_CONTROL set "LENS_PC_CONTROL=1"

rem --- Keep following the branch while Lens Live runs -----------------------------------------
start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%CD%\tools\live\live-pull.ps1" -Repo "%CD%" -Branch "%BRANCH%"

rem --- Close any running Lens (stable or Live) and free the dev port ---------------------------
echo [Lens Live] Closing any running Lens...
rem Ask Lens to quit the normal way first (it puts Windows back); force only a Lens that is left.
rem Not taskkill by name: the Claude app and the browsers run lens-ui.exe helpers of their own.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\dev\quit-lens.ps1" -Force >nul 2>&1
rem Only Lens's own dev server on port 1420, never whatever else holds it (docs/SAFETY_STANDARDS.md S3).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0..\dev\free-dev-port.ps1"

rem The interface comes from the dev server, the program from GitHub. Both run without a window
rem (live-run.ps1); quitting Lens ends them.
set "LENS_LIVE_BRANCH=%BRANCH%"
echo [Lens Live] Starting Lens Live on %BRANCH%. This window closes by itself.
start "" /min powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%CD%\tools\live\live-run.ps1" -Repo "%CD%"
goto :end

:nobun
echo [Lens Live] bun isn't installed or isn't on the PATH.
goto :fail

:nobranch
echo [Lens Live] This folder isn't on a branch. Check out the release branch first, for example:
echo     git switch release/0.7.7
goto :fail

:fail
echo.
echo [Lens Live] Something went wrong - see the messages above. Lens-Stable.bat starts your installed Lens.
pause
:end
endlocal
