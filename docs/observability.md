# 腾讯云可观测分批接入方案

[返回文档索引](README.md)

## 1. 目标与边界

GrowBuddy 的可观测接入先解决三类问题：**服务端是否在线、接口是否慢或失败；各端是否白屏、JS 报错、请求超时；关键版本、平台、设备与异常是否能按标签检索到**。

必须守住现有隐私边界：作品照片、作业图片、书桌画面、孩子姓名、日记/点评正文、账号令牌、API Key、密码与家庭标识，默认不进入可观测上报。RUM/APM 只上报技术错误、性能指标、匿名设备会话 ID、版本与平台标签；业务数据仍留在本机，中继服务也不落盘业务内容。

## 2. 现状盘点

| 端 | 当前形态 | 现有可观测能力 | 当前状态 |
| --- | --- | --- | --- |
| 云端中继服务 | Fastify + Node 22，Docker Compose 部署 | Fastify 控制台日志；健康检查 `/health`；账号库与在线状态在进程内 | 已补本地指标：路由级 P50/P95/P99、错误数、在线设备；**阶段二新增 Hub 连接 / 消息 / 媒体字节 / 配对计数、`/admin/api/observability`、最小告警**；APM 开关默认关闭，打开后才输出结构化日志 / OTLP |
| 桌面渲染层 | Electron Renderer + React | 已接 RUM Web SDK；`error` / `unhandledrejection` / bootstrap 异常仍转入主进程日志 | 已接入：JS 错误、Promise 异常、接口测速、静态资源测速、SPA PV；后续补页面切换事件 |
| 桌面主进程 | Electron Main + electron-log | 按天写本地日志；崩溃转储在 `crashDumps/`；渲染异常转主进程 | 已补本地脱敏诊断包：版本、运行环境、数据库完整性、启动耗时与 warn/error 模板摘要；应用不自动上传 |
| 手机/平板 H5 | Capacitor WebView + React | 已接 RUM Web SDK；`ErrorBoundary`、请求超时/离线错误分类、版本与平台请求头保留 | 已接入：WebView 内 JS 错误、接口测速、页面 PV；原生崩溃能力待后续评估 |
| 电视 Web 预览 | React Web（`src/tv/`，浏览器演示/预览用） | 已接 RUM Web SDK；`apiGet/apiPost` 统一捕获连接失败 | 已接入：加载失败、轮询失败、连接电脑超时、静态资源与接口测速。电视端实际运行的是原生 APK（`android/tvapp/`），原生监控未接 |
| Android 原生壳 | Capacitor Android 工程 | 原生插件只做状态栏、返回键、屏幕时间、更新安装 | 第二阶段评估原生 Android 监控；当前先复用 WebView 侧错误与接口指标 |

### 2.1 中继进程内观测与最小告警（v1.20 阶段二，已落地）

不引入 Prometheus / Redis，也不做跨实例聚合；所有计数保存在单个进程内存，重启清零。

| 能力 | 说明 | 落点 |
| --- | --- | --- |
| 连接数 | 当前 / 峰值 / 累计建连 / 已关闭 | `RelayStats`，Hub attach 与真实 close 时计数 |
| 在线数 | 当前 / 峰值家庭与设备，由 Hub 在连接变化后同步 | `RelayHub.syncOnline()` |
| 消息数 | 收 / 发累计，以及最近 60 秒固定容量环形窗口（60 个秒桶） | `DesktopConnection` 文本帧收发时计数 |
| 媒体字节 | 上传 / 下载 / 合计；上传结束与每个下载分片累加 | `DesktopConnection` 媒体传输 |
| 配对 | `/v1/pair` 成功 / 失败 / 成功率 | `routes/auth.ts` |
| HTTP | 近 10 分钟请求数、5xx 率、P50 / P95 / P99；累计值仍在 `/admin/api/metrics` | `HttpMetrics.windowTotals()` |
| 查询入口 | `GET /admin/api/observability`（管理员）；指标页展示当前 / 峰值在线、每分钟消息、5xx 率、P95 | `routes/observability.ts` |
| 结构化事件 | `relay.ws.connection`（建连 / 断开）、`relay.admin.action`（后台写操作、登录 / 登出） | Fastify 日志 |
| 最小告警 | 5xx 率、在线数为 0、数据目录磁盘使用率超阈值（10 分钟窗口 + 持续 10 分钟）→ `relay.alert`；备份失败事件 → `backup_failed` 告警；可选 webhook | `observability/alerts.ts` |

