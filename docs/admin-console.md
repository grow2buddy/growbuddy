# 服务端管理后台（Admin Console）方案

> 现状结论：当前 `server/` 是纯 Fastify + WebSocket 中继，只注册了 `health / auth / family / sync / media / desktop` 六组路由，没有挂载任何静态页面，也没有管理员角色；账号、设备、配对码目前只能直连 SQLite 命令行管理。本文给出一套**最小可用、复用现有安全模型**的管理后台设计。

> **实现状态（P1 已落地，P2 部分落地）**：管理员表与鉴权、登录/me/登出、概览、家庭分页搜索、家庭详情只读接口，以及 `server/admin-ui/` 静态单页均已实现并通过测试；引导脚本 `npm run admin:create` 可用。P2 已补上**设备在线状态、客户端版本 / 平台 / 来源 IP 展示**，以及**家庭名称、主账号邮箱、设备名称编辑**（写操作落审计）。吊销设备、踢线、注册开关配置、审计查询页仍属 P2 未实现。下文标注「P1 / P2 / P3」对应分期。

## 1. 设计原则

- **不改变中继定位**：后台只管理「账号 / 家庭 / 设备 / 配对码 / 注册开关」这些服务端已持久化的元数据，不读取、不展示打卡、账目、作品图等业务数据（那些仍在家庭电脑本地）。
- **复用现有安全设施**：密码继续用 scrypt 加盐哈希（复用 `auth/password.ts`）；令牌只存哈希；接口限流、Helmet、CORS 沿用现有中间件。
- **管理员与家庭用户隔离**：不往 `users` 表加 `role`，管理员走独立表与独立鉴权中间件，避免家庭账号越权。
- **只读优先，写操作克制**：第一版以查看为主；写操作只做「吊销设备 / 断开在线连接 / 切换注册开关」，不提供物理删除家庭与用户，误操作风险最低。
- **单实例假设不变**：在线状态仍在 `RelayHub` 内存中；后台读到的在线状态只对当前单实例有效，与现有已知限制一致。

## 2. 身份与鉴权模型

### 2.1 管理员账户

新增独立表 `admins`，与 `users`（家庭账号）完全分开：

```sql
CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  disabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);
```

- 密码哈希复用 `hashPassword / verifyPassword`（scrypt + 随机盐）。
- 初始管理员**不在代码里硬编码**，两种引导方式任选：
  1. **CLI 引导脚本**（推荐）：`npm run admin:create -- --email admin@example.com`，交互式输入密码，写入数据库；
  2. **环境变量首启引导**：启动时若 `ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD` 存在且 `admins` 表为空，则写入首个管理员，随后应从环境变量移除。

### 2.2 会话令牌（管理员 JWT）

现有设备令牌是 32 字节随机串、只存 SHA-256；管理员会话改为**短期 JWT（HS256）**，用现有 `SESSION_SECRET` 签名，不新增第三方依赖。

- 算法：HMAC-SHA256，手写紧凑 JWT（header.payload.signature），`node:crypto` 即可实现，约 30 行。
- 载荷：`{ sub: adminId, email, iat, exp }`，有效期 **30 分钟**；登出即作废（内存黑名单或短有效期即可，第一版不做 refresh）。
- 传输：`Authorization: Bearer <jwt>`，与设备请求头一致；前端同源挂载时优先内存存储，避免长期落 localStorage。

### 2.3 鉴权中间件

新增 `auth/admin.ts`：

- `authenticateAdmin(request, reply)`：解析 Bearer → 验签 → 校验 `exp` → 查 `admins` 是否存在且未 `disabled`；失败返回 `401 { ok:false, error:'未登录或会话已过期' }`。
- 挂到所有 `/admin/api/*` 路由（登录接口本身除外）。
- 与现有 `authenticate`（设备鉴权）互不影响。

## 3. 数据模型变更（幂等迁移）

在 `db/index.ts` 的 `SCHEMA` 中追加，`CREATE TABLE IF NOT EXISTS` 天然幂等，老库启动自动升级：

