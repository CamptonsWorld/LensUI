@echo off
rem Lens Buddy (testing): the Lens Buddy app in its own window, its own identifier and data folder,
rem with hot reload: edits to src/buddy, the studio, the phone page and the site page show at once.
rem The Site view needs the site page server, which the app starts on 5182 when nothing answers there.
rem Never touches the Lens running on this PC. Falls back to the last built lens-buddy-app.exe when
rem bun is missing.
cd /d "%~dp0..\..\"
tasklist /fi "imagename eq lens-buddy.exe" | find /i "lens-buddy.exe" >nul && (echo Lens Buddy is already open. & timeout /t 3 >nul & exit /b 0)
if not defined CARGO_TARGET_DIR set "CARGO_TARGET_DIR=%~dp0..\..\..\rel072-buddy-target"
where bun >nul 2>nul || goto fallback
bun run buddy:app
if errorlevel 1 pause
exit /b
:fallback
start "" "%USERPROFILE%\Desktop\LensUI-handoff\lens-buddy\lens-buddy-app.exe"
