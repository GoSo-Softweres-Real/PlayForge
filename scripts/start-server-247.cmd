@echo off
setlocal
cd /d "%~dp0\.."
if not exist logs mkdir logs
set PORT=3000
:loop
echo [%date% %time%] Starting PlayForge server...>> logs\server-247.log
node server/start.js >> logs\server-247.log 2>&1
echo [%date% %time%] Server exited. Restarting in 3 seconds...>> logs\server-247.log
timeout /t 3 /nobreak >nul
goto loop