```sql
-- 管理员
CREATE TABLE IF NOT EXISTS admins ( ... 见 2.1 ... );

-- 审计日志：谁在什么时候对什么对象做了什么
CREATE TABLE IF NOT EXISTS admin_actions (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  action TEXT NOT NULL,          -- revoke_device / kick_family / toggle_registration ...
  target_type TEXT NOT NULL,     -- family / device / config
  target_id TEXT,
  detail TEXT,                   -- JSON 字符串，补充上下文
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_actions_time ON admin_actions(created_at);

-- 运行时可调配置（覆盖 .env 默认值；第一版只放注册开关与邀请码）
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

> 说明：`ALLOW_REGISTRATION / REGISTRATION_INVITE_CODE` 目前只读 `.env`。后台要在线改开关，需把配置读成「**库值优先，缺省回退环境变量**」：`Repository.getSetting(key, fallback)`。重启后库值仍生效，避免改完被环境变量覆盖。

### 3.1 Repository 需补充的方法

| 方法 | 用途 |
| --- | --- |
| `findAdminByEmail(email)` | 登录查管理员 |
| `getAdmin(id)` | 中间件校验管理员状态 |
| `createAdmin({ email, hash, salt })` | 引导脚本 / 新建管理员 |
| `touchAdminLogin(id, at)` | 更新最后登录时间 |
| `listFamilies({ page, pageSize, q })` | 家庭分页列表，联表带出主邮箱、设备数、在线标记 |
| `getFamilyDetail(familyId)` | 家庭详情：用户、设备、未过期配对码 |
| `countOverview()` | 概览计数：家庭数 / 用户数 / 设备数 / 在线数 / 有效配对码 |
| `listActivePairingCodes()` | 有效配对码列表 |
| `getSetting(key, fallback)` / `setSetting(key, value)` | 运行时配置读写 |
| `recordAdminAction(...)` | 写审计日志 |

## 4. 后端 API 契约

统一前缀 `/admin/api`；响应沿用现有风格 `{ ok: true, ... }` 或 `{ ok: false, error }`。除登录外全部走 `authenticateAdmin`。

### 4.1 认证

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/admin/api/login` | 邮箱 + 密码登录，返回 JWT 与管理员信息 |
| POST | `/admin/api/logout` | 登出（第一版仅前端清令牌，可加内存作废） |
| GET | `/admin/api/me` | 当前管理员信息 |

`POST /admin/api/login` 请求 / 响应：

```json
// 请求
{ "email": "admin@example.com", "password": "********" }

// 响应 200
{ "ok": true, "token": "<jwt>", "admin": { "id": "adm_...", "email": "admin@example.com" } }
// 失败 401
{ "ok": false, "error": "邮箱或密码不正确" }
```

限流：登录 **5 次 / 分钟 / IP**，比家庭接口更严；连续失败可临时锁定（第一版限流即可）。

### 4.2 概览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/overview` | 首页卡片数据 |

```json
{
  "ok": true,
  "stats": {
    "families": 12,
    "users": 12,
    "devices": 31,
    "onlineFamilies": 4,
    "activePairingCodes": 2,
    "registrationOpen": false
  }
}
```

### 4.3 家庭与设备

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/families?page=1&pageSize=20&q=` | 家庭分页列表，支持按名称 / 邮箱模糊搜索 |
| GET | `/admin/api/families/:id` | 家庭详情（用户、设备、配对码、在线状态、版本信息） |
| PATCH | `/admin/api/families/:id` | 修改家庭名称（1–40 字符，写审计） |
| PATCH | `/admin/api/users/:id` | 修改家庭主账号邮箱（格式校验 + 唯一性校验，写审计） |
| PATCH | `/admin/api/devices/:id` | 修改设备显示名称（1–40 字符，写审计） |
| POST | `/admin/api/devices/:id/revoke` | 吊销某台设备（P2 未实现） |
| POST | `/admin/api/families/:id/kick` | 断开该家庭当前在线的电脑中继连接（P2 未实现） |

家庭列表项：

```json
{
  "id": "fam_...",
  "name": "我的家",
  "ownerEmail": "parent@example.com",
  "deviceCount": 3,
  "online": true,
  "primaryDesktopId": "dev_...",
  "createdAt": "2026-11-01T10:00:00.000Z"
}
```

家庭详情中的设备项：

```json
{
  "id": "dev_...",
  "name": "家里的电脑",
  "kind": "desktop",
  "pairedAt": "2026-11-01T10:00:00.000Z",
  "lastSeenAt": "2026-12-02T09:30:00.000Z",
  "revoked": false,
  "online": true,
  "appVersion": "1.10.0",
  "platform": "windows",
  "lastIp": "203.0.113.9",
  "connectedAt": "2026-12-02T09:20:00.000Z",
  "lastPongAt": "2026-12-02T09:30:10.000Z",
  "tokenHashPrefix": "a1b2c3d4"
}
```

- **不回显完整令牌哈希**，只给前 8 位用于核对。
- **在线判定**：电脑以 `RelayHub` 的 WebSocket 连接为准；手机 / 平板没有长连接，最近一次同步在 **5 分钟**内即视为在线。
- **版本上报**：电脑建立 WebSocket 时在 query 上携带 `?version=<版本>&platform=<windows|macos|linux>`；手机 / 平板在请求头携带 `x-client-version`、`x-client-platform`（`android` / `ios` / `web`）。服务端把值写入 `devices.app_version / platform / last_ip`，设备不在线时后台展示最后一次上报值，并标为「未上报」直到客户端升级后首次连接。

PATCH 请求 / 响应：

```json
// PATCH /admin/api/families/:id
{ "name": "新家庭名" }
// 200
{ "ok": true, "name": "新家庭名" }
// 400 空名称 / 404 家庭不存在
{ "ok": false, "error": "家庭名称不能为空，最多 40 个字符" }
```

### 4.4 注册配置

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/config` | 读取注册开关、邀请码（邀请码掩码显示） |
| PATCH | `/admin/api/config` | 切换 `registrationOpen`、重置邀请码（写审计） |