告警边界：指标类使用 10 分钟滑动窗口，条件需连续成立 10 分钟且窗口内请求数 ≥50（硬下限）才触发；阈值比较为严格大于，5% 边界不触发。触发后保持 active，连续 3 次健康检查才 resolved，期间不重复通知。事件类（备份失败）立即触发。默认只写结构化日志；`ALERT_WEBHOOK_URL` 配置后才额外 POST 同一份 JSON，失败只记日志。同类告警默认冷却 10 分钟；不接短信 / 邮件 / 通知平台，不做告警确认、静默与升级策略。窗口、持续时长、阈值与冷却时间可用 `ALERT_WINDOW_SECONDS` / `ALERT_SUSTAIN_SECONDS` / `ALERT_5XX_RATE` / `ALERT_MIN_REQUESTS` / `ALERT_DISK_PERCENT` / `ALERT_ONLINE_ZERO` / `ALERT_COOLDOWN_SECONDS` 调整。

### 2.2 云资源用量计量（v1.21 一期，已落地）

除技术指标外，服务端对**会产生腾讯云费用**的四个语音入口做旁路计量，用于成本核对；不影响中继协议，也不改客户端 schema。

| 入口 | 计量单位 | 口径 |
| --- | --- | --- |
| SOE 评测 | 次 | 成功 / 失败 / 超时 / 重试都按实际发出的上游请求累加 |
| 一句话 ASR | 秒 | 按上传音频秒数向上取整；失败与超时同样计入；缺时长 `seconds=0` 并标记 `duration_missing`，不伪造秒数；接口返回 422 + `retryable:false` |
| 流式 ASR | 会话 | 一次 WebSocket 会话只计 1 次，不按分片累加 |
| TTS | 字符 | 按实际发到上游的字符数；固定话术缓存命中单独计数、不计费 |

- 每次调用写 `usage_events`，同时按天 / 资源 / 家庭 / 结果累加到 `usage_daily`；后台 `GET /admin/api/usage` 只读聚合表。
- `calls` / `seconds` / `characters` / `success` / `failure` / `timeout` / `rate_limited` / `cache_hits` / `duration_missing` 独立成列，不复用合并用量。
- 计量结果按 `success / failure / timeout / rate_limited / not_configured` 分类；本地频控与上游限流都按 1 次调用计，未配置密钥 `calls=0`，客户端参数校验失败不入库。
- **隐私边界**：只记计数、结果、错误码、家庭 / 设备 ID 与时间；不记音频、识别文本、提示词、令牌。原始 `familyId` 只在服务端内部使用，后台筛选走 HMAC 截断的 `familyKey`；页面 / URL / CSV / 结构化日志都不出现原始 `familyId`，家庭明细只显示家庭名，不返回主账号邮箱。
- 费用是**估算值**：单价与每月免费额度由管理员在后台「云资源」页配置；env `USAGE_PRICE_*` / `USAGE_QUOTA_*` 只作为首次种子，未设置时首次启动写出厂产品价 SOE 0.01 / ASR 0.001 / 流式 0.02 / TTS 0.0001、免费额度 0。启动只补缺失键，用户清空后保持未配置，不回落到默认价；金额内部以整数分计算，单价未配置时只显示用量，金额显示「—」。
- `usage_events` 与 `usage_daily` 都保留 180 天（每小时同一事务清理）；备份脚本的数据库快照包含这两张表，清单写 `usageEvents` / `usageDaily` 行数。
- 结构化日志：后台改价写 `relay.admin.action`（`action=update_usage_pricing`），只带管理员 ID 哈希与动作，不写价格之外的业务内容。

