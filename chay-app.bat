@echo off
chcp 65001 >nul
title App Nhan su - Cham cong Bang Lang Da
cd /d "%~dp0cloud"
where node >nul 2>nul || (echo Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai file nay. & pause & exit /b)
if not exist node_modules (
  echo [1/3] Cai thu vien lan dau...
  call npm install || (pause & exit /b)
)
if not exist .wrangler\state\v3\d1 (
  echo [2/3] Tao co so du lieu...
  call npm run db:tao || (pause & exit /b)
  if exist du_lieu_that.sql (
    echo        Nap du lieu that cua cong ty...
    call npm run db:du-lieu
  ) else (
    echo        Khong co du_lieu_that.sql - app chay voi du lieu trong, tao tai khoan Giam doc o lan dang nhap dau.
  )
)
echo [3/3] Mo app tai http://localhost:8790  (dong cua so nay la tat app)
start "" http://localhost:8790
call npm run dev
pause
