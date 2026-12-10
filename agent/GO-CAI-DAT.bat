@echo off
chcp 65001 >nul
taskkill /f /im dong-bo-mita.exe >nul 2>nul
schtasks /delete /f /tn "Dong bo may van tay MITA" >nul 2>nul
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\dong-bo-mita.vbs" >nul 2>nul
echo Da tat va go chuong trinh dong bo. Co the xoa thu muc nay.
pause
