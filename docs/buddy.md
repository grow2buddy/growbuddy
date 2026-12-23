# GrowBuddy（小芽主页）· 桌面与手机端说明

> 状态：**已实现并安装到本地**（应用 `1.21.0`，数据 `schemaVersion = 32`）。
> 本文合并并取代原《GrowBuddy 首页实现方案》（`buddy-home-plan.md`）及其设计稿截图，方案里仍然有效的口径全部保留在下面。
> 适用端：桌面 `src/renderer`、Android 轻量端 `src/mobile`、云端 `server`。

## 0. 本次改动一览

| # | 功能组 | 一句话 | 主要落点 |
| --- | --- | --- | --- |
| 1 | 桌面 GrowBuddy 页 | 对话即首页：HUD 资产在顶栏，今日安排卡片化，去掉专属主题壳层与右栏秀面板 | `components/buddy/*`、`styles/55-buddy-home.css`、`shared/buddy/*` |
| 2 | 孩子端确认式写操作 | 「帮我安排今天」只列候选，孩子点选才真正打卡 / 开计时 | `lib/assistant/chat.ts`、`BuddyChatPanel`、`mobile/BuddyScreen` |
| 3 | 练习题按年级出 | 年级写进上下文，且必须真给题干 + 答案，不许只说「来一道题吧」 | `shared/ai/{context,prompts,practice}.ts`、`main/sprout/turn.ts` |
| 4 | 成长看板（屏保）触发 | 改成「显示时间窗」语义，可设起止时间、支持跨夜 | `renderer/src/lib/display.ts`、`ParentSettingsTab` |
| 5 | 手机端 | 同步桌面视觉语言 + 手机 AI 对话通道 | `mobile/BuddyScreen`、`buddy.css`、`server/routes/sprout.ts`、`main/cloudsync` |
| 6 | 主题收口 | 移除小芽伙伴主题，默认回到基准主题；商店只剩方块大陆 / 萌宠花园两套世界 | `shared/theme/*`、`shared/fragments/*` |
| 7 | 星能 | 学习产出 / 消费 / 退款 / 同步分区 | `shared/starEnergy.ts`、`db/schema.ts`、`shared/sync/*` |
| 8 | 仓库整理 | `.gitignore` 的 `公众号/` 改为 `自媒体/` | `.gitignore` |

## 1. 桌面端 GrowBuddy 页

### 1.1 入口与导航

- `App.tsx` 的 `Tab` 联合类型首位是 `'buddy'`，默认落地页也是它；`home` 仍然是原来的打卡页 `KidHome`，**打卡页逻辑零改动**。
- 底栏首格和手机顶栏标题统一叫 **GrowBuddy**（不再叫「AI 伙伴」）：桌面标签 `13.5px` 正常排布；手机 7 格等宽，首格标签单独压到 `8px`（≤380px 屏为 `7.5px`）并轻微收紧字距，实测 320 / 360 / 390 三档都不出现省略号。
- 伙伴页不渲染全局悬浮小芽 `SproutCompanion`（页面本身就是小芽主页，避免两个小芽并存）；`AssetHud` 只在 `tab === 'buddy'` 时挂到顶栏。
- 正文版心 `min(1340px, 100%)`，与全站 `.page` 及顶栏一致，宽屏不再出现右侧孤岛。

### 1.2 今日安排（打卡卡）

- 卡片化：每张卡整卡可点，项目用自己的 emoji 图标，两行网格 `'emoji name name' / 'emoji goal state'`。
- 网格：`.buddy-schedule-list` 用 `repeat(auto-fill, minmax(min(280px, 100%), 1fr))` 自适应；`min-width: 1000px` 时固定 3 列。
- 分页：`ScheduleCard` 的 `PAGE_SIZE = 6`，宽屏正好两行铺满。

### 1.3 空态与对话

- `≥1100px` 空态切双栏：左栏今日安排（2 列 3 行），右栏大问候 + 5 张带 hint 的建议卡（`.buddy-starter::after` 的 `›` 箭头）。
- `.buddy-starters { margin-block: auto }`，让建议卡在竖向上居中，不贴顶。
- 消息气泡 `max-width: min(78%, 680px)`；输入条贴底。

### 1.4 已移除（勿复活）

- 伙伴页专属主题壳层：大圆头像行 `.buddy-hero-row` + 硬编码欢迎气泡 + 装饰场景（`shared/sprout/BuddyScene.tsx` 与配套场景图已删除，全仓无引用）。
- 右侧窄面板的作品秀 / 勋章秀轮播（同一时刻只渲染一页的那套）。
- 声音图鉴入口、音色切换、TTS 播报、学情洞察卡、本周小剧场等右栏内容：伙伴页只保留对话 + 今日安排。