```json
// PATCH 请求
{ "registrationOpen": true, "inviteCode": "NEW888" }
// 响应
{ "ok": true, "config": { "registrationOpen": true, "inviteCodeMasked": "NEW••••" } }
```

> 邀请码只在创建/重置时回显一次完整值；后续接口一律掩码。

### 4.4.1 语音评测配置

「语音评测」页给古诗脱稿背诵配腾讯云智聆 SOE，密钥只存服务端。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/speech` | 读取开关、密钥状态（只回显 SecretId 尾号）、AppID、苛刻指数、过关分、录音上限、录音存档开关、密钥来源 |
| PATCH | `/admin/api/speech` | 修改上述任意项；密钥留空表示不改，写审计 |

```json
// PATCH 请求（只传要改的字段；密钥留空即不修改，clearKeys: true 退回环境变量）
{ "passScore": 90 }
// 响应
{ "ok": true, "config": {
  "enabled": true,
  "configured": true,
  "source": "settings",
  "secretIdMasked": "AKID••••gsrd",
  "hasSecretKey": true,
  "appId": "1258563166",
  "scoreCoeff": 1.4,
  "passScore": 90,
  "maxSeconds": 55,
  "archive": true,
  "envFallback": { "configured": false, "enabled": false }
} }
```

- 密钥用 `SESSION_SECRET` 派生的 AES-256-GCM 加密入库（`enc:v1:` 前缀），页面永不回显明文；「清除后台密钥」删掉库里的值，退回环境变量。
- 改完立即生效，不用重启：客户端每次进古诗页拉 `/v1/speech/status` 取当前 `passScore` 与 `maxSeconds`。
- `passScore` 取值 0–100，默认 90（低于 90 的分数不算过关）；`scoreCoeff` 是苛刻指数，1.0 宽松 – 4.0 严格，默认 1.4。
- `archive` 控制孩子的背诵录音是否存档（默认 `true`）。开着，家长就能在「今日动态 → 背诵录音」里逐条回听；关掉后评分照常，只是不留录音。落盘与保留策略见 [云端同步服务器](server.md) 的「背诵录音存档」。
- 库里 `settings` 优先于环境变量，排查「后台改了没生效」先看这层覆盖关系。

### 4.5 审计（第二版）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/actions?page=1&pageSize=20` | 操作审计流水（谁、何时、做了什么、对象、IP） |

## 5. RelayHub 扩展

后台需要「看在线、踢在线」，给 `RelayHub` 补两个只读/控制方法，不改中继协议：

```ts
// 列出当前在线连接：familyId / deviceId / connectedAt / appVersion / platform / ip / lastPongAt
listOnline(): OnlineInfo[]

// deviceId 维度索引，便于后台定位具体设备是否在线
onlineByDevice(): Map<string, OnlineInfo>

// 主动断开某家庭的电脑连接（等价于被顶替），返回是否原本在线
closeFamily(familyId: string): boolean
```

- `overview` / 家庭列表的 `online` 标记由 `hub.has(familyId)` 得出；家庭详情里逐台设备用 `onlineByDevice()` 匹配。
- 电脑握手时把版本与平台一并传给 `hub.attach()`，在线期间后台优先展示内存中的实时值。
- `kick` 调用 `hub.closeFamily(familyId)`；设备侧会按现有重连逻辑自行恢复，不删账号数据（P2 未实现）。

