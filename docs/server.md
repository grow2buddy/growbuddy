# 云端同步服务器

手机 / 平板在外网时，通过这台服务器把请求转发给家里的电脑。服务器只承担账号与中继：保存账号、家庭、设备令牌哈希、配对码，**不保存打卡、账目、作品图片等业务数据**。有三类例外，均为功能所需且可在后台清理：

- `speech_recordings` + `data/recordings/`：古诗背诵录音（WAV 文件 + 元数据），供家长回放；
- `voice_turns`：小芽对话文本（不含音频），家长可在终端面板关闭上报，后台可按家庭清空；
- `diagnostic_logs`：手机 / 平板临时诊断日志，按保留期滚动删除。

管理操作另有 `admin_actions` 审计表（管理员、动作、对象、时间、IP），后台只读可查。

## 演示视频

以下 2 段演示录自真实桌面端，并在本地起了一台真实中继服务器：先在电脑上注册家庭并上线，再生成配对码让一台手机设备真实配对、拉取同步清单。

| 注册并上线 | 生成配对码与设备接入 |
| --- | --- |
| [![云端注册演示](assets/demo/sync-connect.gif)](assets/demo/sync-connect.mp4) | [![配对与设备演示](assets/demo/sync-pair.gif)](assets/demo/sync-pair.mp4) |
| 家长中心「设置 → 手机与平板」填服务器地址与账号，注册后电脑建立常驻连接，状态变为「云端已连接」 | 生成 6 位配对码（5 分钟有效）；手机调用 `/v1/pair` 后出现在设备列表，再拉取同步清单，最近在线更新为「刚刚」 |

> GIF 为静音预览，点击任意画面可播放完整 MP4。

演示用 `http://127.0.0.1:8791` 代替线上 HTTPS 域名，服务器以 `ALLOW_REGISTRATION=1` 启动，账号库放在临时目录里，跑完即删；为了突出云端中继，演示关闭了局域网直连。需要重新生成时执行 `npm run server:build` 与 `npm run demo:sync`（先 `npm run build`，并在带图形会话的 Windows 桌面运行）。

## 架构

```
手机 ──HTTPS──▶ 云端服务器 ──WebSocket──▶ 电脑（唯一数据源）
                     ▲
                     └── 只保存账号 / 家庭 / 设备 / 配对码 / 管理员，另有少量功能数据
```

- 电脑启动后主动向服务器建立出站 WebSocket，不需要公网 IP 或端口映射。
- 手机的 REST 请求按请求 id 多路复用，经 WebSocket 转发给电脑，再把结果原样返回。
- 作品图片以二进制分片在内存中转发，服务端不落盘。
- 同一家庭只保留一台在线的主电脑；新连接会顶掉旧连接。