## 3. 控制台资源规划

已在广州地域创建业务系统 `growbuddy`，业务系统 ID 为 `rum-WYsq4WhGOj1Z7b`。RUM 应用清单如下：

| 资源 | 名称 | 应用 ID | 上报 ID | 用途 |
| --- | --- | --- | --- | --- |
| 业务系统 | `growbuddy` | — | `rum-WYsq4WhGOj1Z7b` | 广州地域，统一管理 GrowBuddy 各端 RUM 应用 |
| RUM 应用 | `growbuddy-desktop-web` | `160363` | `O59n8tQ98bznjp38Lj` | Electron 渲染层 |
| RUM 应用 | `growbuddy-mobile-web` | `160364` | `p0LJeskmaQGJoqXX4V` | Android WebView / 手机浏览器预览 |
| RUM 应用 | `growbuddy-tv-web` | `160365` | `p0LJWFkmaQGxPr8yJZ` | 电视 Web 预览（原生电视端未接 RUM） |

后续仍需在 APM 与 CLS 创建：

| 资源 | 名称建议 | 用途 |
| --- | --- | --- |
| APM 应用 | `growbuddy-relay` | 云端中继服务链路、错误请求、慢请求、实例信息 |
| CLS 日志集 | `growbuddy` | 统一存放服务端、桌面主进程、移动端诊断日志 |
| CLS 主题 | `relay-server` | Fastify/Node 结构化日志 |
| CLS 主题 | `desktop-main` | Electron 主进程错误、崩溃、同步与更新事件 |
| CLS 主题 | `client-rum-error` | 各端 RUM 自定义错误与业务诊断事件（可选） |

统一 Resource / 标签：

- `service.name`：服务或应用名，使用小写字母、数字和 `-`。
- `service.version`：应用版本，例如 `1.20.2`。
- `client.platform`：`windows`、`macos`、`android`、`tv-web`、`web-preview`。
- `client.channel`：`desktop`、`mobile`、`tv`、`relay`。
- `env`：`dev`、`staging`、`prod`。
- `device.session.id`：只使用随机会话 ID，不使用孩子姓名、邮箱、手机号或家庭账号明文。

## 4. 分批接入路线

### 当前落地状态（2026-12-19）

| 批次 | 范围 | 状态 | 本地落点 |
| --- | --- | --- | --- |
| 控制台 RUM | 广州地域业务系统与 3 个 Web 应用 | 已创建，运行中 | 业务系统 `rum-WYsq4WhGOj1Z7b`；应用 ID 与上报 ID 见第 3 节 |
| 桌面渲染层 RUM | Electron Renderer React | 已接入，类型检查与构建通过 | `src/shared/rum.ts`、`src/renderer/src/main.tsx` |
| Mobile H5 RUM | Capacitor WebView / 浏览器预览 | 已接入，类型检查与构建通过 | `src/shared/rum.ts`、`src/mobile/src/main.tsx` |
| TV Web RUM | 电视 Web 预览（React；原生电视端未接） | 已接入，类型检查与构建通过 | `src/shared/rum.ts`、`src/tv/main.tsx` |
| 中继服务 APM/CLS | Fastify/Node 链路、日志、指标 | 本地指标与观测接口已接入；APM 可选（默认关闭） | `server/src/observability/*`、`server/src/routes/metrics.ts`、`server/src/routes/observability.ts`；`APM_ENABLED=false` 时不产生任何上报 |
| 桌面主进程崩溃/错误 | Electron Main | 已补本地脱敏诊断包 | `src/main/diagnostics/*`；托盘 / 家长中心「导出诊断包」，只在本机保存 |

### 第 0 步：控制台准备（不改代码）