## 6. 前端页面

### 6.1 形态选择

第一版采用**零构建的静态单页**，由服务端 `@fastify/static` 挂载到 `/admin/`，与 API 同源，省去跨域与独立部署：

```
server/
  admin-ui/
    index.html        # 单页入口
    app.js            # 原生 JS（或 CDN 引入轻量框架）
    styles.css
```

> 若后续页面变复杂，再拆成独立 Vite 工程；第一版不引入前端构建链，降低维护成本。

### 6.2 页面与交互

| 页面 | 内容 | 主要操作 |
| --- | --- | --- |
| 登录页 | 邮箱 + 密码；错误提示；30 分钟会话 | 登录、登出 |
| 概览页 | 五张卡片：家庭数 / 设备数 / 在线家庭 / 在线设备 / 有效配对码；注册开关状态 | 跳转家庭列表 |
| 家庭列表 | 分页表格：名称、主邮箱、设备数、电脑在线状态、创建时间；搜索框 | 查看详情 |
| 家庭详情 | 基本信息（可改名 / 改主账号邮箱）；用户列表；设备表格（类型、在线状态、版本、平台、最近活跃、最近 IP、令牌前缀）；配对码 | 修改家庭名 / 邮箱 / 设备名、刷新在线状态 |
| 注册设置 | 开关；邀请码查看/重置（P2 未实现） | 保存、重置邀请码 |
| 语音评测 | 密钥状态（已配置 / 未配置）、密钥来源（后台填写 / 环境变量）、自动测评开关状态、录音存档状态；SecretId / SecretKey / AppID / 苛刻指数 / 过关分 / 录音上限表单与「存档孩子的背诵录音」勾选 | 保存配置、清除后台密钥 |
| 审计流水（P2 未实现） | 时间、管理员、动作、对象、IP | 筛选、翻页 |

交互约定：

- 编辑走**弹窗表单**，保存成功后自动刷新当前视图；邮箱修改弹窗会提示「电脑端需用新邮箱登录」。
- 所有写操作落 `admin_actions`（动作、对象、前后值、IP），审计流水页上线前可直接查库。
- 在线状态是**当前时刻快照**，详情页提供「刷新状态」按钮；手机在线口径为 5 分钟内同步过。
- 令牌过期（401）自动退回登录页。

## 7. 安全要点

- **路由隔离**：`/admin/api/*` 只走管理员中间件；`/v1/*` 设备接口不挂管理员中间件，反之亦然。
- **更严格限流**：登录与写操作单独限流；后台整体 rate limit 阈值低于家庭端。
- **CORS**：后台同源挂载时不依赖跨域；若独立部署，`ALLOWED_ORIGINS` 显式加后台来源，不放开 `*`。
- **不回敏**：不输出密码哈希、不完整回显设备令牌与邀请码；审计 `detail` 不记密码、不记令牌明文。
- **最小暴露**：后台入口不随客户端 App 分发；线上通过网络层再上一道门槛（见第 8 节）。
- **审计可追溯**：所有写操作落 `admin_actions`，记录 IP 与目标对象。
- **密码策略**：管理员密码至少 12 位（比家庭端 8 位更严）；引导脚本校验强度。
- **不做物理删除**：第一版不提供删除家庭/用户/设备的接口；数据修复走数据库备份与命令行流程，避免后台误删。

## 8. 部署与网络暴露

现有部署：Docker Compose + Caddy 自动 HTTPS，容器内网监听 `8787`，安全组只放 80/443。后台在此基础上叠加一层访问控制，三档可选（由宽到严）：

| 方案 | 做法 | 适用 |
| --- | --- | --- |
| A. 路径白名单 + Basic Auth | Caddy 对 `/admin`、`/admin/api` 加 `basicauth`，仅管理员知晓账号 | 最快上线 |
| B. 来源 IP 白名单 | Caddy / 安全组只放行办公网 / 家庭出口 IP 访问 `/admin` | 固定办公地点 |
| C. 不公开端口 + SSH 隧道 | 后台仅监听 `127.0.0.1`，运维时 `ssh -L` 转发访问 | 最严格，推荐长期方案 |

补充：

- 静态页与 API 同源，Caddy 无需额外反代配置；若选方案 C，把后台路由绑到内网地址即可。
- 备份策略不变：仍每日备份 `data/growup-accounts.db`；新表随库一起备份。
- 环境变量新增（可选）：`ADMIN_BOOTSTRAP_EMAIL`、`ADMIN_BOOTSTRAP_PASSWORD`（首启后移除）。