## 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `SESSION_SECRET` | 是 | 会话密钥，至少 16 个字符，否则启动直接报错 |
| `PORT` | 否 | 监听端口，默认 `8787` |
| `HOST` | 否 | 监听地址，默认 `0.0.0.0` |
| `DATA_DIR` | 否 | 账号库目录，默认 `./data`（库文件名固定 `growup-accounts.db`） |
| `ALLOW_REGISTRATION` | 否 | 是否开放注册，默认 `false`；管理后台可在线改（落 `settings` 表） |
| `REGISTRATION_INVITE_CODE` | 否 | 开放注册时要求的邀请码 |
| `ALLOWED_ORIGINS` | 否 | 允许的跨域来源，逗号分隔；留空表示不限制 |
| `ADMIN_UI_DIR` | 否 | 后台静态页目录，默认 `<cwd>/admin-ui` |
| `ALERT_ENABLED` | 否 | 最小告警开关，默认 `true`（只写结构化日志） |
| `ALERT_WEBHOOK_URL` | 否 | 可选 webhook；留空不产生网络请求 |
| `ALERT_5XX_RATE` | 否 | 5xx 率阈值，默认 `0.05`，严格大于才触发 |
| `ALERT_MIN_REQUESTS` | 否 | 10 分钟窗口请求样本下限，默认 `50` |
| `ALERT_DISK_PERCENT` | 否 | 数据目录磁盘使用率阈值，默认 `85` |
| `ALERT_ONLINE_ZERO` | 否 | 在线设备为 0 是否告警，默认 `true`；需连续 10 分钟成立 |
| `ALERT_INTERVAL_SECONDS` / `ALERT_WINDOW_SECONDS` / `ALERT_SUSTAIN_SECONDS` / `ALERT_COOLDOWN_SECONDS` | 否 | 告警检查间隔、指标窗口、持续时长与同类告警冷却，默认 60 / 600 / 600 / 600 秒 |
| `USAGE_PRICE_SOE` / `USAGE_PRICE_ASR` / `USAGE_PRICE_ASR_STREAM` / `USAGE_PRICE_TTS` | 否 | 云资源单价（元 / 次、秒、会话、字符），最多 6 位小数；只作为首次种子，不填时首次启动写入产品默认价 `0.01 / 0.001 / 0.02 / 0.0001`，之后以 settings 为准，用户清空后保持未配置 |
| `USAGE_QUOTA_SOE` / `USAGE_QUOTA_ASR` / `USAGE_QUOTA_ASR_STREAM` / `USAGE_QUOTA_TTS` | 否 | 每月免费额度（单位同上）；只作为首次种子，不填时首次启动写入 0，用户清空后保持未配置 |
| `APP_VERSION` | 否 | APM 上报的 `service.version`，未设置时 APM 不带上该标签 |
| `SOE_ENABLED` | 否 | 语音评测开关；`SOE_SECRET_ID` / `SOE_SECRET_KEY` / `SOE_APP_ID` 齐全时默认开启 |
| `SOE_SECRET_ID` / `SOE_SECRET_KEY` / `SOE_APP_ID` | 否 | 腾讯云智聆评测密钥；缺任意一项则评测接口不可用 |
| `SOE_SCORE_COEFF` | 否 | 苛刻指数，默认 `1.4`（1–4，越小越宽松） |
| `SOE_PASS_SCORE` | 否 | 过关分数线，默认 `90` |
| `SOE_MAX_SECONDS` | 否 | 单次录音上限秒数，默认 `55`（5–60） |
| `VOICE_ENABLED` | 否 | 语音对话开关；留空时回退 `SOE_*` 凭据并自动开启 |
| `VOICE_SECRET_ID` / `VOICE_SECRET_KEY` / `VOICE_APP_ID` | 否 | 语音对话（ASR/TTS）密钥，留空回退 `SOE_*` |
| `VOICE_ASR_ENGINE` | 否 | 一句话识别引擎，默认 `16k_zh` |
| `VOICE_ASR_MAX_SECONDS` | 否 | 识别音频上限秒数，默认 `55` |
| `VOICE_TTS_VOICE_TYPE` | 否 | 合成音色，默认 `502007`（智小虎童声，支持 24k） |
| `VOICE_TTS_SAMPLE_RATE` | 否 | 合成采样率，默认 `16000`（8000–24000） |
| `VOICE_TTS_SPEED` | 否 | 语速，默认 `-0.2`（略慢，儿童更易听清） |
| `VOICE_TTS_VOLUME` | 否 | 音量，默认 `0`（-10–10） |
| `VOICE_RATE_PER_MINUTE` | 否 | 每家庭每分钟语音对话次数上限，默认 `20` |
| `VOICE_MODERATION` | 否 | 是否开启内容审核，默认 `false` |
| `APM_ENABLED` | 否 | 是否开启 APM 指标日志 / OTLP 推送，默认 `false` |
| `OTEL_SERVICE_NAME` | 否 | APM 服务名，默认 `growbuddy-relay` |
| `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` | 否 | OTLP/HTTP 指标地址；也可用 `APM_METRICS_ENDPOINT`，留空只写本地结构化日志 |
| `APM_EXPORT_INTERVAL_SECONDS` | 否 | 推送间隔秒数，默认 `60`（10–3600） |
| `OTEL_EXPORTER_OTLP_HEADERS` | 否 | OTLP 请求头，`k=v,k2=v2` 形式 |
| `OTEL_RESOURCE_ATTRIBUTES` | 否 | 附加 resource 属性，`env=prod` 形式 |

完整清单与默认值见 `server/src/config.ts` 与 `server/.env.example`；`server/src` 内没有 `ADMIN_BOOTSTRAP_*` 之类的首启引导实现（见 [管理后台方案](admin-console.md) 的未实现清单）。

