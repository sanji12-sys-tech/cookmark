@echo off
rem Double-click this file to start Cookmark on this laptop.
rem It always runs from the cookmark folder, wherever you open it from.
cd /d "%~dp0"
echo Starting Cookmark... when you see "Local: http://localhost:5173", open that address in your browser.
echo To stop it, press Ctrl+C in this window, then close it.
echo.
call npm.cmd run dev
pause
