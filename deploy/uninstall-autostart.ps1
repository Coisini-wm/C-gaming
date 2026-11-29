# 取消开机自启并结束常驻进程
param([string]$TaskName = 'PvZDuel')

$ErrorActionPreference = 'Continue'

if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "已移除计划任务：$TaskName"
} else {
  Write-Host "没有找到计划任务：$TaskName"
}

# 顺手收掉还在跑的 node / powershell 常驻进程（只处理本项目的）
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -like '*server/index.js*' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force; Write-Host "已结束 node 进程 $($_.ProcessId)" }
