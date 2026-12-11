@echo off
chcp 65001 >nul
title Cai dat dong bo may van tay MITA
cd /d "%~dp0"
echo ================================================================
echo   CAI DAT CHUONG TRINH DONG BO MAY VAN TAY MITA - BANG LANG DA
echo ================================================================
echo.
taskkill /f /im dong-bo-mita.exe >nul 2>nul
dong-bo-mita.exe ghep
if errorlevel 1 ( echo. & echo Co loi khi ghep. Chay lai file nay. & pause & exit /b )
echo.
echo Dang cai chay ngam moi khi bat may tinh...
schtasks /create /f /tn "Dong bo may van tay MITA" /tr "wscript.exe \"%~dp0chay-an.vbs\"" /sc onlogon >nul
if errorlevel 1 (
  echo Khong tao duoc lich tu chay. Them loi tat chay-an.vbs vao thu muc Startup:
  copy /y "%~dp0chay-an.vbs" "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\dong-bo-mita.vbs" >nul
)
echo Dong bo lan dau...
dong-bo-mita.exe mot-lan
start "" wscript.exe "%~dp0chay-an.vbs"
echo.
echo XONG. Chuong trinh dang chay ngam, cu 5 phut gui du lieu len app.
echo Xem tinh trang trong app: Nhan su - Ket noi may cham cong.
echo Nhat ky: %~dp0nhat-ky.txt
pause
