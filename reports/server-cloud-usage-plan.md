# GrowBuddy 中继服务「云资源用量统计」可行性方案

> 范围：只分析 `server/`（云端中继）侧产生的**外部云调用**用量，不含桌面端主进程自己直连大模型 / 语音的调用。
> 结论先行：**可行性成立，建议一期按「新增服务端聚合计数表」落地，不做外部服务、不做计费折算**。一期工作量约 2–2.5 人日，二期 1–1.5 人日。
> 本文只做方案，不改仓库代码；文中的行号对应当前仓库快照（分支 `trae/agent-8f1c46b85d002524`）。

---

## 0. 一个必须先纠正的前提

任务描述里提到「像现有 `relay.ws.connection` 那样做 HMAC 哈希」。**代码里并不存在 `relay.ws.connection` 指标，也不存在任何 `familyIdHash` 实现。**

- 全仓检索 `relay.ws|familyIdHash|deviceIdHash`，只命中 3 处，全部在文档里：
  - [observability.md](file:///workspace/growbuddy-r37uavyx/docs/observability.md#L82)（结构化日志字段建议，未实现）
  - [observability.md](file:///workspace/growbuddy-r37uavyx/docs/observability.md#L171)（指标清单，未实现）
  - [observability.md](file:///workspace/growbuddy-r37uavyx/docs/observability.md#L276)（排障表引用）
- 代码侧现有标识处理是：设备令牌只存 SHA-256（[tokens.ts](file:///workspace/growbuddy-r37uavyx/server/src/auth/tokens.ts#L8)），`familyId` / `deviceId` 在库内是明文主键（[db/index.ts](file:///workspace/growbuddy-r37uavyx/server/src/db/index.ts#L111-L139)），日志里写的是明文 `deviceId` / `familyId`（[speech.ts](file:///workspace/growbuddy-r37uavyx/server/src/routes/speech.ts#L227-L228)）。

**影响：**「照抄现有做法」这条路不存在，哈希方案需要从零定义（第 4 节给结论）；同时这也说明 `docs/observability.md` 与实现已经脱节，属于本次要顺手修的文档债。

---

## 1. 现状盘点：会产生外部云调用的入口

### 1.1 全量入口清单

`server/src` 里对外发起的网络请求只有三类（`grep https://|wss://|fetch(` 只命中 4 处有效调用点），全部集中在 SOE / ASR / TTS：

| # | 入口 | 触发路径 | 调用点（文件:行） | 云侧接口 | 计费维度 |
|---|---|---|---|---|---|
| A | 语音评测 SOE | `POST /v1/speech/poem-eval` | [speech.ts:199](file:///workspace/growbuddy-r37uavyx/server/src/routes/speech.ts#L199-L213) → [client.ts:386](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L337-L388) | `wss://soe.cloud.tencent.com/soe/api/<AppID>` | 音频时长 |
| B | 一句话 ASR | `POST /v1/voice/asr` | [voice.ts:296](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L296-L303) → [tencent.ts:203](file:///workspace/growbuddy-r37uavyx/server/src/voice/tencent.ts#L203-L212) | `asr.tencentcloudapi.com` SentenceRecognition | 音频时长 |
| C | 流式 ASR | `GET /v1/voice/asr/stream`（WS） | [voice.ts:370](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L370-L380) → [asrStream.ts:156](file:///workspace/growbuddy-r37uavyx/server/src/voice/asrStream.ts#L156-L165) | `wss://asr.cloud.tencent.com/asr/v2/<AppID>` | 音频时长 |
| D | TTS | `POST /v1/voice/tts` | [voice.ts:450](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L446-L462) → [tencent.ts:261](file:///workspace/growbuddy-r37uavyx/server/src/voice/tencent.ts#L257-L291) | `tts.tencentcloudapi.com` TextToVoice | 字符数，**每分句一次调用** |
| E | 录音存档 | `poem-eval` 内联 | [speech.ts:248](file:///workspace/growbuddy-r37uavyx/server/src/routes/speech.ts#L248-L278) | 无（本地磁盘） | 不计云用量，仅磁盘 |

**不属于「中继云调用」但需要显式排除的三类：**

| 项 | 位置 | 为什么排除 |
|---|---|---|
| 小芽手机端回合 | `/v1/sprout/listen`、`/v1/sprout/speak`（[sprout.ts:66](file:///workspace/growbuddy-r37uavyx/server/src/routes/sprout.ts#L66-L132)） | 只转发给家里的电脑，云端 ASR/TTS 由**桌面端**用家庭自己的密钥调用，中继侧看不到、也无权统计。可统计的是「转发次数/成功率」，与云用量必须分开两张表看。 |
| `voice.moderation` 内容安全 | 配置项存在于 [config.ts:122](file:///workspace/growbuddy-r37uavyx/server/src/config.ts#L122)、[admin-console.ts:571](file:///workspace/growbuddy-r37uavyx/server/src/routes/admin-console.ts#L571-L573)、页面开关 [app.js:873](file:///workspace/growbuddy-r37uavyx/server/admin-ui/app.js#L873) | **只有开关，没有任何 tms 调用实现**（全仓无 tms 请求）。不要为一个不存在的调用建指标，否则页面永远 0 且误导。 |
| 手工联调脚本 | [scripts/_asr-probe.mjs](file:///workspace/growbuddy-r37uavyx/server/scripts/_asr-probe.mjs)、[scripts/voice-stream-e2e.mjs](file:///workspace/growbuddy-r37uavyx/server/scripts/voice-stream-e2e.mjs)、[scripts/rec-e2e.ts](file:///workspace/growbuddy-r37uavyx/server/scripts/rec-e2e.ts) | 直连线上域名，绕过生产入口，真实消耗额度。计不进来，只能靠「与云账单对齐时人工扣除」。 |

### 1.2 逐入口「能不能拿到」明细

图例：✅ 可精确取得；🟡 只能近似 / 需新增取数；❌ 当前拿不到。

| 维度 | A. SOE | B. 一句话 ASR | C. 流式 ASR | D. TTS |
|---|---|---|---|---|
| 调用次数 | 🟡 HTTP 路由计数（[app.ts:41](file:///workspace/growbuddy-r37uavyx/server/src/app.ts#L41-L44)）混入 429/400/503 | 🟡 同上 | ❌ WS 升级不落 `onResponse`，**连路由计数都没有** | 🟡 路由计数 ≠ 调用次数（缓存命中、多分句） |
| 音频时长 | ✅ `(audio.length-44)/32000`，[client.ts:248](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L248-L250)；格式在 [client.ts:349](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L349-L356) 已强制 16k/16bit/单声道 | ✅ 上游 `AudioDuration`，[tencent.ts:215](file:///workspace/growbuddy-r37uavyx/server/src/voice/tencent.ts#L214-L216)（失败时只能本地估算） | 🟡 只能按累计字节 / 32000 近似，分片 1280B=40ms（[asrStream.ts:19](file:///workspace/growbuddy-r37uavyx/server/src/voice/asrStream.ts#L19)） | —（不适用） |
| 音频字节 | ✅ `audio.length` | ✅ `DataLen` | 🟡 需在 [voice.ts:391](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L383-L392) 累加 `chunk.length` | — |
| 文本字符数 | 🟡 `refText` 长度（参考文本，非用户输入） | ✅ 识别结果 `text.length`（[voice.ts:305](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L304-L307)），但这是**输出**字符数 | — | ✅ `text.length`（切句前），已记但只记 1 条 |
| 成功 / 失败 | ✅（HTTP 200 / 502） | ✅ | ❌ 只有 `onFinal` / `onError` 回调，无落点 | ✅ |
| 错误码 | ✅ `SoeError.code`（[client.ts:65](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L65-L78)、4003/4004/4007… [L81](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L81-L92)） | ✅ `VoiceError.code`（[tencent.ts:29](file:///workspace/growbuddy-r37uavyx/server/src/voice/tencent.ts#L29-L41)） | 🟡 `VoiceError` 会抛，但只回帧给终端 | ✅ |
| 耗时 | ❌ 未记（`startedAt` 都没建） | ✅ `ms` 已记 | ❌ 未记（可补首包/总时长） | ✅ `ms` 已记 |
| 发起家庭 | ✅ `auth.familyId`（成功日志有，失败日志**没有**） | ❌ 日志只有 `device` | ❌ | ❌ 日志只有 `device` |
| 发起设备 | ✅ | ✅ | ❌ | ✅ |
| 云侧 requestId | 🟡 结构体有字段但**恒为 null**（[client.ts:185](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L185)、[L223](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L221-L230)） | ✅ `requestId` | 🟡 上游不回 | 🟡 多句时只保留最后一句的 |

### 1.3 现有「有日志 / 有指标 / 完全没有」三分类

**有日志（pino 结构化，但字段不全）**

| 事件 | 位置 | 现有字段 | 缺什么 |
|---|---|---|---|
| `speech.poem-eval` | [speech.ts:225-244](file:///workspace/growbuddy-r37uavyx/server/src/routes/speech.ts#L225-L244) | deviceId, familyId, score, chars, scored, completion, fluency, pass, reason, sessionId | 音频秒数、字节、耗时、上游 requestId、passScore 生效值 |
| `speech.poem-eval failed` | [speech.ts:305-308](file:///workspace/growbuddy-r37uavyx/server/src/routes/speech.ts#L305-L308) | code, message, deviceId | familyId、音频秒数、耗时、**是否真的发出过云请求** |
| `voice asr` | [voice.ts:304-307](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L304-L307) | device, ms, requestId, chars | familyId、音频秒数、字节 |
| `voice asr failed` | [voice.ts:317](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L317) | device, code | familyId、音频秒数、耗时 |
| `voice tts` | [voice.ts:472-475](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L472-L475) | device, ms, chars, requestId | **分句数（= 真实调用次数）**、familyId、`cached` 标记 |
| `voice tts failed` | [voice.ts:485](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L485) | device, code | familyId、已成功合成的句数（云侧已扣费部分） |
| `speech.archive failed` | [speech.ts:276](file:///workspace/growbuddy-r37uavyx/server/src/routes/speech.ts#L276) | err, familyId | 与云用量无关 |

**有指标（进程内存，重启清零）**

只有一套：[HttpMetrics.record](file:///workspace/growbuddy-r37uavyx/server/src/observability/metrics.ts#L123-L155)，由 [app.ts:41](file:///workspace/growbuddy-r37uavyx/server/src/app.ts#L41-L44) 的 `onResponse` 钩子按**路由模板**聚合，经 [routes/metrics.ts:27](file:///workspace/growbuddy-r37uavyx/server/src/routes/metrics.ts#L27-L51) 暴露为 `/admin/api/metrics`。
它给出的是 `POST /v1/speech/poem-eval`、`POST /v1/voice/asr`、`POST /v1/voice/tts` 的 **HTTP 请求数 / 状态码 / P95**，语义上等于「客户端调用次数」，**不等于云调用次数**（理由见 2.2）。

**完全没有记录**

1. 流式 ASR：会话数、字节数、成功/失败/中断、首包延迟 —— 全部为零（[voice.ts:331-395](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L331-L395) 内无任何 `log`）。
2. TTS 缓存命中（[voice.ts:423-433](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L423-L433)）与 10 秒去重命中（[voice.ts:434-443](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L434-L443)）：两条路径都直接 `return`，无日志无计数，且响应体里**都返回 `cached: true`**，事后无法区分是「磁盘缓存」还是「10 秒去重」。
3. TTS 分句数：`splitSentences`（[tencent.ts:239-255](file:///workspace/growbuddy-r37uavyx/server/src/voice/tencent.ts#L239-L255)）把长文本切成 N 段，循环里每段一次云调用（[voice.ts:450-462](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L446-L462)），但只写 1 条日志、只记 1 个 `requestId`。
4. 限流拒绝量：`allow()` 的拒绝（[speech.ts:168](file:///workspace/growbuddy-r37uavyx/server/src/routes/speech.ts#L168-L170)、[voice.ts:285](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L285)、[L360](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L360-L364)）无独立计数，只能从 HTTP 429 里间接看出。

---

## 2. 指标设计：可直接实现的最小指标集

### 2.1 先定「一次云调用」的定义（口径基础）

> **`cloud_call` = 一次已经向云厂商发起、且请求已建立的调用。在「发出请求」时点 +1，而不是在「拿到响应」时点 +1。**
> - SOE：一次 WS 会话 = 1 次（建连成功即 +1，即使 25s 超时也计，因为音频已上行）
> - 一句话 ASR：一次 HTTP POST = 1 次
> - 流式 ASR：一次 WS 会话 = 1 次（**不是按分片**）
> - TTS：**每个分句 = 1 次**（`splitSentences` 的结果数），不是每个 HTTP 请求 1 次

配套 `cloud_call_ok`：拿到云侧成功响应时 +1。两者相减即「已发起但没成功」，这正好覆盖「失败但云侧已计费」的情况。

### 2.2 为什么不能用 HTTP 请求数当调用次数（三个反例）

| 反例 | 现象 | 后果 |
|---|---|---|
| TTS 缓存命中 | 1 个 HTTP 请求，0 次云调用 | 用请求数会**多报** |
| TTS 长文本 | 1 个 HTTP 请求，3 次云调用 | 用请求数会**少报 2/3** |
| 参数校验失败 | `refText` 为空 / 音频 < 0.6s / `NotConfigured`，1 个 HTTP 请求，0 次云调用（校验在 [client.ts:342-363](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L342-L363) 里，**早于建连**） | 计入会**虚高失败率** |

### 2.3 最小指标集（6 项，覆盖任务要求）

| 指标 | 键 | 公式 / 取数 | 分母 | 精度 |
|---|---|---|---|---|
| `calls` 调用次数 | provider, day, family, device | 发送时点 +1（见 2.1） | — | 精确（TTS 需分句数） |
| `audio_seconds` 音频秒数 | 同上 | SOE/ASR：`(len-44)/32000`；流式：`Σchunk/32000`；TTS 不计 | — | SOE/ASR 精确；流式近似（抖动 ±40ms/会话） |
| `tts_chars` TTS 字符数 | 同上 | `text.length`（切句前，与云侧计费同口径） | — | 精确 |
| `fail_rate` 失败率 | provider, day | `(calls - ok) / calls` | **只含已发起的调用** | 精确（前提：校验拒绝不计入 calls） |
| `cache_hit` 缓存命中 | 同上 | 命中次数（磁盘 + 去重分开计） | `hits / (hits + tts_requests_miss)` | 精确 |
| `cache_saved_calls` 省下的调用 | 同上 | `Σ splitSentences(text).length`（命中时） | — | 精确（**必须按句数，不是按 1**） |

补充两项低成本但很有用的：

| 指标 | 公式 | 用途 |
|---|---|---|
| `avg_latency_ms` | `latency_ms_sum / calls` | 代替 P95（不引直方图，省存储） |
| `error_code` 分布 | 按 `code` 分组计数 | 区分 `4004`（额度用尽，业务事故）与 `Timeout`（网络抖动） |

### 2.4 维度：总量 / 按家庭 / 按设备 / 按天

| 视图 | 聚合方式 | 说明 |
|---|---|---|
| 总量 | `sum(calls)` where day between | 与云账单对账的主口径 |
| 按天 | `group by day` | 日切按 **Asia/Shanghai**（`date(created_at,'+8 hours')`），不是 UTC。UTC 会让「今晚 08:00 前的调用」落到前一天，运营看数会错位 |
| 按家庭 | `group by family` | TopN 只取 `calls` 降序前 10，避免页面被长尾淹没 |
| 按设备 | `group by device` | 用于排「单设备异常刷额度」，与现有设备级限流（20 次/分钟）口径对齐 |

### 2.5 去重键

| 场景 | 去重键 | 注意 |
|---|---|---|
| SOE | 服务端自造 `usageId = randomUUID()` | **不要用客户端传的 `sessionId`**（[speech.ts:210](file:///workspace/growbuddy-r37uavyx/server/src/routes/speech.ts#L210) 允许客户端传入并透传到云侧 `voice_id`）——客户端可复用同一 sessionId，会让去重把两次真实调用合成一次 |
| 一句话 ASR | HTTP 请求即一次，无需去重键 | 重试由客户端发起，就是新的一次调用 |
| 流式 ASR | 路由层自造 `streamId` | 分片不带 ID，只能全会话累计；`socket.on('close')` 时落一条 |
| TTS | `cacheKey`（[voice.ts:420](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L420)） | 只用于判定命中，不用于调用去重 |

### 2.6 每项怎么复算

| 指标 | 复算方式 |
|---|---|
| `calls` | ① 库内：`SELECT sum(calls) FROM cloud_usage_daily WHERE day=? AND provider=?`；② 日志：当日 `voice asr` + `voice asr failed` + `voice tts`×分句数 + `voice tts failed` 已发句数 + `speech.poem-eval` + `speech.poem-eval failed`（且需在日志里补 `cloudAttempted` 布尔，否则无法剔除 NotConfigured/BadAudio） |
| `audio_seconds` | SOE：同一条日志的 `audioBytes` → `(bytes-44)/32000`；ASR：`durationMs/1000`。两者都可在日志里直接落 `audioMs`，复算时直接求和 |
| `tts_chars` | 日志 `chars` 求和（注意：现有日志的 `chars` 是总字符，与分句无关，口径正确） |
| `fail_rate` | `1 - ok/calls`；必须与 HTTP 5xx 率分开看（后者含 503 未配置、503 电脑离线等本地原因） |
| `cache_hit` | 现有响应体 `cached:true` 只能区分「没调云」，无法区分磁盘/去重 → 需在日志补 `cacheSource: 'disk' \| 'repeat' \| null` |
| 与云账单对账 | `sum(calls) - 手工脚本调用数 - 桌面端直连数` ≈ 云控制台调用量；允许 5% 误差（云侧重试、并发重放、控制台延迟） |

---

## 3. 数据落地：两条路对比

### 3.1 方案 A：复用结构化日志做离线聚合

**做法**：把 pino 输出落文件（`docker compose logs` 现在没有任何持久化与轮转，见 [DEPLOY.md:132](file:///workspace/growbuddy-r37uavyx/server/DEPLOY.md#L132)），配 logrotate，再写脚本按天解析成 CSV/JSON。

**优点**：零 schema 变更；日志里本来就有 `device` / `familyId`。

**缺点（决定性）**：

1. **日志本身缺关键字段**：流式 ASR 零日志、TTS 缺分句数、缓存命中零日志、SOE 缺耗时与音频时长。要聚合就得先把这些日志补齐 —— 补日志的工作量 ≈ 方案 B 的埋点工作量，但方案 B 顺便还能在后台实时看。
2. **容器重建即丢**：`docker-compose.yml` 没有日志卷（[L9-L13](file:///workspace/growbuddy-r37uavyx/server/docker-compose.yml#L9-L13)），`docker compose up -d --build` 是标准更新流程（DEPLOY.md 第 2 节）。
3. **重启丢当日累计**：HTTP 指标在内存里，重启清零（[admin-console.md:322](file:///workspace/growbuddy-r37uavyx/docs/admin-console.md#L322)），日志方案无法提供「本月累计」。
4. **无法在后台页面查**：要查就得 ssh 上服务器跑脚本，与「后台增加用量统计」的诉求相反。
5. **CLS 未接**：`.env.example` 里 `CLS_*` 全是占位（[L70-L74](file:///workspace/growbuddy-r37uavyx/server/.env.example#L70-L74)），APM 默认关闭（[apm.ts:146](file:///workspace/growbuddy-r37uavyx/server/src/observability/apm.ts#L145-L147)）。走这条路等于先引入外部服务，与「不引入外部服务」的前提冲突。

**结论：不推荐作为一期方案。** 保留为「二期与云账单对账时的旁证手段」。

### 3.2 方案 B：新增服务端聚合计数（推荐）

**做法**：新增 `CloudUsage` 观察者，在 4 个入口埋点，写入两张日聚合表；后台新增 `/admin/api/usage` 只读接口。

**优点**：重启不丢、可在后台直接查、无外部依赖、写量极小（估算：每设备 20 次/分钟上限，实际每天几百到几千行 UPSERT）。

**缺点**：需要改 schema（见 3.3）、需要把「已发起」时点埋准（第 7 节风险 1/3）。

#### 3.3 表结构草案

```sql
-- 主聚合表：天 × 供应商 × 家庭 × 设备
CREATE TABLE IF NOT EXISTS cloud_usage_daily (
  day            TEXT    NOT NULL,           -- 'YYYY-MM-DD'，按 Asia/Shanghai 切日
  provider       TEXT    NOT NULL,           -- 'soe' | 'asr' | 'asr_stream' | 'tts'
  family_hash    TEXT    NOT NULL,           -- HMAC-SHA256(sessionSecret,'growbuddy:usage:family:'+familyId) 前 16 hex
  device_hash    TEXT    NOT NULL,
  calls          INTEGER NOT NULL DEFAULT 0, -- 已发起的云调用
  ok             INTEGER NOT NULL DEFAULT 0, -- 成功返回
  audio_ms       INTEGER NOT NULL DEFAULT 0, -- SOE / ASR 音频时长；TTS 恒 0
  chars          INTEGER NOT NULL DEFAULT 0, -- TTS 字符数；SOE 记参考文本长度；ASR 记识别结果长度
  cache_hits     INTEGER NOT NULL DEFAULT 0,
  cache_saved_calls INTEGER NOT NULL DEFAULT 0,
  latency_ms_sum INTEGER NOT NULL DEFAULT 0,
  latency_ms_max INTEGER NOT NULL DEFAULT 0,
  updated_at     TEXT    NOT NULL,
  PRIMARY KEY (day, provider, family_hash, device_hash)
);
CREATE INDEX IF NOT EXISTS idx_cloud_usage_day ON cloud_usage_daily(day);

-- 错误码分布（单独一张，避免主表被错误码撑成笛卡尔积）
CREATE TABLE IF NOT EXISTS cloud_usage_error_daily (
  day      TEXT    NOT NULL,
  provider TEXT    NOT NULL,
  code     TEXT    NOT NULL,                 -- SoeError.code / VoiceError.code / 'AsrStreamFailed'
  calls    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, provider, code)
);
```

**写入语句（幂等 UPSERT）**

```sql
INSERT INTO cloud_usage_daily
  (day, provider, family_hash, device_hash, calls, ok, audio_ms, chars, cache_hits, cache_saved_calls, latency_ms_sum, latency_ms_max, updated_at)
VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
ON CONFLICT(day, provider, family_hash, device_hash) DO UPDATE SET
  calls = calls + excluded.calls,
  ok    = ok    + excluded.ok,
  audio_ms = audio_ms + excluded.audio_ms,
  chars = chars + excluded.chars,
  cache_hits = cache_hits + excluded.cache_hits,
  cache_saved_calls = cache_saved_calls + excluded.cache_saved_calls,
  latency_ms_sum = latency_ms_sum + excluded.latency_ms_sum,
  latency_ms_max = MAX(latency_ms_max, excluded.latency_ms_max),
  updated_at = excluded.updated_at;
```

#### 3.4 聚合窗口、保留期、清理

| 项 | 取值 | 理由 |
|---|---|---|
| 聚合窗口 | 实时累加到「当天」；跨天由写入时的 `day` 决定，不依赖定时任务 | 避免 0 点定时任务漏跑导致数据丢一天 |
| 保留期 | 明细 180 天；错误分布 180 天 | 半年足够看季节性与额度趋势；180 天 × 每天约 10 家庭 × 3 provider ≈ 5400 行，可以忽略 |
| 清理 | 挂到现有 `Repository.cleanup()`（[repository.ts:494-496](file:///workspace/growbuddy-r37uavyx/server/src/db/repository.ts#L494-L496)），由 [app.ts:100-106](file:///workspace/growbuddy-r37uavyx/server/src/app.ts#L100-L106) 每小时触发 | 复用现成机制，不新增定时器；顺带把 `cleanupDiagnosticLogs` 注释里写了但没被调用的现状记一笔（当前只有 `pairing_codes` 在清） |
| 归档 | 不做。超期直接 DELETE | 一期不做导出，避免范围蔓延 |

#### 3.5 并发写入与重启

| 问题 | 结论 |
|---|---|
| 并发 | 单 Node 进程 + better-sqlite3 **同步** API，无并发写竞争；WAL 已开启（[db/index.ts:245](file:///workspace/growbuddy-r37uavyx/server/src/db/index.ts#L244-L246)） |
| 写放大 | 单条 UPSERT < 1ms；即使 20 次/分钟/设备 × 50 设备 = 1000 次/分钟，也远低于 SQLite 阈值。**不需要批量 flush 缓冲**，避免引入「进程崩溃丢缓冲」的新问题 |
| 写失败 | `try/catch` 包住，只 `app.log.warn`，绝不让统计拖垮语音链路 —— 与录音存档的既有处理范式一致（[speech.ts:275-277](file:///workspace/growbuddy-r37uavyx/server/src/routes/speech.ts#L275-L277)） |
| 重启 | 计数在库，不清零。与内存版 HTTP 指标（重启清零）语义不同，页面必须标注「累计口径」 |
| 容器只读 | `read_only: true`（[docker-compose.yml:11](file:///workspace/growbuddy-r37uavyx/server/docker-compose.yml#L9-L13)），但 `./data` 是挂载卷，DB 文件可写，无需改部署 |
| 备份 | 新表随 `data/growup-accounts.db` 一起备份（[DEPLOY.md:116-129](file:///workspace/growbuddy-r37uavyx/server/DEPLOY.md#L114-L132)），部署文档需补一句 |

#### 3.6 是否触及 schema 迁移

**是，但属于「追加式幂等迁移」，风险极低。** 现有模式是在 [db/index.ts:111-225](file:///workspace/growbuddy-r37uavyx/server/src/db/index.ts#L111-L225) 的 `SCHEMA` 常量里堆 `CREATE TABLE IF NOT EXISTS`，`openDatabase()` 启动即执行（[L242-247](file:///workspace/growbuddy-r37uavyx/server/src/db/index.ts#L242-L247)），老库自动升级、无需版本号框架。

需同步改动（表结构变更的标准四件套）：

| 文件 | 改动 |
|---|---|
| [db/index.ts](file:///workspace/growbuddy-r37uavyx/server/src/db/index.ts) | SCHEMA 追加两张表 + 索引；新增 `CloudUsageDailyRow` / `CloudUsageErrorRow` 行类型 |
| [db/repository.ts](file:///workspace/growbuddy-r37uavyx/server/src/db/repository.ts) | `bumpCloudUsage()`、`bumpCloudUsageError()`、`queryCloudUsage()`、`cleanupCloudUsage()` |
| 新增 `src/observability/usage.ts` | `CloudUsage` 类：日切、哈希、UPSERT、节流（同 key 同秒合并可选） |
| 审批链路 | **不涉及** `src/shared`（客户端无关），不影响 `npm run typecheck` 的桌面侧 |

#### 3.7 是否违反「中继不存业务数据」边界

**不违反，但有三个必须写进代码注释与文档的红线：**

| 红线 | 说明 |
|---|---|
| 只存计数与时长 | `calls / ok / audio_ms / chars / cache_hits / latency`，都是标量 |
| 不存文本 | **禁止**存 `refText`、`transcript`、`reply`、TTS 文本、诗歌标题 —— `chars` 只存长度 |
| 不存音频 | 不存 `audio` Buffer，也不存录音路径 |
| 不存云侧单据号 | 一期不存 `requestId`（SOE 的本来就恒为 null，见 [client.ts:185](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L185)），避免成为「可用于向云侧申诉/追溯的单据凭证」 |

另外要区分清楚：中继**已经**存了 `family_id` 明文（families / devices / voice_turns / speech_recordings），所以「用哈希」不是「不新增隐私面」的前提条件，而是「导出/备份泄漏时降低可关联性」的加固措施（见第 4 节）。

`docs/server.md` 第 181 行「不保存业务数据和媒体文件，唯一的例外是孩子的背诵录音」需要补一句：「另有云调用用量计数（仅次数/时长/字符数与设备哈希，不含文本与音频）」，否则文档与实现不一致 —— 这是产品经理要守的一致性。

---

## 4. 隐私

### 4.1 家庭 / 设备标识要不要 HMAC

**结论：落库存 HMAC 哈希，`SESSION_SECRET` 作密钥，加 domain separation，取前 16 hex。**

理由：

1. **成本几乎为零**：一次 `createHmac('sha256', secret).update('growbuddy:usage:family:'+id)`，与现有 [admin-token.ts:21](file:///workspace/growbuddy-r37uavyx/server/src/auth/admin-token.ts#L21) 的 HMAC 用法同源，不引依赖。
2. **domain separation 是必须的**：不加前缀，同一个 `familyId` 在 JWT、邀请码加密（[secret.ts:11](file:///workspace/growbuddy-r37uavyx/server/src/soe/secret.ts#L11)）与用量表里会产生可交叉比对的相同摘要。前缀写死 `growbuddy:usage:family:` / `growbuddy:usage:device:`。
3. **稳定性**：`SESSION_SECRET` 换掉后历史哈希全部失效（无法与新数据 join）。这是可接受的代价，但要在部署文档写明「换 SESSION_SECRET 会让云用量历史按家庭维度断代，总量不受影响」。
4. **不加密、不做可逆**：用量数据不需要还原家庭，避免引入「可解密即等于明文」的伪匿名。

**什么情况下应该放弃哈希改用明文 `family_id`**：如果运营强需求是「点 TopN 直接看家庭名 / 直接按家庭筛选」。哈希做不到（不可逆），后台就只能显示 `fam_hash 前 8 位`。此时更实际的选择是存明文并接受风险 —— 因为库内本来就有 `family_id`，哈希并不减少「服务端知道是谁」的能力，只减少「备份文件被拿到后直接读出是谁」的能力。**建议一期取哈希，把「按家庭名筛选」放进二期需求池，由运营确认是否值得这个 trade-off。**

### 4.2 后台展示到什么粒度

| 层级 | 展示 | 不展示 |
|---|---|---|
| 总览卡 | 今日调用数、今日音频分钟、今日 TTS 字符、今日失败率 | — |
| 按天趋势 | 调用数按天柱状（含成功/失败堆叠） | 不展示单次调用明细 |
| 家庭 TopN | `fam_hash` 前 8 位、设备数、调用数、占比、失败数 | **不展示家庭名、主邮箱、孩子姓名、IP** |
| 设备维度 | 只在「家庭 TopN → 展开」里出现 `dev_hash` 前 8 位 | 不展示设备名、平台、最近 IP |
| 错误码 | `provider × code × 次数` | 不展示错误 message 原文（可能含上游返回片段） |

**管理员角色限制：本期不做，但必须留约束。**

- 现状：`admins` 表无 `role` 字段（[db/index.ts:151-160](file:///workspace/growbuddy-r37uavyx/server/src/db/index.ts#L151-L160)），[admin-console.md:515](file:///workspace/growbuddy-r37uavyx/docs/admin-console.md#L515) 明确「不做多管理员角色细分（超级管理员 / 只读管理员），P3 再议」。
- 所以：`/admin/api/usage` 与 `/admin/api/metrics` 同级，统一走 `createAdminAuth` 守卫（[routes/metrics.ts:21-25](file:///workspace/growbuddy-r37uavyx/server/src/routes/metrics.ts#L21-L25)），登录即全量可见。
- 因为页面**只出哈希**，即使未来加只读角色，泄漏面也只是「某哈希打了多少次」，不涉及家庭身份，所以「先不做角色」是可接受的。

---

## 5. 展示：扩展指标页还是新增「云资源」页

**结论：新增独立页「云资源」（`state.view = 'usage'`），不复用现有「指标」页。**

理由：

1. **口径冲突**：现有指标页是「进程内存 + 重启清零 + 只按路由模板」（[admin-console.md:314-322](file:///workspace/growbuddy-r37uavyx/docs/admin-console.md#L314-L322)），云用量是「落库 + 累计 + 按家庭/设备」。放同一页，用户会把「请求总数 0」和「云调用 1200」当矛盾。
2. **读取路径不同**：指标页一次 `GET /admin/api/metrics`；云资源页需要 `days` / `provider` 参数与多段聚合。
3. **导航成本极低**：只需在 [app.js:92-100](file:///workspace/growbuddy-r37uavyx/server/admin-ui/app.js#L92-L100) 的 `NAV_ITEMS` 加一行、在 `navigate()`（[L114-126](file:///workspace/growbuddy-r37uavyx/server/admin-ui/app.js#L114-L126)）加一条分支。

### 5.1 页面信息架构

```
云资源
├─ ① 总览卡（5 张，样式复用 .cards / .card，styles.css:62-67）
│   今日调用次数 | 今日音频（分钟） | 今日 TTS 字符 | 今日失败率 | 今日缓存省下调用
├─ ② 按天趋势（近 14 / 30 天切换）
│   堆叠柱：每天 ok（绿）+ failed（红）；hover 显示数值（title 属性）
├─ ③ 按供应商拆分（小表）
│   provider | calls | ok | fail% | 音频分钟 | 字符 | 平均耗时
├─ ④ 按家庭 TopN（10 行）
│   fam_hash 前 8 位 | 设备数 | calls | 占比 | failed | 最后活跃日期
└─ ⑤ 失败与错误码分布
    provider × code × calls，横向条形（宽度按占该 provider 失败数的百分比）
```

### 5.2 原生 CSS / SVG 实现清单（**不引图表库**）

| 图形 | 实现 | 代码量级 |
|---|---|---|
| 趋势柱状（含成功/失败堆叠） | `display:flex` + 每根柱 `div` 两个子 `div`，高度用百分比内联 style | ~25 行 |
| 折线（二期可选） | 内联 `<svg viewBox="0 0 600 120"><polyline points="…"/></svg>`，点坐标由 JS 拼 | ~20 行 |
| 错误码横向条 | `div` 背景 + 内层 `div` 宽度百分比 | ~10 行 |
| 占比 | 纯文本 `12.3%` | 0 |
| 空态 | 复用现有 `.empty`（[styles.css:115](file:///workspace/growbuddy-r37uavyx/server/admin-ui/styles.css#L114-L115)） | 0 |

`admin-ui` 是零构建静态页（[admin-console.md:369-379](file:///workspace/growbuddy-r37uavyx/docs/admin-console.md#L369-L379)），引入任何图表库都会破坏这个约定（要么 CDN 外链，要么加构建链）。**明确不引 ECharts / Chart.js。**

### 5.3 接口契约草案

```
GET /admin/api/usage?days=14&provider=soe|asr|asr_stream|tts
→ {
    ok: true,
    window: { days: 14, from: '2026-12-06', to: '2026-12-19' },
    totals: { calls, ok, failed, failRate, audioMs, chars, cacheHits, cacheSavedCalls, avgLatencyMs },
    byProvider: [{ provider, calls, ok, failed, audioMs, chars, avgLatencyMs }],
    daily: [{ day, calls, ok, failed, audioMs, chars }],
    topFamilies: [{ familyHash, devices, calls, failed, share }],
    errors: [{ provider, code, calls }],
    limits: { retentionDays: 180, note: '累计口径，重启不清零' }
  }
```

---

## 6. 分期与验收

### 6.1 一期：把「次数 / 时长 / 字符 / 失败率 / 缓存」记准（2–2.5 人日）

**改动文件范围**

| 文件 | 改动 | 量级 |
|---|---|---|
| `server/src/observability/usage.ts`（新） | `CloudUsage`：`dayOf(ts)`（+8h）、`hashId()`、`call()/ok()/fail()`、`cacheHit()`；全部 `try/catch` 兜底 | 120 行 |
| `server/src/db/index.ts` | SCHEMA 追加 2 表 + 1 索引；2 个行类型 | 40 行 |
| `server/src/db/repository.ts` | `bumpCloudUsage`、`bumpCloudUsageError`、`queryCloudUsage`、`cleanupCloudUsage` | 110 行 |
| `server/src/routes/speech.ts` | 建 `startedAt`；成功/失败各埋一次；失败区分「未发起」与「已发起」 | 20 行 |
| `server/src/routes/voice.ts` | ASR 埋点；TTS 埋点（含分句数、区分磁盘/去重命中）；流式会话开/闭埋点 | 45 行 |
| `server/src/routes/metrics.ts` 或新增 `routes/usage.ts` | `GET /admin/api/usage` | 90 行 |
| `server/src/app.ts` | 构造 `CloudUsage` 并注入 speech / voice / usage 路由 | 8 行 |
| `server/admin-ui/app.js` | NAV 加一项、`navigate` 加分支、`openUsage()` + `renderUsage()` + 趋势柱 | 180 行 |
| `server/admin-ui/styles.css` | 趋势柱 / 条形 / 图例样式 | 35 行 |
| `server/test/usage.test.ts`（新） | 口径测试（见下） | 160 行 |
| `docs/server.md`、`docs/observability.md` | 接口表 + 指标表 + 隐私边界说明；顺手修 `relay.ws.connection` 的「文档有、代码无」 | 25 行 |

**验收口径（可量化）**

| # | 验收项 | 判定 |
|---|---|---|
| 1 | 单测：注入假 fetch（复用 [voice.test.ts:15](file:///workspace/growbuddy-r37uavyx/server/test/voice.test.ts#L15) 的 `FetchLike` 注入方式），120 字以上文本 → `calls` 等于 `len(splitSentences(text))` | **误差 = 0** |
| 2 | 单测：同文本第二次请求命中缓存 → `calls` 不增、`cache_hits +1`、`cache_saved_calls += 分句数` | **误差 = 0** |
| 3 | 单测：`refText` 为空、音频 0.5s、`NotConfigured` 三种情况 → `calls` 不增 | **误差 = 0**（防失败率虚高） |
| 4 | 单测：流式注入 10 个 1280B 分片 + close → `calls=1`、`audio_ms≈400` | 会话数误差 0；时长误差 ≤ ±40ms |
| 5 | 线上：连续 7 天 `sum(calls)` vs 腾讯云控制台调用量 | **误差 < 5%**（云侧重试/控制台延迟导致，1% 不现实；需扣除手工脚本） |
| 6 | 按天聚合与日志复算：任取一天，`daily.calls` vs 当日日志条数（含补字段后） | **完全一致**（逐日抽查 3 天） |
| 7 | 重启不清零：`docker compose restart api` 后当日 `calls` 不回退 | 通过 |
| 8 | 写库失败不影响业务：临时把 DB 设为只读，语音接口仍返回 200 | 通过（仅 warn 日志） |
| 9 | 后台无明文：`/admin/api/usage` 响应里 grep 不到任何 `fam_` / `dev_` 前缀原始 ID、家庭名、邮箱、IP | 通过 |

**本期明确不做**

| 不做项 | 理由 |
|---|---|
| 计费 / 成本折算 | 单价随资源包档位、后付费折扣、免费额度变化，维护一张价格表等于引入一个会静默失真的数据源。计数准了，成本让财务按云账单折算即可 |
| 配额 / 限流改造 | 已有设备级限流（[speech.ts:20-21](file:///workspace/growbuddy-r37uavyx/server/src/routes/speech.ts#L20-L21)、[voice.ts:31](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L31)），再叠一层「家庭日配额」会让「孩子今天背不了诗」变成产品事故，且免费额度策略尚未定 |
| 外部 APM / Prometheus / OTLP 接入 | 现有 APM 默认关闭且只推 HTTP 直方图（[apm.ts](file:///workspace/growbuddy-r37uavyx/server/src/observability/apm.ts#L145-L147)）。推送家庭维度指标会立刻触发隐私审查，与本文哈希方案冲突；先把本地看板做出来 |
| 流式 ASR 首包延迟、中断率 | 需要改 `asrStream` 的回调签名，属二期 |
| 按家庭名筛选 / 导出 CSV | 与哈希方案冲突，且需求未确认 |
| 小时级粒度 | 日粒度已能回答「额度会不会用完」，小时级只增存储不增决策 |

### 6.2 二期：把「流式」和「运营闭环」补齐（1–1.5 人日）

| 范围 | 文件 | 验收 |
|---|---|---|
| 流式会话质量：首包延迟、`settled_by_final` / `settled_by_fallback` / `failed` 三态 | `voice/asrStream.ts`（加回调字段）、`routes/voice.ts`、`repo` 加 3 列 | 三种结局都能在库里区分；假 socket 单测覆盖 |
| 30 / 90 天趋势 + 保留期可配 | `routes/usage.ts`、`app.js`、settings 键 `usage.retention_days` | 改设置后清理行为随之变化 |
| 家庭日调用阈值告警（页面标红，不发通知） | `app.js` + `usage.ts` 聚合 | 超阈值家庭在 TopN 里高亮 |
| 与云账单的月度对账记录（人工填一次云侧数字，页面算偏差） | 新表 `cloud_bill_monthly`（仅 2 列：month、reportedCalls） | 页面显示「本月本地计数 / 云侧 / 偏差 %」 |

**二期仍不做**：自动调用云 API 拉账单（需要 CAM 权限、暴露密钥面）、多实例聚合（单实例假设不变，见 [admin-console.md:13](file:///workspace/growbuddy-r37uavyx/docs/admin-console.md#L13)）。

---

## 7. 风险：最容易做错的三处

### 风险 1（最高）：流式会话与分片计数

**会怎么错**：把 40ms 一个的音频分片当成一次调用。一个 5 秒的 PTT 会话有 125 个分片，按分片计数会放大 125 倍；反过来按「HTTP 升级请求」计数又会因为 WS 不走 `onResponse` 而变成 **0**（连低估都不是，是完全没有）。

**缓解**：
1. 计数点放在**会话维度**：`socket.on('message')` 里只累加 `bytes`，`onFinal` / `onError` / `socket.on('close')` 三处收口，用一个 `settled` 布尔防重复落库（参考 [asrStream.ts:175-190](file:///workspace/growbuddy-r37uavyx/server/src/voice/asrStream.ts#L175-L190) 已有的 `finished/failed` 双标志思路）。
2. 路由层自造 `streamId`，落库日志带 `streamId`，便于把「一条会话」在日志里串起来。
3. **一期先用一条单测确认 `GET /v1/voice/asr/stream` 是否真的不进 `onResponse`**：如果进了，说明现有 HTTP 指标里流式路由的 count 是「会话数」，可以直接复用做交叉校验；如果没进，页面必须显式标注「流式数据来源为会话埋点，与 HTTP 请求数不互校」。这条不先确认，后面所有对账都会对不上。

### 风险 2：缓存命中导致少报 / 多报

**会怎么错**，三种都真实存在：
- 命中缓存 → 云侧 0 调用，但 1 个 HTTP 请求 → 用请求数会**多报**；
- 命中后仍记 `ok+1`、`calls+1` → 直接**多报**；
- 「省下的调用」按 1 次算 → 一段 3 句的长文本，实际省 3 次却只记 1 次 → **少报**。

**缓解**：
1. 命中时只动 `cache_hits` 与 `cache_saved_calls`，`calls` / `ok` 一律不动；
2. `cache_saved_calls` 必须 = `splitSentences(text).length`，且与未命中路径**用同一个函数**（[tencent.ts:239](file:///workspace/growbuddy-r37uavyx/server/src/voice/tencent.ts#L239-L255)），否则两条路的口径会漂移；
3. 日志补 `cacheSource: 'disk' | 'repeat' | null`，因为现在两条分支都返回 `cached:true`（[voice.ts:429](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L423-L433) 与 [L440](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L434-L443)），事后无法区分；「10 秒去重」本质是防误触，不是真缓存，混在一起算命中率会虚高；
4. 单测钉住：连续两次同文本，断言 `calls` 不变（验收项 2）。

### 风险 3：请求失败但云侧已计费

**会怎么错**：
- SOE 25 秒超时（[client.ts:265-267](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L265-L267)）时音频**已经全部上行**，云侧很可能已计费，但本地只有一条 `speech.poem-eval failed`；
- TTS 三句里前两句成功、第三句抛错（[voice.ts:450-462](file:///workspace/growbuddy-r37uavyx/server/src/routes/voice.ts#L446-L462) 的循环没有逐句 try），云侧计 2 次，本地只记 1 条失败；
- 一句话 ASR 的 HTTP 超时（[tencent.ts:121-124](file:///workspace/growbuddy-r37uavyx/server/src/voice/tencent.ts#L119-L127)）。

**缓解**：
1. 严格执行 2.1 的定义：**在「发出请求」时点 `calls+1`，在「拿到成功响应」时点 `ok+1`**，失败时不动 `ok`。这样 `calls - ok` 天然覆盖「已发起未成功」；
2. TTS 的分句循环改为**每句调用前 +1**（而不是每句成功后 +1），失败时用 `latency_ms_sum` 记部分耗时；
3. SOE 在 `connect` 成功（[client.ts:282-294](file:///workspace/growbuddy-r37uavyx/server/src/soe/client.ts#L282-L294)）后立刻 +1，而不是拿到 final 后 +1；
4. 校验类错误（`NotConfigured` / `BadAudio` / `TooLong` / `RefTextEmpty`）**必须在 +1 之前抛出**，保证「没发出请求」不产生计数 —— 这也是验收项 3 要钉的点。

### 风险 4（补充，容易忽略但会直接让报表不可信）：日切与时区

`created_at` 存的是 ISO UTC，`day` 若按 UTC 切，「北京时间 0–8 点的调用」会被算到前一天，运营看到「今天腰斩、昨天暴涨」。**固定用 `date(created_at, '+8 hours')`，并在页面注明「按北京时间切日」。** 同时不要用「进程本地时区」隐式切日 —— 容器默认 UTC（Dockerfile 未设 TZ），本地开发是 Asia/Shanghai，两套环境会给出不同结果。

### 风险 5（补充）：把「本地拒绝」算成「云失败」

`429 太频繁`、`503 未配置`、`400 录音太短` 都不是云侧失败。若混进失败率，会出现「失败率 40%，但云侧一次都没失败」的荒谬结论，进而诱导团队去排查云厂商。**失败率的分母是 `calls`（已发起），不是 HTTP 请求数**；本地拒绝单独作为「客户端侧拒绝量」展示在括号里。

---

## 8. 结论摘要

1. **可行，且不需要外部服务。** 现成的 4 个云调用入口（SOE / 一句话 ASR / 流式 ASR / TTS）都在 `server/src` 内部，埋点位置清晰；HTTP 指标只覆盖了「请求数」，与云调用数不是一回事。
2. **最大空白是流式 ASR 与 TTS 缓存**：前者零日志零指标，后者命中路径直接 `return`，两者加起来会让「调用次数」至少偏离 30%。
3. **口径核心是一句话**：`calls` 在「发出请求」时 +1、TTS 按分句计、缓存命中不计 calls 且按分句记省下的调用。守住这三条，误差可收敛到 0（单测）/ 5%（对账）。
4. **落地选新增聚合表**，不选日志离线聚合：日志缺字段、容器重建即丢、无法在后台查，且 CLS 尚未接入。
5. **隐私取哈希方案**，后台只出 `fam_hash` 前 8 位；不做管理员角色细分（现有 `admins` 表无 role，与既有设计一致），但要保证接口走管理员守卫。
6. **展示新增独立「云资源」页**，趋势与分布全用原生 flex + 内联 SVG，不引图表库。
7. **先纠正一个文档债**：`relay.ws.connection` / `familyIdHash` 只存在于 `docs/observability.md`，代码里没有实现 —— 本次一并修文档，避免下一位同事照着不存在的实现做设计。

---

## 附：一期改动清单速查

```
server/src/observability/usage.ts      新增：日切 / HMAC / 计数 / UPSERT 兜底
server/src/db/index.ts                 SCHEMA 追加 cloud_usage_daily、cloud_usage_error_daily + 索引 + 行类型
server/src/db/repository.ts            bumpCloudUsage / bumpCloudUsageError / queryCloudUsage / cleanupCloudUsage
server/src/routes/speech.ts            SOE：startedAt、音频秒数、失败区分「未发起 / 已发起」
server/src/routes/voice.ts             ASR / TTS（分句数、cacheSource）/ 流式会话三态收口
server/src/routes/usage.ts             新增：GET /admin/api/usage
server/src/app.ts                      构造 CloudUsage 并注入
server/admin-ui/app.js                 NAV + openUsage/renderUsage + 原生趋势柱
server/admin-ui/styles.css             趋势柱 / 条形 / 图例
server/test/usage.test.ts              新增：口径 6 条断言
docs/server.md                         接口表 + 隐私边界补一句
docs/observability.md                  指标清单修正（relay.ws.connection 现状）+ 云用量指标
```

不改：`src/shared/`（客户端无关）、`src/main/`（桌面端自有云调用，另立需求）、`docker-compose.yml`（data 卷已可写）。