1. RUM 桌面 Web、移动 Web、电视 Web 三个应用已创建完成，上报 ID 见上文清单。
2. 在 APM 创建业务系统与 Node 应用，选择 OpenTelemetry 协议，记录接入点、Token、服务名。
3. 在 CLS 创建日志集与主题，准备写入凭证；凭证只放服务端环境变量或部署密钥，不写入仓库。
4. 确认地域、保留周期、采样率与上报量告警，避免家庭项目长期产生不必要费用。

### 第 1 批：云端中继服务（优先）

服务端是唯一公网入口，先把可用性、接口耗时、错误率和在线设备状态看清。

**接入点：** `server/src/index.ts`、`server/src/app.ts`、`server/src/config.ts`、`server/docker-compose.yml`。

**建议动作：**

1. Node 应用按 OpenTelemetry-JS 方案接入 APM；自动埋点覆盖 HTTP 请求、错误与耗时，服务名使用 `growbuddy-relay`。
2. 在应用启动前加载 instrumentation，确保 Span 上下文先于业务代码初始化。
3. 把 Fastify 日志改成结构化 JSON，至少包含 `timestamp`、`level`、`msg`、`route`、`statusCode`、`latencyMs`、`familyIdHash`、`deviceType`、`errorCode`、`traceId`、`spanId`。
4. 保留现有 `/health`，补充启动时间、版本、在线家庭数、设备数、WebSocket 连接数等只读运行指标。
5. 关键业务事件只上报计数与结果，不上传业务快照：注册、配对、登录、桌面上线/离线、同步清单、同步操作、媒体转发、管理员操作。
6. Docker Compose 通过 `environment` 注入 OTLP endpoint、Token、服务名、实例名；本地开发默认关闭上报。

**验收标准：**

- `/health` 与若干真实接口能在 APM 看到请求量、平均耗时、错误率。
- 错误链路能关联到 CLS 日志中的 `traceId`。
- 重启容器后实例名、版本、环境标签正确出现。
- 日志中不出现明文令牌、密码、孩子业务数据。

### 第 2 批：桌面渲染层 RUM

**接入点：** `src/shared/rum.ts`、`src/renderer/src/main.tsx`，后续可补 `App.tsx` 的页面切换事件。桌面渲染层已接入 RUM。

**已落地动作：**

1. RUM Web SDK 在 React 渲染前初始化，避免漏掉首帧前错误。
2. 固定标签：`ext1=desktop`、`ext2=navigator.platform`、`ext3=env`，版本取 `APP_VERSION`（由 `package.json` 注入，当前 `1.20.2`；电视端 Web 预览仍硬编码 `1.15.7`，待统一）。
3. 开启接口测速、静态资源测速、SPA PV；关闭接口请求参数、返回体、请求头/响应头采集。
4. URL 中的敏感 query 参数会在 `beforeRequest` 与 `beforeReportSpeed` 中剥离。
5. 设置 `VITE_RUM_ENABLED=false` 可完全关闭本地上报；SDK 初始化失败只输出警告，不阻塞应用启动。

**待补充动作：**

1. 复用现有 `reportError`，把已捕获的 `error`、`unhandledrejection`、bootstrap 异常同时送 RUM 自定义事件。
2. 标签带上是否 Electron 原生环境、打包渠道与真实应用版本。
3. 接口测速覆盖局域网同步、云端中继、AI 网关与电视桥接请求。

**验收标准：**

- 能看到首屏加载、JS 错误、Promise 异常、接口失败与慢请求。
- 错误堆栈不含孩子姓名、作品正文、图片二进制或令牌。
- 手动触发一次异常后，RUM 列表可按版本与平台过滤。

### 第 3 批：手机/平板 WebView 与电视 Web

**接入点：**

- Mobile：`src/mobile/src/main.tsx`、`src/mobile/src/App.tsx`、`src/mobile/src/lib/transport.ts`。
- TV：`src/tv/main.tsx`、`src/tv/App.tsx`、`src/tv/api.ts`。

**已落地动作：**

Mobile 与 TV 已通过 `src/shared/rum.ts` 接入独立 RUM 应用，入口分别为 `src/mobile/src/main.tsx`、`src/tv/main.tsx`。

