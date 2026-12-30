@echo off
set "HOME=%APPDATA%\SPB_Data"
call "%APPDATA%\npm\openclaw.cmd" gateway run --port 19789