## Docker 部署

完整的生产部署步骤、后台访问控制、备份回滚与故障排查见 [部署指南](../server/DEPLOY.md)。

1. 准备域名（例如 `sync.example.com`）并把 A 记录指向 VPS。
2. 安装 Docker 与 Docker Compose。
3. 上传 `server/` 与仓库共享的 `src/shared/`（构建上下文为仓库根，两者都需要；打包命令见 [部署指南](../server/DEPLOY.md) 第 5 节），复制环境变量：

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
7. 建议每天备份 `data/growup-accounts.db` 与 `data/recordings/`（权限 600）。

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
| POST | `/admin/api/login` | 管理员登录（30 分钟 JWT + 180 天信任 Cookie，详见 [管理后台方案](admin-console.md)） |
| POST | `/admin/api/logout` | 管理员登出：递增令牌版本、清信任 Cookie，旧 JWT 立即失效 |
| GET | `/admin/api/me` | 当前管理员信息（校验令牌版本） |
| POST | `/admin/api/password` | 修改管理员密码（旧密码校验，改完旧 JWT 失效） |
| GET | `/admin/api/overview` | 后台概览统计（需管理员令牌） |
| GET | `/admin/api/families` | 家庭分页列表与搜索（需管理员令牌） |
| GET | `/admin/api/devices` | 跨家庭设备搜索：设备 ID / 名称 / 令牌前缀 / IP / 家庭 ID，每页 ≤50（需管理员令牌） |
| GET | `/admin/api/families/:id` | 家庭详情：用户、设备、配对码（只回显后 4 位）、在线状态与版本（需管理员令牌） |
| GET | `/admin/api/families/:id/usage` | 家庭用量只读计数：最近同步、活跃设备、录音条数 / 字节、小芽对话轮数（需管理员令牌） |
| PATCH | `/admin/api/families/:id` | 修改家庭名称（需管理员令牌） |
| PATCH | `/admin/api/users/:id` | 修改家庭主账号邮箱（需管理员令牌） |
| PATCH | `/admin/api/devices/:id` | 修改设备显示名称（需管理员令牌） |
| POST | `/admin/api/devices/:id/revoke` | 吊销单台设备并断开其 WS（需管理员令牌；主电脑需二次确认） |
| POST | `/admin/api/families/:id/kick` | 断开家庭当前电脑连接，按家庭限频 1 次 / 分钟（需管理员令牌） |
| GET | `/admin/api/config` | 读取注册开关与邀请码状态（settings 优先、环境变量兜底） |
| PATCH | `/admin/api/config` | 切换注册开关、设置 / 清除邀请码（需管理员令牌，写审计） |
| GET | `/admin/api/actions` | 审计流水，支持动作 / 管理员 / 对象类型 / 对象 ID / 时间过滤与分页（需管理员令牌） |
| GET | `/admin/api/metrics` | 只读技术指标：在线数、5xx / 4xx、P50 / P95 / P99（需管理员令牌） |
| GET | `/admin/api/observability` | 中继观测：连接 / 消息 / 媒体字节 / 配对成功失败、近 10 分钟 5xx 率与 P95、active / 历史告警（需管理员令牌） |
| GET | `/admin/api/backups` | 最近备份时间、大小、路径，只读；恢复走 CLI 且需停服（需管理员令牌） |
| GET | `/admin/api/diagnostics/logs` | 诊断日志分页列表，支持 `familyId` / `level` / `topic` / `deviceId` / `q` 过滤（需管理员令牌） |
| GET | `/admin/api/voice` | 读取语音对话配置（密钥脱敏，需管理员令牌） |
| PATCH | `/admin/api/voice` | 修改语音对话密钥 / 引擎 / 音色 / 限流（需管理员令牌，写审计） |
| GET | `/v1/speech/status` | 古诗自动测评是否可用、过关分与录音上限（需设备令牌） |
| POST | `/v1/speech/poem-eval` | 上传 16k WAV + 诗文，服务端调用腾讯云 SOE 评分（需设备令牌） |
| GET | `/v1/speech/recordings` | 孩子已存档的背诵录音列表，支持 `limit` / `poemId` / `deviceId` / `childId`（需设备令牌；给 `childId` 只出这个孩子的，没标孩子的老录音不会认领） |
| GET | `/v1/speech/recordings/:id/audio` | 取回录音本体，`audio/wav`，支持 `Range` 拖动进度（需设备令牌） |
| DELETE | `/v1/speech/recordings/:id` | 删掉某一条录音（需设备令牌，只限本家庭） |
| GET | `/v1/voice/status` | 语音对话是否可用、ASR 引擎、TTS 音色 / 采样率、限流阈值（需设备令牌） |
| POST | `/v1/voice/tts` | 文本合成语音，返回音频与时长（需设备令牌；未配置时 503 `NotConfigured`） |
| POST | `/v1/voice/asr` | 一句话识别（16k WAV / base64），返回转写文本（需设备令牌） |
| GET | `/v1/voice/asr/stream` | 实时识别 WebSocket：中间结果 `partial`、收尾 `final`、异常 `error`（需设备令牌） |
| GET | `/v1/voice/turns` | 小芽对话记录分页查询（只存文本不存音频，需设备令牌） |
| POST | `/v1/voice/turns` | 电脑端上报一轮对话（文本 / 情绪 / 延迟，需设备令牌） |
| DELETE | `/v1/voice/turns` | 清空本家庭的小芽对话记录（需设备令牌） |
| GET | `/v1/sprout/status` | 小芽对话服务是否可用（需设备令牌） |
| POST | `/v1/sprout/listen` | 手机端上传录音 → 识别 → 生成小芽回复（需手机 / 平板设备令牌） |
| POST | `/v1/sprout/speak` | 把一段文本合成小芽声音（需设备令牌） |
| POST | `/v1/diagnostics/logs` | 手机 / 平板上报临时诊断日志（需手机 / 平板设备令牌，服务端只保留短期记录） |
| GET | `/admin/api/speech` | 读取语音评测配置（密钥脱敏，需管理员令牌） |
| PATCH | `/admin/api/speech` | 修改密钥 / 苛刻指数 / 过关分 / 启停（需管理员令牌，写审计） |
| GET | `/admin/api/usage` | 云资源用量聚合：`from` / `to` / `resource` / `familyKey` 过滤，返回总量、估算费用、免费额度、家庭明细与排行（需管理员令牌） |
| GET | `/admin/api/usage/families` | 家庭筛选下拉：`q` 模糊搜索，只返回 `familyKey` 与家庭名（需管理员令牌） |
| GET | `/admin/api/usage/settings` | 读取云资源单价与每月免费额度（需管理员令牌） |
| PATCH | `/admin/api/usage/settings` | 修改单价 / 免费额度，写审计 `update_usage_pricing`（需管理员令牌） |
| GET | `/admin/api/usage/export` | 云资源用量 9 列 CSV（UTF-8 BOM，无 ID，随当前筛选，需管理员令牌） |
| GET | `/admin/` | 后台静态页面（同源挂载） |