## 2. 孩子端对话：只提议，不代替孩子写

这是本轮最关键的交互规则，改动集中在 `src/renderer/src/lib/assistant/chat.ts`：

- **不再自动执行**：`childMode` 下模型返回的 `checkin` / `timer` 草稿不再调用 `applyVoiceAction`，而是压成消息上的 `choices: BuddyChatChoice[]`（`shared/types.ts`）；`redeem` 仍走原有的 `pendingRedeem` 二次确认。
- **本地兜底**：问「帮我安排今天」且模型没给动作时，命中 `/安排(一下)?今天|今天(怎么|如何)安排|帮我排一(下|排)|今天先做什么/` 就用 `buildTodaySchedule` 取 active + pending 前 5 条，生成「打卡：X」候选（`planChoicesFromSchedule`）。
- **点选才落库**：新增 `applyBuddyChatChoice({ data, choice })`，**只计算新数据、不写库**；调用方把新 `data` 与更新后的消息一次性 `applyData`，避免「先落打卡、再用旧快照写消息」把刚生成的卡冲掉。点过的 chip 置 `used`，文案从「点我」变「✓ 已记上」，同时在对话里追加一条可撤销动作。
- **手机端同规则**：`BuddyScreen` 收到 `action.checkin` 不再直接 `toggleCheckin`，改为生成候选；顺带修掉一个老 bug——`syncEngine.toggleCheckin` 要的是活动 **id**，旧代码传的是活动名（所以「自动打卡」一直是静默失败），现在先按名字 / 包含匹配出 id 再打卡。
- **实测**：桌面 2/8 → 点选后 3/8；手机 0/4 → 1/4。

## 3. 练习题必须按年级真出题

### 3.1 年级进上下文

`shared/ai/context.ts` 新增 `gradeLabel` / `childStageText`（一年级…六年级、初一/初二/初三），`buildChildDigestInput` 与 `buildChildProfileContext` 都带「年级：X」；档案没填年级时写明「档案未填具体年级」，让模型先问清再出题。手机端 `shared/ai/business.ts` 的 `describeSituation` 同样加年级行。

### 3.2 孩子端口径

`shared/ai/prompts.ts` 新增 `audience: 'parent' | 'child'` 与 `CHILD_EXTRA_RULES`：孩子人称、默认 120 字（出题放宽到 200）、**按档案年级出题**、**绝不允许只说「来一道题吧」而不给题**、不许说「已经帮你打卡了」、身体不适先找大人。

### 3.3 兜底补答（防「空转」）

`shared/ai/practice.ts` 提供 `wantsPractice` / `hasQuestionBody`（判定必须同时有问号与「答案：」）/ `PRACTICE_REPAIR`。桌面 `sendAssistantChat` 用 `ask(repair?)` 包装，主进程 `src/main/sprout/turn.ts` 同样补问一次并采用第二次结果。出题时 `maxTokens` 由 220 提到 460、`trimReply` 上限 120 提到 320，否则题干 + 答案会被截断。

## 4. 成长看板（屏保）触发时机

`renderer/src/lib/display.ts`：

- `shouldShowBoard(display, now)` 改为**显示时间窗**语义：工作日从 `weekdayStart` 到 `weekdayEnd`；周末 / 法定假日按 `holidayAllDay` 从 0 点起算，但仍到结束时间为止。
- `DEFAULT_DISPLAY_END = '21:30'`（没设结束时间时的兜底）；时间窗**左闭右开**；`start === end` 视为没有有效时段，一律不进；`start > end` 按跨夜处理（例如 18:00 → 07:00）。
- 自动进入还要求：窗口可见 + 本应用是系统前台焦点 + 没有正在进行的游戏 / 专注计时 + 不在启动静默期（`App.tsx` 的 `BOOT_BOARD_GRACE_MS = 10 分钟`）与打盹期；进入来源区分 `schedule`（到点）与 `idle`（空闲）。
- 设置页（家长模式 →「成长看板」）：工作日显示时间改成起止两个 `time` 输入，另有「周末与假期全天显示」「无操作自动进入」两个开关 / 分钟数。
- **已知限制**：`idleMinutes` 空闲路径不受时间窗约束——21:30 之后闲置仍会自动进看板，是否也收进时间窗待定。

## 5. 手机端