1. Mobile 与 TV 使用独立上报 ID，电视轮询和手机同步错误不会混在同一应用里。
2. Mobile 标签复用现有 `platformLabel()` 与 `loadMobileVersion()`，区分 `android` 与 `web` 预览。
3. TV 固定标签 `platform=tv-web`，渠道为 `tv`。
4. 开启接口测速、静态资源测速、SPA PV；关闭接口请求参数、返回体、请求头/响应头采集。

**待补充动作：**

1. TV 标签补充连接电脑状态、当前页面（今日/成长/作品/史诗待确认）。
2. 在统一请求封装里记录接口耗时、离线/超时/桌面未就绪错误码；不记录令牌与媒体内容。
3. `ErrorBoundary` 捕获的渲染错误补报 RUM 自定义事件。

**验收标准：**

- Mobile 配对失败、同步超时、媒体下载失败能在 RUM 聚合。
- TV 轮询失败、电脑未就绪、页面加载异常能单独筛选。
- WebView 页面跳转/PV 与接口测速数据可在控制台查看。

### 第 4 批：桌面主进程与原生崩溃

**接入点：** `src/main/logger.ts`、`src/main/index.ts`、preload 桥接类型。

**建议动作：**

1. 第一阶段不把全部本地日志上传；只上报 `error`、致命异常、崩溃事件、启动失败、同步/WebSocket 断线、自动更新失败、AI 调用失败。
2. 上报前做字段白名单与脱敏：保留错误类型、消息摘要、堆栈、版本、平台、架构、模块名；去掉文件路径中的用户名、数据库路径、作品文件名与媒体路径。
3. 主进程异常通过现有受控桥接进入统一诊断模块；渲染层不直接访问上报凭证。
4. 评估 Electron 崩溃转储上报策略；崩溃转储体积大且可能含本地路径，默认先只保留本机，必要时手动导出。
5. Android 原生崩溃待确认腾讯云 RUM App 监控开白或其他原生方案后，再进入第二阶段。

**验收标准：**

- 主进程关键失败事件可在 CLS 按模块、版本、平台检索。
- 正常 info 日志仍只留本机，不产生持续上报流量。
- 关闭可观测后，应用仍可离线运行。

## 5. 统一埋点清单

### 服务端指标

| 指标/事件 | 类型 | 标签 | 说明 |
| --- | --- | --- | --- |
| `relay.http.request` | 指标 | `route`、`method`、`statusCode`、`deviceType` | HTTP 请求数、耗时、错误数 |
| `relay.ws.connection` | 事件（已落地） | `state`、`familyIdHash`、`deviceIdHash` | 桌面 WebSocket 建连 / 断开；ID 只写 SESSION_SECRET 加盐哈希前缀，不写原始值 |
| `relay.pair.result` | 计数（已落地） | 无独立事件 | 配对成功 / 失败计入 `observability.pairing` |
| `relay.sync.manifest` | 指标 | `result`、`durationMs` | 同步清单拉取 |
| `relay.sync.ops` | 指标 | `result`、`opCount`、`durationMs` | 同步操作提交 |
| `relay.media.forward` | 计数（已落地） | 方向、字节数 | 上传 / 下载字节计入 `observability.media`，不含文件内容 |
| `relay.admin.action` | 事件（已落地） | `action`、`targetType`、`result` | 管理后台写操作与登录 / 登出留痕 |

### 客户端事件

| 事件 | 触发位置 | 标签 | 不采集内容 |
| --- | --- | --- | --- |
| `app.boot` | 各端入口 | `version`、`platform`、`channel`、`env` | 孩子档案、家庭账号 |
| `app.error` | 错误边界 / 全局异常 | `errorType`、`module`、`version`、`platform` | 错误正文里的业务内容需脱敏 |
| `api.request` | 统一请求封装 | `path`、`result`、`durationMs`、`offline` | Authorization、令牌、媒体 Body |
| `sync.status` | 同步引擎 | `channel`、`result`、`retryCount` | 快照内容、账目明细 |
| `update.result` | 更新模块 | `fromVersion`、`toVersion`、`result` | 安装目录用户名 |
| `ai.call.result` | AI 网关 | `result`、`durationMs`、`modelTier` | 提示词、点评正文、API Key |

