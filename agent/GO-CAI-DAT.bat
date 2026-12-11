@echo off
chcp 65001 >nul
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  echo Dang xin quyen Administrator ^(MitaPro can quyen nay de doc du lieu^)... bam "Yes" / "Co".
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
taskkill /f /im dong-bo-mita.exe >nul 2>nul
schtasks /delete /f /tn "Dong bo may van tay MITA" >nul 2>nul
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\dong-bo-mita.vbs" >nul 2>nul
echo Da tat va go chuong trinh dong bo. Co the xoa thu muc nay.
pause
