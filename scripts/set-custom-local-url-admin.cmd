@echo off
:: Run this file as Administrator to add custom PlayForge local URL
set HOSTS=%SystemRoot%\System32\drivers\etc\hosts
findstr /C:"playforge.local" "%HOSTS%" >nul
if %errorlevel%==0 (
  echo playforge.local already exists in hosts file.
) else (
  echo.>>"%HOSTS%"
  echo 127.0.0.1 playforge.local>>"%HOSTS%"
  echo Added: 127.0.0.1 playforge.local
)
echo.
echo Custom local URL: http://playforge.local:3000
pause