### 成长教练（v1.18，本地日志，不上传）

教练日志统一由 `src/main/assistant/coach.ts` 的 `logCoachEvent` 写入当天 `main-YYYY-MM-DD.log`，字段白名单：`trigger`、`childId`、`source`、`latencyMs`、`provider`、`model`、`reason`、`priority`、`date`、`slot`、`cards`、`via`、`parseFail`、`insightId`、`taskId`、`deviatedMs`、`suppressedDownranked` 与各指标数值；不写姓名、对话正文、图片与 Key。

| 事件 | 说明 |
| --- | --- |
| `coach.gen.call` | 一次模型调用（解析失败率分母） |
| `coach.gen.parse_fail` | JSON / 字段 / 数字校验失败，与降级独立计数 |
| `coach.gen.fallback` | 本次卡片使用本地模板 |
| `coach.gen.skip` | 开关关闭或降频导致未评估 |
| `coach.evaluate` | 一次评估的卡片数与 `suppressedDownranked`（28 天曝光 ≥20 且零采纳被跳过的触发，不落库） |
| `coach.card.created` / `exposed` / `opened` / `adopted_task` / `adopted_reminder` / `snoozed` / `dismissed` | 卡片生命周期 |
| `coach.notify.sent` / `coach.notify.suppressed` | 发送成功与抑制（抑制不计入频次） |
| `coach.notify.disabled` | 教练通知由开转关（append-only 事件同时写 settings） |
| `coach.weekly.summary` | 每周日 07:30 输出一次本地汇总 |

对应 8 个指标口径如下（均从 `settings.assistant.coach` 与 `insights` 复算，计数实现见 `src/shared/ai/coach/stats.ts`）：

1. 曝光→打开：打开卡片数 / 曝光卡片数（曝光 = 可见面积 ≥50% 且连续 1 秒，切页或滚出视口重新计时）；主口径为合并打开率，另按 `exposedVia` / `openedVia` 拆出两个子口径：卡片曝光后打开率（`openRateByCard`）与通知直点打开率（`openRateByNotification`，分母为发出通知的卡片数），周报同时输出三者；
2. 采纳率：采纳任务或提醒的卡片数 / 曝光卡片数；
3. 采纳任务 7 日完成率：只认 `task_runs.status=done`，起点为 `assistant_tasks.createdAt`；`data.coach.adoptedAt` 偏差 >5 分钟时写 `deviatedMs`；
4. 3 天未打卡孩子 48 小时恢复率：按 R1「每孩首触发」只取每个孩子最早送达的 `inactive_3d` 卡片，观察起点取 `exposedAt` 与 `notifiedAt` 的较早者（都没有则用卡片 `at`），48 小时内有非补卡打卡即算恢复；
5. 通知关闭率：只算 `coach.notify` true→false 的 append-only 事件；教练总开关与助手总开关关闭单独计数；
6. 降级率：模板卡片数 / 生成次数；
7. 解析失败率：解析失败次数 / 模型调用次数；
8. 每户每日通知条数：只计 `coach.notify.sent`，抑制与系统权限拒绝不计。

日志按天切分，保留 30 天（`src/main/logFiles.ts`）；灰度期每周复盘可在「小芽助手 → 模型 → 成长教练」点「选择位置并导出」，把最近 7 天 `main-*.log` 复制到用户选择的目录（不写死临时目录）。

## 6. 隐私与脱敏规则

