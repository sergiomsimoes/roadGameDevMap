@echo off
cd /d "%~dp0"
netstat -ano -p tcp | findstr /c:"127.0.0.1:3037 " | findstr LISTENING >nul && (start "" http://localhost:3037 & exit /b)
start "" /b cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:3037"
node server.js
pause
