@echo off
title SAKPORE SMKN 2 Pekalongan - MySQL & Web Server
cd /d "%~dp0"
echo ======================================================
echo   SAKPORE - SMK Negeri 2 Pekalongan (MySQL + PHP)
echo   Akses di browser: http://localhost:8080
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
  echo [INFO] Menjalankan Web + REST API Server di http://0.0.0.0:8080 ...
  "D:\xampp\php\php.exe" -S 0.0.0.0:8080 router.php
) else (
  echo [ERROR] D:\xampp\php\php.exe tidak ditemukan.
  pause
)
