@echo off
title SAKPORE SMKN 2 Pekalongan - MySQL & Multi-UI Ports
cd /d "%~dp0"
echo ======================================================
echo   SAKPORE - SMK Negeri 2 Pekalongan (MySQL + PHP)
echo   - Classic Sakpore : http://localhost:8080
echo   - shadcn-vue UI   : http://localhost:8082
echo   - Base UI         : http://localhost:8083
echo ======================================================
echo.

netstat -ano | findstr ":3306 " >nul 2>nul
if %errorlevel% neq 0 (
  if exist "D:\xampp\mysql\bin\mysqld.exe" (
    echo [INFO] Menyalakan MySQL XAMPP pada port 3306...
    start "XAMPP MySQL" /min cmd /c "cd /d D:\xampp && D:\xampp\mysql\bin\mysqld.exe --defaults-file=D:\xampp\mysql\bin\my.ini --standalone"
    timeout /t 3 /nobreak >nul
  )
) else (
  echo [INFO] MySQL sudah berjalan di port 3306.
)

if exist "D:\xampp\php\php.exe" (
  start "SAKPORE shadcn-vue (8082)" /min cmd /c ""D:\xampp\php\php.exe" -S 0.0.0.0:8082 router.php"
  start "SAKPORE Base UI (8083)" /min cmd /c ""D:\xampp\php\php.exe" -S 0.0.0.0:8083 router.php"
  echo [INFO] Menjalankan Port 8080 (Classic), 8082 (shadcn-vue), 8083 (Base UI)...
  "D:\xampp\php\php.exe" -S 0.0.0.0:8080 router.php
) else (
  echo [ERROR] D:\xampp\php\php.exe tidak ditemukan.
  pause
)
