# 小芽全局伙伴

孩子端一直在场的角色：所有一级页面都有它，会动、会被逗、能听懂话并办事。桌面（Electron）和手机（Capacitor）是同一只。

技术方案见 `小芽全局伙伴方案.md`（仓库外，协作目录），这里是落地后的实现说明。

## 一、结构：一套内核 + 两端薄壳

```
src/shared/sprout/          纯 TS，可单测，不碰 DOM
  types.ts        SproutPhase / Face / Pose / Event / Settings / Bubble
  machine.ts      reduce(state, event, ctx) → { state, effects }
  policy.ts       闸门与配额（冷却、每日气泡、语音轮次、免打扰）
  lines.ts        台词库 + 挑句（同时段不串、同 seed 同句）
  failures.ts     失败话术表（两端共用的唯一来源）
  telemetry.ts    埋点：diff 状态、封装 6 类事件、sink 注入
  defaults.ts     默认设置与尺寸档
  art.ts          画布几何、五官锚点、配色
  SproutArt.tsx   形象渲染（水彩底图 + 矢量五官）
src/main/sprout/turn.ts     主进程只做「听」和「说」
src/renderer/src/lib/sprout/  useSprout（状态机 hook）、voiceTurn（听/办/说）
src/renderer/src/components/sprout/SproutCompanion.tsx  桌面容器
src/mobile/src/components/SproutCompanion.tsx           手机容器（自带轻量版）
server/src/routes/sprout.ts  手机端 relay：/v1/sprout/{status,listen,speak}
```

两端引同一份 `reduce`、同一份 `lines`、同一份 `failures`，所以「什么时候说话、说什么、失败怎么说」不会两头漂移。

## 二、形象

形状不是画出来的，是**一张绘本水彩原稿打底**：头、两片叶、身体、手叶、叶垫、根须、腮红都是位图（`public/sprout/base.png`，700×700，去掉五官与水印的透明底），眼、眉、嘴用矢量叠在上面。这样笔触与纸感来自原稿，表情和动作仍然全部可控。

- 画布 200×250，原稿 5px 折 1 单位，左上角落在 `(-53.2, -30)`。
- 位图用 `foreignObject` 里的 `<img>` 放，不用 SVG `<image>`——后者在 `file://` 下被 CORS 挡成空白。
- 9 种表情：`idle / blink / happy / calm / sad / sleepy / think / listen / surprised`
- 11 种姿态：`idle / wave / hop / cheer / think / lean / speak / sleep / drag / sad / surprised`
- 尺寸三档：S 64 / M 88 / L 116（`SPROUT_SIZE_PX`）。

纯矢量版没删：`SproutArt` 的 `baseUrl` 是可选 prop，不传就走矢量路径（换色、透明底场合还能用）。

## 三、出场与闸门

全部可配置，默认值在 `policy.ts`：

| 闸门 | 默认 |
| --- | --- |
| 点击冷却 | 1.2s |
| 主动气泡 | 6 条 / 天 |
| 语音轮次 | 3 轮 / 10 分钟，40 轮 / 天 |
| 静置入睡 | 3 分钟 |
| 免打扰 | 21:30 – 07:00（静音不弹气泡，但可点） |

一律隐藏的场合（`SproutHiddenReason`）：`disabled`（家长关掉）、`display`（全屏看板）、`parent` / `pin`（家长端与 PIN 层）、`game`（内置游戏）、`epic`（史诗关卡全屏）、`recording`（录屏提示）。层级 `z-index: 60`，在 TabBar 之上、所有遮罩之下。

## 四、互动

- **L0 在场**：呼吸、随机眨眼、静置入睡（zzz）。
- **L1 轻互动**：单击 `hop` + 一句话；连点三下 `surprised`；长按 0.52s 说话（松手结束）；拖动换边并记住位置；双击出四个快捷入口（今天 / 计时 / 勋章 / 说话）；键盘 Enter / Space 等同单击。
- **L2 情境**：打卡成功、目标推进、拿勋章、养成升级、兑换被拒、计时结束都转成 `SproutEvent`，由 `celebrate` / `deny` 触发动作与台词。
- **L3 主动引导**：每页每天最多介绍一次；「今天还剩 N 项」每天最多 2 次，用本地数据算，不调模型。

## 五、语音

### 桌面

```
按住小芽 / 点菜单里的麦克风
  → WavRecorder（16k 单声道 WAV）
  → IPC sprout:listen → main/sprout/turn.ts
      三道闸门（<400ms / 静音 RMS / >15s）→ 识别 → 儿童模式 → 本地直答 → 模型判意图
  → 渲染层执行业务动作（checkin / redeem / timer / query / recite）
  → IPC sprout:speak → 统一 TTS 链（cache → cloud → sherpa → system-sapi）→ Web Audio 播放
```

**动作在孩子端执行**：主进程只回「要做什么」，办没办成以 store actions 的结果为准。所以不会出现「小芽说打卡成功了，界面还没打」。

### 手机

同一份 `WavRecorder`，`POST /v1/sprout/listen` → 本机服务端 → 家庭中转 → 电脑识别判意图 → 回到手机。动作由手机按同一份规则落地（`syncEngine.toggleCheckin` / `redeemReward`），电脑在线时同步过去。合成走 `/v1/sprout/speak`。

手机端默认**开着**语音（与方案最初的默认相反）：点小芽本体或左侧麦克风都能说。

### 两种出声方式