- 底栏首位 `'buddy'`「GrowBuddy」；`BuddyScreen` 只用一屏聊天，不挂任何秀面板。
- `src/mobile/src/buddy.css` 与桌面共用同一套色板 / 圆角 / 描边：顶栏「GrowBuddy」标题、大问候、5 张带 hint 建议卡、两行 compact 安排卡（单行塞长文案会中文截断，已回退为两行 grid）、贴底消息、打字动画、候选胶囊。
- 对话记录：`src/mobile/src/lib/buddyChat.ts`（本地记录 + `postBuddyChat` / `postBuddyTranscribe` / `buddyErrorText`）。
- 链路：手机 → `POST /v1/sprout/chat`、`/v1/sprout/transcribe`（`server/src/routes/sprout.ts`，设备配对鉴权、每分钟限流、电脑离线返回 503「电脑没有连上」）→ 主进程 `cloudsync` 的 `sprout-chat` / `sprout-transcribe` → 桌面小芽。手机端失败时回落到点按式交互，不阻塞。

## 6. 主题：只剩两套可收集世界

- `ThemeAvailability = 'free' | 'collectible'`，判定统一走 `shared/theme/availability.ts` 的 `isThemeAvailable()`：免费主题恒可装备，不再伪造 9 张碎片占位，装备 / 生效 / 导入复核 / 列表按钮都调它，避免各处判断不一致导致回切。
- **小芽伙伴主题（`buddy-sprout`）已移除**：主题包、封面 `public/themes/buddy-sprout/cover.svg` 与相关用例一并删除。GrowBuddy 页和手机端的视觉写死在各自样式表里（`55-buddy-home.css` / `buddy.css`），不依赖主题包，所以删掉不影响页面观感。
- 默认装备变成基准主题 `default`（`DEFAULT_THEME_ID = 'default'`，`BASE_THEME`，`availability: 'free'`，`vars` 为空、完全沿用 `:root` 暖色），封面 `public/themes/default/cover.svg`。存档里还写着 `buddy-sprout` 的旧数据按「未知主题」处理，`effectiveThemeId` 自动回落 `default`，不需要迁移。
- 主题商店页签只列**方块大陆 / 萌宠花园**两套世界，基准主题不进页签，改用卡片上的「回到默认世界」按钮切回。
- 碎片逻辑随之简化：v32 迁移清掉旧抽卡能量、保底次数、通用碎片余额（仅保留兼容读取）。

## 7. 星能

- 规则与状态：`shared/starEnergy.ts` —— `DEFAULT_STAR_ENERGY_RULES`、`pointsFor`、`dailyLimitFor`、按天滚动、按孩子聚合；产出**唯一来源是学习板块**（作业 / 知识点 / 成绩 / 背诵），消耗三类：奖励兑换、主题、宠物照料。
- 纯函数：`applyEarnStarEnergy` / `applySpendStarEnergy` / `applyRefundStarEnergy`，带 `duplicate` / `daily-cap` / `kind-cap` 三类拦截原因。
- 落库：v32 新增 `star_energy_states`（孩子级余额，主键 `childId`）与 `star_energy_logs`（流水）；奖励与兑换支持 `starCost` 及成交快照，撤销按快照返还。
- 同步：`SYNC_PART_NAMES` 增加 `starEnergy` 分区（`SyncStarEnergyPart` = states + logs），服务端白名单同步更新。

## 8. 验证

- `npm run typecheck`：渲染端、手机端、主进程三套通过。
- `npm test`：全量单测通过，含本轮新增用例——年级进上下文、练习题补答、候选点选才落库、孩子端计时改候选、主题免费可用、看板时间窗（左闭右开 / 跨夜 / `start === end`）。
- `npm run update:local`：已装到 `D:\GrowBuddy`，`1.21.0` 启动正常。
- 界面核对：1654×1078、1280×900、1024×800 桌面真机窗口 + 手机 390×844 预览。

## 9. 待办

- 候选打卡点选后是「直接入账」还是「跳转打卡页」，待确认。
- `idleMinutes` 空闲路径是否也受显示时间窗约束。
- 手机 `styles.css` 里旧的 `.buddy-hero-*`、`is-welcome` 规则已无引用，待清理。

## 10. 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run typecheck` | 三端类型检查 |
| `npm test` | 全量单测 |
| `npm run dev:web` | 桌面渲染端开发，必须 `http://localhost:5180`（`127.0.0.1` 会连不上） |
| `npm run dev:mobile` | 手机端开发 `http://127.0.0.1:5181` |
| `npm run update:local` | 打包并装到 `D:\GrowBuddy`（可加 `--quick` / `--skip-test` / `--no-launch`） |

数据位置：`%APPDATA%\GrowBuddy\growup.db`（schema v32）。
