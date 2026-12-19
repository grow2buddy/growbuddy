# 角色语音包（预合成 TTS）

状态：**已落地（M1–M4 + 首发趣味三件套）** · 2026-12-17 · 涉及小芽、养成小屋（宠物 / 植物）

## 0. 一句话结论

把**固定台词全部预合成成音频**打进安装包，播放延迟接近 0、断网也有声、不再消耗合成额度；需要「现说现答」的对话继续走现有 `speech.tts` 链。首批用**超自然大模型 2.0 音色**，2 万字符免费额度足够把整包重烘十几次。

## 0.1 落地状态（2026-12-17）

- **音频**：291 条台词全部烘好入仓（`src/renderer/public/voice/`，含成长变声、情绪变声、彩蛋、小剧场），手机端构建时只同步小芽那部分（87 条）。
- **代码**：`src/shared/voice/`（台词清单、指纹、索引、闸门、彩蛋、图鉴、剧场）+ `src/renderer/src/lib/voice/`（播放器、连续播放、已听上报）；桌面小芽、手机小芽、养成小屋、声音图鉴、小剧场、商店领养、家长端都已接线。
- **命令**：

```bash
npm run voice:bake                  # 增量烘焙（只补新增 / 改文案的句子）
npm run voice:bake -- --role sprout # 只烘小芽
npm run voice:bake -- --force       # 全量重烘
npm run voice:check                 # CI：校验覆盖、指纹、文件完整性，不合成
```

- **凭据**：`TENCENT_TTS_SECRET_ID / TENCENT_TTS_SECRET_KEY` 或 `.env.voice.local`（已 gitignore，也兼容现有的 `SOE_SECRET_*`）。密钥只在开发机用，运行时播放本地文件，不联网。
- **改文案之后**：跑一次 `npm run voice:bake`；忘了跑也不会上线哑巴，`voice:check` 会拦住，运行时该句静默成普通气泡。

**实测（2026-12-17）**：291 条 / 3008 字 / 3.44MB；首轮全量 236 条约 84 秒，之后增量补 55 条 25 秒；`voice:check` 通过；`npm run build`（`out/renderer/voice/` 291 个）、`build:mobile`（`dist-mobile/voice/` 87 个，只带小芽）产物均正确落盘。全部在免费额度内（2 万字符），未产生费用。

**烘焙踩坑记录（Windows）**，改脚本时别再踩：

| 症状 | 原因 | 处理 |
| --- | --- | --- |
| `EBUSY: resource busy or locked, unlink *.wav`，整批中断且 `index.json` 没写 | ffmpeg/杀软还捏着临时 wav，`rmSync` 在 catch 里二次抛出 | `removeFile()` 5 次退避重试；清理挪到 `finally`；`Promise.all` 包 try/catch，崩溃也照写索引 |
| `ffmpeg 退出码 1` + `No such file or directory: .tmp-xxx.wav` | 成长变声的 `young/grown` 与基础句共用同一 `textHash`，临文件名撞车，一个删了另一个的文件 | 临文件名带上 `variant`：`.tmp-<role>-<hash>[-young\|-grown].wav` |

**覆盖度闸门**：`src/shared/voice/voice-pack.test.ts` 会重算一遍 `index.json`，逐条核对「台词表 ↔ 索引 ↔ 磁盘文件 ↔ sha256」，文案改了没重烘就是红的。

| 想看什么 | 去哪 |
| --- | --- |
| 台词原文（小芽） | `src/shared/sprout/lines.ts`（`SPROUT_LINES`） |
| 台词原文（养成物） | `src/shared/voice/pets.ts` |
| 哪些场景会出声 | `src/shared/voice/catalog.ts` 的 `SPOKEN_SCENES` |
| 音色与语速 | `src/shared/voice/profiles.ts` |
| 索引结构 / 查找 | `src/shared/voice/pack.ts` |
| 出声闸门（8 次 / 90 秒 / 同句 30 秒；免打扰只拦自动播报） | `src/shared/voice/gates.ts` |
| 播放器 | `src/renderer/src/lib/voice/player.ts` |
| 连续播放（小剧场） | `src/renderer/src/lib/voice/index.ts` 的 `speakSequence` / `stopSequence` |
| 已听上报 | `src/renderer/src/lib/voice/heard.ts` + store 的 `markVoiceHeard` |
| 收集进度落库 | `voice_heard` 表（`src/shared/db/schema.ts`）← `AppData.voiceHeard` |
| 声音图鉴（卡片/分组） | `src/shared/voice/gallery.ts` + `components/pets2d/SoundBook.tsx` |
| 小剧场剧本 | `src/shared/voice/theater.ts` |
| 彩蛋条件 | `src/shared/voice/easter.ts` |
| 烘焙脚本 | `scripts/voice-bake.mjs` |

