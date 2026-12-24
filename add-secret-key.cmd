@echo off
rem Saves the Supabase secret key in Cloudflare. The key is typed here and never stored on this computer.
title Add the Supabase secret key
set "PATH=%~dp0.tools\node;%PATH%"
set "WRANGLER_HIDE_BANNER=true"
cd /d "%~dp0apps\server"
:ask
echo.
echo In Supabase, use the COPY button beside the secret key.
echo Selecting the text by hand copies only the hidden, shortened version.
echo Paste it below with a right-click or Ctrl+V, then press Enter. It shows as stars.
echo.
call npx wrangler secret put SUPABASE_SECRET_KEY
echo.
echo Checking the key. This takes about 20 seconds...
ping -n 21 127.0.0.1 >nul
curl -s -m 15 https://runes-mahjong-king.aitest0728.workers.dev/health | findstr /c:"\"saving\":\"ok\"" >nul
if not errorlevel 1 goto good
echo.
echo The database did not accept that key. Close this window to stop, or
pause
goto ask
:good
echo.
echo The key works. Match results will be saved.
pause
