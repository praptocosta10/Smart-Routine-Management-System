@echo off
rem Starts the portable MySQL 8.4 server that lives inside this project folder.
rem Keep this window open while the app runs, or start it in a second terminal.
setlocal
set "ROOT=%~dp0.."
if not exist "%ROOT%\mysql-data\mysql" (
  echo [error] MySQL data directory is missing. See app.md section "Database server".
  exit /b 1
)
if not exist "%ROOT%\mysql-8.4.13.1-winx64\bin\mysqld.exe" (
  echo [error] MySQL binaries are missing from mysql-8.4.13.1-winx64\. See app.md section "Database server".
  exit /b 1
)
echo Starting MySQL 8.4 on 127.0.0.1:3306 (Ctrl+C to stop)...
"%ROOT%\mysql-8.4.13.1-winx64\bin\mysqld.exe" --defaults-file="%ROOT%\my.ini" --console