## 1. 现状盘点

| 环节 | 现在怎么做的 | 缺口 |
| --- | --- | --- |
| 合成能力 | 统一 provider 链 `src/shared/speech/provider.ts`（cache → cloud → sherpa → system-sapi），云端经自家 server `/v1/voice/tts` → `server/src/voice/tencent.ts`（TextToVoice，ModelType=1，当前 VoiceType 502007「智小虎」，16k/24k） | 能力齐了，缺的是"固定台词"的资产 |
| 小芽 | 只有 4 个合成音效 `playSproutSound`（pop/cheer/sad/wake）；气泡台词**从不出声**；按住说话才实时合成 | 台词与声音没绑定 |
| 养成小屋 | 完全无声，只有 CSS 动效与粒子 | 从零开始 |
| 资产管线 | `public/pets2d/*.webp` 用 `import.meta.env.BASE_URL` 相对路径，桌面 `file://`、手机 `https://` 都能加载；诗词素材用 `app-poetry` 协议（那套是**下载到用户目录**的，本次不需要） | 可直接借用 pets2d 的路径规则 |

结论：不需要新协议、不碰密钥链路，**只差"音频资产 + 播放与门禁"**。

## 2. 目标与非目标

目标：

- 小芽和养成物在关键时刻开口：延迟 < 100ms、离线可用、音色稳定。
- 一套台词一套音频，改文案能增量重烘，CI 能拦住漏烘。
- 家长能一键关掉，夜里不吵。

非目标：

- 不做常驻闲聊、不做语音对话（已有按住说话）。
- 不做逐字口型；只给形象加一个「说话」姿态。
- 宠物不上手机 / TV（与小芽的现有平台差异保持一致）。

## 3. 总体结构（三层）

```
台词层  src/shared/voice/catalog.ts    唯一事实源：id / text / role / variant（场景白名单见同文件 SPOKEN_SCENES）
资产层  src/renderer/public/voice/     index.json + <role>/<voiceId>-<textHash>.mp3
运行时  src/renderer/src/lib/voice/   选句 → 查表 → 门禁 → 单通道播放
```

运行时链路：`事件 → 台词 id（复用 src/shared/sprout/lines.ts 的 pickLine 选句）→ {n} 等参数替换 → textHash → index 查音频 → 播放`。查不到就**只出气泡不出声**，不报错、不等待。

## 4. 音色分配（超自然大模型 2.0）

| 角色 | VoiceType | 名称 | 语速 | 采样率 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 小芽 | 403000 | 云小朵（特色女童声） | +0.05 | 24k | 主声线，短句为主 |
| 小猫 | 403008 | 云小洋（机灵男童） | +0.10 | 24k | 句尾带「喵」 |
| 小狗 | 403022 | 云小舟（朝气男童） | +0.10 | 24k | 句首带「汪」 |
| 兔子 | 403008 | 云小洋 | +0.15 | 24k | 复用音色，靠语速区分 |
| 狐狸 | 403022 | 云小舟 | +0.20 | 24k | 复用音色，靠语速区分 |
| 植物（卷心菜 / 胡萝卜 / 小麦） | 402001 | 云小团（温柔甜美女声） | -0.15 | 24k | 拟人"心声"，语气轻 |

- 2.0 音色情感只有「中性」，且不支持 SSML，**情绪只能靠文案 + 语速**，不要指望 EmotionCategory。
- 24k 与终端出口一致，省一次重采样。
- 已按正式文案出了 4 段样音：`docs/assets/voice-demo/`（小芽、小猫、小狗、植物各 1 条），请先试听再定音色。

## 5. 台词清单

**小芽**：直接复用 `src/shared/sprout/lines.ts` 现有 71 句（24 个场景），一个字不改。新增一张「出声配置表」决定哪些场景开口：