设备版本上报：

- 电脑连接 `/v1/desktop/ws` 时在 query 上带 `?version=<应用版本>&platform=<windows|macos|linux>`。
- 手机 / 平板在请求头带 `x-client-version`、`x-client-platform`（`android` / `ios` / `web`）；版本取 APK 实际 `versionName`，浏览器预览用兜底值。
- 服务端把这些值写入 `devices` 表，管理后台按设备展示；在线状态：电脑看 WebSocket 连接，手机看最近 5 分钟是否有同步。

## 古诗脱稿背诵 · 语音评测

史诗里的古诗关在「趣味闯关」之后默认进入「脱稿背诵」，孩子背完自动打分，不再需要家长手动确认。评测走腾讯云「智聆口语评测（新版）」，**密钥只放服务端**：

- 后台配置（推荐）：管理员登录 `/admin/` → 顶部「语音评测」，填 SecretId / SecretKey / AppID，选苛刻指数与过关分。密钥用 `SESSION_SECRET` 派生的 AES-256-GCM 加密入库，页面只回显尾号，改完立即生效，不用重启。
- 三样缺一不可：新版接口把 AppID 放在地址路径里，只有 SecretId / SecretKey 调不通，状态页会显示未启用。
- 环境变量：`SOE_SECRET_ID` / `SOE_SECRET_KEY` / `SOE_APP_ID` / `SOE_ENABLED` / `SOE_SCORE_COEFF` / `SOE_PASS_SCORE` / `SOE_MAX_SECONDS`，见 `.env.example`。后台配置优先于环境变量；后台点「清除后台密钥」会退回环境变量。
- 密钥可以在腾讯云「API 密钥管理」新建，一个账号四条密钥封顶；建议单独建一把只给这个服务用，方便随时轮换。

