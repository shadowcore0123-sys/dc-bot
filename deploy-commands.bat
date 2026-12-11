@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "node_modules" (
  echo [HATA] Once install.bat dosyasini calistir.
  pause
  exit /b 1
)
if not exist ".env" (
  echo [HATA] .env dosyasi yok. Once install.bat dosyasini calistir.
  pause
  exit /b 1
)
npm.cmd run deploy
pause