| 场景 | 出声 | 优先级 | 说明 |
| --- | --- | --- | --- |
| tap / tapMany / wake | ✅ | 3（用户触发） | 点了就一定应声 |
| celebrate.checkin / goal / badge / petStage / epic | ✅ | 2 | 每次事件最多一句 |
| deny.medals / window / soldOut | ✅ | 2 | 拒绝也要有人味 |
| greeting.morning / back | ✅ | 1 | 每天首次进首页 |
| remaining | ✅ | 1 | 每个页面每天最多 1 次 |
| drag / listen / thinking / quiet / pet / works / badges / rewards / study / sleep | ❌ | — | 只出气泡，避免话痨 |

**养成小屋**：台词在 `src/shared/voice/pets.ts`（`SPECIES_VOICE_LINES`），宠物 / 植物两套文案：

| 事件 | 宠物（猫/狗/兔/狐） | 植物（菜/萝卜/麦） |
| --- | --- | --- |
| 领养 | 2 句（含物种拟声） | 2 句 |
| 照顾 feed / water / play | 各 2 句（心情 >=60 / <60 两档） | 施肥 / 浇水 / 松土 各 2 句 |
| 进化（每次跨阶段） | 每阶段 1 句（0→5 共 5 句） | 每阶段 1 句（共 3 句） |
| 满级 | 1 句 | 1 句 |
| 心情低（回来时） | 1 句 | 1 句 |
| 点立绘（撸一下） | 2 句 | 2 句 |
| 调皮术法 | 2 句 | 2 句 |

**参数句**：`remaining` 的 `{n}` 预烘 1–12，超出 12 直接静音（不引实时合成，见 §9）。

合计约 **155 条 / 1500 字符**。

## 6. 生成工具 `scripts/voice-bake.mjs`

命令：

```bash
npm run voice:bake                        # 全量增量（只补新增/改文案的）
npm run voice:bake -- --role sprout       # 只烘小芽
npm run voice:bake -- --force             # 忽略 hash 全量重烘
npm run voice:check                       # CI：只校验，不合成
```

凭据：默认读环境变量 `TENCENT_TTS_SECRET_ID / SECRET_KEY`（放 `.env.voice.local`，已 gitignore）；也可 `--via-server http://127.0.0.1:8787 --token <设备令牌>` 走现有 `/v1/voice/tts`，密钥不出服务端。

流程：

1. 读台词表 → 算 `textHash`：归一化空白后做双种子 FNV-1a，拼成 12 位十六进制（`src/shared/voice/hash.ts`）。不用 SHA-1/SHA-256，是因为桌面端跑在 `file://` 下没有 `crypto.subtle`，烘焙脚本与浏览器必须算出同一个值。
2. 与 `index.json` 比对：hash 相同且文件存在且大小 > 1KB → 跳过。
3. 待合成的按 **3 并发**调 `TextToVoice`（ModelType=1、SampleRate=24000、Codec=wav、超 150 字自动切句）。
4. ffmpeg 后处理：去首尾静音 → `loudnorm I=-16:TP=-2` → 48kbps 单声道 mp3。
5. 校验时长 0.3–12s；不达标记失败不写盘。
6. 原子写文件 + 更新 `index.json`；打印「新增 / 复用 / 失败」计数、总字符数、耗时。

产物与索引：

```
src/renderer/public/voice/
  index.json
  sprout/403000-9f2c1a7b3d40.mp3
  pets/dog/403022-4b81e0c95a12.mp3
```

```json
{
  "version": 1,
  "voices": { "sprout": { "voiceType": 403000, "speed": 0.05 }, "cat": { "voiceType": 403008, "speed": 0.1 } },
  "format": { "codec": "mp3", "bitrate": 48000, "sampleRate": 24000, "channels": 1 },
  "generatedAt": "2026-12-17T05:46:36.526Z",
  "entries": [
    {
      "id": "sprout.tap.0",
      "role": "sprout",
      "textHash": "9f2c1a7b3d40",
      "file": "sprout/403000-9f2c1a7b3d40.mp3",
      "text": "我在呢。",
      "ms": 1180,
      "bytes": 9600,
      "sha256": "…"
    }
  ]
}
```

失败策略：单条失败不阻塞其余；结束退出码非 0 并列出 id 与错误码（`NoFreeAccount` / 欠费 / 限频 → 直接提示去控制台开通或领免费包）。

