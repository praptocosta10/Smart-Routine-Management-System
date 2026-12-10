@echo off
rem Shuts down the portable MySQL 8.4 server used by this project.
setlocal
set "ROOT=%~dp0.."
"%ROOT%\mysql-8.4.13.1-winx64\bin\mysqladmin.exe" --defaults-file="%ROOT%\my.ini" -u root shutdown
if errorlevel 1 (
  echo [error] Could not shut MySQL down. Is it running?
  exit /b 1
)
echo MySQL stopped.