评分规则：

- 走新版 WebSocket 接口 `wss://soe.cloud.tencent.com/soe/api/<AppID>`：中文引擎 `server_engine_type=16k_zh`、段落模式 `eval_mode=2`、录音模式 `rec_mode=1`（整段一次上传，上限 60 秒）、WAV 格式 `voice_format=1`。
- 鉴权是 HmacSHA1：把 `host + 路径 + 按字典序排好的参数` 拼成原文，用 SecretKey 签名后 Base64，再 URL 编码放进 `signature`。
- 返回「建议分」（0–100）加逐字数组，字级字段是 `MatchTag`：0 正常、1 增读、2 漏读、3 错读（`PronAccuracy` 为 -1 表示这个音根本没发出来）。服务端把这段结果解析成统一结构 `{ score, accuracy, fluency, completion, words: [{ word, accuracy, matchTag }] }`，桌面端与手机端共用。增读产生的 `*` 占位项在原文里没有对应字，解析时直接丢掉，不会显示成「`*` 读错」。
- **打分收口**（`server/src/soe/score.ts`）：SOE 的建议分受苛刻指数影响，通常比字级分高，直接拿来展示会出现「总分 95、明细里却有 0 分的字」这种自相矛盾的画面。服务端因此按两条铁律收口：
  1. 展示分不高于字级平均分——漏读、错读的字按 0 分计入平均，**`PronAccuracy = -1`（引擎没给出音准分，通常是这个字念得又轻又短）归「没听清」，不计入均分**；
  2. 只要有一个字漏读（`MatchTag 2`）或读错（准确度 < 60），分数就压在过关线以下（`min(分数, passScore - 1)`），保证「屏幕上的分数过线」和「每个字都背对了」永远是一回事。
  完成的判定是 `score >= passScore && completion >= 0.7 && mistakes === 0 && unclear <= 字数的 20%`。这里 `mistakes` 只数真读错的字，`unclear` 是没评出来的字——后者不阻断过关（真实案例：《望庐山瀑布》28 字里「日」「看」两个字全程 `PronAccuracy = -1`，孩子其实背对了，旧口径把它按 0 分算进平均，89 分误判不过关）。`weak`（60–84 分，读出来了但调子偏）只列进明细提醒，不阻断过关。展示的准确度也用同一套字级均分，不再单独取 SOE 的 `PronAccuracy`，否则会出现「准确度 96、明细里却有 0 分的字」。
- 默认苛刻指数 `1.4`（偏儿童宽松），**过关线 `90` 分**，单次录音上限 `55` 秒（接口上限 60 秒，留余量），都可以在后台改。后台改完立即生效，客户端下次拉 `/v1/speech/status` 就拿到新值。
- 每个设备每分钟最多 20 次评测，避免一次误触把免费额度刷光。
- 评测目前走腾讯云的免费额度，不需要预充值，也不用开通后付费。额度用尽或账户不可用时接口返回 `4004`，客户端提示「资源包用完了」，此时到腾讯云控制台确认额度即可；不想管额度就点「家人陪我确认」，走人工兜底收星。

错字清单由客户端算，不在服务端：

服务端只回逐字结果，把「哪几处没背准」整理成可展示清单的是共享层 `src/shared/speech.ts`，桌面端和手机端用同一份实现：

