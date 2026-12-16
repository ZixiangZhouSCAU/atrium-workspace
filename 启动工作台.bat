@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
if exist "dist\index.html" goto launch
echo 正在构建 Atrium 桌面工作台...
node node_modules\vite\bin\vite.js build
if errorlevel 1 goto failed
:launch
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0"
exit /b
:failed
echo 构建失败，请检查 Node.js 及依赖。
pause
exit /b 1
