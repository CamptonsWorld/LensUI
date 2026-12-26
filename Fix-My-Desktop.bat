@echo off
rem Lens - recovery. Use this if Lens windows show "Hmmm... can't reach this page /
rem localhost refused to connect", cover the screen, or won't close. Safe to run any time.
rem Closes Lens, stops it starting at sign-in, undoes an old Lens shell override and shows the taskbar.
rem It never closes Explorer (docs/SAFETY_STANDARDS.md).
rem Your settings in %APPDATA%\LensUI are left alone.
title Lens - Fix my desktop
echo [Lens] Closing Lens...
rem Ask Lens to quit the normal way first (it puts Windows back); end by force only a Lens that stays.
rem Not taskkill by name: the Claude app and the browsers run lens-ui.exe helpers of their own.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\dev\quit-lens.ps1" -Force >nul 2>&1
rem Only when that couldn't be done.
if not "%errorlevel%"=="0" taskkill /F /IM lens-ui.exe >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\dev\free-dev-port.ps1"

echo [Lens] Stopping Lens from starting at sign-in...
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Run" /v LensUI /f >nul 2>&1
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" /v LensUI /f >nul 2>&1

echo [Lens] Putting Explorer back as your desktop (only if an older Lens replaced it)...
powershell -NoProfile -Command "$k='HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Winlogon'; $v=(Get-ItemProperty -Path $k -Name Shell -ErrorAction SilentlyContinue).Shell; if ($v -and $v -match 'lens') { Remove-ItemProperty -Path $k -Name Shell }"
del /f /q "%APPDATA%\LensUI\shell-mode.marker" >nul 2>&1
del /f /q "%APPDATA%\LensUI\shell-boot-attempts" >nul 2>&1

echo [Lens] Bringing the Windows taskbar back...
call "%~dp0Restore-Windows-Taskbar.bat"
rem Explorer is started only when it isn't running; a running Explorer is never closed.
tasklist /FI "IMAGENAME eq explorer.exe" | find /i "explorer.exe" >nul || start "" "%SystemRoot%\explorer.exe"

echo.
echo [Lens] Done. Lens is closed and won't start at sign-in.
echo [Lens] To run Lens again, open it from the Start menu, or install it from
echo [Lens] https://github.com/CamptonsWorld/LensUI/releases/latest
timeout /t 8 >nul
