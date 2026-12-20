# 服务端部署指南（GrowBuddy 云端中继 + 管理后台）

本文档说明如何把 `server/` 部署到生产 Linux VPS。服务端为 Fastify + WebSocket 中继（只保存账号 / 家庭 / 设备令牌哈希 / 配对码 / 管理员，另落背诵录音、小芽对话文本与诊断日志等少量功能数据），Docker Compose 编排，Caddy 自动 HTTPS，管理后台同源挂在 `/admin/`。

## 1. 前置条件

- 一台 Linux VPS，已安装 Docker Engine 与 Docker Compose 插件。
- 一个域名，A 记录指向 VPS 公网 IP；安全组 / 防火墙只放行 `80`、`443`，`8787` 不对公网开放。
- 本地或服务器可访问 npm 镜像与 Docker 镜像源（服务器侧配置好加速器）。
- 准备好以下生产参数（填入 `server/.env`）：

| 参数 | 说明 |
| --- | --- |
| `SESSION_SECRET` | 32 字节随机串，`openssl rand -hex 32` 生成；**务必换新**，不要用模板示例值 |
| `DOMAIN` | 对外域名，不带 `https://`，如 `sync.example.com` |
| `ALLOW_REGISTRATION` | 生产建议 `false`，仅靠邀请码注册 |
| `REGISTRATION_INVITE_CODE` | 强随机邀请码（仅作配置保留；注册开关关闭时一律 403） |
| `ALLOWED_ORIGINS` | 跨域来源，留空即可（后台与客户端同源） |
| `ALERT_WEBHOOK_URL` | 可选；告警额外 POST 到这里，留空只写结构化日志 |
| `ALERT_5XX_RATE` / `ALERT_DISK_PERCENT` | 可选；5xx 率（默认 0.05）与磁盘阈值（默认 85） |
| `ALERT_WINDOW_SECONDS` / `ALERT_SUSTAIN_SECONDS` | 可选；指标窗口与持续时长，默认均 600 秒 |
| `ALERT_MIN_REQUESTS` | 可选；10 分钟窗口请求样本下限，默认 50 |
| `ALERT_ONLINE_ZERO` | 可选；在线设备为 0 是否告警，默认 `true`，需连续 10 分钟成立 |
| `USAGE_PRICE_SOE` / `USAGE_PRICE_ASR` / `USAGE_PRICE_ASR_STREAM` / `USAGE_PRICE_TTS` | 可选；云资源单价（元 / 次、秒、会话、字符），只作首次种子，不填时首次启动写出厂价 `0.01 / 0.001 / 0.02 / 0.0001`；后台清空后保持未配置，不回落默认价 |
| `USAGE_QUOTA_*` | 可选；每月免费额度（单位同上），只作首次种子，不填时首次启动写 0；后台清空后保持未配置 |

模板见 `.env.production.example`。

## 2. 部署方式

### 方式 A：服务器拉取仓库构建（推荐）

适合服务器能访问 Gitee 仓库的场景。

```bash
# 1. 首次：克隆仓库（私有仓库需配置访问凭据 / 部署密钥）
git clone <仓库地址> growbuddy && cd growbuddy/server

# 2. 配置生产环境
cp .env.production.example .env
# 编辑 .env，填写 SESSION_SECRET / DOMAIN / 邀请码等

# 3. 构建并启动
docker compose up -d --build

# 4. 查看日志确认启动
docker compose logs -f api
```

后续更新：

```bash
git pull
cd server
docker compose up -d --build
```

### 方式 B：本地上传源码，服务器构建

适合服务器无法拉取仓库的场景。在本地 Windows 执行打包脚本（见第 5 节），把 `server/` 与仓库共享的 `src/shared/` 一同上传到服务器后远程构建（构建上下文为仓库根目录，需要这两部分）：

```bash
cd /opt/growbuddy/server
docker compose up -d --build
```

## 3. 初始化管理员（部署后必做）

服务端**不会自动创建管理员**。官方镜像只包含 `dist/`、`admin-ui/` 和生产依赖，**不含 `scripts/` 与 `tsx`**，因此不能在 `api` 容器里直接跑引导脚本。请在服务器上准备一份源码（或在本地生成后同步数据库），用宿主机的 Node ≥ 22 执行：

```bash
# 在服务器的 server/ 目录（与容器共用 data/）
cd /opt/growbuddy/server
npm ci
DATA_DIR=/opt/growbuddy/server/data npm run admin:create -- --email admin@example.com
# 按提示输入至少 12 位密码并二次确认
```

> `DATA_DIR` 必须与 Compose 里挂载给容器的目录一致，脚本会写入同一份 `growup-accounts.db`。若不方便装 Node，也可以在本地 `npm ci` 后用同样命令生成账号，再把 `data/growup-accounts.db` 同步到服务器（先停容器，避免写冲突）。

后台地址：`https://<DOMAIN>/admin/`。

## 4. 后台访问控制（信任浏览器）

管理后台由应用自身执行管理员鉴权，不再依赖 Nginx 来源 IP 白名单：

- 登录接口保留每分钟 5 次限流；密码校验成功后签发 30 分钟短期 JWT，并下发 180 天信任 Cookie。
- Cookie 使用 `HttpOnly`、`Secure`、`SameSite=Strict`，仅发送到 `/admin` 路径，前端脚本无法读取长期令牌。
- 浏览器重开或 30 分钟短期令牌过期后，信任 Cookie 仍可访问后台；退出登录会清除 Cookie。
- 登出或改密会递增 `admins.token_version`，该管理员此前签发的短期 JWT 与信任 Cookie 立即失效。
- 每次请求仍会检查管理员是否存在且未停用；停用账号后，其短期令牌和信任 Cookie 都会失效，登录也按「邮箱或密码不正确」返回 401。

