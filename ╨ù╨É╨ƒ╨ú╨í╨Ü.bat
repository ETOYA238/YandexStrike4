@echo off
setlocal
title Yandex Strike
cd /d "%~dp0"
echo Checking Node.js...
node --version
if errorlevel 1 (
  echo Node.js is not installed. Install LTS from https://nodejs.org/
  pause
  exit /b 1
)
echo Installing project dependencies...
call npm.cmd install
if errorlevel 1 (
  echo Dependency installation failed.
  pause
  exit /b 1
)
echo.
echo Starting Yandex Strike server...
echo Keep this window open.
echo Open your browser at http://localhost:3000
call npm.cmd start
pause
