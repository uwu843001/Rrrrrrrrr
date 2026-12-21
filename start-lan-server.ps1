# 零安裝本機／區網靜態伺服器（供同 Wi-Fi 手機掃描 QR Code 遊玩）
param([int]$Port = 8080)

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$ip = (Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.InterfaceAlias -notlike '*Loopback*' -and $_.IPAddress -notlike '169.254.*' } |
  Select-Object -First 1 -ExpandProperty IPAddress)
if (-not $ip) { $ip = '127.0.0.1' }

$prefix = "http://+:$Port/"
$listener = New-Object System.Net.HttpListener
try {
  $listener.Prefixes.Add($prefix)
  $listener.Start()
} catch {
  $prefix = "http://localhost:$Port/"
  $listener = New-Object System.Net.HttpListener
  $listener.Prefixes.Add($prefix)
  $listener.Start()
  Write-Host "提示：無系統管理員權限，已改為僅限本機 localhost 模式。" -ForegroundColor Yellow
}

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'
  '.mp3'  = 'audio/mpeg'
  '.m4a'  = 'audio/mp4'
  '.mp4'  = 'video/mp4'
  '.wav'  = 'audio/wav'
  '.svg'  = 'image/svg+xml'
  '.json' = 'application/json; charset=utf-8'
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  開館長山羌 遊戲伺服器已啟動！" -ForegroundColor Green
Write-Host "  本機網址: http://localhost:$Port/"
Write-Host "  區網網址: http://${ip}:$Port/" -ForegroundColor Yellow
Write-Host "  同 Wi-Fi 手機請打開區網網址，按「分享・QR」掃碼即可玩！"
Write-Host "  按 Ctrl+C 停止伺服器"
Write-Host "========================================" -ForegroundColor Cyan

Start-Process "http://${ip}:$Port/" -ErrorAction SilentlyContinue

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $reqPath = $ctx.Request.Url.AbsolutePath.TrimStart('/')
    if ([string]::IsNullOrWhiteSpace($reqPath)) { $reqPath = 'index.html' }
    $filePath = Join-Path $root ($reqPath -replace '/', '\')

    if ((Test-Path $filePath -PathType Leaf) -and $filePath.StartsWith($root)) {
      $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
      $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
      $bytes = [System.IO.File]::ReadAllBytes($filePath)
      $ctx.Response.ContentLength64 = $bytes.Length
      try {
        $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      } catch {}
    } else {
      $ctx.Response.StatusCode = 404
      $msg = [System.Text.Encoding]::UTF8.GetBytes('404 Not Found')
      $ctx.Response.OutputStream.Write($msg, 0, $msg.Length)
    }
    try { $ctx.Response.Close() } catch {}
  }
} finally {
  $listener.Stop()
}
