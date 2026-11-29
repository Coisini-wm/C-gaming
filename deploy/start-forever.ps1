# 常驻运行：node 服务端 + 隧道进程互相看护，任一方退出就自动拉起
# 用法：powershell -ExecutionPolicy Bypass -File deploy\start-forever.ps1
param(
  [int]$Port = 4173,
  [string]$Root = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Continue'
$logDir = Join-Path $Root 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Write-Log($msg) {
  $line = "[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $msg
  Add-Content -Path (Join-Path $logDir 'supervisor.log') -Value $line
}

# 1. 找 Node：优先 PATH 里的 node，其次回落到 DSH 自带的运行时
$nodeExe = $null
$cmd = Get-Command node -ErrorAction SilentlyContinue
if ($cmd) {
  $nodeExe = $cmd.Source
} elseif (Test-Path 'D:\DSH\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe') {
  $nodeExe = 'D:\DSH\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe'
}
if (-not $nodeExe) {
  Write-Log '找不到 node.exe，请先安装 Node.js LTS'
  exit 1
}

# 2. 找 cloudflared（仓库里自带一份）
$tunnelExe = Join-Path $Root 'bin\cloudflared.exe'
if (-not (Test-Path $tunnelExe)) {
  Write-Log "找不到 $tunnelExe，将只运行服务端（局域网可访问）"
  $tunnelExe = $null
}

$env:PORT = "$Port"
Write-Log "启动：node=$nodeExe port=$Port root=$Root"

function Start-Server {
  Write-Log '启动 node server/index.js'
  Start-Process -FilePath $nodeExe -ArgumentList 'server/index.js' -WorkingDirectory $Root `
    -NoNewWindow -PassThru `
    -RedirectStandardOutput (Join-Path $logDir 'server.log') `
    -RedirectStandardError (Join-Path $logDir 'server.err.log')
}

function Start-Tunnel {
  if (-not $tunnelExe) { return $null }
  Write-Log '启动 cloudflared 隧道（临时地址，重启会变；要固定地址见 DEPLOY.md）'
  Start-Process -FilePath $tunnelExe `
    -ArgumentList 'tunnel', '--url', "http://127.0.0.1:$Port", '--no-autoupdate', '--metrics', '127.0.0.1:0' `
    -WorkingDirectory $Root -NoNewWindow -PassThru `
    -RedirectStandardOutput (Join-Path $logDir 'tunnel.log') `
    -RedirectStandardError (Join-Path $logDir 'tunnel.err.log')
}

# 3. 如果已经用 Tailscale Funnel 暴露（固定域名），就不再起临时隧道
$useCloudflared = $true
$ts = 'C:\Program Files\Tailscale\tailscale.exe'
if (Test-Path $ts) {
  try {
    $funnelStatus = & $ts funnel status 2>$null
    if ($funnelStatus -match 'https://') {
      $useCloudflared = $false
      Write-Log '检测到 Tailscale Funnel 已配置，跳过临时隧道'
    }
  } catch {}
}

$server = Start-Server
$tunnel = if ($useCloudflared) { Start-Tunnel } else { $null }

while ($true) {
  Start-Sleep -Seconds 10
  if ($server.HasExited) {
    Write-Log "服务端退出（code=$($server.ExitCode)），3 秒后重启"
    Start-Sleep -Seconds 3
    $server = Start-Server
  }
  if ($tunnel -and $tunnel.HasExited) {
    Write-Log "隧道退出（code=$($tunnel.ExitCode)），5 秒后重启"
    Start-Sleep -Seconds 5
    $tunnel = Start-Tunnel
  }
  # 隧道地址会变，落一份到 logs/public-url.txt 方便查看
  if ($tunnel) {
    $t = Join-Path $logDir 'tunnel.err.log'
    if (Test-Path $t) {
      $m = Select-String -Path $t -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -AllMatches |
        Select-Object -Last 1
      if ($m) {
        $url = $m.Matches[0].Value
        Set-Content -Path (Join-Path $logDir 'public-url.txt') -Value $url
      }
    }
  }
}
