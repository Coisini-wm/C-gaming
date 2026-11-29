# 用 Tailscale Funnel 把本机端口映射成一个固定的 HTTPS 地址
# 前置：装好 Tailscale 并用 `tailscale up` 登录过；Funnel 需要在管理后台开启一次
# 用法：powershell -ExecutionPolicy Bypass -File deploy\setup-funnel.ps1
param(
  [int]$Port = 4173,
  [string]$Tailscale = 'C:\Program Files\Tailscale\tailscale.exe'
)

$ErrorActionPreference = 'Continue'

if (-not (Test-Path $Tailscale)) {
  Write-Host "没找到 $Tailscale，请先安装 Tailscale 桌面版。" -ForegroundColor Red
  exit 1
}

$status = & $Tailscale status --json 2>$null | ConvertFrom-Json
if (-not $status -or $status.BackendState -ne 'Running') {
  Write-Host "Tailscale 还没登录。执行下面这条，然后在浏览器里授权：" -ForegroundColor Yellow
  Write-Host "  & `"$Tailscale`" up"
  exit 2
}

$dns = ($status.Self.DNSName -replace '\.$', '')
Write-Host "设备：$dns"

# 开 Funnel（--bg 会写成持久配置，重启后仍在）
& $Tailscale funnel --bg $Port
if ($LASTEXITCODE -ne 0) {
  Write-Host "如果提示 Funnel 未开启，请到 https://login.tailscale.com/f/funnel 打开一次，再重跑本脚本。" -ForegroundColor Yellow
  exit 3
}

Start-Sleep -Seconds 2
& $Tailscale funnel status

$url = "https://$dns/"
Set-Content -Path (Join-Path (Split-Path -Parent $PSScriptRoot) 'logs\public-url.txt') -Value $url -ErrorAction SilentlyContinue
Write-Host ""
Write-Host "公网地址：$url" -ForegroundColor Green
Write-Host "（Tailscale 会自动签发 HTTPS 证书，首次访问可能要等几秒）"