`voice:check` 校验四件事：每条台词都有条目、hash 与当前文案一致、文件存在且非空、index 里没有孤儿文件。**这一条进 CI**，防止"改了文案没重烘，上线变哑巴"。

## 7. 运行时（渲染层）

新增语音模块（共享层负责索引与门禁，渲染层负责播放）：

- `src/shared/voice/pack.ts`：懒加载 `index.json`（`BASE_URL` 拼路径，与 pets2d 同一套规则），`resolveLine(id, ctx)`、`resolveText(text)` 返回 url；缓存 `Map<textHash, entry>`。
- `src/renderer/src/lib/voice/player.ts`：单通道 `HTMLAudioElement`；`speak(entry, { volume, priority })`、`stop()`、`unlock()`（首次用户手势解锁，手机 WebView 必需）；正在播报时新请求按优先级抢占或丢弃。
- `src/renderer/src/lib/voice/index.ts`：`speakScene(scene, ctx)`、`speakPetEvent(event, pet)`、`stopVoice()`。

门禁（`src/shared/voice/gates.ts`）：

| 规则 | 默认 |
| --- | --- |
| 总开关 | `settings.sprout.voiceEnabled`（已有） |
| 静音 | `muted`（已有） |
| 免打扰 | 21:30–07:00 只拦"自己跳出来说话"的自动播报；孩子自己点的（priority 3：摸头、照顾动作、小剧场、图鉴回听）照常出声 |
| 主动出声上限 | 8 次 / 天，间隔 ≥ 90s |
| 同句去重 | 同一 `id` 30s 内不重播 |
| 互斥 | 按住说话中 / 播报中 / 终端 busy → 不出声（`sprout:status` 增 `terminalBusy` 字段） |
| 打断 | 任意点击、切页、进家长端立即停 |

优先级：用户点击(3) > 宠物进化(3) > 庆祝/拒绝(2) > 主动引导(1) = 照顾动作(1)。**同一次事件只播一条**：宠物进化和"打卡成功"同时发生时播宠物，小芽只出气泡。
音效与语音互斥：事件有语音时跳过 `playSproutSound` 的和弦，避免两条声音打架。

接线点：

- `src/renderer/src/components/sprout/SproutCompanion.tsx`：`onSound` 改为 `emit('say' | 'sound')`，气泡 effect 里按 §5 配置表决定是否开口。
- `src/renderer/src/components/PetsPage.tsx`：照顾按钮、`EvolutionModal` 打开、领养成功、术法、点立绘。
- 其它（打卡、计时、勋章）：保持现有音效，不叠语音。

## 8. 服务端与家长端

- `server/src/routes/voice.ts`：`VoiceType` 加白名单（2.0 角色集合 + 现有 502007），`Speed` 收紧到 [-0.5, 1]，`ModelType` 固定 1；批量烘焙请求按条计限流。运行时链路不变。
- 终端默认音色从 502007 换 403000 可选做（同一账号、同一接口），换之前先真机试听；不换也不影响本次。
- 家长端：「设置 → 全局小芽」独立成组，里面有「说话与声音」「语音对话」「角色声音」（小芽 / 宠物 / 植物 三个开关 + 每角色试听）、位置大小、免打扰时段、每天主动说话次数。试听读本机 pack，不联网、不计额度。

## 9. 回退

- pack 未命中 / 文件损坏 / 解码失败 → 气泡照出，仅不出声，埋点一次 `voice_miss`。
- **不**在 miss 时实时合成：气泡是"顺手说一句"，等 1.5–3s 才出声反而不自然，还会吃额度、和麦克风抢资源。
- 二期可选：桌面且在 Wi-Fi 下，miss 时后台合成并写入 `userData/voice-cache`，下次同样文案就能出声（复用 `speech.tts` 链，不改协议）。

## 10. 成本与体积

| 项 | 数值 |
| --- | --- |
| 条数 | **实测 291 条** = 小芽 87 + 养成物基础 107 + 小剧场 34 + 成长/情绪变体 63（young / grown / low 各 21）。依据 `index.json`：291 条中 `variant` 63 条、`theater.*` 34 条；小芽以外的 204 条去掉 63 条变体、34 条小剧场，余 107 条基础台词 |
| 字符 | 实测 3008 字（去重后） |
| 2.0 价格 | 2.5 元 / 万字符（后付费）；免费资源包 2 万字符、3 个月有效、每账号一次 |
| 首批成本 | 0 元（在免费额度内）；之后每次全量重烘约 0.75 元 |
| 体积 | 实测 **3.44MB**（48kbps 单声道，平均 12KB/条）；手机只带小芽 87 条 ≈ 1.05MB |
| 合成耗时 | 3 并发，291 条约 110 秒 |