1. **禁止上报：** 孩子姓名、昵称、头像、照片、作品视频、作业内容、成绩单、日记、AI 对话正文、身体指标、零花钱明细、密码、设备令牌、API Key、家庭邮箱明文。
2. **允许使用：** 随机设备会话 ID、版本号、平台、架构、环境、匿名化后的家庭/设备哈希、错误类型、堆栈摘要、接口路径、耗时与结果码。
3. **错误堆栈处理：** 去掉本机用户目录前缀、数据库文件名、作品路径；堆栈只保留模块与函数名。
4. **请求处理：** URL query 中的 token 必须移除；请求头不采集 Authorization、Cookie；媒体 Body 不进入日志。
5. **关闭开关：** 本地配置或环境变量可关闭客户端上报；关闭后不能影响离线功能。
6. **采样：** 生产环境对普通访问按比例采样；错误、崩溃、配对失败、同步失败优先保留。

## 7. 配置说明

### 客户端 RUM

- 当前三端公开上报 ID 集中在 `src/shared/rum.ts`；未配置上报 ID 时 SDK 不初始化。
- 如需本地调试或演示时完全关闭上报，在对应 Web 构建环境设置 `VITE_RUM_ENABLED=false`。
- RUM 上报域名固定为 `https://rumt-zh.com`；三端标签分别使用 `desktop`、`mobile`、`tv`。
- 公开上报 ID 不属于密钥，可以随前端构建产物分发；令牌、密码、孩子业务资料仍禁止上报。

当前已使用的客户端上报 ID：

```env
# 桌面渲染层
RUM_APP_ID_DESKTOP=O59n8tQ98bznjp38Lj
# Mobile WebView / 浏览器预览
RUM_APP_ID_MOBILE=p0LJeskmaQGJoqXX4V
# 电视 WebView
RUM_APP_ID_TV=p0LJWFkmaQGxPr8yJZ
RUM_HOST_URL=https://rumt-zh.com
```

### 服务端 APM / CLS（可选，默认关闭）

服务端凭证只通过 `.env` 或 Docker 环境变量注入，不写入仓库；以下占位键已补到 `server/.env.example` 与 `server/.env.production.example`：

```env
# APM 开关：默认 false，本地 /admin/api/metrics 始终可查
APM_ENABLED=false
# 打开后每 N 秒输出结构化指标日志；配置 metrics endpoint 才推送 OTLP
APM_EXPORT_INTERVAL_SECONDS=60
OTEL_EXPORTER_OTLP_METRICS_ENDPOINT=<apm-metrics-endpoint>
OTEL_SERVICE_NAME=growbuddy-relay
OTEL_RESOURCE_ATTRIBUTES=env=prod
OTEL_EXPORTER_OTLP_HEADERS=token=<apm-token>

# CLS 日志（可选，接入结构化日志时启用）
CLS_ENDPOINT=<cls-endpoint>
CLS_TOPIC_ID=<cls-topic-id>
CLS_SECRET_ID=<cls-secret-id>
CLS_SECRET_KEY=<cls-secret-key>
```

- `.env.local` 已在仓库外使用；不要把真实 APM Token、CLS Secret Key 提交到 Git。
- 本地开发默认应关闭服务端上报，避免把调试日志发送到生产可观测平台。

### 服务端最小告警（阶段二，默认开启日志）

```env
ALERT_ENABLED=true
# 留空只写结构化日志；填写后额外 POST 同一份 JSON
ALERT_WEBHOOK_URL=
ALERT_INTERVAL_SECONDS=60
ALERT_5XX_RATE=0.05
ALERT_WINDOW_SECONDS=600
ALERT_SUSTAIN_SECONDS=600
ALERT_MIN_REQUESTS=50
ALERT_DISK_PERCENT=85
ALERT_ONLINE_ZERO=true
ALERT_COOLDOWN_SECONDS=600
```

- 告警只写 `relay.alert` 结构化日志；未配置 webhook 时不产生任何外部请求。
- 在线为 0 需连续 10 分钟成立才告警，避免启动瞬间与夜间短暂离线误报；夜间长期无人使用如需静默，可设 `ALERT_ONLINE_ZERO=false`。
- 备份失败由 `latest-status.json` 事件触发，同一失败只报一次，备份恢复成功后发 resolved；后台「备份」页同时展示失败时间与原因。
- 磁盘使用率通过 `statfs` 读取 `DATA_DIR` 所在分区；读取失败时跳过该项，不影响其他告警。