- **实时合成**（上面两条链路）：孩子按住说话后的回答、需要现场生成的句子，走统一 TTS 链，按轮次限额。
- **预合成语音包**：气泡里的固定台词（点它、打卡成功、提醒、彩蛋）不再现场合成，直接播本机烘焙好的 mp3，零延迟、离线可用、不花合成次数。音色、台账和闸门见 [角色语音包](voice-pack.md)。

预合成这一路的闸门是独立的：**孩子自己点的照常出声（不占每日额度、不受免打扰时段限制）**，自动跳出来的话每天最多 8 次、两次至少隔 90 秒、同一句 30 秒内不重播；静音开关与「小芽 / 宠物 / 植物」三个角色开关对两者都生效。

### 并发与互斥

- 播报 / 思考中不开麦（麦克风会拾到自己的声音）。
- 硬件终端正在听 / 想 / 说时，孩子端退让：`listen` 直接回 `TerminalBusy`，`speak` 不出声只出气泡。判定在 `VoiceBridge.terminalBusy()`。
- 任意点击或切页立即停播。

### 失败矩阵（`failures.ts`）

| code | 孩子听到 |
| --- | --- |
| `TooShort` | 太短啦，按住我多说两句。 |
| `NoSpeech` | 我没听清，靠近一点再说一次？ |
| `AsrFailed` | 刚才有点吵，我没听明白。 |
| `NotConfigured` | 现在还没连上云端耳朵，先用点的吧。 |
| `Limited` | 今天聊得够多啦，明天再聊。 |
| `NoModel` | 这个我还不会，先问我今天还剩几项吧。 |
| `TerminalBusy` | 屋里那盏灯正在说话，等它说完我再听。 |
| `MicBlocked` | 打不开麦克风，检查一下系统有没有允许录音。 |
| `Network` | 网络不太好，等会儿再说。 |
| `SynthFailed` | 我嗓子有点哑，先说给你看。 |
| `desktop_offline` | 电脑没连上，先用点按和我玩吧。 |
| 其它 | 我没听明白，再说一次？ |

主进程与手机端只负责把 code 传回来，念什么由这张表决定。

## 六、埋点

`shared/sprout/telemetry.ts` 里留一个 sink，两端启动时接到腾讯云 RUM：

```ts
// src/renderer/src/main.tsx、src/mobile/src/main.tsx
setSproutTelemetrySink((event) => reportRumEvent(event))
```

| 事件 | ext1 | ext2 | ext3 |
| --- | --- | --- | --- |
| `sprout_shown` | 页面 | — | — |
| `sprout_hidden` | 隐藏原因 | 页面 | — |
| `sprout_interact` | tap / double-tap / long-press / drag / menu / keyboard / voice | 页面 | — |
| `sprout_bubble` | 页面 | 是否主动 | 今天还剩几条 |
| `sprout_voice_turn` | `kind` 或 `kind:action` | `1` / `0:失败码` | `ms=…,len=…,asr=…,model=…,tts=…` |
| `sprout_voice_error` | 失败码 | listen / think / speak | — |

红线：**台词文本、识别原文、孩子姓名一律不上报**，只报枚举、长度、耗时。sink 为空（离线预览、单测、RUM 未初始化）时静默丢弃。

`sprout_perf`（帧率采样、轻量模式切换）还没做，等轻量模式落地再一起加。

## 七、设置

`settings.sprout`（`AppData` 里，不进云端同步；手机端存 `localStorage`）：

```ts
{
  enabled: true, size: 'm', edge: 'right', offsetY: 0.44,
  muted: false, voiceEnabled: true, voiceVolume: 0.9,
  dailyBubbles: 6, guideEnabled: true,
  sleepFrom: '21:30', sleepTo: '07:00',
  skin: 'default', reduceMotion: false
}
```

家长端：家长中心 → **设置 → 全局小芽**（独立分组），包含：全局开关、说话与声音（出声 / 静音）、语音对话、三套声音包（小芽 / 宠物 / 植物）开关与试听、位置与大小、免打扰时段、每天主动说话次数。设置页搜索「小芽」「声音包」「免打扰」都能直达。

免打扰时段只拦**主动播报**：孩子主动点小芽、点养成小屋的动作照常出声；要彻底安静用静音开关。

## 八、验证

```bash
npm run typecheck                                  # 三份 tsc
npm run build                                      # 打包（含 out/renderer/sprout/base.png）
npm run build:mobile                               # 手机端（含 dist-mobile/sprout/base.png）
cd server; npx tsc --noEmit -p tsconfig.json
npx vitest run src/shared/sprout                   # 63 passed
npx vitest run --config vitest.e2e.config.ts e2e/sprout.e2e.test.ts   # 真机 Electron
```

单测覆盖：状态迁移与闸门（`machine.test.ts` 26）、台词约束（`lines.test.ts` 10）、失败矩阵（`failures.test.ts` 5）、埋点判定与隐私（`telemetry.test.ts` 15）、默认值归一（`defaults.test.ts` 7）。

e2e 覆盖：点一下出气泡 → 双击出菜单（并断言菜单不超出视口）→ 切页仍在 → 进家长端隐藏。

## 九、已知限制

- **皮肤只有一套**。位图打底之后改色这条路基本断了，`skin` 目前只影响气泡配色。
- `wave` 不能单独摆叶子，只能整只轻摆 5°。
- 桌面不做声纹，一律按当前 `activeChildId`；两个孩子共用一台电脑时是同一只小芽。
- TV 端未做（方案里排 P2，且电视没有麦克风）。
- 形象基准稿是 AI 生成的绘本水彩，受版权与风格一致性限制，表情层是矢量叠加而非逐帧手绘。
