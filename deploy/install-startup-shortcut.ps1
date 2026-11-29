# 在"启动"文件夹里放一个快捷方式：登录 Windows 后自动常驻运行（不需要管理员）
param(
  [string]$Root = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'

$supervisor = Join-Path $PSScriptRoot 'start-forever.ps1'
if (-not (Test-Path $supervisor)) { throw "找不到 $supervisor" }

$startup = [Environment]::GetFolderPath('Startup')
$lnk = Join-Path $startup 'PvZDuel.lnk'

$shell = New-Object -ComObject WScript.Shell
$sc = $shell.CreateShortcut($lnk)
$sc.TargetPath = 'powershell.exe'
$sc.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$supervisor`""
$sc.WorkingDirectory = $Root
$sc.WindowStyle = 7
$sc.Description = '植物大战僵尸 卡牌对决：常驻服务端 + 隧道'
$sc.Save()

Write-Host "已加入开机自启：$lnk"
Write-Host "现在就可以直接启动：powershell -ExecutionPolicy Bypass -File `"$supervisor`""