- `RECITE_PASS_SCORE = 90`：默认过关线，服务端没给值时的兜底。
- `RECITE_UNCLEAR_RATIO = 0.2`：没评出来的字占全诗两成以内，才算这遍的成绩可信；再多就说明录音环境不行，让孩子换个安静地方重背。
- `RECITE_WRONG_ACCURACY = 60`：准确度低于这个值、又不是没评出来的字，算真的读错。
- `RECITE_WEAK_ACCURACY = 85`：准确度在这个区间，算「音准」——读出来了，调子偏一点，只提醒不阻断。
- `RECITE_MAX_MISSES = 20`：一次最多列 20 条，避免长诗刷屏。
- `reciteMissDetails(result, refText)`：用游标在原文汉字序列里往后找每个返回字，处理「明月」重复出现的定位问题；分类顺序是 `MatchTag 2` → 漏了、`PronAccuracy < 0` → 没听清（不显示 -1 分）、准确度 < 60 → 读错、< 85 → 音准、其余不提；每条带 `word`、原文下标 `index`、`accuracy`（取 0–100 整数）和前后各 2 字的 `context`。顺序不能换：漏读的字也常常带 `PronAccuracy = -1`，先判 -1 会把「整句漏了」说成「没听清」。
- `reciteFailText(result)`：把不过关的原因拼成一句话（「2 个字没背对」/「有 3 处没听清」/「完整度不够」），桌面与手机同一份文案。
- `mergeSegmentResults(results, refTexts)`：长诗分段评测时按段汇总，分数取各段平均、任一段不过则整首不过，错字明细去重后合并。

客户端约定：

- `POST /v1/speech/poem-eval` 的请求体是 `{ refText, audio, title?, poemId? }`，`audio` 为 base64 编码的 WAV（字段名就是 `audio`，不是 `audioBase64`）；可带 `passScore` 覆盖本次过关线。响应 `{ ok, score, accuracy, fluency, completion, pass, passScore, missCount, unclearCount, weakCount, reason, suggestedScore, recordingId, words[] }`：`missCount` 是真读错（含漏读）的字数，大于 0 一定不过关；`unclearCount` 是没评出来的字数；`weakCount` 是读出来但不够准的字数；`reason` 是不过关的具体原因（`pass`｜`mistakes`｜`unclear`｜`completion`｜`score`｜`empty`）；`suggestedScore` 是腾讯云原始建议分，只用于排查、界面不展示；`recordingId` 是这份录音的存档编号（存档关闭或失败时为 `null`）。
- 桌面端 `window.babyAPI.speechStatus()` / `speechEvaluate()` 经主进程转发，主进程用已配对的设备令牌请求本服务；手机 / 平板直接用 `serverUrl + deviceToken` 请求。
- 录音统一是 16k / 16bit / 单声道 WAV（`src/shared/voice/wavRecorder.ts`），不复用 `MediaRecorder` 的 webm。
- 服务端没配密钥、设备没配对或断网时，客户端自动退回「家人陪着确认」，不阻断收星。

## 背诵录音存档

孩子背一遍就留一遍录音，家长事后能重听当时是怎么背的。只在手机 / 平板和电脑端做，电视与硬件小屏不涉及。

- **落盘位置**：`DATA_DIR/recordings/<familyId>/<录音编号>.wav`，和账号库同一个卷（Docker 里是 `./data:/app/data`），容器重建不丢。编号形如 `rec_<uuid>`，家庭与编号都会先过 `isSafeSegment` 白名单（`^[A-Za-z0-9_-]{3,80}$`），挡住 `../` 这类路径穿越。实现见 `server/src/recordings/store.ts`。
- **写入时机**：评分成功的那一次请求里直接写文件 + 入库，不额外上传一遍音频。`POST /v1/speech/poem-eval` 响应多一个 `recordingId`；请求体里可以带 `title` / `poemId`，家长面板靠它显示诗名。
- **失败不影响评分**：存档抛错只写一条 `speech.archive failed` 警告日志，这次评分照常返回，只是没有 `recordingId`。
- **保留策略**：每个家庭最近 200 条，另加 400MB 总量上限，超了按时间从最老的删（先删文件再删库）。一条 55 秒录音约 1.7MB，最坏情况 340MB。
- **开关**：后台「语音评测」页的「存档孩子的背诵录音」，对应 settings 键 `speech.archive`（默认开启）。关掉后评分照常，只是不留录音；`/v1/speech/status` 与后台配置接口都会回 `archive` 字段。
- **回放**：`GET /v1/speech/recordings/:id/audio` 支持 `bytes=` 区间请求，拿 206 和 `Content-Range`，`<audio>` 能拖动进度；越界返回 416，文件已被清理返回 410。跨域头手工补齐（`reply.hijack()` 后不受 CORS 插件管辖）。
- **隔离**：列表、回放、删除都按 `family_id` 过滤，别的家庭拿到的只有 404。