## 9. 分期实施路线

### P1 — 可读后台（先跑起来）

1. 数据库迁移：`admins / settings / admin_actions` 建表。
2. scrypt 复用 + 管理员 JWT 签发/校验 + `authenticateAdmin` 中间件。
3. 引导脚本 `admin:create`；登录 / `/me` / 登出接口。
4. `Repository` 查询方法 + `Hub.listOnline()`；概览、家庭列表、家庭详情只读接口。
5. 静态登录页 + 概览 + 家庭列表 + 详情（只读）。
6. 测试：管理员鉴权、未登录 401、租户数据不串、概览计数正确。

### P2 — 可控操作（部分落地）

1. ✅ 设备在线状态、客户端版本 / 平台 / 来源 IP 展示（电脑握手 query + 手机请求头上报）。
2. ✅ 家庭名称、主账号邮箱、设备名称编辑，写审计。
3. ⬜ 吊销设备、断开在线连接、注册开关与邀请码重置接口。
4. ⬜ 审计流水查询页。
5. ⬜ 部署层 Basic Auth / IP 白名单落地。

### P3 — 完善体验

1. 管理员账户管理（新建 / 禁用 / 改密），操作二次校验。
2. 搜索/筛选优化、分页与导出（CSV）。
3. 多实例预留：在线状态查询接口与 Redis 路由对齐（与现有单实例限制同步演进）。

## 10. 代码改动清单（P1 + 在线状态 / 信息编辑）

```
server/src/
  auth/
    admin.ts              # 管理员鉴权工厂：校验 JWT 并查 admins 表
    admin-token.ts        # HMAC-SHA256 JWT 签发 / 校验（node:crypto，无第三方依赖）
    middleware.ts         # 设备鉴权；解析 x-client-version / x-client-platform
  db/
    index.ts              # SCHEMA 追加 admins / settings / admin_actions；devices 补 app_version / platform / last_ip（老库自动 ALTER）
    repository.ts         # 管理员、家庭列表/详情、概览、设置、审计、改名 / 改邮箱、设备信息上报
  relay/
    hub.ts                # listOnline() / onlineByDevice() / closeFamily()；连接记录握手版本、平台、IP、连接时间
  routes/
    admin-auth.ts         # login / logout / me
    admin-console.ts      # overview / families / family detail / PATCH 家庭、账号、设备
    desktop.ts            # WS 握手读取 version / platform 并落库
    auth.ts               # 注册 / 登录 / 配对时记录客户端版本与 IP
  app.ts                  # 注册后台路由；目录存在时挂载 admin-ui 静态页
  config.ts               # adminUiDir（可用 ADMIN_UI_DIR 覆盖）
server/admin-ui/          # index.html / app.js / styles.css（零构建静态单页，含编辑弹窗）
server/scripts/
  admin-create.ts         # 交互式引导创建管理员（tsx 运行）
server/test/
  admin.test.ts           # 鉴权、只读接口、在线状态 / 版本、编辑与审计、老库迁移
src/main/cloudsync/
  index.ts                # 请求头与 WebSocket query 上报版本 / 平台
  tunnel.ts               # WS 握手携带 version / platform
src/mobile/src/lib/
  version.ts              # 读取原生 APK versionName（浏览器预览用兜底值）
  native.ts               # platformLabel()
  transport.ts / sync.ts  # 同步与配对请求上报版本 / 平台
src/mobile/src/screens/SettingsScreen.tsx  # 复用版本常量
package.json             # admin:create 脚本；@fastify/static 依赖
Dockerfile               # 镜像内拷贝 admin-ui
```

### 关键依赖说明

- 挂载静态页使用 `@fastify/static`（Fastify 5 对应 v8）。
- JWT 用 `node:crypto` 自实现 HMAC-SHA256，**不引入** `jsonwebtoken`；如团队更倾向标准库维护，可替换为 `jose`。

### 本地使用

```bash
cd server
npm install
npm run admin:create -- --email admin@example.com   # 创建管理员（交互输密码）
npm run dev                                        # 启动后访问 /admin/
```

## 11. 明确不做（第一版边界）

- 不做业务数据（打卡、账目、作品图）的后台查看与导出——服务端本就不落盘。
- 不做家庭账号的注册审核流、不做邮件通知。
- 不做多管理员角色细分（超级管理员 / 只读管理员），P3 再议。
- 不在后台提供数据库直连式的 SQL 控制台。
