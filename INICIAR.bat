@echo off
chcp 65001 >nul
cd /d "%~dp0"
set NODE=..\node\node.exe
if not exist "%NODE%" set NODE=node
"%NODE%" servidor.js
pause
