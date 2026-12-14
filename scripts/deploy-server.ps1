<#
.SYNOPSIS
  部署 GrowBuddy 云端中继服务端到远程 Linux VPS。

.DESCRIPTION
  两种模式：
    upload  本地打包 server/ 与仓库共享的 src/shared/ 上传，远程 Docker Compose 构建启动（服务器无需拉仓库）
    git     远程服务器上 git pull 后 Docker Compose 构建启动（服务器需能访问仓库）

  构建上下文为仓库根目录（docker-compose.yml 中 context: ..），upload 模式必须把 server/ 与
  src/shared/ 一同上传并解压到同一目录下，保持两者平级。
  -RemoteDir 指远程仓库根目录（含 server/ 与 src/shared/），Compose 在 $RemoteDir/server 下执行。
  前置：服务器已装 Docker + Compose；server/.env 已在服务器配置好（不会被本脚本覆盖）。

.EXAMPLE
  pwsh scripts/deploy-server.ps1 -RemoteHost 1.2.3.4 -User root -RemoteDir /opt/growbuddy -Mode upload
  pwsh scripts/deploy-server.ps1 -RemoteHost sync.example.com -User deploy -RemoteDir /opt/growbuddy -Mode git -IdentityFile $env:USERPROFILE\.ssh\id_ed255128
#>

param(
  [Parameter(Mandatory = $true)][string]$RemoteHost,
  [Parameter(Mandatory = $true)][string]$User,
  [string]$RemoteDir = "/opt/growbuddy",
  [ValidateSet("upload", "git")][string]$Mode = "upload",
  [string]$IdentityFile = "",
  [string]$Service = "api"
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$serverDir = Join-Path $repoRoot "server"
$sharedDir = Join-Path $repoRoot "src\shared"
if (-not (Test-Path $serverDir)) { throw "找不到 server 目录：$serverDir" }
if (-not (Test-Path $sharedDir)) { throw "找不到 src/shared 目录：$sharedDir" }
$remoteServerDir = "$RemoteDir/server"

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
  Invoke-Remote "cd $RemoteDir && git pull && cd server && docker compose up -d --build"
}
else {
  # 1. 打包源码：server/ 与仓库共享的 src/shared/（构建上下文为仓库根，两者都需要）
  #    排除依赖、本地数据、构建产物、日志
  $archive = Join-Path $env:TEMP "growbuddy-server.tar.gz"
  if (Test-Path $archive) { Remove-Item $archive -Force }
  Write-Host "`n==> 打包 server/ 与 src/shared/（构建上下文：仓库根）"
  # 必须排除 server/.env（生产密钥与 DOMAIN）和 docker-compose.override.yml（会额外暴露 8787 端口），
  # 否则上传解压会覆盖服务器上已在用的生产配置。
  tar --exclude=node_modules --exclude=data --exclude=dist --exclude=*.log `
    --exclude=server/.env --exclude=server/docker-compose.override.yml `
    -czf $archive -C $repoRoot server src/shared
  if ($LASTEXITCODE -ne 0) { throw "打包失败" }

  # 2. 上传并解压到仓库根（保持 server/ 与 src/shared/ 平级；保留远程已有 .env 与 data/）
  Invoke-Remote "mkdir -p $RemoteDir"
  Write-Host "`n==> 上传 $archive"
  & scp @scpArgs $archive "${target}:$RemoteDir/growbuddy-server.tar.gz"
  if ($LASTEXITCODE -ne 0) { throw "scp 上传失败" }

  Invoke-Remote "cd $RemoteDir && tar -xzf growbuddy-server.tar.gz && rm -f growbuddy-server.tar.gz && cd server && docker compose up -d --build"
}

# 3. 状态与健康检查
Invoke-Remote "cd $remoteServerDir && docker compose ps"
Write-Host "`n==> 部署完成。健康检查： curl https://<DOMAIN>/health"
