# GrowBuddy 云端中继服务

服务器**只保存账号、家庭、设备令牌哈希、配对码、管理员与运行配置**；快照、打卡、账目、作品图全部通过 WebSocket 实时转发给电脑，不落盘。持久化内容有三类，**不是一个文件**：账号库 `DATA_DIR/growup-accounts.db`、孩子背诵录音 `DATA_DIR/recordings/`（家长回听用，可在后台关闭），以及落在账号库里的两类功能数据——小芽对话文本（`voice_turns`，不含音频，家长可关上报、后台可清空）与手机 / 平板临时诊断日志（`diagnostic_logs`，按保留期滚动删除）。

## 本地开发

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

健康检查：`curl http://127.0.0.1:8787/health`

> **不要在 `server/package.json` 里加 `"growbuddy": "file:.."` 这类自引用依赖。**
> npm 在 Windows 上会把它做成 `server/node_modules/growbuddy` → 仓库根的 junction，
> 于是任何递归扫描（`git status --ignored`、electron-builder 打包、杀毒/云同步、`Get-ChildItem -Recurse`）
> 都会沿着链接无限回环：本项目实测刷出 2582 条 `Filename too long` 警告，一次 grep 直接跑满 2 分钟。
> 更危险的是 `git clean -xdf` 会顺着 junction 删到仓库根。
> 共享代码请用相对路径导入，例如 `import { isMobileOpKind } from '../../../src/shared/sync/opKinds.js'`（编译后落在 `dist/src/shared/`）。

## 接口耗时指标

每个 HTTP 路由都会在进程内记录最近 2048 次耗时（按路由模板聚合，不记录真实 URL 参数），
管理员登录后可查询 P50 / P95 / P99、错误数与在线设备数：

```bash
TOKEN=$(curl -s http://127.0.0.1:8787/admin/api/login \
  -H 'content-type: application/json' \
  -d '{"email":"admin@example.com","password":"..."}' | jq -r .token)
curl -s "http://127.0.0.1:8787/admin/api/metrics?route=/v1/sync/manifest" \
  -H "Authorization: Bearer $TOKEN"
```

`APM_ENABLED` 默认 `false`。保持关闭时没有任何上报；打开后每 60 秒输出一条结构化指标日志，
只有同时配置 `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` 才会按 OTLP/HTTP JSON 推送技术指标。
指标只包含路由模板、方法、状态码与耗时，不包含家庭、设备或业务内容。

## 中继观测与最小告警

- `GET /admin/api/observability`（管理员）返回进程内计数：当前 / 峰值在线、连接数、消息数（含最近一分钟）、媒体字节、配对成功 / 失败、近 10 分钟 5xx 率与 P95、最近告警。全部重启清零，不做跨实例聚合。
- 结构化事件：`relay.ws.connection`（电脑 WS 建连 / 断开）与 `relay.admin.action`（管理后台写操作、登录 / 登出）。
- 最小告警默认开启：指标类使用 10 分钟窗口且需持续 10 分钟、请求样本 ≥50；在线设备为 0、磁盘超阈值同样需持续成立。备份失败作为事件立即告警。同一类告警有冷却与 active / resolved 去重。
- 可选 webhook：`ALERT_WEBHOOK_URL` 填地址后额外 POST 同一份 JSON，失败只记日志，不影响服务。相关环境变量见 `.env.example`。

## 部署

1. 域名 `sync.example.com` 的 A 记录指向 VPS。
2. VPS 安装 Docker 与 Docker Compose。
3. 复制 `server/` 到 VPS，创建 `.env`：

```env
PORT=8787
DATA_DIR=/app/data
SESSION_SECRET=<至少 32 字节随机串>
DOMAIN=sync.example.com
ALLOW_REGISTRATION=false
REGISTRATION_INVITE_CODE=<你的邀请码>
ALLOWED_ORIGINS=
```

4. 启动：

```bash
docker compose up -d --build
```

5. 访问 `https://sync.example.com/health` 应返回 `{"ok":true,...}`。
6. 电脑端家长中心 → 云端同步 → 填写服务器地址 → 注册家庭账号。
7. 电脑端生成配对码，手机输入服务器地址 + 配对码。

## 数据与备份

- `server/data/` 下有两类持久化内容（不是单一数据库文件），备份必须都包含：
  - `growup-accounts.db`：账号 / 家庭 / 设备 / 配对码 / 管理员 / 审计；
  - `recordings/`：孩子背诵录音存档（按 `familyId/录音编号.wav` 存放，家长回听用）。
- 除背诵录音、小芽对话文本与诊断日志外**没有通用媒体目录**：作品图等业务数据仍只存在家庭电脑本地，中继只转发不落盘。
- 一键备份（数据库 + recordings/，在线可执行）：

```bash
cd server
npm run backup                        # 输出到 DATA_DIR/backups
npm run backup -- --out /backup --keep 14
# 容器内（镜像已包含编译后的脚本）
docker compose exec api node dist/server/scripts/backup.js
```

- 脚本用 SQLite `VACUUM INTO` 生成一致性快照，复制 `recordings/`，并写 `manifest.json` 与 `latest.json`；成功 / 失败都会写 `latest-status.json`（失败含时间、原因、耗时）。管理后台「备份」页展示最近一次执行状态与相对路径，只读；失败同时触发 `backup_failed` 告警。
- 手动备份（不想用脚本时）：

```bash
mkdir -p backup
sqlite3 data/growup-accounts.db ".backup 'backup/growup-accounts-$(date +%F).db'"
tar -czf "backup/recordings-$(date +%F).tar.gz" -C data recordings
chmod 600 backup/*
```

- **恢复必须停服**，后台不提供下载或一键恢复：`docker compose stop api` → 把备份里的 `growup-accounts.db` 与 `recordings/` 一起还原到 `DATA_DIR` → `docker compose start api`。只还原数据库会出现「有录音记录、文件已丢」。
- 部署后确认：

```bash
find data -maxdepth 2 -type f
# 应看到 growup-accounts.db / -wal / -shm，以及 recordings/<familyId>/*.wav
```

## 安全要点

- Caddy 自动 HTTPS，容器只在内网监听 8787。
- 密码 `scrypt` + 随机盐；设备令牌只存 SHA-256 哈希。
- 配对码 6 位、5 分钟、单次、最多 5 次失败。
- WebSocket 只接受 `Authorization` 头；一个家庭只保留最新电脑连接。
- 媒体只转发、不解析；电脑端写入前校验文件头与大小。
- 安全组只放行 80 / 443；8787 不对公网暴露。
- 容器：非 root、只读根文件系统、`no-new-privileges`。

## 单实例说明

在线状态保存在进程内存，当前只支持一个 API 实例。需要多副本时，把「家庭 → 电脑连接所在节点」放入 Redis 并做请求路由；账号库可切换 PostgreSQL。
