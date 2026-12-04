@echo off
rem Installs the newest Lens Dev build and makes clear Desktop shortcuts: Lens Dev, Lens Release test,
rem Lens (source copy). See tools\fresh\Setup-LensCopies.ps1.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Setup-LensCopies.ps1" %*
pause
