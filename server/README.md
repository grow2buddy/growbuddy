# GrowBuddy 云端中继服务

服务器**只保存账号、家庭、设备令牌哈希与配对码**；快照、打卡、账目、作品图全部通过 WebSocket 实时转发给电脑，不落盘。

## 本地开发

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

健康检查：`curl http://127.0.0.1:8787/health`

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

- `server/data/growup-accounts.db` 是唯一的持久化文件（账号 / 设备 / 配对码），**没有媒体目录**。
- 每日备份：

```bash
sqlite3 data/growup-accounts.db ".backup 'backup/growup-accounts-$(date +%F).db'"
chmod 600 backup/*.db
```

- 部署后确认：

```bash
find data -maxdepth 2 -type f
# 只应看到 growup-accounts.db / -wal / -shm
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
