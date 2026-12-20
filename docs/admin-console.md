# 服务端管理后台（Admin Console）方案

> 现状结论：`server/` 是纯 Fastify + WebSocket 中继，业务数据仍留在家庭电脑本地；管理后台通过独立的管理员表与鉴权中间件，只管理账号、家庭、设备、配对码、注册开关与服务运行指标。`server/admin-ui/` 是零构建静态单页，由 `@fastify/static` 同源挂载在 `/admin/`。

> **实现状态（v1.20：P1 已完成，P2 4/5，阶段二已落地，P3 部分完成）**：管理员表与鉴权、登录 / me / 登出、改密、概览、家庭分页搜索、家庭详情、家庭与设备信息编辑、**设备吊销、家庭踢线、注册开关与邀请码配置、审计流水查询、指标只读页**均已落地并通过测试；阶段二补齐**跨家庭设备搜索、家庭用量计数、诊断日志多维筛选、Hub 观测计数与指标页、备份脚本与后台只读展示、最小告警**，以及注册 403 文案与审计对象类型 `user` 两个 P1 收尾。v1.21 新增**「云资源」页**：SOE 评测 / 一句话 ASR / 流式 ASR / TTS 四个入口的调用计量、估算费用、免费额度、家庭明细 / 排行与 CSV 导出，单价与额度可在后台修改并写审计；LLM / 存储 / 带宽明确未接入。引导脚本 `npm run admin:create` 可用。P2 中第 5 项「部署层 Basic Auth / IP 白名单」未完成；P3 中的管理员新建 / 停用、导出与多实例预留仍未做。下文标注「P1 / P2 / P3」对应分期。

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
  last_login_at TEXT,
  token_version INTEGER NOT NULL DEFAULT 0
);
```

- 密码哈希复用 `hashPassword / verifyPassword`（scrypt + 随机盐）。
- 初始管理员**不在代码里硬编码**。当前只实现了 CLI 引导：
  1. **CLI 引导脚本**（已实现）：`npm run admin:create -- --email admin@example.com`，交互式输入密码，写入数据库；`ADMIN_BOOTSTRAP_EMAIL` 只作为脚本的默认邮箱，不参与服务启动。
  2. **环境变量首启引导**（未实现，规划）：原计划启动时若 `ADMIN_BOOTSTRAP_EMAIL / ADMIN_BOOTSTRAP_PASSWORD` 存在且 `admins` 表为空则写入首个管理员。`server/src` 目前没有读取 `ADMIN_BOOTSTRAP_PASSWORD` 的代码，生产镜像也没有内置建号脚本，实际建号方式见 [部署指南](../server/DEPLOY.md)。

### 2.2 会话令牌（管理员 JWT）

现有设备令牌是 32 字节随机串、只存 SHA-256；管理员会话改为**短期 JWT（HS256）**，用现有 `SESSION_SECRET` 签名，不新增第三方依赖。

- 算法：HMAC-SHA256，手写紧凑 JWT（header.payload.signature），`node:crypto` 即可实现，约 30 行。
- 载荷：`{ sub: adminId, email, ver, iat, exp }`，**Bearer 有效期 30 分钟**；`ver` 对应 `admins.token_version`。
- 长期会话：登录成功同时下发 `gb_admin_trust` 信任 Cookie，`HttpOnly; Secure; SameSite=Strict; Path=/admin`，**最长 180 天**，只对后台路径生效；浏览器重开或 30 分钟 Bearer 过期后，靠它换取后台访问。
- **登出或改密时 `token_version` 递增**，旧 Bearer 与旧信任 Cookie 立即失效；当前浏览器改密后会收到换发的新令牌。
- 传输：API 优先 `Authorization: Bearer <jwt>`；前端短期令牌只放 `sessionStorage`，长期凭据由 Cookie 承载，不落 `localStorage`。

### 2.3 鉴权中间件

新增 `auth/admin.ts`：

- `authenticateAdmin(request)`：解析 Bearer / 信任 Cookie → 验签 → 校验 `exp` → 查 `admins` 是否存在且未 `disabled` → 校验 `token_version` 与令牌 `ver` 一致；任一失败返回 `401 { ok:false, error:'未登录或会话已过期' }`。
- 挂到所有 `/admin/api/*` 路由（登录接口本身除外）。
- 已登录后被停用的管理员，下一次请求立即 401；停用账号的登录请求也按「邮箱或密码不正确」返回 401，不暴露停用状态。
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
  action TEXT NOT NULL,          -- login / login_failed / logout / revoke_device / kick_family / update_config ...
  target_type TEXT NOT NULL,     -- admin / family / device / config / setting
  target_id TEXT,
  detail TEXT,                   -- JSON 字符串，补充上下文；不记密码、令牌、邀请码明文
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_actions_time ON admin_actions(created_at);
CREATE INDEX IF NOT EXISTS idx_admin_actions_admin_time ON admin_actions(admin_id, created_at);

-- 运行时可调配置（覆盖 .env 默认值；目前放注册开关与邀请码）
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- v1.21 云资源用量：原始调用记录（只存计数 / 结果 / 错误码）
CREATE TABLE IF NOT EXISTS usage_events (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,              -- UTC 日期 YYYY-MM-DD，便于按天查询
  resource TEXT NOT NULL,         -- soe / asr / asr_stream / tts
  family_id TEXT NOT NULL,
  device_id TEXT,
  outcome TEXT NOT NULL,          -- success / failure / timeout / rate_limited / not_configured
  calls INTEGER NOT NULL DEFAULT 0,       -- 实际发出的上游请求数
  seconds INTEGER NOT NULL DEFAULT 0,     -- 一句话 ASR 音频秒数
  characters INTEGER NOT NULL DEFAULT 0,  -- TTS 实际发到上游的字符数
  cache_hit INTEGER NOT NULL DEFAULT 0,   -- TTS 缓存命中
  duration_missing INTEGER NOT NULL DEFAULT 0, -- ASR 缺时长：seconds 记 0，仅标记次数
  error_code TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_events_day ON usage_events(day);
CREATE INDEX IF NOT EXISTS idx_usage_events_family_day ON usage_events(family_id, day);
CREATE INDEX IF NOT EXISTS idx_usage_events_resource_day ON usage_events(resource, day);

-- 按天 / 资源 / 家庭 / 结果聚合；后台查询只读这张表
CREATE TABLE IF NOT EXISTS usage_daily (
  day TEXT NOT NULL,
  resource TEXT NOT NULL,
  family_id TEXT NOT NULL,
  outcome TEXT NOT NULL,
  event_count INTEGER NOT NULL DEFAULT 0,
  calls INTEGER NOT NULL DEFAULT 0,
  seconds INTEGER NOT NULL DEFAULT 0,
  characters INTEGER NOT NULL DEFAULT 0,
  cache_hits INTEGER NOT NULL DEFAULT 0,
  duration_missing INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, resource, family_id, outcome)
);
CREATE INDEX IF NOT EXISTS idx_usage_daily_family_day ON usage_daily(family_id, day);
CREATE INDEX IF NOT EXISTS idx_usage_daily_resource_day ON usage_daily(resource, day);
```

> 老库升级：`openDatabase()` 用 `PRAGMA table_info` 幂等补列，`admins.token_version` 缺失时自动 `ALTER TABLE ... DEFAULT 0`；已有索引统一 `CREATE INDEX IF NOT EXISTS`。
>
> 阶段二新增索引（均幂等）：`families(created_at)`、`users(family_id, created_at)`、`devices(created_at)`、`devices(last_ip)`、`diagnostic_logs(level, created_at)`、`diagnostic_logs(device_id, created_at)`。设备 ID / 令牌前缀本身已有主键与唯一索引，模糊名称与 IP 仍走 LIKE 扫描，因此后台限制关键词长度（设备 64 / 诊断 60 字符）并强制分页。
>
> `ALLOW_REGISTRATION / REGISTRATION_INVITE_CODE` 支持「**库值优先，缺省回退环境变量**」：`Repository.getSettingOrNull(key)` 区分「没配过」与「配置为空」，重启后库值仍生效，避免改完被环境变量覆盖。
>
> v1.21 新表同样在 `openDatabase()` 里幂等创建，老库启动自动升级；`usage_events` 与 `usage_daily` **都保留 180 天**（每小时同一事务清理），两边口径一致。备份脚本的 `VACUUM INTO` 快照包含这两张表，清单额外写 `usageEvents` / `usageDaily` 行数。

### 3.1 Repository 需补充的方法

| 方法 | 用途 |
| --- | --- |
| `findAdminByEmail(email)` | 登录查管理员 |
| `getAdmin(id)` | 中间件校验管理员状态与令牌版本 |
| `createAdmin({ email, hash, salt })` | 引导脚本 / 新建管理员 |
| `touchAdminLogin(id, at)` | 更新最后登录时间 |
| `bumpAdminTokenVersion(id)` | 登出时递增令牌版本，旧 JWT 立即失效 |
| `updateAdminPassword(id, hash, salt)` | 改密并在同一条 SQL 中递增令牌版本 |
| `listFamilies({ page, pageSize, q })` | 家庭分页列表，联表带出主邮箱、设备数、在线标记 |
| `searchDevices({ page, pageSize, q })` | 跨家庭设备搜索（ID / 名称 / 令牌前缀 / IP / 家庭 ID），每页 ≤50 |
| `getFamilyUsage(familyId)` | 家庭用量计数：最近同步、活跃设备、录音条数 / 字节、小芽对话轮数 |
| `getFamilyDetail(familyId)` | 家庭详情：用户、设备、未过期配对码（原始值，路由层掩码后下发） |
| `countOverview()` | 概览计数：家庭数 / 用户数 / 设备数 / 有效配对码 |
| `getSetting(key, fallback)` / `getSettingOrNull(key)` / `setSetting(key, value)` | 运行时配置读写 |
| `recordAdminAction(...)` | 写审计日志 |
| `listAdminActions({ page, pageSize, action, admin, from, to })` | 审计分页查询（联表管理员邮箱） |
| `listAdminActionNames()` | 审计页动作筛选项 |
| `addUsageEvent({ resource, familyId, outcome, calls, seconds, characters, ... })` | 写一条云资源调用记录，并在同一事务累加到 `usage_daily` |
| `aggregateUsage({ from, to, resource, familyId })` | 按资源 / 家庭 / 结果聚合用量，联表带出家庭名 |
| `cleanupUsageEvents(olderThanDays)` | 在同一事务里裁剪 180 天前的 `usage_events` 与 `usage_daily` |

## 4. 后端 API 契约

统一前缀 `/admin/api`；响应沿用现有风格 `{ ok: true, ... }` 或 `{ ok: false, error }`。除登录外全部走 `authenticateAdmin`。

### 4.1 认证

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/admin/api/login` | 邮箱 + 密码登录，返回 30 分钟 JWT 与管理员信息，同时设置 180 天信任 Cookie；成功 / 失败都写审计 |
| POST | `/admin/api/logout` | 登出：递增 `token_version`、清信任 Cookie，旧 JWT 立即失效，写审计 |
| GET | `/admin/api/me` | 当前管理员信息（校验令牌版本） |
| POST | `/admin/api/password` | 修改自己的密码：校验旧密码，新密码至少 12 位，递增 `token_version` 并换发新令牌 |

`POST /admin/api/login` 请求 / 响应：

```json
// 请求
{ "email": "admin@example.com", "password": "********" }

// 响应 200
{ "ok": true, "token": "<jwt>", "admin": { "id": "adm_...", "email": "admin@example.com" } }
// 失败 401
{ "ok": false, "error": "邮箱或密码不正确" }
```

限流：登录 **5 次 / 分钟 / IP**，改密同样 5 次 / 分钟；连续失败由限流兜底。停用的管理员登录返回 401「邮箱或密码不正确」，与密码错误保持一致。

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
| GET | `/admin/api/devices?q=&page=1&pageSize=20` | 跨家庭设备搜索：设备 ID / 名称 / 令牌前缀 / IP / 家庭 ID；强制 `pageSize ≤ 50`，关键词最长 64 字符 |
| GET | `/admin/api/families/:id` | 家庭详情（用户、设备、配对码掩码、在线状态、版本信息） |
| GET | `/admin/api/families/:id/usage` | 家庭用量：最近同步、活跃设备、在线设备、录音条数 / 字节、小芽对话轮数；只给计数 |
| PATCH | `/admin/api/families/:id` | 修改家庭名称（1–40 字符，写审计） |
| PATCH | `/admin/api/users/:id` | 修改家庭主账号邮箱（格式校验 + 唯一性校验，写审计） |
| PATCH | `/admin/api/devices/:id` | 修改设备显示名称（1–40 字符，写审计） |
| POST | `/admin/api/devices/:id/revoke` | 吊销单台设备：调 `revokeDevice` 并断开该设备 WS（关闭码 4004），写审计 `revoke_device`；主电脑需二次确认 |
| POST | `/admin/api/families/:id/kick` | 断开该家庭当前在线的电脑连接（关闭码 4003），按家庭限频 1 次 / 分钟，写审计 `kick_family` |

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

设备搜索结果项（不含完整令牌哈希）：

```json
{
  "id": "dev_...",
  "name": "客厅电脑",
  "kind": "desktop",
  "familyId": "fam_...",
  "familyName": "我的家",
  "ownerEmail": "parent@example.com",
  "online": true,
  "revoked": false,
  "primary": true,
  "appVersion": "1.20.0",
  "platform": "windows",
  "lastSeenAt": "2026-12-17T09:30:00.000Z",
  "lastIp": "203.0.113.9",
  "tokenHashPrefix": "a1b2c3d4",
  "pairedAt": "2026-11-01T10:00:00.000Z"
}
```

家庭用量响应（只有计数，不返回录音文件名或对话正文）：

```json
{
  "ok": true,
  "usage": {
    "familyId": "fam_...",
    "lastSyncedAt": "2026-12-17T09:30:00.000Z",
    "activeDevices": 3,
    "onlineDevices": 1,
    "recordings": { "count": 12, "bytes": 20480000 },
    "voiceTurns": { "count": 87 }
  }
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
  "primary": true,
  "appVersion": "1.10.0",
  "platform": "windows",
  "lastIp": "203.0.113.9",
  "connectedAt": "2026-12-02T09:20:00.000Z",
  "lastPongAt": "2026-12-02T09:30:10.000Z",
  "tokenHashPrefix": "a1b2c3d4"
}
```

- **不回显完整令牌哈希**，只给前 8 位用于核对。
- **主电脑标记**：设备项带 `primary`，家庭详情顶层仍返回 `primaryDesktopId`。吊销主电脑必须带 `confirmFamilyName`（与家庭名称完全一致）或 `confirmPrimary: true`，否则返回 400 `primary_confirmation_required`；不支持批量吊销。
- **配对码掩码**：家庭详情只返回有效配对码的「存在」与后 4 位（如 `••1234`），不再返回完整码。完整 6 位码仍只在桌面端 `POST /v1/family/pairing-code` 生成时返回一次，手机配对流程不变。
- **在线判定**：电脑以 `RelayHub` 的 WebSocket 连接为准；手机 / 平板没有长连接，最近一次同步在 **5 分钟**内即视为在线。
- **版本上报**：电脑建立 WebSocket 时在 query 上携带 `?version=<版本>&platform=<windows|macos|linux>`；手机 / 平板在请求头携带 `x-client-version`、`x-client-platform`（`android` / `ios` / `web`）。服务端把值写入 `devices.app_version / platform / last_ip`，设备不在线时后台展示最后一次上报值，并标为「未上报」直到客户端升级后首次连接。

吊销 / 踢线请求与响应：

```json
// POST /admin/api/devices/:id/revoke（主电脑必须确认）
{ "confirmFamilyName": "我的家" }
// 200
{ "ok": true, "revoked": true, "disconnected": true, "primary": true }

// POST /admin/api/families/:id/kick
{}
// 200
{ "ok": true, "kicked": true }
// 429（同一家庭 1 分钟内重复踢线）
{ "ok": false, "error": "该家庭刚踢过线，请 42 秒后再试", "retryAfterSeconds": 42 }
```

踢线文案统一为「仅断开当前连接，客户端会自动重连」；不会删除账号、设备或业务数据。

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
| GET | `/admin/api/config` | 读取当前生效的注册开关、来源（后台 / 环境变量）、邀请码是否配置与来源 |
| PATCH | `/admin/api/config` | 切换 `registrationOpen`、设置 / 清除邀请码（写审计 `update_config`） |

```json
// GET 响应
{ "ok": true, "config": {
  "registrationOpen": false,
  "source": "settings",
  "inviteConfigured": true,
  "inviteSource": "settings",
  "inviteMasked": "••••",
  "envFallback": { "allowRegistration": false, "inviteConfigured": true }
} }

// PATCH 请求（字段都可选，至少传一项）
{ "registrationOpen": true, "inviteCode": "NEW888" }
// 清除邀请码
{ "clearInviteCode": true }
```

- **解析共用一份**：`resolveRegistrationConfig(repo, config)` 同时给 `GET /admin/api/config`、`GET /admin/api/overview` 和 `POST /v1/auth/register` 使用，`settings` 优先、环境变量兜底，页面与实际注册不会再出现两套口径。
- **本版只有开 / 关两态**：`registrationOpen=false` 时注册**一律 403**，即使请求里带了正确邀请码；不存在「仅邀请码注册」的第三种状态。关闭后注册接口直接 403，页面概览同步显示「注册开放：否」。
- 邀请码用 `SESSION_SECRET` 派生的 AES-256-GCM 加密入库，后台只显示「已配置 / 未配置」，不显示明文；审计 `update_config` 只记改了哪些字段名，**不记邀请码值**。
- `PATCH` 校验：邀请码 4–64 位字母、数字、下划线或短横线；`inviteCode` 与 `clearInviteCode` 不能同时传。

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

### 4.4.2 语音对话配置（小芽）

「语音对话」页配置腾讯云 ASR / TTS，密钥独立于语音评测，可复用评测那套或单独填写。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/voice` | 读取开关、密钥状态、来源（`settings` / `speech-settings` / `env`）、识别引擎、音色、采样率、限流 |
| PATCH | `/admin/api/voice` | 修改上述任意项；密钥留空表示不改，`clearKeys` 只清 `voice.*`，写审计 |

- 密钥同样 AES-256-GCM 加密入库，页面只回显尾号。
- 关掉语音对话不会影响古诗评测；两者各自轮换密钥、各自启停。

### 4.4.3 运行指标与中继观测

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/metrics` | 只读技术指标：在线家庭 / 设备数、请求总数、5xx / 4xx 数、分路由 P50 / P95 / P99、APM 开关状态 |
| GET | `/admin/api/observability` | 进程内中继计数 + 近 10 分钟 HTTP 摘要 + active / 历史告警 |

- 指标只按**路由模板**聚合（如 `/v1/sync/part/:name`），不记录真实 URL 参数，也不返回家庭 ID、设备 ID 或业务内容。
- 后台「指标」页展示**当前 / 峰值在线、每分钟消息量、5xx 率、P95**，以及连接数、媒体流量、配对成功 / 失败与最近告警。
- `observability.relay` 字段：`connections`（当前 / 峰值 / 累计 / 已关闭）、`online`（当前 / 峰值家庭与设备）、`messages`（收 / 发累计与最近一分钟）、`media`（上传 / 下载 / 合计字节）、`pairing`（成功 / 失败 / 成功率）。
- `observability.http.window` 为近 10 分钟窗口的请求数、5xx 率、P50 / P95 / P99；样本不足时按实际样本计算。
- 全部计数保存在进程内存，使用固定容量环形窗口（60 个秒桶）统计每分钟消息量，重启清零；单实例口径与在线状态一致。
- 结构化事件：`relay.ws.connection`（电脑 WS 建连 / 断开）、`relay.admin.action`（后台写操作与登录 / 登出）。家庭 / 设备 / 管理员 ID 只写 `SESSION_SECRET` 加盐哈希前缀（`familyIdHash` / `deviceIdHash` / `adminIdHash` / `targetIdHash`），不写原始值。

### 4.4.4 诊断日志

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/diagnostics/logs?page=1&pageSize=20&familyId=&level=&topic=&deviceId=&q=` | 手机 / 平板临时上报的同步、兑换与报错日志，保留 14 天 |

- 过滤条件之间为 AND：`familyId` / `deviceId` 精确匹配，`level` 仅接受 `info / warn / error`（非法值按不过滤处理），`topic` 精确匹配，`q` 对消息、设备名与主题做模糊匹配（最长 60 字符）。
- 响应项带 `family_name`，页面无需依赖家庭列表当前页即可显示家庭名。
- 后台家庭下拉改为**远程搜索**：输入时请求 `/admin/api/families?q=&pageSize=10`，点选后按家庭 ID 过滤。

### 4.4.5 备份（只读）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/backups` | 最近一次备份的时间、总大小、账号库 / 录音大小、路径，以及最近 5 次备份 |

- 备份由 `server/scripts/backup.ts` 完成：数据库 + `recordings/` 一起备，写 `manifest.json`、`latest.json` 与 `latest-status.json`（成功 / 失败、失败原因、耗时）；`outDir/.backup.lock` 防止同秒并发。后台只读读取清单与状态，**不提供下载、删除或一键恢复**，路径只展示 `backups/<目录名>` 相对路径。
- 恢复仍走 CLI 且要求先停服；具体命令见部署指南第 7 节。

### 4.4.6 最小告警

- 指标类告警使用 10 分钟滑动窗口：5xx 率严格大于阈值、窗口内请求数 ≥50，且条件连续成立 10 分钟才触发；在线设备为 0、磁盘超阈值同样需持续 10 分钟。触发后保持 active，连续 3 次健康检查才 resolved。
- 备份失败为事件类告警：读取 `latest-status.json` 立即触发，同一失败只报一次，成功后备注 resolved。
- 同类告警有冷却时间（默认 10 分钟），避免刷屏；配置 `ALERT_WEBHOOK_URL` 时额外 POST 同一份 JSON，失败只记日志。
- 不接短信 / 邮件 / 通知平台，不做告警确认或静默管理；规则、窗口、阈值与最近告警可在 `/admin/api/observability` 的 `alerts` 字段查看。

### 4.4.7 云资源用量（v1.21 一期）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/usage?from=&to=&resource=&familyKey=` | 四类云资源的调用次数 / 秒数 / 字符数、免费额度、估算费用、家庭明细与排行；默认最近 30 天，最多 366 天 |
| GET | `/admin/api/usage/settings` | 当前单价、每月免费额度与来源（settings / env / 未配置） |
| PATCH | `/admin/api/usage/settings` | 修改 `prices` / `quotas`；留空或 `null` 表示清除，写审计 `update_usage_pricing` |
| GET | `/admin/api/usage/families?q=` | 家庭筛选下拉：只返回 `familyKey`（HMAC 截断）与 `familyName`，不返回原始 `familyId` |
| GET | `/admin/api/usage/export?from=&to=&resource=&familyKey=` | 9 列 CSV（日期、资源、家庭名、calls、seconds、duration_missing、characters、billable、金额），UTF-8 BOM |

- 资源类型固定 `soe` / `asr` / `asr_stream` / `tts`；非法值、日期倒置、超过 366 天都返回 400。
- 响应含 `range`、`resources[]`、`totals`、`families[]`、`ranking[]`、`unavailable: ['LLM','存储','带宽']` 与说明文案；家庭明细只返回 `familyKey` 与 `familyName`，不返回主账号邮箱、设备、音频、识别文本或令牌。
- `familyId` 只在服务端内部使用：`/admin/api/usage` 的筛选参数是 HMAC 截断的 `familyKey`，服务端解析后再查库；后台页面 DOM、URL、CSV、结构化日志都不出现原始 `familyId`。
- `resources[]` / `totals` / `families[]` 把 `calls`、`seconds`、`characters`、`success`、`failure`、`timeout`、`rate_limited`、`cache_hits`、`duration_missing` **分列返回**，不再合并成 `quantity`；流式 ASR 的 `calls` 即会话数，TTS 的 `characters` 只含实际发到上游的字符。
- 金额：`amountCents` 为整数分，`amountCny` 为两位小数；单价未配置时两者为 `null`，页面与 CSV 显示「—」而不是 0。免费额度按自然月 × 查询月数、按家庭分别抵扣；未配置时不抵扣。
- settings 键：`usage.price.soe` / `usage.price.asr` / `usage.price.asr_stream` / `usage.price.tts`（整数微元 / 计费单位），`usage.quota.*`（每月额度），来源记在 `usage.*.*.source`；启动时只补齐完全缺失的键，有 env 初值标 `env`，否则写出厂产品价 `0.01 / 0.001 / 0.02 / 0.0001`、免费额度 0 并标 `default`。用户清空后保留空值，API 返回 `null`、页面显示「—」，重启不会被种子写回。
- 审计动作 `update_usage_pricing`（`target_type=setting`、`target_id=usage`）只记变更字段与前后值，不含密钥或令牌。

### 4.5 审计

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/admin/api/actions?page=1&pageSize=20&action=&admin=&targetType=&targetId=&from=&to=` | 操作审计流水（谁、何时、做了什么、对象、IP），支持按动作 / 管理员 / 对象类型 / 对象 ID / 时间过滤与分页 |

- `action` 精确匹配动作名；`admin` 支持管理员 ID 或邮箱模糊匹配；`targetType` / `targetId` 精确匹配对象类型与对象 ID；`from` / `to` 支持 `YYYY-MM-DD` 或 ISO 时间，结束日期按当天 23:59:59 处理。
- 排序为 `created_at DESC, id DESC`，同一毫秒写入多条时翻页仍稳定，不会重复或漏项。
- 响应附带 `actionNames` 供页面渲染筛选项，避免前端硬编码动作列表。
- 登录成功 `login`、登录失败 `login_failed`（含停用 / 密码错误原因）、登出 `logout` 各写一条；设备吊销、家庭踢线、注册配置、家庭 / 账号 / 设备编辑、语音配置同样落审计。
- `detail` 只记业务上下文（对象、前后值、是否断开等），**不得出现密码、令牌、邀请码明文**。

## 5. RelayHub 扩展

后台需要「看在线、踢在线」，给 `RelayHub` 补两个只读/控制方法，不改中继协议：

```ts
// 列出当前在线连接：familyId / deviceId / connectedAt / appVersion / platform / ip / lastPongAt
listOnline(): OnlineInfo[]

// deviceId 维度索引，便于后台定位具体设备是否在线
onlineByDevice(): Map<string, OnlineInfo>

// 主动断开某家庭的电脑连接，返回是否原本在线；关闭码 4003（admin kicked）
closeFamily(familyId: string): boolean

// 吊销设备后断开该设备的连接，返回是否原本在线；关闭码 4004（device revoked）
closeDevice(deviceId: string, code = 4004, reason = 'device revoked'): boolean
```

- `overview` / 家庭列表的 `online` 标记由 `hub.has(familyId)` 得出；家庭详情里逐台设备用 `onlineByDevice()` 匹配。
- 电脑握手时把版本与平台一并传给 `hub.attach()`，在线期间后台优先展示内存中的实时值。
- 关闭码约定：`4000` 心跳超时、`4001` 被新连接顶替、`4002` 服务停机、`4003` 管理员踢线、`4004` 设备被吊销。客户端可据此区分普通断线。
- 踢线只断当前连接，客户端按既有重连逻辑自动回来；后台按家庭限频 1 次 / 分钟，避免连点导致反复掉线。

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
| 登录页 | 邮箱 + 密码；错误提示；30 分钟 Bearer + 180 天信任 Cookie | 登录、登出 |
| 概览页 | 五张卡片：家庭数 / 账号数 / 设备数 / 在线家庭 / 在线设备；注册开关状态 | 跳转家庭列表 |
| 家庭列表 | 分页表格：名称、主邮箱、设备数、电脑在线状态、创建时间；搜索框 | 查看详情 |
| 设备搜索 | 跨家庭设备表格：设备 ID / 名称、家庭与主邮箱、类型、在线 / 吊销、版本 / 平台、最近活跃、IP、令牌前缀；数据来自 `GET /admin/api/devices?page=&pageSize=&q=`（服务端搜索 + 分页，每页 ≤50） | 按 ID / 名称 / 令牌前缀 / IP / 家庭 ID 搜索、跳转家庭详情；触发服务端限流（429）时保留上一次结果并提示稍后重试 |
| 家庭详情 | 基本信息（可改名 / 改主账号邮箱）；设备表格（类型、主电脑标记、在线状态、版本、平台、最近活跃、最近 IP、令牌前缀）；**用量只读计数**（最近同步、活跃 / 在线设备、录音条数 / 字节、小芽对话轮数）；配对码掩码 | 修改家庭名 / 邮箱 / 设备名、吊销设备（主电脑二次确认）、断开连接、刷新在线状态 |
| 注册设置 | 当前开关、生效来源（后台 / 环境变量）、邀请码是否配置与来源、环境变量兜底 | 切换开关、设置 / 清除邀请码 |
| 审计流水 | 时间、管理员、动作、对象、IP、detail；动作 / 管理员 / 对象类型（含 `user`）/ 对象 ID / 时间筛选 | 筛选、翻页 |
| 指标 | **当前 / 峰值在线、每分钟消息量、5xx 率（近 10 分钟）、P95**、消息累计、媒体流量、配对成功 / 失败、active 告警；分路由 P50 / P95 / P99 | 刷新 |
| 语音评测 | 密钥状态、来源、自动测评开关、录音存档；SecretId / SecretKey / AppID / 苛刻指数 / 过关分 / 录音上限 | 保存配置、清除后台密钥 |
| 语音对话 | 密钥状态、来源、识别引擎、音色、采样率、限流 | 保存配置、清除后台密钥 |
| 云资源 | 4 类资源卡片与汇总：调用次数、秒数、字符数、估算费用（未配置显示「—」）、免费额度、缓存命中、结果分布；日期范围 / 资源类型 / 家庭筛选；家庭明细与排行；**LLM / 存储 / 带宽 未接入**说明位 | 筛选、导出 CSV、修改单价与每月免费额度（写审计） |
| 诊断日志 | 手机 / 平板上报的同步、兑换与报错日志（保留 14 天）；家庭远程搜索，级别 / 主题 / 设备 ID / 关键词过滤 | 组合筛选、翻页 |
| 备份 | 读 `GET /admin/api/backups` 的真实数据：最近一次执行状态（成功 / 失败、失败原因、耗时）、最近成功备份的时间与总大小（账号库 / 录音）、相对路径与最近 5 次备份；无数据时显示空态 | 刷新（只读，不提供下载 / 一键恢复） |

交互约定：

- 编辑走**弹窗表单**，保存成功后自动刷新当前视图；邮箱修改弹窗会提示「电脑端需用新邮箱登录」。
- **设备吊销**：非主电脑弹一次确认；主电脑必须输入家庭名称（或勾选确认）才能提交，接口同样二次校验；只支持单台，不提供批量入口。
- **家庭踢线**：确认框文案为「仅断开当前连接，客户端会自动重连」；同一家庭 1 分钟内重复操作返回 429 并提示剩余秒数。
- 所有写操作落 `admin_actions`（动作、对象、前后值、IP）；登录 / 失败 / 登出也写审计。
- 在线状态是**当前时刻快照**，详情页提供「刷新状态」按钮；手机在线口径为 5 分钟内同步过。
- 令牌过期或令牌版本失效（401）自动退回登录页；停用账号的已登录会话下一次请求即 401。

### 6.3 界面美化与验收后修复（已合入 main）

后台界面在 v1.20.2 做了一次纯表现层重做（`fc7fb3b`：设计 token、浅色 / 跟随系统深色、左侧分组侧栏、紧凑表格 + 固定表头、Toast / 骨架屏 / 自定义确认弹窗、键盘与 aria），随后补了验收后修复并把页面接回真实接口（`ff881ac`、`4b37bf4`、`704ab467`，由 `553863b` 合入 `main`），**最终以 `704ab467` 的 tree 为准**：

- **备份页**读 `GET /admin/api/backups` 真实清单：最近成功备份的时间、总大小、账号库 / 录音大小、相对路径 `backups/<目录名>`，以及最近 5 次备份与最近一次成功 / 失败状态；**不提供下载、删除或一键恢复**，恢复仍走命令行且需停服。
- **设备搜索**走 `GET /admin/api/devices?page=&pageSize=&q=`，服务端搜索 + 分页、每页 ≤50；服务端限流返回 **429** 时页面保留上一次结果并提示稍后重试（降级而不是报错清空）。
- **P2**：恢复流程等步骤列表里的行内 `code` 改为跟随文本流换行（`overflow-wrap:anywhere`），不再与序号圆点重叠；`.code-block` 只在内部 `code` 保留 `pre`，模板缩进不再渲染成可见空白。
- **P3**：指标页 180ms resize 防抖会在切页后重绘回指标页的问题已修——`navigate()` 清掉待执行的定时器，回调执行前再校验当前页与 `#metrics-rows` 是否存在。
- 完整对照、截图与复现数据见 [管理后台界面优化验收报告](admin-ui-polish-report.html)（第十节为合并后的最终口径）。

## 7. 安全要点

- **路由隔离**：`/admin/api/*` 只走管理员中间件；`/v1/*` 设备接口不挂管理员中间件，反之亦然。
- **更严格限流**：登录与改密 5 次 / 分钟；后台整体 rate limit 阈值低于家庭端；踢线按家庭 1 次 / 分钟。
- **CORS**：后台同源挂载时不依赖跨域；若独立部署，`ALLOWED_ORIGINS` 显式加后台来源，不放开 `*`。
- **不回敏**：不输出密码哈希；设备令牌只给前 8 位；有效配对码只给后 4 位；邀请码只显示「已配置 / 未配置」；审计 `detail` 不记密码、令牌、邀请码明文。
- **会话可作废**：`admins.token_version` 在登出 / 改密时递增，旧 JWT 与旧信任 Cookie 立即失效；停用管理员后其所有令牌下一次请求即 401。
- **最小暴露**：后台入口不随客户端 App 分发；线上通过网络层再上一道门槛（见第 8 节）。
- **审计可追溯**：所有写操作与登录 / 登出落 `admin_actions`，记录 IP 与目标对象；`(admin_id, created_at)` 索引便于按管理员回溯。
- **密码策略**：管理员密码至少 12 位（比家庭端 8 位更严）；引导脚本与改密接口都校验。
- **不做物理删除**：不提供删除家庭 / 用户 / 设备的接口；数据修复走数据库备份与命令行流程，避免后台误删。

## 8. 部署与网络暴露

现有部署：Docker Compose + Caddy 自动 HTTPS，容器内网监听 `8787`，安全组只放 80/443。后台在此基础上叠加一层访问控制，三档可选（由宽到严）：

| 方案 | 做法 | 适用 |
| --- | --- | --- |
| A. 路径白名单 + Basic Auth | Caddy 对 `/admin`、`/admin/api` 加 `basicauth`，仅管理员知晓账号 | 最快上线 |
| B. 来源 IP 白名单 | Caddy / 安全组只放行办公网 / 家庭出口 IP 访问 `/admin` | 固定办公地点 |
| C. 不公开端口 + SSH 隧道 | 后台仅监听 `127.0.0.1`，运维时 `ssh -L` 转发访问 | 最严格，推荐长期方案 |

补充：

- 静态页与 API 同源，Caddy 无需额外反代配置；若选方案 C，把后台路由绑到内网地址即可。
- 备份策略：持久化内容不是单一文件，账号库 `data/growup-accounts.db` 与背诵录音目录 `data/recordings/` 必须一起备份；用 `server/scripts/backup.ts`（`npm run backup`）生成一致性快照与清单，后台「备份」页只读展示最近备份，恢复仍走 CLI 且要求停服。新表随库一起备份。
- 环境变量（规划，未实现）：`ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` 的首启引导尚未接入服务启动流程，当前请用 `npm run admin:create` 或部署指南里的做法建号。

## 9. 分期实施路线

### P1 — 可读后台（先跑起来）

1. 数据库迁移：`admins / settings / admin_actions` 建表。
2. scrypt 复用 + 管理员 JWT 签发/校验 + `authenticateAdmin` 中间件。
3. 引导脚本 `admin:create`；登录 / `/me` / 登出接口。
4. `Repository` 查询方法 + `Hub.listOnline()`；概览、家庭列表、家庭详情只读接口。
5. 静态登录页 + 概览 + 家庭列表 + 详情（只读）。
6. 测试：管理员鉴权、未登录 401、租户数据不串、概览计数正确。

### P2 — 可控操作（4/5，部署层访问控制待做）

1. ✅ 设备在线状态、客户端版本 / 平台 / 来源 IP 展示（电脑握手 query + 手机请求头上报）。
2. ✅ 家庭名称、主账号邮箱、设备名称编辑，写审计。
3. ✅ 吊销设备（含主电脑二次确认、WS 关闭码 4004）、家庭踢线（关闭码 4003、1 次 / 分钟）、注册开关与邀请码配置。
4. ✅ 审计流水查询页（动作 / 管理员 / 时间过滤 + 分页），登录 / 失败 / 登出写审计。
5. ⬜ 部署层 Basic Auth / IP 白名单落地（取决于部署环境，可继续用 Caddy / 安全组）。

### P2.5 — 搜索、观测与备份（阶段二，已完成）

1. ✅ 设备搜索 `GET /admin/api/devices?q=`：设备 ID / 名称 / 令牌前缀 / IP / 家庭 ID，强制每页 ≤50，关键词 64 字符上限；新增 `设备搜索` 页面。
2. ✅ 家庭用量 `GET /admin/api/families/:id/usage`：最近同步、活跃 / 在线设备、录音条数 / 字节、小芽对话轮数，只给计数。
3. ✅ 诊断日志 `level / topic / deviceId / q` 过滤与家庭远程搜索；页面不再依赖家庭列表当前页。
4. ✅ Hub 观测计数（连接、消息、媒体字节、配对成功 / 失败）与 60 秒固定容量环形窗口；`GET /admin/api/observability`；指标页补当前 / 峰值在线、每分钟消息量、5xx 率、P95。
5. ✅ 结构化事件 `relay.ws.connection` / `relay.admin.action`。
6. ✅ `server/scripts/backup.ts`：数据库 + `recordings/` 一起备，写 `manifest.json` / `latest.json`；后台只读展示最近备份，恢复仍走 CLI 且要求停服。
7. ✅ 最小告警：5xx 率、在线数为 0、磁盘超阈值写 `relay.alert` 日志，可选 webhook；不做通知平台集成。
8. ✅ P1 收尾：注册页 403 文案与「关闭后一律 403」一致；审计对象类型补 `user`。
9. 性能证据：1 万家庭 / 3 万设备下设备搜索最差一轮 P95 约 26ms（阈值 500ms），脚本 `npm run bench:admin-search` 可复跑。

### P3 — 完善体验

1. ✅ 改密（校验旧密码、至少 12 位、递增 `token_version`）；⬜ 管理员新建 / 停用后台页面（当前用 `npm run admin:create` 与直接改库）。
2. ⬜ 导出（CSV）与更多筛选维度；设备搜索已落地，不做业务数据查看 / 导出。
3. ⬜ 多实例预留：在线状态查询接口与 Redis 路由对齐（与现有单实例限制同步演进）。
4. ⬜ 云资源计费：改 env 后 `envFallback` 会显示新值，但生效值仍是首次种子值；需要把「展示的 env 初值」与「实际生效值」拆开或明确标注。
5. ⬜ 云资源计费：`update_usage_pricing` 审计的前后值只有价格 / 额度，不带 `default` / `settings` / `env` 来源；排查时需回查 settings 来源键。
6. ⬜ 云资源计费：直接删除 settings 行再重启会重新种子；与页面「清空」（写空行、保持 `none`）语义不同，后续需在后台或运维文档中明确区分。

### 明确未实现（不要在文档/对外介绍里说成已完成）

| 能力 | 现状 | 说明 |
| --- | --- | --- |
| 云资源页 / 云资源统计 | v1.21 已实现 | SOE 评测 / 一句话 ASR / 流式 ASR / TTS 四个服务端入口的计量、估算金额、免费额度、家庭明细 / 排行与 CSV；LLM / 存储 / 带宽未接入。单实例 + 本机 SQLite 暂无云主机 / 对象存储 / 带宽口径可统计 |
| 备份页 / 定时备份 | 备份页已实现（只读）；定时备份未实现 | `GET /admin/api/backups` 只读展示清单与状态；定时执行仍需部署层 cron 调 `npm run backup`，后台不做调度 |
| 告警 / 通知 | 最小告警已实现；通知平台未实现 | 5xx 率、在线为 0、磁盘阈值、备份失败只写 `relay.alert` 结构化日志，可选 `ALERT_WEBHOOK_URL`；不接短信 / 邮件 / 通知平台，无告警确认或静默管理 |
| 操作事务日志 | 未实现 | 现有 `admin_actions` 只记管理员操作，不是业务数据的事务流水 |
| 管理员新建 / 停用页面、CSV 导出 | 未实现 | 用 `npm run admin:create` 与直接改库替代 |
| 多实例 / 多副本 | 未实现 | `Hub` 在线状态在进程内存，需单实例部署 |

## 10. 代码改动清单（v1.20）

```
server/src/
  auth/
    admin.ts              # 管理员鉴权工厂：校验 JWT 版本并查 admins 表
    admin-token.ts        # HMAC-SHA256 JWT 签发 / 校验；载荷含 ver（token_version）
    middleware.ts         # 设备鉴权；解析 x-client-version / x-client-platform
  db/
    index.ts              # admins 补 token_version；阶段二搜索 / 诊断索引；老库自动 ALTER
    repository.ts         # 管理员、家庭列表/详情/用量、设备搜索、诊断过滤、概览、设置、审计
  relay/
    hub.ts                # listOnline() / onlineByDevice() / closeFamily(4003) / closeDevice(4004) / 运行计数
  observability/
    relay-stats.ts        # 连接 / 消息 / 媒体字节 / 配对计数与 60 秒固定容量环形窗口
    alerts.ts             # 最小告警：5xx 率、在线为 0、磁盘阈值；结构化日志 + 可选 webhook
    metrics.ts            # 新增 windowTotals()（5xx 率与 P95 统一口径）
  backup/
    manifest.ts           # 备份清单类型与只读读取（latest.json / 最近 5 次）
  routes/
    admin-auth.ts         # login / logout / me / password；登录成败与登出审计
    admin-console.ts      # overview / families / devices / usage / detail / 编辑 / revoke / kick / config / actions / backups
    observability.ts      # GET /admin/api/observability
    diagnostics.ts        # level / topic / deviceId / q 过滤
    auth.ts               # 注册按同一份解析判断开关；关闭后一律 403；配对成功 / 失败计数
    desktop.ts            # WS 握手读取 version / platform 并落库
  registration.ts         # 注册开关与邀请码解析 / 加密存储
  app.ts                  # 注册后台 / 观测路由；挂载 admin-ui；启动告警检查
  config.ts               # adminUiDir、告警配置（ALERT_*）
server/admin-ui/          # 零构建静态单页：家庭 / 设备搜索 / 注册 / 审计 / 指标 / 语音 / 诊断 / 备份
server/scripts/
  admin-create.ts         # 交互式引导创建管理员（tsx 运行）
  backup.ts               # 数据库 + recordings/ 一起备份，写清单；容器内编译为 dist/server/scripts/backup.js
  bench-admin-search.ts   # 1 万家庭 / 3 万设备搜索基准（HTTP 注入，可复跑）
server/test/
  admin.test.ts           # 鉴权、只读接口、在线状态 / 版本、编辑、吊销 / 踢线、注册开关、审计、指标、老库迁移
  admin-p2.test.ts        # 设备搜索、家庭用量、诊断过滤、观测计数、备份、告警、P1 文案
src/main/cloudsync/
  index.ts                # 请求头与 WebSocket query 上报版本 / 平台
  tunnel.ts               # WS 握手携带 version / platform
src/mobile/src/lib/
  version.ts              # 读取原生 APK versionName（浏览器预览用兜底值）
  native.ts               # platformLabel()
  transport.ts / sync.ts  # 同步与配对请求上报版本 / 平台
src/mobile/src/screens/SettingsScreen.tsx  # 复用版本常量
package.json             # admin:create / backup / bench:admin-search 脚本；@fastify/static 依赖
server/Dockerfile        # 镜像内拷贝 admin-ui 与 scripts，编译 backup.js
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

## 11. 明确不做（本版边界）

- 不做业务数据（打卡、账目、作品图）的后台查看与导出——服务端本就不落盘。
- 不做物理删除家庭 / 用户 / 设备，不做一键备份恢复。
- 不做家庭账号的注册审核流、不做邮件通知；注册只有开 / 关两态，不做「仅邀请码注册」。
- 不做多管理员角色细分（超级管理员 / 只读管理员），P3 再议。
- 不在后台提供数据库直连式的 SQL 控制台。
