@echo off
rem Lens Startup Lab: plays a Lens start (Start Lens?, first-run setup, the take-over) with the real
rem Lens pages in its own window, with hot reload. Never touches the Lens running on this PC.
rem See docs/plans/startup-lab.md.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Startup-Lab.ps1" %*
if errorlevel 1 pause
