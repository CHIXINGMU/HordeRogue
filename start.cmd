@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo HordeRogue - 启动本地服务并打开浏览器...
echo 关闭此窗口即停止服务。
node tools\serve.mjs 8123
pause
