@echo off
rem Opens a brand-new Windows (Windows Sandbox) that installs the newest Lens build and checks it.
rem Results land in Desktop\Lens fresh installs. See tools\fresh\README.md.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0New-LensFresh.ps1" %*
if errorlevel 1 pause