管理页面可以公开访问，但所有 `/admin/api/*` 数据接口都必须通过管理员鉴权。

## 5. 本地打包上传（方式 B 配套）

在仓库根目录执行 PowerShell 打包，排除依赖、本地数据与构建产物：

```powershell
# 打包 server/ 与仓库共享的 src/shared/（构建上下文为仓库根，两者都需要）
$root = "E:\products\宝贝快长大"
$dst = "$env:TEMP\growbuddy-server.tar.gz"
tar --exclude=node_modules --exclude=data --exclude=dist --exclude=*.log -czf $dst -C $root server src/shared
# 上传到服务器（解压到 /opt/growbuddy，保持 server/ 与 src/shared/ 平级）
scp $dst user@<host>:/opt/growbuddy/
# 远程解压并构建
ssh user@<host> "cd /opt/growbuddy && tar -xzf growbuddy-server.tar.gz && cd server && docker compose up -d --build"
```

## 6. 上线验证

```bash
# 健康检查应返回 {"ok":true,...}
curl https://<DOMAIN>/health

# 后台入口可打开（未登录访问 /admin/api/overview 应返回 401）
curl -i https://<DOMAIN>/admin/
curl -i https://<DOMAIN>/admin/api/overview

# 登录后检查观测、备份与设备搜索只读接口（TOKEN 换成 /admin/api/login 返回的 JWT）
curl -s https://<DOMAIN>/admin/api/observability -H "Authorization: Bearer $TOKEN"
curl -s https://<DOMAIN>/admin/api/backups -H "Authorization: Bearer $TOKEN"
curl -s "https://<DOMAIN>/admin/api/devices?page=1&pageSize=20&q=" -H "Authorization: Bearer $TOKEN"

# 云资源用量：未登录应 401，登录后返回四个语音入口的 calls / seconds / characters 与估算费用
curl -i https://<DOMAIN>/admin/api/usage
curl -s "https://<DOMAIN>/admin/api/usage?from=2026-12-01&to=2026-12-20" -H "Authorization: Bearer $TOKEN"
curl -s https://<DOMAIN>/admin/api/usage/settings -H "Authorization: Bearer $TOKEN"
```

客户端验证：电脑端「家长中心 → 设置 → 手机与平板」填写 `https://<DOMAIN>`，注册/登录后状态显示「云端已连接」；手机用配对码接入。

## 7. 备份与回滚

- **持久化内容不是单一文件，而是两类，必须一起备份**：
  - `data/growup-accounts.db`：账号 / 设备 / 配对码 / 管理员 / 审计 / **云资源用量 `usage_events` 与 `usage_daily`**；
  - `data/recordings/`：孩子背诵录音存档（家长回听用，按家庭分目录）。

  两者都在 `DATA_DIR` 挂载卷里。推荐用仓库自带脚本（数据库用 `VACUUM INTO` 做一致性快照，录音原样复制，写 `manifest.json` + `latest.json`；`outDir/.backup.lock` 防止同秒并发）：

  ```bash
  cd server
  npm run backup                         # 默认输出 DATA_DIR/backups，保留最近 7 份
  npm run backup -- --out /backup --keep 14

  # 容器内执行（镜像已包含编译后的脚本）
  docker compose exec api node dist/server/scripts/backup.js
  ```

  管理后台「备份」页只读展示最近一次执行状态（成功 / 失败、失败时间与原因）、最近成功备份的时间、总大小与相对路径；**不提供下载或一键恢复**。失败同时写 `relay.alert`（rule=`backup_failed`）结构化日志，可用 `ALERT_WEBHOOK_URL` 转发。备份清单额外写入 `usageEvents` / `usageDaily`，可确认云资源用量表已随账号库进入快照。

- **恢复必须停服，仍走命令行**：

  ```bash
  docker compose stop api
  # 将备份目录里的 growup-accounts.db 与 recordings/ 一起复制回 DATA_DIR
  docker compose start api
  ```

  数据库与 `recordings/` 必须一起还原，否则会出现「有录音记录、文件已丢」。恢复前建议再复制一份当前 `data/` 作为回退点。
- **回滚**：镜像由 Compose 构建，回滚即 `git checkout <上一版本>` 后 `docker compose up -d --build`；账号库与录音目录保留不动。
- **日志**：`docker compose logs -f api`；在线状态与观测计数都在单实例内存中，重启后清零，设备重连即恢复。

## 8. 常见问题

| 现象 | 排查 |
| --- | --- |
| 健康检查不通 | 安全组是否放行 80/443；`docker compose ps` 看 api 是否 Running；查 `api` 日志 |
| 证书申请失败 | 域名 A 记录是否正确指向 VPS；80 端口可访问；Caddy 日志 |
| 后台 401 | 管理员未创建，或令牌过期；重新走 `/admin/` 登录 |
| 电脑显示未连接 | 电脑端是否开机联网；服务器时间是否正常；WebSocket 出站是否被拦 |
| 拉取基础镜像失败 | 服务器 Docker 加速器配置；能否访问 docker.io / 镜像源 |
