@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "node_modules" (
  echo [HATA] Paketler kurulu degil. Once install.bat dosyasini calistir.
  pause
  exit /b 1
)
if not exist ".env" (
  echo [HATA] .env dosyasi bulunamadi. Once install.bat dosyasini calistir ve .env dosyasini duzenle.
  pause
  exit /b 1
)
echo VEXORYN baslatiliyor...
npm.cmd start
if errorlevel 1 (
  echo.
  echo VEXORYN bir hata ile kapandi. Yukaridaki hata mesajini kontrol et.
  pause
)
