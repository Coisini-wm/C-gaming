# 取消"启动"文件夹里的自启快捷方式
param()

$ErrorActionPreference = 'Continue'
$startup = [Environment]::GetFolderPath('Startup')
$lnk = Join-Path $startup 'PvZDuel.lnk'
if (Test-Path $lnk) {
  Remove-Item $lnk -Force
  Write-Host "已移除自启：$lnk"
} else {
  Write-Host "没有找到自启快捷方式"
}

Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object { $_.CommandLine -like '*server/index.js*' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force; Write-Host "已结束 node 进程 $($_.ProcessId)" }
