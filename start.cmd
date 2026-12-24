@echo off
rem Starts the game from wherever this folder is.
cd /d "%~dp0"
if exist ".tools\node\node.exe" set "PATH=%~dp0.tools\node;%PATH%"
where node >nul 2>nul || (echo Node.js 26 is needed. Get it from https://nodejs.org & pause & exit /b 1)
if not exist "node_modules\vite\bin\vite.js" call npm ci
set "ARGS=%*"
if "%~1"=="" set "ARGS=--open"
node node_modules\vite\bin\vite.js apps\web --port 5173 --strictPort %ARGS%
