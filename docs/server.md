# 云端同步服务器

手机 / 平板在外网时，通过这台服务器把请求转发给家里的电脑。服务器是**纯中继**：只保存账号、家庭、设备令牌哈希和配对码，不保存打卡、账目、作品图片等任何业务数据。

## 架构

```
手机 ──HTTPS──▶ 云端服务器 ──WebSocket──▶ 电脑（唯一数据源）
                     ▲
                     └── 只保存账号 / 家庭 / 设备 / 配对码
```

- 电脑启动后主动向服务器建立出站 WebSocket，不需要公网 IP 或端口映射。
- 手机的 REST 请求按请求 id 多路复用，经 WebSocket 转发给电脑，再把结果原样返回。
- 作品图片以二进制分片在内存中转发，服务端不落盘。
- 同一家庭只保留一台在线的主电脑；新连接会顶掉旧连接。

## 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `SESSION_SECRET` | 是 | 会话密钥，至少 16 个字符 |
| `PORT` | 否 | 监听端口，默认 `8787` |
| `HOST` | 否 | 监听地址，默认 `0.0.0.0` |
| `DATA_DIR` | 否 | 账号库目录，默认 `./data` |
| `ALLOW_REGISTRATION` | 否 | 是否开放注册，默认 `false` |
| `REGISTRATION_INVITE_CODE` | 否 | 开放注册时要求的邀请码 |
| `ALLOWED_ORIGINS` | 否 | 允许的跨域来源，逗号分隔；默认允许全部 |

## Docker 部署

1. 准备域名（例如 `sync.example.com`）并把 A 记录指向 VPS。
2. 安装 Docker 与 Docker Compose。
3. 上传 `server/` 目录，复制环境变量：

   ```bash
   cp .env.example .env
   # 修改 DOMAIN、SESSION_SECRET、注册策略
   ```

4. 启动：

   ```bash
   docker compose up -d --build
   ```

5. 验证：`curl https://sync.example.com/health` 返回 `{"ok":true,...}`。
6. 安全组只放行 80 / 443；账号库位于容器挂载的 `data/` 目录。
7. 建议每天备份 `data/growup-accounts.db`（权限 600）。

`deploy/Caddyfile` 已配置自动 HTTPS 与 `zstd gzip` 压缩。也可把 `app` 容器放在已有的 Nginx / Caddy 后面。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/health` | 健康检查 |
| POST | `/v1/auth/register` | 注册家庭并创建桌面设备 |
| POST | `/v1/auth/login` | 桌面登录；主电脑冲突时需 `takeover` |
| POST | `/v1/pair` | 手机使用 6 位配对码换取设备令牌 |
| POST | `/v1/family/pairing-code` | 桌面生成配对码 |
| GET | `/v1/family/devices` | 设备列表（含令牌哈希，供局域网鉴权） |
| DELETE | `/v1/family/devices/:id` | 撤销设备 |
| GET | `/v1/desktop/status` | 电脑是否在线 |
| GET | `/v1/sync/manifest` | 同步清单 |
| GET | `/v1/sync/part/:name` | 分区数据，支持 `If-None-Match` |
| POST | `/v1/sync/ops` | 提交打卡 / 账目操作 |
| POST | `/v1/media` | 上传作品图片 |
| GET | `/v1/media/:name` | 下载作品图片 |
| GET | `/v1/desktop/ws` | 电脑端 WebSocket |

## 安全设计

- 密码使用 scrypt 加盐哈希；设备令牌为 32 字节随机值，数据库只存 SHA-256 哈希。
- 所有家庭数据查询都带 `family_id` 约束，跨租户读写会被拒绝。
- 配对码 6 位、5 分钟有效、单次使用、最多 5 次失败；接口按 IP 限流。
- WebSocket 只接受 `Authorization: Bearer`，并校验设备类型必须是桌面端。
- 单帧大小、操作条数、媒体大小均有限制；上传文件在电脑端还会校验文件头。
- 不保存业务数据和媒体文件，服务器被拖库也不会泄露孩子的记录。

## 本地开发与测试

```bash
cd server
npm install
npm test                 # 认证、配对、租户隔离、中继、离线 / 超时
npm run dev              # tsx watch
npm run build            # 输出 dist/
npm run loadtest         # autocannon 压测 /health
```

压测与联调时注意：默认不开放注册，本地需要设置 `ALLOW_REGISTRATION=1`。

## 已知限制

- 在线状态保存在单实例内存中；多实例部署需要 Redis 路由，协议不变。
- 电脑必须在线才能同步；电脑离线时手机数据只留在手机本地。
