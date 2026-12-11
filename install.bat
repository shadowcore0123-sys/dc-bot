@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  ELIX - KURULUM
 echo =============================
node -v >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js bulunamadi. Node.js 24.17 veya ustunu kur.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo [OK] Node surumu: %%v
node -e "const v=process.versions.node.split('.').map(Number); if(v[0]<24 || (v[0]===24 && v[1]<17)) process.exit(1)"
if errorlevel 1 (
  echo [HATA] Bu proje Node.js 24.17.0 veya ustunu gerektirir.
  pause
  exit /b 1
)
echo.
echo Paketler yukleniyor...
npm.cmd install
if errorlevel 1 (
  echo [HATA] npm install basarisiz oldu.
  pause
  exit /b 1
)
if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo [OK] .env dosyasi olusturuldu. Token ve uygulama ID'sini ekle.
) else (
  echo [BILGI] Var olan .env korundu.
)
echo.
echo Kurulum tamamlandi. Once .env dosyasini duzenle, sonra deploy-commands.bat dosyasini calistir.
pause