## 云资源用量（v1.21 一期）

只统计服务端 4 个会调用腾讯云的语音入口，**LLM、录音存储、媒体带宽不做**，后台页面保留「LLM / 存储 / 带宽 未接入」说明位。

| 入口 | 路由 | 计费基座 |
| --- | --- | --- |
| SOE 评测 | `POST /v1/speech/poem-eval` | 按次 |
| 一句话 ASR | `POST /v1/voice/asr` | 按音频秒数（向上取整，至少 1 秒）；缺时长 `seconds=0` 并标记 `duration_missing` |
| 流式 ASR | `GET /v1/voice/asr/stream` | 按会话，一次会话只计 1 次 |
| TTS | `POST /v1/voice/tts` | 按发送到上游的字符数；缓存命中不计费 |

计量口径：

- 每次调用落一条 `usage_events`，同时累加到 `usage_daily`（按天 / 资源 / 家庭 / 结果）。两张表都在 server 本地库，**不改客户端 schema 与同步分区**。
- `calls` / `seconds` / `characters` / `success` / `failure` / `timeout` / `rate_limited` / `cache_hits` / `duration_missing` **全部独立成列**：SOE 与流式 ASR 只累加 `calls`，一句话 ASR 只累加 `seconds`，TTS 只累加 `characters`，不复用同一个「用量」字段。
- `calls` 只数**实际发出的上游请求**：成功、失败、超时、重试都累加；本地频控与上游 `RequestLimitExceeded` 也按 1 次调用计并单独归到 `rate_limited`；未配置密钥只记结果、`calls` 为 0；客户端参数校验失败（缺诗文、坏 WAV、超长、空文本）**不落记录**。
- 流式 ASR 在会话开始建立上游连接，无论中间多少分片、成功还是失败，都只记 1 次会话。
- TTS 固定话术缓存命中单独记 `cache_hits`，`calls` / `characters` 都是 0，不计费；多句合成中途失败时，按已经发出的句数与字符累加。
- 一句话 ASR 拿不到音频时长时 `seconds=0`（不按 1 秒估算），`calls` 仍 +1，同时把 `duration_missing` 置 1；接口返回 **422**（非 5xx）并带 `retryable:false`、`duration_missing:true`，客户端不会按失败重试；后台页面显示「缺时长 N 次」。
- `usage_events` 与 `usage_daily` 都保留 180 天（每小时清理），两张表口径一致。

金额与免费额度：

- 金额一律以**整数分**计算与返回（`amountCents`），展示时格式化为两位小数（`amountCny`）；单价在 settings 里存整数微元（1 元 = 1,000,000 微元），避免按秒 / 按字符的浮点累加误差。
- 单价与每月免费额度放服务端 `settings`（`usage.price.*` / `usage.quota.*`，来源记在 `usage.price.*.source` / `usage.quota.*.source`）。启动时 `seedUsageSettings()` 只补齐**完全缺失**的键：有 env 初值写 env 值并标 `env`，否则写出厂产品价并标 `default`；老库升级同样只补缺失项，不覆盖后台改过的值或用户清空后的空值。来源分 `default` / `settings` / `env`，清空后为 `none`。后台「云资源」页可改，改价写现有 `admin_actions` 审计（`update_usage_pricing`，记录前后值，清空记 `null`，不含任何密钥）。
- 单价未配置时只显示用量，金额返回 `null`、页面与 CSV 显示「—」（不是 0）；免费额度未配置时不显示，也不抵扣。免费额度按自然月，查询区间跨几个月就乘几个月，并**按家庭分别抵扣**。
- 对账样本（产品单价）：SOE 0.01 元/次、一句话 ASR 0.001 元/秒、流式 ASR 0.02 元/会话、TTS 0.0001 元/字符；家庭 A 单日 SOE 10 次 + ASR 120 秒 + 流式 3 会话 + TTS 80 字符（另 1 次缓存命中不计费）= `10×0.01 + 120×0.001 + 3×0.02 + 80×0.0001 = 0.10 + 0.12 + 0.06 + 0.008`；TTS 0.008 元四舍五入到分是 0.01，合计 0.29 元。

接口与隐私：