## 11. 验收

**已通过（2026-12-17）**

- `npx vitest run src/shared/voice` → 48 项全绿：
  - `voice.test.ts`：指纹稳定/忽略空白/不撞；台词清单唯一性与场景白名单；参数句 1..12 展开；变体齐全（含 `low`）；索引解析与变体回退；阶段变声与「心情低优先」；闸门（静音/免打扰只拦自动/日限 8/间隔 90s/同句 30s/priority 3 绕行/跨天重置）；彩蛋日期；小剧场周轮换与物种映射；图鉴卡片唯一性与已听标识。
  - `voice-pack.test.ts`：覆盖度与 sha256 对账（读真实 `index.json`），见 §0.1。
- `npm run voice:check`：291/291，字数 3008。
- `npm run typecheck`（node / web / mobile 三端）通过；`npm test` 172 文件 / 1795+ 项通过；`npm run build`、`npm run build:mobile` 通过。
- 音频抽查：小芽问候/提醒/庆祝/彩蛋、宠物喂养与摸头、植物心声、七种音色的小剧场、心情低的蔫版，音色语速一致。
- 2026-12-17 补：Electron 冒烟脚本验证 `file://` 下 `fetch('voice/index.json')` 与 `new Audio('voice/...mp3')` 均可用（canplay 2.44s），静默不是资源层问题；真机静默的根因是 22:06 落在免打扰时段、小剧场首句被闸门拦下。

**待人工过一遍（这次重点）**

- 声音图鉴：点几个按钮后回到 `养成小屋 → 声音图鉴`，对应卡片变亮；点卡片能回听；没听过的仍是 🔒 ？？？；**重启应用后收集进度还在**（`voice_heard` 表）。
- 小剧场：点「本周」那一段，五句按顺序播、不叠音；播到一半切标签或换伙伴，声音立刻停；**夜里（21:30 之后）点也有声**。
- 情绪双版本：把某只养成物的心情降到 35 以下（断几天不照顾），照顾它时声音明显变蔫、变慢。
- 静音开关打开后点小剧场/图鉴：不出声，但下面会出现一行"声音被关掉了"的提示。
- 终端正在说话时点小芽：让位不出声。
- 拔网线：气泡与声音都正常（纯本地文件）。
- 家长端把某个角色关掉后，该角色确实不再出声。

## 12. 里程碑

| 阶段 | 内容 | 工作量 | 状态 |
| --- | --- | --- | --- |
| M1 | 台词表 + pack 加载 + 小芽接线（含门禁） | 0.5–1 天 | ✅ |
| M2 | `voice-bake` + `voice:check` + 首批音频 | 0.5 天 | ✅ |
| M3 | 养成小屋台词与接线（含优先级、去重） | 0.5 天 | ✅ |
| M4 | 家长端试听开关、埋点、文档 | 0.5 天 | ✅ |

合计约 2–2.5 人日，实际一天内落地。发版建议不变：**小芽先开口**，宠物紧随其后（先验证音量与打扰度）。

## 13. 风险与取舍

- **文案漂移**：`voice:check` 进 CI，运行时 miss 静默降级，最坏是某句没声，不会崩。
- **音色漂移**：voice id、speed、采样率写进 `index.json`，只有重烘才会变；不读用户设置，保证所有家庭听到的是同一只小芽。
- **打扰度**：默认每天 8 次、90s 间隔、夜间静音；家长可一键关。这是最容易翻车的地方，建议首发就把上限压住。
- **体积**：2.4MB 可接受；若以后要多语言 / 多音色，再改「首次启动下载 pack」，复用诗词素材那套 manifest + sha256 校验即可。
- **隐私**：语音包是合成音，不含孩子录音；烘焙只把台词文本发到自家 server（与 `docs/terminal-voice.md` 的对外表述一致）。

## 14. 评审结论（2026-12-17）

