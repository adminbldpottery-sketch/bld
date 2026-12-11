@echo off
chcp 65001 >nul
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  echo Dang xin quyen Administrator ^(MitaPro can quyen nay de doc du lieu^)... bam "Yes" / "Co".
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
dong-bo-mita.exe mot-lan
pause
