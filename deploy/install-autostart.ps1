# 注册开机（登录）自启：把 start-forever.ps1 挂成计划任务，隐藏窗口常驻
# 用法：powershell -ExecutionPolicy Bypass -File deploy\install-autostart.ps1
param(
  [string]$TaskName = 'PvZDuel',
  [string]$Root = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'

$script = Join-Path $PSScriptRoot 'start-forever.ps1'
if (-not (Test-Path $script)) { throw "找不到 $script" }

$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`"" `
  -WorkingDirectory $Root

$trigger = New-ScheduledTaskTrigger -AtLogOn

$settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -ExecutionTimeLimit ([TimeSpan]::Zero) `
  -RestartCount 3 `
  -RestartInterval (New-TimeSpan -Minutes 1)

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
  -Description '植物大战僵尸 卡牌对决：常驻运行 node 服务端 + 隧道' -Force | Out-Null

Write-Host "已注册计划任务：$TaskName"
Write-Host "立即启动：Start-ScheduledTask -TaskName $TaskName"
Write-Host "查看状态：Get-ScheduledTask -TaskName $TaskName | Get-ScheduledTaskInfo"
Write-Host "取消自启：powershell -ExecutionPolicy Bypass -File deploy\uninstall-autostart.ps1"
