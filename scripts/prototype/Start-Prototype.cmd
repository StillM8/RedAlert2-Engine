@echo off
setlocal
where bun >nul 2>&1
if not errorlevel 1 goto bun
where node >nul 2>&1
if not errorlevel 1 goto node
echo Bun or Node.js 18+ was not found. Install one yourself, then run this file again.
echo No software was downloaded. See README-PROTOTYPE.txt.
pause
exit /b 1
:bun
bun "%~dp0serve.mjs" %*
goto done
:node
node "%~dp0serve.mjs" %*
:done
set "status=%errorlevel%"
if not "%status%"=="0" pause
exit /b %status%
