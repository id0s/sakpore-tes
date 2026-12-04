@echo off
title SAKPORE SMKN 2 Pekalongan - Local Server
cd /d "%~dp0"
echo ======================================================
echo   SAKPORE - SMK Negeri 2 Pekalongan (Local Deploy)
echo   Akses di browser: http://localhost:8080
echo ======================================================
echo.
where node >nul 2>nul
if %errorlevel%==0 (
  echo [INFO] Menjalankan via Vite Preview...
  npx vite preview --host 0.0.0.0 --port 8080
) else if exist "D:\xampp\php\php.exe" (
  echo [INFO] Menjalankan production build via PHP Built-in Server...
  "D:\xampp\php\php.exe" -S 0.0.0.0:8080 router.php
) else (
  echo [ERROR] Node.js maupun D:\xampp\php\php.exe tidak ditemukan.
  pause
)
