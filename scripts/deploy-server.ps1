<#
.SYNOPSIS
  部署 GrowBuddy 云端中继服务端到远程 Linux VPS。

.DESCRIPTION
  两种模式：
    upload  本地打包 server/ 源码上传，远程 Docker Compose 构建启动（服务器无需拉仓库）
    git     远程服务器上 git pull 后 Docker Compose 构建启动（服务器需能访问仓库）

  前置：服务器已装 Docker + Compose；server/.env 已在服务器配置好（不会被本脚本覆盖）。

.EXAMPLE
  pwsh scripts/deploy-server.ps1 -RemoteHost 1.2.3.4 -User root -RemoteDir /opt/growbuddy/server -Mode upload
  pwsh scripts/deploy-server.ps1 -RemoteHost sync.example.com -User deploy -RemoteDir /opt/growbuddy/server -Mode git -IdentityFile $env:USERPROFILE\.ssh\id_ed255128
#>

param(
  [Parameter(Mandatory = $true)][string]$RemoteHost,
  [Parameter(Mandatory = $true)][string]$User,
  [string]$RemoteDir = "/opt/growbuddy/server",
  [ValidateSet("upload", "git")][string]$Mode = "upload",
  [string]$IdentityFile = "",
  [string]$Service = "api"
)

$ErrorActionPreference = "Stop"
$serverDir = Join-Path $PSScriptRoot "..\server"
if (-not (Test-Path $serverDir)) { throw "找不到 server 目录：$serverDir" }

$sshArgs = @()
$scpArgs = @()
if ($IdentityFile) {
  $sshArgs += "-i", $IdentityFile
  $scpArgs += "-i", $IdentityFile
}
$target = "$User@$RemoteHost"

function Invoke-Remote([string]$command) {
  Write-Host "`n[ssh] $target -> $command"
  & ssh @sshArgs $target $command
  if ($LASTEXITCODE -ne 0) { throw "远程命令失败（exit $LASTEXITCODE）" }
}

# 0. 本地先跑测试与编译，避免把坏包发上去
Write-Host "==> 本地编译与测试"
Push-Location $serverDir
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "本地编译失败" }
  npm test
  if ($LASTEXITCODE -ne 0) { throw "本地测试未通过" }
}
finally { Pop-Location }

if ($Mode -eq "git") {
  Invoke-Remote "cd $RemoteDir && git pull && docker compose up -d --build"
}
else {
  # 1. 打包源码（排除依赖、本地数据、构建产物、日志）
  $archive = Join-Path $env:TEMP "growbuddy-server.tar.gz"
  if (Test-Path $archive) { Remove-Item $archive -Force }
  Write-Host "`n==> 打包 server/ 源码"
  tar --exclude=node_modules --exclude=data --exclude=dist --exclude=*.log -czf $archive -C $serverDir .
  if ($LASTEXITCODE -ne 0) { throw "打包失败" }

  # 2. 上传并解压（保留远程已有 .env 与 data/）
  Invoke-Remote "mkdir -p $RemoteDir"
  Write-Host "`n==> 上传 $archive"
  & scp @scpArgs $archive "${target}:$RemoteDir/growbuddy-server.tar.gz"
  if ($LASTEXITCODE -ne 0) { throw "scp 上传失败" }

  Invoke-Remote "cd $RemoteDir && tar -xzf growbuddy-server.tar.gz && rm -f growbuddy-server.tar.gz && docker compose up -d --build"
}

# 3. 状态与健康检查
Invoke-Remote "cd $RemoteDir && docker compose ps"
Write-Host "`n==> 部署完成。健康检查： curl https://<DOMAIN>/health"