## 8. 排障对照

| 现象 | 优先查看 |
| --- | --- |
| 手机提示电脑离线 | 服务端 `relay.ws.connection`、桌面 WebSocket 状态、Mobile `api.request` 错误码 |
| 电视看板空白 | TV RUM 首屏性能、`apiGet` 失败、电脑 TV Link 模块日志 |
| 桌面启动后白屏 | 桌面 RUM bootstrap/JS 错误、主进程 `app.boot` 与渲染异常 |
| 同步慢或操作失败 | 服务端 `/v1/sync/*` 链路耗时、Mobile/桌面 `sync.status`、错误码 |
| 更新失败 | 客户端 `update.result`、下载 URL 结果、主进程 updater 日志 |
| AI 调用失败 | AI 网关 `ai.call.result`、模型等级、耗时与错误类型；不上传提示词 |

## 9. 后续落地顺序

1. 服务端接 APM 与结构化日志，跑通 `/health` 和一次真实配对/同步。
2. 补充桌面渲染层、Mobile、TV 的自定义错误事件与页面切换事件。
3. 评估桌面主进程错误/崩溃上报策略，先只上传失败事件与脱敏堆栈。
4. 服务端业务指标与告警：v1.20 阶段二已完成进程内连接 / 消息 / 媒体 / 配对计数与最小告警；跨实例聚合与通知平台对接仍待后续。
5. 最后评估 Android 原生壳崩溃、冷启动与帧率监控。

## 10. 本地验证记录

- `npm run typecheck`：通过。
- `npm run build:mobile`：通过，Mobile 产物已包含 `p0LJeskmaQGJoqXX4V`。
- `npm run build:tvweb`：通过，TV 产物已包含 `p0LJWFkmaQGxPr8yJZ`。
- `npm run build`：通过，桌面渲染产物已包含 `O59n8tQ98bznjp38Lj`。
- 桌面端二次打包并覆盖安装后，`D:\GrowBuddy\resources\app.asar` 已检索到桌面上报 ID、`rumt-zh.com`、`aegis` 与 `initRum`；应用进程已重新启动。
- 2026-12-07 23:30 左右初次复查控制台：桌面应用 `growbuddy-desktop-web` 显示“请求量 0 / 暂无数据”；随后确认运行中的安装包与进程均已更新。
- 2026-12-07 23:41 左右二次复查控制台：桌面应用 `growbuddy-desktop-web` 已收到 **2 条请求量**，说明 Electron 渲染层 RUM SDK 已成功连通腾讯云上报链路；当前样本量仍很少，后续需在桌面渲染进程 DevTools Network 中继续观察 `/collect`、`/collect/events`、`/speed` 等请求及返回码，确认错误、接口测速与 PV 数据是否持续上报。

- 2026-12-17：中继服务补本地路由耗时指标（P50/P95/P99）与可选 APM 开关；桌面主进程补脱敏诊断包。`npm run typecheck`、`npm test`、`npm run server:test`、`npm run server:build` 与 `npm run verify` 均通过。
- 2026-12-17（阶段二）：新增 `relay-stats` / `alerts` / `/admin/api/observability`，指标页补当前 / 峰值在线、每分钟消息量、5xx 率与 P95；`server/test/admin-p2.test.ts` 覆盖计数、环形窗口、告警冷却与 webhook。1 万家庭 / 3 万设备搜索基准 `npm run bench:admin-search`：3 轮 × 3000 样本，最差 P95 约 26ms（阈值 500ms）。

参考官方资料：Node.js 通过 OpenTelemetry-JS 接入 APM；Web RUM 通过 `aegis-web-sdk` 按控制台生成的版本接入；APM 与 CLS 可通过 `traceId`、`spanId` 做日志关联。RUM 403 通常来自页面域名校验或上报 ID/地域域名不匹配；非 Web 应用域名校验可在应用设置中放开或填写 `*`。