- `GET /admin/api/usage` 支持日期范围（默认最近 30 天，最多 366 天）、`resource`（`soe` / `asr` / `asr_stream` / `tts`）与 `familyKey`（HMAC 截断的家庭筛选键）过滤；未登录 401。
- 只返回计数、费用、免费额度、家庭名与排行；**不返回音频、识别文本、提示词、令牌或家庭主账号邮箱**。
- 原始 `familyId` 只在服务端内部使用：页面、URL、CSV、结构化日志都不出现；筛选走 `GET /admin/api/usage/families?q=` 返回的 `familyKey`，服务端解析后再查库；页面家庭明细只显示家庭名。
- `GET /admin/api/usage/export` 导出 9 列 CSV（UTF-8 BOM，Excel 可直接打开中文家庭名）：日期、资源、家庭名、`calls`、`seconds`、`duration_missing`、`characters`、`billable`、金额；不含任何 ID，内容与当前筛选和 API 家庭明细一致。

运维：

- 新表与索引在 `openDatabase()` 里 `CREATE TABLE / INDEX IF NOT EXISTS`，老库启动自动升级。
- `npm run backup` 的 `VACUUM INTO` 快照天然包含 `usage_events` 与 `usage_daily`；备份清单额外写入 `usageEvents` / `usageDaily` 行数，便于确认新表已进备份。

## 安全设计

- 密码使用 scrypt 加盐哈希；设备令牌为 32 字节随机值，数据库只存 SHA-256 哈希。
- 所有家庭数据查询都带 `family_id` 约束，跨租户读写会被拒绝。
- 配对码 6 位、5 分钟有效、单次使用、最多 5 次失败；接口按 IP 限流。
- WebSocket 只接受 `Authorization: Bearer`，并校验设备类型必须是桌面端。
- 单帧大小、操作条数、媒体大小均有限制；上传文件在电脑端还会校验文件头。
- 不保存业务数据和媒体文件。服务端落盘位置只有两处：账号库与孩子背诵录音（家长要回听），后者落在 `DATA_DIR/recordings` 下、只在家庭内部可见、每户有 200 条 / 400MB 上限，随时可以在后台关掉存档；小芽对话文本（`voice_turns`）与手机 / 平板诊断日志（`diagnostic_logs`）落在账号库里，可按家庭清空 / 按保留期滚动删除。备份时账号库与录音目录必须一起备（见下方「备份与恢复」）。

## 备份与恢复

服务端落盘内容不是单一文件：账号库 `DATA_DIR/growup-accounts.db`（内含家庭、设备、配对码、管理员、审计、小芽对话文本与诊断日志）与录音目录 `DATA_DIR/recordings/` 必须一起备份。

```bash
cd server
npm run backup                         # 输出到 DATA_DIR/backups，保留最近 7 份
npm run backup -- --out /backup --keep 14
docker compose exec api node dist/server/scripts/backup.js   # 容器内执行
```

- `server/scripts/backup.ts` 用 SQLite `VACUUM INTO` 生成一致性快照（不复制 `-wal` / `-shm`），再复制 `recordings/`，写 `manifest.json` 与 `latest.json`。
- 管理后台「备份」页只读展示最近备份时间、大小、路径与最近几次备份，不提供下载、删除或一键恢复。
- 恢复仍走 CLI 且**要求先停服**：`docker compose stop api` → 把备份里的数据库与 `recordings/` 一起还原到 `DATA_DIR` → `docker compose start api`。只还原数据库会出现「有录音记录、文件已丢」。
- 备份脚本可在服务运行时执行；恢复必须在停服状态下进行。

## 本地开发与测试

```bash
cd server
npm install
npm test                 # 认证、配对、租户隔离、中继、离线 / 超时、录音存档
npm run dev              # tsx watch
npm run build            # 输出 dist/
npm run loadtest         # autocannon 压测 /health
npx tsx scripts/rec-e2e.ts   # 真实链路：真录音 → 真腾讯云 SOE 评分 → 落盘 → 列表 / 回放（读 .env 里的密钥，会消耗免费额度）
```

压测与联调时注意：默认不开放注册，本地需要设置 `ALLOW_REGISTRATION=1`。

## 已知限制

- 在线状态保存在单实例内存中；多实例部署需要 Redis 路由，协议不变。
- 电脑必须在线才能同步；电脑离线时手机数据只留在手机本地。
