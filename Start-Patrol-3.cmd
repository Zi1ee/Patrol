@echo off
setlocal
cd /d "%~dp0"
if not exist "dist\desktop\Patrol-3\Patrol 3.exe" call Build-Patrol-3.cmd
if errorlevel 1 exit /b 1
start "" "dist\desktop\Patrol-3\Patrol 3.exe"