| 事项 | 结论 |
| --- | --- |
| 音色 | 确认：小芽 403000 云小朵、小猫 403008 云小洋、小狗 403022 云小舟、植物 402001 云小团 |
| 范围 | 小芽 + 养成小屋一起做 |
| 音频存放 | 直接入仓（`src/renderer/public/voice/`，随包分发，离线可构建） |
| 宠物说话方式 | 拟声打头 + 短句（「汪！我吃饱啦」），既像宠物又听得懂；纯拟声只保留在音效层 |

## 15. 趣味化设计（让小朋友想点它）

原则：**声音只在"值得开口"的瞬间出现**，宁可少说，不要变成背景噪音。以下按性价比排序。

| # | 玩法 | 孩子的感受 | 实现要点 | 增量成本 |
| --- | --- | --- | --- | --- |
| 1 | 成长变声 | 同一句台词，幼年尖细快、成年沉稳慢，长大"真的换嗓子了" | 关键台词按阶段烘 2–3 个变体（speed / pitch / 音色微调），运行时按 `stageIndex` 选 | 多 40–60 条，+0.8MB |
| 2 | 双角色小剧场 | 小芽和宠物一问一答，像动画片 | 成对台词按顺序播（`speakSequence`），每周解锁一段 4–6 句 / 15 秒 | 每周 1 段，+0.3MB/月 |
| 3 | 隐藏彩蛋 | 生日、节日、连续打卡 7/30 天、深夜、下雨天有专属台词 | 彩蛋表 `{条件 → 台词 id}`，命中才播；条件用本地数据算，不联网 | 20–30 条，+0.5MB |
| 4 | 摸头 / 连击 | 点立绘会哼一声，连点五下"别挠啦，叶子要掉了" | 复用现有点击/`tapMany` 逻辑，只出声不写数据 | 8 条 |
| 5 | 声音图鉴 | 听过的台词进"声音卡"，可以反复回听、收集 | 复用 `petDiary` 的图鉴结构，加 `heard` 标记 | 0 条（用已有音频） |
| 6 | 情绪双版本 | 心情低时同一句说得蔫一点，照顾回来就精神了 | 每个 care 台词烘「开心 / 蔫」两版 | 20 条 |
| 7 | 亲子录音 | 爸爸/妈妈录的"晚安"在睡前播，比合成音更亲 | 家长端录 1–3 条存 `userData`，不进同步、不上云 | 0 合成成本 |
| 8 | 学舌 | 孩子说一句，小芽变调重复最后三个字 | 纯本地回放 + `playbackRate 1.3`，不保存、不上传 | 0 |

不建议做的：

- 每条气泡都出声 —— 一天几十次，孩子三天就烦，家长会直接关掉。
- 给 TTS 加变声器做"机器人音" —— 2.0 的自然度会被破坏，听着像坏掉的玩具。
- 孩子专注写作业时插话 —— 免打扰时段和"正在计时"状态一律只出气泡。
- 让孩子等合成（1.5–3s）—— 预烘就是为了消灭等待。

**建议首发组合**：1（成长变声）+ 3（彩蛋）+ 4（摸头）+ 5（声音图鉴）。四条都不改数据结构，能在一版里做完，且都能被孩子"发现"。第 2 条（小剧场）留作 v1.18 的更新亮点，第 7 条（亲子录音）单独评估隐私后再上。

### 15.1 落地情况（2026-12-17）

| # | 玩法 | 状态 | 落在哪 |
| --- | --- | --- | --- |
| 1 | 成长变声 | ✅ | `profiles.ts` 的 `VARIANT_SPEED_DELTA`（young +0.12 / grown −0.1）+ `stageVariant`；宠物按 `stageIndex` 选 young/grown 文件 |
| 2 | 双角色小剧场 | ✅ | `theater.ts` 两段剧本（种一颗星星 / 下雨天）+ `speakSequence` 顺序播放 + 声音图鉴页顶部入口 |
| 3 | 隐藏彩蛋 | ✅ | `easter.ts`（生日优先，另有 01-01 / 06-01 / 09-01 / 07-01）+ 小芽组件里 `growbuddy-sprout-easter-<date>` 只放一次 |
| 4 | 摸头 | ✅ | `PetsPage.tsx` 点立绘 2.4s 冷却，播 `pet` 句；连点不再叠音 |
| 5 | 声音图鉴 | ✅ | `gallery.ts` 卡片 + `SoundBook.tsx` 面板 + `AppData.voiceHeard` 持久化 |
| 6 | 情绪双版本 | ✅ | `low` 变体（speed −0.16）+ `pickVoiceVariant`：心情 < 35 时同一句说得蔫 |
| 7 / 8 | 亲子录音 / 学舌 | ⬜ | 见上表；亲子录音要先过隐私评估 |

