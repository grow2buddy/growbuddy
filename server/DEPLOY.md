# 服务端部署指南（GrowBuddy 云端中继 + 管理后台）

本文档说明如何把 `server/` 部署到生产 Linux VPS。服务端为纯 Fastify + WebSocket 中继，Docker Compose 编排，Caddy 自动 HTTPS。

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
| `REGISTRATION_INVITE_CODE` | 强随机邀请码 |
| `ALLOWED_ORIGINS` | 跨域来源，留空即可（后台与客户端同源） |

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

服务端**不会自动创建管理员**。容器启动后，在服务器上执行引导脚本创建后台账号：

```bash
# 进入 api 容器执行（容器内已含 tsx 与源码）
docker compose exec api node --import tsx scripts/admin-create.ts --email admin@example.com
# 按提示输入至少 12 位密码并二次确认
```

> 若镜像为纯生产构建（不含 devDependencies / tsx），可在宿主机用一次性临时容器执行，或先在本地生成管理员哈希后写入数据库；详见方案文档「引导脚本」一节。

后台地址：`https://<DOMAIN>/admin/`。

## 4. 后台访问控制（公网必做）

管理后台与中继 API 同源挂载在公网域名下，**上线前必须给 `/admin` 与 `/admin/api` 加一层访问控制**，三档任选：

- **Basic Auth（最快）**：在 Caddyfile 对后台路径加 `basicauth`，用户名密码用 `caddy hash-password` 生成。
- **来源 IP 白名单**：Caddy / 安全组只放行办公网或家庭出口 IP。
- **SSH 隧道（最严）**：后台不暴露公网，运维时 `ssh -L 8787:127.0.0.1:8787 user@host` 转发访问。

> P1 后台为只读；写操作（吊销设备、踢线、改注册开关）在 P2 落地。即便只读，后台也不应裸奔在公网。

Caddy Basic Auth 示例（占位，密码哈希用 `caddy hash-password` 生成后填入）：

```caddyfile
{$DOMAIN} {
	encode zstd gzip

	basicauth /admin/* {
		admin <bcrypt-hash>
	}

	reverse_proxy api:8787 {
		flush_interval -1
	}
}
```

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
```

客户端验证：电脑端「家长中心 → 设置 → 手机与平板」填写 `https://<DOMAIN>`，注册/登录后状态显示「云端已连接」；手机用配对码接入。

## 7. 备份与回滚

- **数据**：唯一持久化文件是 `data/growup-accounts.db`（账号 / 设备 / 配对码 / 管理员 / 审计）。每日备份：

  ```bash
  sqlite3 data/growup-accounts.db ".backup 'backup/growup-accounts-$(date +%F).db'"
  chmod 600 backup/*.db
  ```

- **回滚**：镜像由 Compose 构建，回滚即 `git checkout <上一版本>` 后 `docker compose up -d --build`；账号库保留不动。
- **日志**：`docker compose logs -f api`；在线状态在单实例内存中，重启后在线标记清空，设备重连即恢复。

## 8. 常见问题

| 现象 | 排查 |
| --- | --- |
| 健康检查不通 | 安全组是否放行 80/443；`docker compose ps` 看 api 是否 Running；查 `api` 日志 |
| 证书申请失败 | 域名 A 记录是否正确指向 VPS；80 端口可访问；Caddy 日志 |
| 后台 401 | 管理员未创建，或令牌过期；重新走 `/admin/` 登录 |
| 电脑显示未连接 | 电脑端是否开机联网；服务器时间是否正常；WebSocket 出站是否被拦 |
| 拉取基础镜像失败 | 服务器 Docker 加速器配置；能否访问 docker.io / 镜像源 |
