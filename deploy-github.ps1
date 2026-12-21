# 一鍵推送到 GitHub 並開啟 GitHub Pages 部署
param(
  [Parameter(Mandatory = $false)]
  [string]$RepoUrl
)

$ErrorActionPreference = 'Stop'
Set-Location -Path (Split-Path -Parent $MyInvocation.MyCommand.Path)

if (-not $RepoUrl) {
  Write-Host "請先到 GitHub 建立一個公開（Public）空白倉庫（不要勾選 README）" -ForegroundColor Cyan
  Write-Host "網址：https://github.com/new" -ForegroundColor Yellow
  $RepoUrl = Read-Host "建立後請貼上倉庫網址（例如 https://github.com/你的帳號/muntjac-game.git）"
}

$RepoUrl = $RepoUrl.Trim()
if (-not $RepoUrl) {
  Write-Host "未輸入網址，已取消。" -ForegroundColor Red
  exit 1
}

if (git remote get-url origin 2>$null) {
  git remote set-url origin $RepoUrl
} else {
  git remote add origin $RepoUrl
}

git add -A
$status = git status --porcelain
if ($status) {
  git commit -m "Update 開館長山羌 game"
}

git push -u origin main

Write-Host ""
Write-Host "✅ 已成功推送到 GitHub！" -ForegroundColor Green
Write-Host "最後一步：打開該倉庫的 Settings -> Pages" -ForegroundColor Cyan
Write-Host "  Source 選 Deploy from a branch，Branch 選 main / (root) 後按 Save。"
Write-Host "約 1 分鐘後就會獲得你的公開遊玩網址：https://你的帳號.github.io/倉庫名稱/" -ForegroundColor Yellow
