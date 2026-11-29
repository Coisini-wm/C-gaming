@echo off
rem 后台（隐藏窗口）启动常驻守护：node 服务端 + 隧道，退出自动拉起
cd /d "%~dp0"
start "" /min powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0start-forever.ps1"
