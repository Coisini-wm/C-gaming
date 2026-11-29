@echo off
cd /d "%~dp0.."
title 植物大战僵尸 卡牌对决 - 服务器管理

:menu
cls
echo ===============================================
echo   植物大战僵尸 · 卡牌对决
echo ===============================================
echo.
echo   [1] 立即启动（后台常驻，关掉本窗口也会继续）
echo   [2] 安装开机自启（登录 Windows 后自动运行）
echo   [3] 安装 Tailscale（需要管理员权限，会弹 UAC）
echo   [4] 开启固定公网地址（Tailscale Funnel，需已安装并登录）
echo   [5] 停止运行
echo   [6] 卸载开机自启
echo   [0] 退出
echo.
set /p choice=请选择: 

if "%choice%"=="1" goto start
if "%choice%"=="2" goto startup
if "%choice%"=="3" goto tsm
if "%choice%"=="4" goto funnel
if "%choice%"=="5" goto stop
if "%choice%"=="6" goto unstartup
if "%choice%"=="0" exit
goto menu

:start
echo.
echo 正在后台启动...
start "" /min powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0start-forever.ps1"
timeout /t 3 >nul
echo 已启动。日志在 logs\ 目录，公网地址写在 logs\public-url.txt
timeout /t 2 >nul
goto menu

:startup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-startup-shortcut.ps1"
pause
goto menu

:funnel
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-funnel.ps1"
pause
goto menu

:stop
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall-startup-shortcut.ps1"
pause
goto menu

:unstartup
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall-startup-shortcut.ps1"
pause
goto menu

:tsm
echo.
echo 即将启动 Tailscale 安装程序，请在 UAC 弹窗上点"是"。
pause
start "" "%~dp0..\bin\tailscale-setup.msi"
echo 安装完成后回到本菜单，选 [4] 开启固定公网地址。
pause
goto menu