### 15.2 这一版新增的三件事

**声音图鉴（孩子视角）**

- 入口：养成小屋第四个标签「声音图鉴」🔊，顶部一条总进度（已听 x / **228** 张卡；291 是随包音频条目数，含变体与小剧场，不是卡片分母）。
- 卡片分八组（小芽、四种宠物、三种植物），**听过的显示原句 + 🔊，没听过的显示 🔒 ？？？**——孩子为了点亮会主动去点各种按钮，这正是想要的行为。
- 回听走 priority 3 通道：不占每日 8 次额度、不受 90 秒间隔限制、夜里也能听（孩子主动点的），但仍尊重静音与角色开关。
- 收集进度存在 `AppData.voiceHeard`，落库到 **`voice_heard` 表**（每个孩子一行 `childId` + `keys` JSON，只存 `role|textHash`，不含原句、不含隐私），随现有数据一起本地保存与云同步。

**小剧场（每周一段）**

- 两段剧本，每段 5 句、约 15 秒：小芽 3 句 + 伙伴 2 句；伙伴的每一句都按七种音色各烘一份，孩子养的是谁就用谁的声音演。
- 每周按 ISO 周号轮换并打「本周」标记，**往期照样能回听**——锁起来只会扫兴。
- 播放规则：整体只过一次闸门（静音 / 角色开关照旧生效），后续句用 `bypass` 连播；每句之间按索引里的真实时长 + 260ms 停顿，切标签、换伙伴、点别的声音都会立刻 `stopSequence`。
- 被拦（静音 / 声音没准备好）时会在小剧场下面显示一行可读提示，不再"点了没反应"。
- 没有伙伴时按钮置灰并提示"先领养一只伙伴"。

**情绪双版本**

- 照顾类台词多烘一版 `low`（语速 −0.16），`pickVoiceVariant` 的优先级是 **心情低 > 成长阶段 > 基础版本**。
- 触发阈值 35，和「有点想你多陪陪它」那条提示同一个值，孩子看到的表情和听到的嗓音是一致的。

### 15.3 2026-12-17 真机反馈后的三处修正

**症状**：孩子点小剧场两个按钮，一句都不响。

**根因**：当时 22:06 落在免打扰时段（21:30–07:00），小剧场首句按普通闸门判定为「自动出声」被拦，首句不过则整段不播；而界面没有任何提示，看起来像坏了。资源层没问题——Electron 冒烟脚本已确认 `file://` 下 `fetch('voice/index.json')` 返回 200、`new Audio('voice/...mp3')` 能 `canplay`。

**改法**

1. 免打扰只拦「自己跳出来说话」：`canPlayVoice` 只在 `priority < 3` 时判 `quiet`。孩子主动点的（摸头、照顾、小剧场、图鉴回听）照常出声，夜里也一样；要彻底安静用静音开关。
2. 被拦要有回应：播放器记 `lastBlockReason`，图鉴回听与小剧场在 `quiet / muted / disabled / missing` 时于小剧场下方显示一行提示（`.vs-hint-alert`），不再「点了没反应」。
3. 图鉴回听从 `preview` 通道改成 `priority 3`：不再绕过静音与角色开关，和小剧场口径一致；同时因为走正常播放，回听也会计入「已听」。

**顺带修掉的两个隐患**

- `AppData.voiceHeard` 原本没有对应表，收集进度重启即丢：新增 `voice_heard`（`childId` 主键 + `keys` JSON 列，见 `src/shared/db/schema.ts`），历史库启动时由 `CREATE TABLE IF NOT EXISTS` 自动补建。
- 家长端的小芽设置原本挤在「设置 → 常用与安全」里：现在独立成「设置 → 全局小芽」分组，声音包三开关、试听、免打扰、每日次数集中在一页，设置搜索索引同步改指向。

**回归**：闸门单测补「免打扰不拦主动点击」；`src/shared/db/mappers.test.ts` 补 `voice_heard` 列与样本；历史库升级测试的表数量断言更新到 41。
