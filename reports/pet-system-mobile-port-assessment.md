# 养成体系移植手机 / 平板端 · 可行性评估

> 评估对象：桌面端（Electron）养成小屋全部能力 → `src/mobile/`（Capacitor Android/iOS WebView）轻客户端
> 评估方式：按仓库现状逐文件盘点（代码行数、依赖、IPC、表结构、同步分区、资源体积），不含推测
> 代码基线：分支 `trae/agent-5840e66c5b7256c6`，提交 `0aa624f`（版本 1.19.2）

**范围变更记录**

| 版本 | 变更 | 影响章节 |
| --- | --- | --- |
| v1 | 初评：声音图鉴 / 每周小剧场 / 章节奖励列为「不适合手机」 | §3、§4 |
| v2 | 章节奖励移出手机范围，明确**桌面专属**；声音图鉴 / 小剧场改为**可做** | §3 档 4、§4、§6.1–6.3 |
| v3 | **调皮术法改为完整版（不做裁剪）**；新增 **移动端 UI 与视觉硬门槛** | §6.4、§7、总盘子 |

---


## 0. 结论先行

| 问题 | 结论 |
| --- | --- |
| 能否"全部移植" | **技术上可以，但不能"照搬"，也不建议一次全搬**。养成链路的可视化与规则层 0 处依赖 Electron 专有 API，可平移；瓶颈在手机端没有养成数据通路、没有养成页面、没有家长语音控制开关 |
| 现在能不能直接跑 | **不能**。手机端 8 个页签无养成入口；9 个同步分区不含 `pets` 系列 6 张表中的任何一张；手机端打卡目前**不会**给养成物加经验 |
| 建议范围 | 期 1 做「领养 + 打卡成长 + 图鉴查看」，期 2 做「照顾 + 纪念册/明信片 + 进化仪式 + **完整术法** + 每周小剧场」，期 3 单开「声音图鉴」；**章节奖励明确保留桌面专属，不移植**（见 §6.3）；**底栏冻结为 5 页签 + 更多面板**（§7.1.1） |
| 工作量量级 | 期 1 **9–14 人日**；期 2 **12–22 人日**（含完整术法 + 小剧场 + 语音家长设置）；期 3（声音图鉴）**3–6 人日**；UI 规范与走查修版 **5–10 人日**（单列）；跨端联调与真机回归 **4–6 人日**；合计 **33–58 人日** |
| 交付硬门槛 | **手机/平板 UI 必须布局合理、整体美观**，按 §7 的 8 条质量门槛验收（无横向滚动、命中区 ≥44×44、对比度、≤3 次点击、首屏时间、滚动帧率、双形态截图评审）；真机与目检项不可用单测代替 |
| 最大风险 | ①手机端打卡当前不触发养成经验（必须补，属功能断点）②照顾动作缺幂等键，重试会重复计数 ③家长静音/免打扰设置不在同步分区里 ④规则层代码在 `renderer/` 下、不在 `shared/`，与"共享层"定位不符 ⑤章节进度依赖超过 60 天的历史打卡，手机本地算不出来（见 §6.3）⑥底栏 6 格已是 44dp 上限附近，**新增页签只能进更多面板**（§7.1.1）⑦完整术法的滤镜动画是低端平板主要掉帧源（§6.4） |

### 与任务描述不一致的 4 点（先更正，避免按错误前提决策）

| # | 任务描述 | 仓库实际 | 影响 |
| --- | --- | --- | --- |
| 1 | 调皮术法在 `src/shared/pets/trick.ts` | **该路径不存在**。实际在 [trick.ts](../src/renderer/src/lib/pets/trick.ts)，整个养成逻辑库都在 `src/renderer/src/lib/pets/` | 逻辑层不是 shared，手机端要靠 `@renderer` 别名跨引（已有先例，见 §2.4），或先下沉到 `src/shared/pets/` |
| 2 | 养成相关是 `pet_memories`/`pet_dex`/`pet_adventures`/`chapter_claims` 四张表 | 还有**核心表 `pets`** 与声音图鉴的 `voice_heard`，共 **6 张**养成链路表，全部不在同步分区内 | 只同步那四张表没有意义（没有 `pets` 就没有宠物本体） |
| 3 | 手机端用 Capacitor SQLite，与桌面 better-sqlite3 比 schema/迁移 | 手机轻客户端**不写 SQLite**，业务数据是 JSON 分区缓存（[storage.ts](../src/mobile/src/lib/storage.ts)）；Capacitor SQLite 驱动存在于 [db/index.ts](../src/renderer/src/lib/db/index.ts)，服务于"**把全量渲染端跑在 Capacitor 上**"的另一条路径，当前没有构建脚本产出它 | "同源"只在休眠路径成立；轻客户端走的是同步分区，不存在第二份 schema |
| 4 | 最小可用含"打卡联动" | 桌面端 `applyCheckinGrowth` 只在渲染端**两条孩子打卡入口**被调用（[store.tsx:1189](../src/renderer/src/store.tsx#L1189)、[store.tsx:1317](../src/renderer/src/store.tsx#L1317)）；手机打卡经 `applyIncomingOp` 合并不走这条链路 | **今天手机打卡不加养成经验**，期 1 必须补，否则"打卡联动"是空承诺 |

---

## 1. 桌面端养成体系盘点

### 1.1 总览

- 养成相关代码：逻辑 **949 行**（5 个模块）+ 测试 **791 行**（5 个文件）+ 组件 **1941 行**（4 个）+ 样式 **3021 行**（4 个，不含手机预览用 `27-mobile-preview-pets.css` 338 行）
- 美术：`src/renderer/public/pets2d/` **98 张 webp / 3.4MB**（25 张基础立绘 ≈1.4MB + 房间背景 120K + 72 张表情层 2.0MB）
- 语音：`src/renderer/public/voice/` 291 条 / 3.44MB（按 `index.json` 字节合计）。其中宠物与植物 **204 条 / 2.36MB**（非变体 141 条 1.61MB + 成长/情绪变体 63 条 0.75MB），小芽 87 条 / 1.08MB（手机端已带）
- 声音图鉴卡片：**228 张**（`voiceGalleryTotal()`，非变体按 `role|text` 去重），不是文档里写的 291（详见 §6.1）
- 数据表：`pets`、`pet_memories`、`pet_dex`、`pet_adventures`、`chapter_claims`、`voice_heard`
- **宠物专用主进程 IPC：0 个**。渲染端持整份 `AppData`，只有 `data:load` / `data:save` 两个通用通道（[preload/index.ts:64-65](../src/preload/index.ts#L64)），宠物数据随整份文档落盘
- **Electron 专有 API 依赖：0 处**。宠物代码不 import `fs` / `path` / `electron` / `better-sqlite3`；不涉及窗口、托盘、原生模块

### 1.2 逐项能力

| 能力 | 实现位置 | 数据 | Electron 专有依赖 | 可移植性 |
| --- | --- | --- | --- | --- |
| 物种/阶段/经验阈值/照顾常量 | [catalog.ts](../src/renderer/src/lib/pets/catalog.ts)（176 行，`COMPANION_SPECIES` 7 物种、宠物 6 阶 `0/45/130/250/400/600`、植物 4 阶 `0/40/120/260`） | 代码常量，不入库 | 无 | 直接复用 |
| 领养（勋章兑换） | [store.tsx:2743-2793](../src/renderer/src/store.tsx#L2743) `adoptCompanion`；入口在 [RewardsPage.tsx:799-899](../src/renderer/src/components/RewardsPage.tsx#L799) 的「养成小屋」货架 | `pets` 新增一行 + `redemptions` 一条 `type=companion`、带 `speciesId` | 无 | 需适配（手机勋章页复刻货架 + 新增同步操作） |
| 打卡驱动成长 | [growth.ts:27](../src/renderer/src/lib/pets/growth.ts#L27) `applyCheckinGrowth`；调用点仅 [store.tsx:1189](../src/renderer/src/store.tsx#L1189)、[store.tsx:1317](../src/renderer/src/store.tsx#L1317) | `pets.exp` / `pets.stageIndex` | 无 | 需适配（手机来源打卡要补调用，见 §0 第 4 点） |
| 每日打卡经验上限 6 次 | [catalog.ts:14](../src/renderer/src/lib/pets/catalog.ts#L14)，按打卡归属日期计数 | `checkins` | 无 | 直接复用（依赖 checkins 分区，已存在） |
| 照顾（喂食/浇水/玩耍，每日 3 次） | [growth.ts:83](../src/renderer/src/lib/pets/growth.ts#L83) `applyCare`；UI 在 [PetsPage.tsx:628-664](../src/renderer/src/components/PetsPage.tsx#L628) | `pets.careToday` / `lastCareDate` / `mood` / `exp` | 无 | 需重做 UI + 需适配 op（幂等是难点） |
| 心情上限/初始值/跨天回落 | [catalog.ts:18-26](../src/renderer/src/lib/pets/catalog.ts#L18)、[growth.ts:66](../src/renderer/src/lib/pets/growth.ts#L66) `settlePetMood` | `pets.mood` | 无 | 直接复用（读时计算，写回靠照顾/提交） |
| 2D 立绘 / 表情层 / 房间背景 | [sprites.ts](../src/renderer/src/lib/pets/sprites.ts)（158 行，98 张图映射）、[PetArt2D.tsx](../src/renderer/src/components/pets2d/PetArt2D.tsx)（604 行） | 静态资源，`BASE_URL + /pets2d/…` | 无（`import.meta.env.BASE_URL` 是 Vite 能力，非 Electron） | 组件直接复用；基础立绘必带，72 张表情层随完整术法决策（§6.4） |
| 进化仪式弹窗 | [PetDiary.tsx:76](../src/renderer/src/components/pets2d/PetDiary.tsx#L76) `EvolutionModal`；触发队列 [PetsPage.tsx:107-125](../src/renderer/src/components/PetsPage.tsx#L107) | `pets.celebratedStage` | 无 | 组件可复用，触发逻辑需重做 |
| 图鉴（物种 × 最高阶段） | [PetDiary.tsx:208](../src/renderer/src/components/pets2d/PetDiary.tsx#L208) `PetDexPanel`；写入 [petDiary.ts:192](../src/renderer/src/lib/pets/petDiary.ts#L192) `confirmEvolution` + `upsertDex` | `pet_dex`（每孩子×物种一行，`maxStage` 只增不减） | 无 | 组件可复用，需同步分区支撑 |
| 形态预览（大图/前后翻） | [PetDiary.tsx:208](../src/renderer/src/components/pets2d/PetDiary.tsx#L208) 内嵌预览，支持 `Esc`/左右键 | `pet_dex` | 无 | 需重做交互（触摸替代键盘） |
| 纪念册（进化记录 + 明信片） | [PetDiary.tsx:331](../src/renderer/src/components/pets2d/PetDiary.tsx#L331) `MemoryBookPanel` | `pet_memories`（`type`: evolve / postcard / chapter） | 无 | 组件可复用，需同步分区 |
| 探险明信片结算 | [petDiary.ts:282](../src/renderer/src/lib/pets/petDiary.ts#L282) `settleAdventure`；[PetsPage.tsx:128-134](../src/renderer/src/components/PetsPage.tsx#L128) 进页触发 | `pet_adventures` + `pet_memories` | 无 | 桌面结算、手机只读展示最省 |
| 调皮术法 | [trick.ts](../src/renderer/src/lib/pets/trick.ts)（56 行，按立绘去重抽形态）；UI [PetsPage.tsx:429-475](../src/renderer/src/components/PetsPage.tsx#L429)（12 秒自动还原、14 个星星）+ 样式 [47-pet-sprite.css:932-1092](../src/renderer/src/styles/47-pet-sprite.css#L932) | 纯展示，不写库 | 无 | **可完整上手机**，但动效与触摸交互需重做（见 §6.4） |
| 声音：事件语音 | [shared/voice/pets.ts](../src/shared/voice/pets.ts)（149 行台词）+ [lib/voice/player.ts](../src/renderer/src/lib/voice/player.ts)（281 行） | 预合成 mp3 + `voice/index.json` | 无（`HTMLAudioElement` + `fetch` 相对路径） | 播放器已被手机端复用（`@renderer/lib/voice`），台词/音频需搬运 |
| 声音图鉴 / 每周小剧场 | [SoundBook.tsx](../src/renderer/src/components/pets2d/SoundBook.tsx)（149 行）+ [shared/voice/gallery.ts](../src/shared/voice/gallery.ts)、[theater.ts](../src/shared/voice/theater.ts) | `voice_heard`（`role\|hash`，每孩子一行，最多 4000 键） | 无 | **可完整上手机**，代价是 +1.61MB 音频与新分区（见 §6.1/§6.2） |
| 章节奖励领取 | [chapterRewards.ts](../src/shared/theme/chapterRewards.ts) + [FragmentShopPage.tsx:115](../src/renderer/src/components/FragmentShopPage.tsx#L115) | `chapter_claims`（+ `medal_adjustments` + `pet_memories`） | 无 | **桌面专属，不移植**（产品决定；技术原因见 §6.3） |
| 持久化 | [schema.ts:227-317](../src/shared/db/schema.ts#L227) 的 `COLLECTIONS` 6 个表描述 + [repository.ts](../src/shared/db/repository.ts) 通用增删改 | 6 张表 | 桌面经 better-sqlite3，Android 经 Capacitor SQLite，**同一份 `ensureSchema`** | 表结构无需改 |

### 1.3 关于 Phaser / Three

- 宠物渲染**不用 Phaser、也不用 Three**。Phaser 只出现在 7 个内置游戏场景（`src/renderer/src/lib/games/scenes/*.ts`）；`three` 已从依赖里移除，仅 `art/` 下有历史调研页
- [docs/pets.md](../docs/pets.md) 第 80 行已写明"旧 GLB、`app-pets://` 协议与 three 已移除"。**这条链路对移植是利好**：没有 WebGL/引擎初始化，WebView 里就是 DOM + CSS + webp

---

## 2. 手机 / 平板端现状

### 2.1 页面与路由

- 入口 [mobile/src/App.tsx](../src/mobile/src/App.tsx)，页签 [components/TabBar.tsx](../src/mobile/src/components/TabBar.tsx)：**8 个**（首页 / 收拾 / 作品 / 学习 / 记账 / 勋章 / 动态 / 设置），`TabKey` 为联合类型，导航胶囊按 `--tab-count` 自适应
- `screens/` 下 10 个页面，**没有任何养成页面**；全仓搜索，手机端仅 2 处提到养成：`SettingsScreen.tsx:416`（提示"养成物请在电脑端使用"）、`BadgesScreen.tsx:57`（兑换记录类型显示"养成物"）
- 小芽（`SproutCompanion`）是独立角色，与宠物体系无关，仅共用语音播放器

### 2.2 同步分区

[shared/sync/types.ts:26-47](../src/shared/sync/types.ts#L26) 定义 **9 个**分区：`meta / checkins / ledger / awards / redemptions / medalAdjustments / timers / study / habits`。

- **不含 `pets`、`pet_memories`、`pet_dex`、`pet_adventures`、`chapter_claims`、`voice_heard` 中的任何一张**
- 分区名在 4 处硬编码，加分区必须同步改：`shared/sync/types.ts`、[shared/sync/snapshot.ts](../src/shared/sync/snapshot.ts)、[shared/sync/merge.ts:11](../src/shared/sync/merge.ts#L11)、[server/src/routes/sync.ts:8](../server/src/routes/sync.ts#L8)（`PART_NAMES`）
- 桌面 LAN 侧 [main/sync/handlers.ts:18](../src/main/sync/handlers.ts#L18) 用 `SYNC_PART_NAMES` 校验，**改 shared 即自动生效**，不用单独改
- `meta.settings` 只下发 `checkin / redeem / epic / display`（[snapshot.ts:53-69](../src/shared/sync/snapshot.ts#L53)），**不含 `settings.sprout`**（静音、免打扰、三角色开关、音量）；手机端 [SproutCompanion.tsx:42](../src/mobile/src/components/SproutCompanion.tsx#L42) 直接硬编码 `DEFAULT_SPROUT_SETTINGS`

### 2.3 存储与 schema 同源性

| 端 | 业务数据落地 | schema 来源 |
| --- | --- | --- |
| 桌面 Electron | better-sqlite3 `growup.db` | `shared/db/schema.ts` `ensureSchema` |
| 浏览器预览 | `localStorage: growbuddy:data:v1` | 同上（跳过） |
| **手机轻客户端（当前 APK）** | **JSON 文件缓存**：`Filesystem` 的 `kv/parts-cache.json` + `ops-queue`，Web 端落 IndexedDB/localStorage | **无 schema**，只有 `SyncParts` 类型 |
| 全量渲染端跑 Capacitor（休眠路径） | Capacitor SQLite `growup` | `ensureSchema`，与桌面**完全同源** |

- `@capacitor-community/sqlite` 只被 [renderer/src/lib/db/index.ts:100](../src/renderer/src/lib/db/index.ts#L100) 动态 import；`src/mobile` 内 0 引用
- 该路径由 [renderer/src/lib/native.ts:280](../src/renderer/src/lib/native.ts#L280) `initNativeBridge()` 在 `isAndroid()` 时接管 `window.babyAPI`，并复用整份桌面 store 与 41 张表
- 但 `capacitor.config.ts` 的 `webDir` 是 `dist-mobile`，`build:mobile` 只构建 `src/mobile`。**没有任何脚本把渲染端构建进 Android 工程** → 该路径状态见 §8「需验证」

### 2.4 资源打包与加载

- 手机端静态资源目录 `src/mobile/public/`（Vite root = `src/mobile`，`base: './'`），当前只有 `sprout/base.png`、`themes/*.webp`、`voice/`（构建时生成）
- 语音走 [scripts/sync-mobile-voice.mjs](../scripts/sync-mobile-voice.mjs)：只拷 `role === 'sprout'` 的 87 条，产物目录 [.gitignore:97](../.gitignore#L97) 不入库；注释明确写"手机端没有养成小屋，只带 sprout"
- 立绘路径规则与语音完全一致：`BASE_URL + '/pets2d/{species}-{stage}.webp'`（[sprites.ts:17-21](../src/renderer/src/lib/pets/sprites.ts#L17)），所以**只要把图放进 `src/mobile/public/pets2d/` 就能直接显示**，无需改组件
- 跨包复用已建立：`vite.mobile.config.ts` 有 `@renderer` 别名，`tsconfig.mobile.json` 有对应 path，`SproutCompanion` 已 import `@renderer/lib/voice`、`@shared/sprout/SproutArt`
- 需注意构建目标 `target: 'chrome80'`（[vite.mobile.config.ts:27](../vite.mobile.config.ts#L27)）：[petDiary.ts:90](../src/renderer/src/lib/pets/petDiary.ts#L90) 用了 `String.prototype.replaceAll`（Chrome 85+），移植时要换写法

### 2.5 可复用的现成基建

| 基建 | 现状 | 对养成的价值 |
| --- | --- | --- |
| 分区拉取 + ETag + 离线队列 + 乐观重放 | [mobile/src/lib/sync.ts](../src/mobile/src/lib/sync.ts)（1281 行） | 加分区即自动纳入拉取循环（未知分区 400 会被跳过，容错已写好） |
| 操作白名单单一事实来源 | [shared/sync/opKinds.ts](../src/shared/sync/opKinds.ts)，桌面 LAN 与云端中继共用 | 新增 `pet.*` 操作只改这一处，两端自动同步校验 |
| 共享裁决函数范式 | `applyRedemptionOp` / `applyMedalAdjustOp` / `applyHabitOp`：手机预检 + 电脑终裁 + 手机重放 | 养成 op 照抄这套即可 |
| 主题系统 | [mobile/src/lib/theme.ts](../src/mobile/src/lib/theme.ts)，4 套主题（含两套深色/像素） | 宠物样式要逐主题校准 |
| 语音播放器 | `@renderer/lib/voice/player.ts`，手机端已在用 | 宠物语音零改造接入 |

---

## 3. 四档清单

### 档 1 · 可直接复用（0.5–1 人日，主要是验证 import 与类型）

| 资产 | 说明 |
| --- | --- |
| [lib/pets/catalog.ts](../src/renderer/src/lib/pets/catalog.ts) / [growth.ts](../src/renderer/src/lib/pets/growth.ts) / [petDiary.ts](../src/renderer/src/lib/pets/petDiary.ts) / [trick.ts](../src/renderer/src/lib/pets/trick.ts) | 949 行纯 TS，只依赖 `@shared/types`，无 DOM/无存储/无随机源注入问题（`rng` 可传） |
| [lib/pets/sprites.ts](../src/renderer/src/lib/pets/sprites.ts) | 资源映射，`BASE_URL` 相对路径，两端规则一致 |
| [PetArt2D.tsx](../src/renderer/src/components/pets2d/PetArt2D.tsx)、[PetDiary.tsx](../src/renderer/src/components/pets2d/PetDiary.tsx)、[SoundBook.tsx](../src/renderer/src/components/pets2d/SoundBook.tsx) | **零 store 依赖、纯 props**（1941 行中 1168 行属这三个），只依赖 pets lib + `@shared/voice`；唯一外部要求是配套 CSS |
| `@shared/voice/*`（pets/gallery/theater/profiles/pack/gates） | 台词与规则纯数据 |
| `lib/voice/player.ts` | 已被手机端复用 |
| 5 个单测（791 行） | vitest `include: src/**/*.test.ts`，搬目录后自动纳入 |
| `pets2d/*.webp` | 98 张静态图，路径规则与 `voice/` 一致 |

> 原因：这些文件是"规则 + 展示 + 素材"，与宿主无关。真正卡住移植的从来不是它们，而是数据来源与页面壳。

### 档 2 · 需适配（合计约 7.5–13 人日）

| 项 | 具体改动 | 量级 | 原因 |
| --- | --- | --- | --- |
| A. 新增 `pets` 同步分区 | `types.ts` 加 `pets` 分区与 payload；`snapshot.ts` 的 `buildPart`/`buildAllParts`；`merge.ts` 的 `defaultParts` 与离线重放；`server/routes/sync.ts` 的 `PART_NAMES` | 1.5–2.5 | 分区名 4 处硬编码，漏一处就 400 / 静默跳过 |
| B. 领养 op | 新增 `pet.adopt`：`opKinds.ts` + 新文件 `shared/sync/applyPetOp.ts`（余额、物种合法性、幂等）+ `renderer/src/lib/store/incoming.ts` + 手机端预检与乐观更新 | 2–3 | 领养要同时写 `pets` 与 `redemptions`，不能靠手机直接写；必须沿用"电脑终裁"范式 |
| C. 照顾 op | 新增 `pet.care`。**幂等是硬问题**：现有 op 靠记录 id 去重（`checkin.create` 用 id、`medal.adjust` 用 id），而照顾是"对既有行 +1"，重试会重复加次数/经验/心情 | 1.5–3 | 需给 `pets` 加 `lastCareOpId` 列（或等价的已应用 op 记录），这会牵连 schema/mappers/repository/types |
| D. 手机来源打卡补养成结算 | 在 [store.tsx:3633](../src/renderer/src/store.tsx#L3633) 的手机 op 接收 effect（handler 在 3796 行）里补 `applyCheckinGrowth`（失败不阻断） | 0.5–1 | **当前是断的**，不补则"打卡联动"不成立 |
| E. `settings.sprout` 进 `meta` | `SyncSettings` + `buildMeta` + 手机端读设置替换硬编码 | 1–1.5 | 家长静音、21:30–07:00 免打扰、三角色开关、音量目前手机端拿不到 |
| F. 资源搬运与裁剪 | 新增 `scripts/sync-mobile-pets.mjs`（仿 voice 脚本）、`.gitignore`、`package.json`；基础立绘 25 张（约 1.5MB 含房间背景）必带；**表情层 72 张 / 2.0MB 是否带取决于完整术法方案（§6.4）** | 1–1.5（含表情层再 +0.5–1） | 全量 3.4MB；表情层占 2.0MB，带不带是"完整术法观感"与体积的取舍 |
| G. `replaceAll` 兼容 | [petDiary.ts:90](../src/renderer/src/lib/pets/petDiary.ts#L90) 改 `split/join` | 0.2 | 构建目标是 Chrome 80 WebView |

> 声音图鉴与每周小剧场的适配件**不在本档展开**（`voice` 分区、`voice.heard` op、音频脚本、sink 接线），单列在 **§6**，合计 3.5–7.5 人日。

### 档 3 · 需重做（合计约 13–22 人日）

| 项 | 说明 | 量级 |
| --- | --- | --- |
| 移动端养成页 | 桌面 [PetsPage.tsx](../src/renderer/src/components/PetsPage.tsx) 773 行、左右两栏大舞台，手机必须改为"上舞台 + 下操作 + 列表抽屉"。参照同仓手机页面规模（`HabitsScreen` 921 行、`StudyScreen` 1331 行、`BadgesScreen` 641 行），新页面约 700–900 行 | 3.5–5.5 |
| 领养货架进勋章页 | 桌面货架在 [RewardsPage.tsx:799-899](../src/renderer/src/components/RewardsPage.tsx#L799)，手机 `BadgesScreen` 无对应区块；还要处理"手机只兑实物/屏幕时间"的现有文案 | 1–1.5 |
| 底部导航与路由 | `TabKey` 增 `pets`；底栏 6 格（5 页签 + 更多）、`MoreSheet`、`App.tsx`、`SPROUT_PAGE_OF`、返回键顺位（面板实现人日计入 §7.5） | 0.5 |
| 图鉴形态预览 + 纪念册列表 | 键盘 `Esc`/方向键改触摸；长列表分组与分页 | 1.5–2.5 |
| 进化仪式 | 桌面弹窗 + 逐只排队，手机改全屏仪式页，保留"关闭即写 `celebratedStage`"的语义 | 0.5–1 |
| **完整术法** | 按钮 44×44、与"摸一下"和滚动隔离、12 秒计时在后台恢复时的处理、法阵/闪光/14 星改成 GPU 友好版、设备分档降级、表情层接入。**明细见 §6.4（4.5–8 人日）** | 4.5–8 |
| 4 套主题适配 | 宠物 CSS 3021 行（45/46/47/48），其中 `45-pets-2d.css` 542 行 + `46-pet-diary.css` 790 行可基本复用（类名 `pet2d-*` / `pd-*` 前缀冲突风险低）；`47-pet-sprite.css` 1156 行是桌面 HUD 版式，手机不复用；34 处 `var(--…)` 需按 ink/space/block-world 校准 | 1.5–3 |

### 档 4 · 不做 / 桌面专属

> 声音图鉴与每周小剧场**已移出本档**，改为可做（见 §6.1、§6.2）。

| 项 | 处置 | 原因 |
| --- | --- | --- |
| **章节奖励（`chapter_claims`）** | **桌面专属，不移植（产品已拍板）** | ①手机端没有主题世界（碎片 / 开箱 / 装备 / 试穿），章节是那个世界的旅程，孤立移植只剩一张奖励清单；②章节按"累计真实照料天数"判定，`pet-garden` 最长为 **90 天**，而手机拿到的 `checkins` 分区只有 **60 天窗口**（`CHECKIN_DAYS`），本地算不出正确进度与达成日期；③技术上要额外下发"已装备主题 + 章节进度快照"，成本 3.5–6.5 人日，收益仅是"手机上也能领 3/8 枚勋章"；④奖励发放已经落在 `medal_adjustments` 与纪念册上，桌面领取后手机端在对应页面能看到结果，不存在信息缺失 |
| 探险明信片**写路径** | 不做 | 里程由"当天真实打卡（排除补签）"结算，跨天不补；多端离线易重复/漏结算。保留桌面结算、手机只读展示 |
| 指针视差（rAF 循环） | 不做 | [PetArt2D.tsx:477-505](../src/renderer/src/components/pets2d/PetArt2D.tsx#L477) 是常驻 `requestAnimationFrame` 循环，为鼠标 hover 设计；触屏上无 hover 收益、纯耗电，手机端直接关闭 |
| ~~调皮术法降级~~ | **已改为完整版** | 见 §6.4；表情层从"不做"改为"按完整术法方案决定是否随包" |

---

## 4. 分期建议

### 期 1 · 最小可用（9–14 人日）

**范围**：领养 + 打卡成长 + 图鉴查看 + 打卡联动（含手机来源打卡补结算）

| 依赖 | 说明 |
| --- | --- |
| `pets` + `pet_dex` 进同步分区（`pet_memories` 可只带 `type=evolve` 近期 50 条） | 档 2-A |
| `pet.adopt` 操作（幂等：手机生成 `pet.id` 与 `redemption.id`） | 档 2-B |
| 手机 op 接收处补 `applyCheckinGrowth` | 档 2-D |
| 立绘子集搬运脚本 | 档 2-F |

**验收口径**

1. 手机勋章页可领养 7 个物种；领养后：电脑端 `pets` 新增一行、`redemptions` 新增 `type=companion` 且带 `speciesId`、勋章余额减少 `cost`（3 / 5）、兑换记录显示"养成物"；重复点击不会重复扣勋章
2. 手机打卡（普通/带图）后，电脑端对应孩子所有未满级养成物 `exp +1`；同一天第 7 次起不加经验（`DAILY_CHECKIN_EXP_CAP = 6`）
3. 手机图鉴按物种展示"最高已解锁形态"，未解锁显示 🔒 与「？？？」；与桌面 `pet_dex.maxStage` 一致
4. 手机端刷新/重启/断网后，养成数据来自本地分区缓存，不白屏、不丢领养记录
5. 桌面端与手机端同时在线时，30 秒内两端阶段一致（含进化后的新形态）

**风险**

| 风险 | 现状证据 | 应对 |
| --- | --- | --- |
| 同步冲突 | 分区是"整份替换 + ETag 304"，非字段级合并 | 坚持"桌面唯一写入方 + 手机只发 op"；领养用手机生成的 id 幂等 |
| 资源体积 | 当前 APK 只带 87 条小芽音频；全量立绘 3.4MB（表情层占 2.0MB） | 只带 25 张基础立绘（约 1.5MB），按需再补 |
| 离线 | 手机缓存是 JSON 分区，电脑离线时只能看旧快照 | 明示"领养/成长以电脑为准"，离线领养进队列并标"待同步" |
| 产品边界变更 | [docs/mobile.md:3](../docs/mobile.md#L3)、[features.md:195](../docs/features.md#L195)、[packaging.md:259](../docs/packaging.md#L259) 都写明"养成物仍在电脑端兑换" | 需要产品明确拍板并把上述 3 处文案一起改 |
| 家长控制 | `settings.sprout` 未下发；手机无 PIN | 期 1 至少让领养走"家长确认"（沿用勋章兑换的确认弹层） |

### 期 2 · 完整 + 完整术法 + 小剧场（12–22 人日）

**范围**：照顾（喂食/浇水/玩耍，每日 3 次）+ 心情回落 + 进化仪式 + 纪念册/明信片只读 + 形态预览 + **完整术法（§6.4，不做裁剪）** + **每周小剧场（§6.2）** + `settings.sprout` 家长语音设置

| 依赖 | 说明 |
| --- | --- |
| `pet.care` op + 幂等键 | 档 2-C；若不接受改表，则期 2 只能"看得到、照顾回电脑做" |
| `pet_memories` / `pet_adventures` 全量进分区 | 档 2-A 扩展 |
| `settings.sprout` 进 meta | 档 2-E（小剧场的家长静音/角色开关依赖它，必须做） |
| 小剧场音频 34 条 / 357KB + 顺序播放 | 播放器 `speakSequence` 已现成，仅需搬音频与接 UI |
| 当前伙伴（音色）来源 | 期 1 的 `pets` 分区提供；无伙伴时按钮置灰，与桌面一致 |
| 术法：表情层 72 张 / 2.0MB + 设备分档 | 完整术法若要"变身时表情同步"，需带表情层；见 §6.4 决策 |

**验收口径**

1. 手机照顾同一只第 4 次时按钮置灰并显示"今天还能照顾 0 次"；电脑端 `careToday` 与手机一致
2. 跨天后首次进入：心情按 `MOOD_DECAY_PER_DAY = 10` 回落一次，最低 0；照顾 +15 心情（上限 100）
3. 同一照顾操作因网络重试重放 3 次，`careToday` 只 +1、`exp` 只 +1、`mood` 只 +15
4. 进化后手机首次进入弹出进化仪式，关闭后写 `celebratedStage` 与 `pet_dex`，纪念册出现一条 `type=evolve`；重启不再重复弹
5. 纪念册明信片只读展示地点、邮戳、文案；手机不产生新的明信片
6. 形态预览可在已解锁范围内左右滑动，未解锁不可预览；立绘缺失回退主形态 → 再回退 emoji
7. 小剧场：有伙伴时可播放本周剧集，5 句按序播完；无伙伴时按钮置灰；验收细节见 §6.2
8. 术法：完整版验收见 §6.4（包含 12 秒自动还原、低端机 30fps、后台返回不卡在变身态）

**风险**

| 风险 | 应对 |
| --- | --- |
| 重复计数（最高风险） | 给 `pets` 增 `lastCareOpId`；或在 `meta` 里落最近 N 条已应用 op id（`meta` 是 key/value，但当前只映射固定字段，需一并改 mapper） |
| 跨天/时区 | 手机与电脑可能不同时区或跨零点；`todayKey()` 取本机本地日期，需统一以**电脑端本地日期**为准，op 里只传动作不传日期 |
| 性能 | 25 张基础立绘 + 术法粒子；若带表情层再加 72 张。低端机走 §6.4 的降级档，`prefers-reduced-motion` 时全部静态 |
| 家长控制 | 照顾是免费不耗勋章，权限风险低；但术法/语音要尊重家长静音与免打扰时段 |

### 期 3 · 声音图鉴（3–6 人日，可单开或与期 2 并行后置）

**范围**：8 个角色的 228 张台词卡点亮 / 回听 / 收集进度（§6.1）

| 依赖 | 说明 |
| --- | --- |
| `voice` 同步分区（`voice_heard`） | 新分区，需改 shared + server `PART_NAMES` |
| `voice.heard` 操作 | 手机上报"听过"，桌面并集合并 |
| 音频资产 +1.61MB（141 条，不含 63 条变体） | 扩展现有 `sync-mobile-voice.mjs` |
| `settings.sprout`（期 2 已做） | 家长静音 / 角色开关 |
| 手机端 `setVoiceHeardSink` | 目前手机端没有 sink，播过的句子直接被丢弃 |

### 不做（明确出范围）

- **章节奖励：桌面专属**（产品已拍板，见档 4 与 §6.3）
- 探险明信片写路径、72 张表情层立绘、桌面 HUD 版式（`47-pet-sprite.css`）
- 养成语音的"成长变声 / 情绪变声"63 条变体（0.75MB）：可后补，缺失时自动回退基础音（`findVoiceEntry` 有回退逻辑）

### 总盘子

| 阶段 | 范围 | 人日 | 累计 |
| --- | --- | --- | --- |
| 期 1 | 领养 + 打卡成长 + 图鉴查看 + 打卡联动 | 9–14 | 9–14 |
| 期 2 | 照顾 + 心情 + 进化仪式 + 纪念册/明信片只读 + 形态预览 + **完整术法** + **每周小剧场** + `settings.sprout` | 12–22 | 21–36 |
| 期 3 | **声音图鉴**（228 张卡 / +1.61MB 音频 / `voice` 分区） | 3–6 | 24–42 |
| UI 规范与走查修版（§7.5，单列） | 视觉规范、3 页设计稿、**底栏 5 页签 + 更多面板**、骨架、2 轮走查、真机验收 | 5–10 | 29–52 |
| 联调回归 | 双端一致性、离线重放、真机性能与体积 | 4–6 | **33–58** |
| —— | **章节奖励：桌面专属，不计入手机端工作量** | 0 | 33–58 |

> **底栏形态已冻结**：5 个页签（首页 / 收拾 / 学习 / 勋章 / 养成）+ 「更多」面板（作品 / 动态 / 记账 / 设置），共 6 格；360dp 下每格 53.7px ≥44dp（§7.1.1）。后续不再讨论页签数量与形态。
> 若想更早看到"声音"，可把期 3 与期 2 并行（两者唯一共享项是 `settings.sprout` 与音频脚本），但串行时总量不变。
> UI 那 5–10 是"规范 + 走查 + 修版"，页面本体人日已含在期 1/2/3 内，不重复计。

---

## 5. 必须同步修改的文件

### 5.1 同步协议与业务裁决（必改）

| 文件 | 改什么 | 备注 |
| --- | --- | --- |
| [src/shared/sync/types.ts](../src/shared/sync/types.ts) | ① `SyncPartName` 加 `pets`、`voice`；② 新增 `SyncPetsPart`（`pets` / `petDex` / `petMemories` / `petAdventures`）与 `SyncVoicePart`（`heard: VoiceHeardRow[]`）；③ `SyncParts` 补字段；④ `SyncSettings` 补 `sprout?` | 唯一类型出口，先改这里 |
| [src/shared/sync/snapshot.ts](../src/shared/sync/snapshot.ts) | `buildPart` 加 `pets` 与 `voice` 分支（按 `childrenForChannel(...,'phone')` 过滤 + 记忆条数上限）；`buildAllParts` 补字段 | 上限建议：记忆 50 条、图鉴全量、冒险每孩子 1 条、`voiceHeard` 每孩子最多 4000 键（现有写入已 `slice(-4000)`） |
| [src/shared/sync/merge.ts](../src/shared/sync/merge.ts) | `defaultParts()` 补 `pets` / `voice` 空值；`replayOp` 加 `pet.adopt` / `pet.care` / `voice.heard` 的本地重放 | 否则离线期间看到的是旧数据；`voice.heard` 重放取并集 |
| [src/shared/sync/opKinds.ts](../src/shared/sync/opKinds.ts) | 加 `pet.adopt`、`pet.care`、`voice.heard` | 单一事实来源，桌面 LAN 与 server 自动同步 |
| **新增** `src/shared/sync/applyPetOp.ts` | 仿 `applyRedemptionOp`：`petAdoptBlockReason()` 预检 + `applyPetAdoptOp()` 终裁 + `applyPetCareOp()`（含每日 3 次、满级不加经验、幂等） | 手机端与桌面端共用同一份规则，避免两端漂移 |
| [src/renderer/src/lib/store/incoming.ts](../src/renderer/src/lib/store/incoming.ts) | `applyIncomingOp` 加 `pet.*` 与 `voice.heard` 分支（后者做并集去重） | 桌面对手机 op 的落地点（220 行） |
| [src/renderer/src/store.tsx](../src/renderer/src/store.tsx) | ① 手机 op 接收处（3633 行的 effect / 3796 行的 handler）补 `applyCheckinGrowth`；② 若 op 需要 `fatal` 标记，补 `pet.adopt` 校验失败的分支 | **不改则"打卡联动"不成立** |
| [server/src/routes/sync.ts](../server/src/routes/sync.ts) | `PART_NAMES` 加 `'pets'`、`'voice'` | 不加则云端中继返回 400「未知的数据分区」；server 不存业务数据，**无表/无迁移改动** |
| [src/main/sync/handlers.ts](../src/main/sync/handlers.ts) | **无需改**（用 `SYNC_PART_NAMES` 推导） | 已核对 |

### 5.2 schema / mappers / repository / types（条件必改）

| 文件 | 是否必改 | 条件 |
| --- | --- | --- |
| [src/shared/db/schema.ts](../src/shared/db/schema.ts) | **默认不改** | 6 张表已存在（`COLLECTIONS` 227–317 行）。**仅当**为照顾 op 增加幂等列（如 `pets.lastCareOpId`）时需要：加 `CREATE TABLE` 列 + `COLLECTIONS` 的 `columns` + 老库 `ensureColumn` 迁移 |
| [src/shared/db/mappers.ts](../src/shared/db/mappers.ts) | 同上 | 列变化后行映射要同步（`boolColumns`/`jsonColumns` 也要核对） |
| [src/shared/db/repository.ts](../src/shared/db/repository.ts) | **默认不改** | 通用按 `COLLECTIONS` 增删改；只有新增列/新表才需要动（`petDex` 的复合主键特例在 17–36 行已有） |
| [src/shared/types.ts](../src/shared/types.ts) | 同上 | `Pet` 加字段才算改；`AppData` 已有 `pets`/`petMemories`/`petDex`/`petAdventures`/`chapterClaims`/`voiceHeard` |

> 如果决定"期 2 也不让手机写照顾"，则 §5.2 **四张文件全部不动**，同步只加分区不碰库 —— 这是最省的路径。
> 章节奖励已定为桌面专属，`chapter_claims` **不需要**进同步分区，也不必为此改任何表。

### 5.3 手机端

| 文件 | 改什么 |
| --- | --- |
| [src/mobile/src/lib/sync.ts](../src/mobile/src/lib/sync.ts) | 分区类型随 `SyncParts` 自动扩展；新增 `adoptCompanion()` / `carePet()` / `markVoiceHeard()`（预检 → 入队 → 乐观应用） |
| **新增** `src/mobile/src/lib/voiceSink.ts`（或 `App.tsx` 内 effect） | 接 `setVoiceHeardSink`，把播放器"播过了"落到 `syncEngine.markVoiceHeard`；当前手机端没有 sink，播过的句子被丢弃 |
| [src/mobile/src/components/SproutCompanion.tsx](../src/mobile/src/components/SproutCompanion.tsx) | 把 `SETTINGS` 常量换成同步下来的 `settings.sprout`（家长静音、免打扰、角色开关） |
| **新增** `src/mobile/src/components/MobileSoundBook.tsx`（薄包装） | 复用 `@renderer/components/pets2d/SoundBook`，只补移动版布局与"8 组折叠/分页" |
| [src/mobile/src/lib/storage.ts](../src/mobile/src/lib/storage.ts) | **无需改**（`PartCache` 泛型承载，`emptyParts()` 合并已处理旧缓存缺分区） |
| [src/mobile/src/App.tsx](../src/mobile/src/App.tsx) | 加 `pets` 页签分支、`SPROUT_PAGE_OF`、返回键栈；若采用「更多」方案，加 Sheet 路由 |
| [src/mobile/src/components/TabBar.tsx](../src/mobile/src/components/TabBar.tsx) | **已冻结**：5 页签（home / habits / study / badges / pets）+ 「更多」，`--tab-count` 8 → 6；`MORE_KEYS` 高亮规则；`--tab-index` 胶囊位移对第 6 格生效（§7.1.1） |
| **新增** `src/mobile/src/components/MoreSheet.tsx` | 复用 `Sheet` 的底部面板：两组（回顾与分享 / 家长工具）、4 项、行高 ≥52px；接 `onSystemBack` 关面板 |
| **新增** `src/mobile/src/screens/PetsScreen.tsx` | 养成主页（舞台 / 我的伙伴 / 图鉴 / 纪念册 / 声音图鉴） |
| **新增** `src/mobile/src/components/PetsStage.tsx` | 移动版舞台：44dp 术法按钮、摸一下与滚动隔离、法阵/星星的 GPU 友好版、tier 降级（§6.4） |
| **新增** `src/mobile/src/lib/deviceTier.ts` | 设备分档（`hardwareConcurrency` / `deviceMemory` / 首帧采样），持久化到 localStorage，供术法与列表使用 |
| **新增** `src/mobile/src/components/Skeleton.tsx` | 现有仓里没有骨架屏（只有 `photo-loading`），养成页首屏必需 |
| **新增** `src/mobile/src/styles/pets.css` | 移动版宠物样式（compact / regular / wide / tablet 四档），只挑 `45-pets-2d.css` 与 `47-pet-sprite.css` 的关键帧，不复用桌面 HUD 版式 |
| `src/mobile/src/screens/BadgesScreen.tsx` | 领养货架（期 1） |
| **新增** `scripts/sync-mobile-pets.mjs` + `package.json`（`dev:mobile` / `build:mobile` 前置） + [.gitignore](../.gitignore) | 仿 `sync-mobile-voice.mjs`：拷 25 张基础立绘；表情层 72 张按 §6.4 决策决定是否拷；`/src/mobile/public/pets2d/` 不入库 |
| [src/renderer/src/lib/pets/sprites.ts](../src/renderer/src/lib/pets/sprites.ts) | **仅当不带表情层时**：裁 `EXPRESSION_SETS`（否则 72 个 404 + 无效眨眼定时器）；带表情层则不动 |
| [scripts/sync-mobile-voice.mjs](../scripts/sync-mobile-voice.mjs) | 扩成"小芽 + 宠物/植物非变体 141 条"，并裁 `index.json`（图鉴/小剧场用）；产物仍 `src/mobile/public/voice/`，已 gitignore |
| `src/mobile/src/lib/theme.ts` / `themes.css` | 若宠物用独立配色，补主题变量（非必须） |

### 5.4 文档（按 [doc-sync-checklist.md](../docs/doc-sync-checklist.md)）

| 文件 | 必改点 |
| --- | --- |
| [docs/pets.md](../docs/pets.md) | 第 142 行「仅桌面端提供养成页；手机同步与电视端暂不展示养成物」→ 改为分期口径；「声音图鉴与每周小剧场」段补手机端；「撤销与数据」补手机端通路；「已知限制」更新 |
| [docs/pets.md](../docs/pets.md) · 章节奖励 | 明确写"章节奖励为桌面专属"，避免手机端用户找不到入口又以为是故障 |
| [docs/mobile.md](../docs/mobile.md) | 第 3 行"养成…仍在电脑端完成"；「页面」表加养成页与声音图鉴；「勋章兑换」段（"养成物会显示'这类奖励请到电脑上兑换'"）；新增「UI 规范」小节（断点、44dp、页签形态、安全区） |
| [docs/devices.md](../docs/devices.md) | 「平台差异」表加"养成"行；第 117 行"只负责打卡、作品、记账…"的能力描述 |
| [docs/data-and-architecture.md](../docs/data-and-architecture.md) | 第 61–64 行"按 9 个分区传输"→ **11 个**并补 `pets` / `voice` 说明；第 39 行 Android 存储口径；表分类里 `chapter_claims` 仍标桌面专属 |
| [docs/features.md](../docs/features.md) | 第 25/26 行功能全景、第 33 行"孩子端底部共 10 个页签"（桌面），第 195 行手机兑换边界 |
| [docs/packaging.md](../docs/packaging.md) | 第 259 行"手机端只包含打卡、作品…养成…仍在电脑端" |
| [README.md](../README.md)、[docs/README.md](../docs/README.md) | 对外能力描述、手机端演示段数 |
| [docs/doc-sync-checklist.md](../docs/doc-sync-checklist.md) | 新增"新增同步分区"行（当前清单没有同步分区这一变更类型，建议补） |
| [docs/voice-pack.md](../docs/voice-pack.md) | 必须改：当前写"手机只带小芽 87 条"，改为"手机带小芽 + 宠物/植物非变体 141 条（+1.61MB），变体仍桌面专属"；§10 体积表同步；顺手校正"291 条"与图鉴"228 张"的口径差异 |

---

## 6. 补充评估：声音图鉴、每周小剧场、完整术法（章节奖励转为桌面专属）

### 6.0 四项处置一览

| 项 | 可行性判断 | 人日 | 排期 |
| --- | --- | --- | --- |
| 声音图鉴 | **可完整上手机**（228 张卡全可点亮 / 回听） | **3–6** | 期 3 单开 |
| 每周小剧场 | **可完整上手机**（依赖"当前伙伴"与语音资产） | **0.5–1.5** | 并入期 2（跟着照顾一起上） |
| 调皮术法 | **可完整上手机**（不做裁剪，动效与触摸需重做，表情层建议一起上） | **4.5–8**（替换原裁剪版 1–2，净增 2.5–6） | 并入期 2 |
| 章节奖励 | **不上手机，桌面专属**（产品决定，技术上也确有硬约束） | 0 | 不排期 |

### 6.1 声音图鉴

**① 现状实现**

| 环节 | 位置与事实 |
| --- | --- |
| 卡片清单 | `voiceGallery()`（[gallery.ts:58](../src/shared/voice/gallery.ts#L58)）由 `voiceCatalog()` 生成，跳过 `variant` 后按 `role\|text` 去重 → **8 组 / 228 张**（小芽 87；猫/狗/兔/狐各 21；卷心菜/胡萝卜/小麦各 19） |
| 已听标识 | `heardKey(role, text)` = `role\|12 位 hash`（[gallery.ts:50](../src/shared/voice/gallery.ts#L50)），**不存原句** |
| 落库 | `voice_heard` 表：每孩子一行，`keys: string[]`（JSON 列），写入时 `slice(-4000)`（[store.tsx:2844](../src/renderer/src/store.tsx#L2844)） |
| 上报通道 | 播放成功后 `markVoiceHeard`（[player.ts:203](../src/renderer/src/lib/voice/player.ts#L203)）→ [heard.ts](../src/renderer/src/lib/voice/heard.ts) 的 sink；桌面 store 在 [store.tsx:2854](../src/renderer/src/store.tsx#L2854) 挂 sink。**手机端没有 sink**，`queue` 满 200 条后直接丢 |
| UI | `SoundBookPanel`（149 行，零 store 依赖）：总进度 + 8 组卡片；已听可回听，未听显示 🔒？？？ |
| 回听闸门 | 孩子主动点 = `priority 3`：**不受免打扰限制、不占每日 8 次额度**，但尊重静音与角色开关（[gates.ts:81](../src/shared/voice/gates.ts#L81)） |
| 音频 | 图鉴涉及的 141 条（宠物/植物非变体）**1.61MB**；另有 63 条成长/情绪变体 0.75MB，图鉴本身不展示变体 |
| 口径偏差 | [docs/pets.md](../docs/pets.md) 写"已听 x / **291** 句"，实际 UI 总数是 **228**（291 是音频条目数，含 63 条变体） |

**② 上手机必须解决的前置**

1. **新增 `voice` 同步分区**：`SyncVoicePart { heard: VoiceHeardRow[] }`；`snapshot.ts` 按 `childrenForChannel(…,'phone')` 过滤；`merge.ts` 补默认值与重放
2. **服务端 `PART_NAMES` 必须改**：[server/src/routes/sync.ts:8](../server/src/routes/sync.ts#L8) 硬编码名单，不加即 400；server 只转发、不落业务数据，**无表 / 无迁移**
3. **新增 `voice.heard` 操作**：payload 建议 `{ childId, keys: string[] }`，桌面做**集合并集**（幂等、重放安全，不需要额外的 op-id 账本）
4. **手机端接 sink**：新增 `setVoiceHeardSink(...)` 把"播过了"落到 `syncEngine.markVoiceHeard`，否则点亮永远是 0
5. **家长设置**：`settings.sprout` 进 `meta`（期 2 已做），否则静音 / 免打扰 / 角色开关在手机上不生效
6. **音频资产**：+141 条 / **1.61MB** 随包（扩展现有 `sync-mobile-voice.mjs`）；变体 63 条 / 0.75MB 建议先不带，`findVoiceEntry` 会自动回退基础音
7. **手机 UI**：141 张卡在手机上必须折叠/按组展开或分页，否则一屏滚动过深

**③ 工作量：3–6 人日**

| 拆分 | 人日 |
| --- | --- |
| 分区 + op + sink + 桌面并集 | 1.5–2.5 |
| 资产脚本扩展 + 体积/首启验证 | 0.5–1 |
| 手机端图鉴 UI（折叠、进度、回听态、被拦提示） | 1–2 |
| 真机回归（静音、离线、跨端点亮） | 0.5 |

**④ 可行性**：**可完整上手机**。两项里它最"干净"——规则、卡片、播放器都是现成的，没有桌面玩法耦合；唯一裁剪项是 63 条变体音频（非功能损失，只是少了"成长变声/蔫版"）。

**⑤ 验收口径**

1. 手机回听任意已点亮卡片后，`voice_heard` 增加对应 `role|hash`；**重启应用仍是亮的**
2. 手机点亮后下一次同步，桌面同一孩子 `voice_heard.keys` 包含该键，两端"已收集 x/228"一致（允许 1 个同步周期延迟）
3. 打开家长静音后，回听不出声且出现"声音被关掉了"提示；关闭静音恢复；免打扰时段内回听**照常出声**

### 6.2 每周小剧场

**① 现状实现**

| 环节 | 位置与事实 |
| --- | --- |
| 剧本 | `THEATER_EPISODES`（[theater.ts:29](../src/shared/voice/theater.ts#L29)）2 段：《种一颗星星》《下雨天》，每段 **5 句**（小芽 3 + 伙伴 2），约 15 秒 |
| 周轮换 | `isoWeekIndex(now)` + `episodeOfWeek(now)`（[theater.ts:57](../src/shared/voice/theater.ts#L57)），按 ISO 周号 `(week-1) % 2`；往期不锁 |
| 落音色 | `theaterLinesFor(episode, speciesRole)`：伙伴的两句换成当前物种音色，七种物种各烘一份 |
| 顺序播放 | `speakSequence`（[lib/voice/index.ts:144](../src/renderer/src/lib/voice/index.ts#L144)）：整体只过一次闸门，逐句按 `plan.ms + gapMs(260)` 排队；`epoch` 变化或 token 失效立刻停 |
| 打断 | 切页 / 换伙伴时 `stopSequence()`（桌面 [PetsPage.tsx:251-263](../src/renderer/src/components/PetsPage.tsx#L251) 的 `lastPanelKey` 逻辑） |
| 音频 | 34 条 / **357KB**，已包含在 §6.1 的 141 条里（不额外加体积） |
| UI | `SoundBookPanel` 顶部两张剧集卡：本周标「本周」，播放中显示 ♪，无伙伴时置灰提示"先领养一只伙伴" |

**② 上手机必须解决的前置**

1. **"当前伙伴"**：手机端要有选中的养成物（期 1 的 `pets` 分区 + 选中态），否则拿不到 `speciesRole`
2. **语音资产与设置**：同 §6.1 第 5、6 条（357KB 是 141 条的子集）
3. **打断时机**：切 tab、切伙伴、再点一次都要 `stopSequence`，否则会在后台继续念
4. **无伙伴 / 缺音频的提示**：沿用 `hint` 文案，避免"点了没反应"

**③ 工作量：0.5–1.5 人日**（资产与分区已在 §6.1 付过，这里是纯 UI + 打断逻辑）

**④ 可行性**：**可完整上手机**，且是 §6.1 的附带项；建议**并入期 2**，因为期 2 已经有伙伴、照顾与语音设置，边际成本最低。

**⑤ 验收口径**

1. 有伙伴时可播放本周剧集，5 句按剧本顺序播完，句间停顿 ≈ 音频时长 + 260ms；切到别的 tab 立刻停
2. 跨周后「本周」标记移到另一段，往期两段都仍可回听
3. 无伙伴时按钮置灰并提示"先领养一只伙伴"；被静音或缺音频时给出可读提示而非静默

### 6.3 章节奖励：为什么定为桌面专属

章节奖励的规则层（`claimChapterReward` 已有确定性 id 幂等）其实比声音两项更容易复用，但**产品已决定不上手机**；这里把技术理由留档，便于将来反悔时评估：

| 耦合 | 事实 |
| --- | --- |
| 主题世界 | 章节属于主题世界（`pet-garden` 3 章 3/30/90 天、`block-world` 5 章）。世界本体（碎片掉落、开箱、能量、装备、家长试穿）只在桌面：`fragmentStates` **不在同步分区**，`effectiveThemeId()` 依赖它（[logic.ts:209](../src/shared/fragments/logic.ts#L209)）。手机上"章节旅程"会是一个没有世界的孤儿页面 |
| 历史窗口不够 | 章节按"累计真实照料天数"判定（`careDayDates` 排除补签、按日去重）。`pet-garden` 最长 **90 天**，而 `checkins` 分区只带 **60 天**（`CHECKIN_DAYS = 60`，[snapshot.ts:14](../src/shared/sync/snapshot.ts#L14)）→ 手机本地算不出正确状态与达成日期，必须由桌面下发聚合快照 |
| 额外协议面 | 要下发"已装备主题 + 每章 status/ratio/unlockedDate"、新增 `chapter.claim` op、把 `chapter_claims` 进分区；相比 §6.1/§6.2，多一层与桌面强绑定的数据契约 |

**结论与后续影响**

- 手机端**不出现章节入口**，在养成页图鉴/纪念册旁不放入口；文档写明"章节奖励在电脑端领取"
- 奖励结果不会丢：勋章写 `medal_adjustments`（**已是同步分区**），纪念条目写 `pet_memories`（随 `pets` 分区下行），手机端在勋章记录与纪念册里都能看到
- 若未来反悔，成本 **3.5–6.5 人日**，且必须先解决"60 天窗口 vs 90 天章节"的聚合下发
- 顺带发现（不影响本次决策，供桌面端自检）：`block-world` 五章 `days` 全为 14，而 `chapterProgress` 按**绝对累计**判定，会在第 14 天五章同时变 `done`；且该主题章节未配置 `reward`（只产生纪念条目、不发勋章）。是否为配置本意见 §8 V8

### 6.4 调皮术法：完整版（不做裁剪）

**① 桌面端"完整"到底包含什么**

| 维度 | 事实 |
| --- | --- |
| 术法种类 | **只有 1 种**：「变个术法」= 随机切到一个"已解锁且立绘不同"的形态；再点一次 =「变回来」。没有多套咒语 / 多套特效。候选由 `unlockedTrickForms()` 按**立绘 URL** 去重（宠物相邻阶段共用一张图会被合并，避免"下标变了但画面没变"） |
| 解锁门槛 | 已解锁立绘 ≥2 才可施法，否则只出提示「等我再长大一点，就学会新术法啦」（[PetsPage.tsx:450-455](../src/renderer/src/components/PetsPage.tsx#L450)） |
| 触发方式 | 舞台右上角**专用按钮** `.pd2-trick-btn`（🪄 变个术法 / 变回来），**没有手势**。点舞台空白或立绘是另一条链路「摸一下」（`petIt()`，语音 + 粒子），靠 `closest('button') \|\| closest('.pd2-hud')` 排除按钮区（[PetsPage.tsx:499-504](../src/renderer/src/components/PetsPage.tsx#L499)） |
| 状态机 | `trick`（临时形态）/ `casting`（弹跳）/ `trickLine`（气泡）。时间轴：0s 变身 + 台词① → 1.6s 台词②「看，我是…的我呀」→ **12s 自动变回** + 台词③ → 15s 清台词；全部 `window.setTimeout`，切伙伴 / 阶段变化 / 卸载时清空（`clearTrickTimers`） |
| 视觉层 | `.pd2-magic` 三件套：地面法阵（310×96、3px 虚线、双层 24px box-shadow）、闪光（360×360 径向渐变）、**14 颗 emoji 星星**（✨⭐💫🌟 各自 `drop-shadow`，按 `--dx/--dy` 往外飞，延迟 i×24ms）；立绘 `pd2-form-pop` 弹跳 + 对整张 800×800 图做 `filter: drop-shadow(0 0 20px)` 动画（[47-pet-sprite.css:1024-1109](../src/renderer/src/styles/47-pet-sprite.css#L1024)） |
| 音效 | **无独立音效**，只有台词 `speciesVoice.trick[0]` 走 `speakPet(..., priority 3)`（孩子主动：免打扰不拦、不占每日额度） |
| 与宠物状态 | **纯展示**：不写 `exp` / `stageIndex` / `pet_dex` / `pet_memories`；只把 `stageOverride` 传给 `PetArt2D` |
| 与心情 / 进化 | 心情只决定气泡文案与表情层（低心情 sleepy）；进化或切伙伴会 `resetTrick()`，防止"外观与真实阶段错位"（[PetsPage.tsx:98-100](../src/renderer/src/components/PetsPage.tsx#L98)） |
| 表情层 | 术法**不依赖**表情层；但 `stageOverride` 会同时换 `expressionSet`，所以带了表情层时"变身后的形态连表情也换套"，不带则只有立绘切换 |
| 家长开关 | **没有术法专用开关**。唯一相关的是 `settings.sprout` 的静音 / 免打扰 / 三个角色声音开关 —— 只影响台词，不影响视觉；夜里也能变，只是没声音 |

**② 上手机缺什么**

1. **触摸交互**：按钮在 ≤640px 断点被压到 24px 图标 / 12.5px 字号（[47-pet-sprite.css:1140](../src/renderer/src/styles/47-pet-sprite.css#L1140)），远低于 44dp；还要与「摸一下」、页面滚动的手势重新划界（按下/抬起位移阈值、`touch-action: manipulation`）。双击缩放已由 `user-scalable=no` 规避（[mobile/index.html:6](../src/mobile/index.html#L6)），这块不用重做
2. **计时器与生命周期**：12 秒 `setTimeout` 在切后台 / 锁屏时被节流，回来可能"卡在变身态"或瞬间变回；需要 `visibilitychange` 兜底（回前台立即还原并补一句文案）
3. **动效改造（最大工作量）**：14 颗星星逐颗 `filter: drop-shadow`、大面积 radial-gradient 闪光、对整张图做 `filter` 动画 —— 三项都是低端 Android WebView 的掉帧源。要改成静态光晕（预生成 PNG 或伪元素只动 `opacity`）、星星降到 8 颗且去掉逐颗 filter、加 `will-change` / `contain: paint`
4. **设备分档**：仓里**没有**移动端性能分档（全仓 `hardwareConcurrency` / `deviceMemory` 0 引用；桌面 `main/perf.ts` 不适用于 WebView）。需新增 tier（full / lite / off）并持久化
5. **表情层**：完整版若要"变身时表情同步"，需带 72 张（800×800，35–50KB/张，共 **2.0MB**）；不带则必须同步裁掉 `sprites.ts` 的 `EXPRESSION_SETS`，否则每页 72 个 404 + 无效眨眼定时器 + 常驻视差 rAF
6. **指针视差**：[PetArt2D.tsx:477-505](../src/renderer/src/components/pets2d/PetArt2D.tsx#L477) 的 `requestAnimationFrame` 循环是为鼠标 hover 写的，触屏上必须关闭（否则纯耗电）
7. **主题**：4 套手机主题下法阵/星星配色需重定（桌面是暖金，ink / space 深色下会"脏"）

**③ 人日：4.5–8 人日**

| 拆分 | 人日 |
| --- | --- |
| 触摸交互 + 生命周期（44dp、手势隔离、后台恢复） | 1–1.5 |
| 动效 GPU 化改造（法阵 / 闪光 / 星星 / form-pop） | 1.5–2.5 |
| 设备分档与降级（tier 判定 + 持久化 + 三档表现） | 0.5–1 |
| 表情层接入（裁 `EXPRESSION_SETS`、关视差、关 rAF） | 0.5–1 |
| 表情层资源重编码（可选，见 ④） | 0.5–1 |
| 真机调优到达标帧率 | 0.5–1 |

**与期 2 原「裁剪版 1–2 人日」的差**：完整版**替换**裁剪版，**净增 2.5–6 人日**（不是叠加）。

**④ 表情层是否必须一起上**

- **功能上不必须**：换立绘 + 法阵 + 星星 + 台词，只带基础立绘就能完整跑通
- **观感上建议带**：孩子最容易注意到的是"变身后的表情/眨眼"；`stageOverride` 已经天然换套，代码几乎零改动
- 三种选择：
  - a) 全带 72 张 **2.0MB**：脚本改 5–10 分钟，风险最低
  - b) 重编码到 520×520（约 −50%~−60%，≈0.8–1.0MB）：仓里**没有图片管线**（无 sharp / jimp），需引 devDependency 或借随包 ffmpeg，+0.5–1 人日
  - c) 不带：省 2.0MB，但必须裁 `EXPRESSION_SETS`，术法退化成"静图切换"——与"完整版"目标不符
- **建议**：体积有红线走 b，没有走 a；**不建议 c**

**⑤ 验收口径**

1. 360×640 上按钮命中区 ≥44×44：点按钮变身、点舞台只「摸一下」，两者不串；12 秒后自动还原并出「术法时间到」
2. 低端 Android 平板（约 3GB RAM / Adreno 5xx）连续施法 10 次 ≥30fps，无白屏、不卡在变身态；切后台 30 秒回来立刻回到真实形态
3. 开启系统「减弱动态效果」后不播法阵 / 星星 / 弹跳，但形态切换、气泡与台词照常
4. 若带表情层：变身后表情套随之切换（blink / happy 生效）且无 404；若不带，则无表情 404、无常驻 rAF

---

## 7. 移动端 UI 与视觉规范（交付要求，非加分项）

> 这一节是硬性交付门槛：**布局合理 + 整体美观**。以下数字均以仓里现有样式实测为基准，不是空泛原则。

### 7.1 布局

**断点分档**（现有手机只有 1180 / 980 / 880 / 819 / 640 / 580 / 480 的零散查询，宠物页需自成一套）

| 档 | 宽度 | 形态 |
| --- | --- | --- |
| compact | 360–479 | 单列；舞台高度 `min(46vh, 360px)`；照顾三键横排、文字与图标上下排列 |
| regular | 480–639 | 单列加宽；舞台 `min(52vh, 420px)`；图鉴双列 |
| wide | 640–819 | 折叠屏 / 小平板竖屏；舞台 + 列表抽屉 |
| tablet | ≥820 | 两栏（左舞台 / 右图鉴），仅在横屏启用；竖屏仍单列 |

- **不要复用桌面 `pd2-layout`**：它是 `grid-template-columns: 1fr 1fr` + 固定 `height: 560px`（[47-pet-sprite.css:1132](../src/renderer/src/styles/47-pet-sprite.css#L1132)），手机上会挤压
- **单手可达**：照顾三键、术法按钮、切换伙伴放在屏幕下半 40%（拇指区）；顶部只放标题/进度/页签，不放高频操作
- **触控目标**：≥44×44 CSS px，相邻间距 ≥8px；图鉴卡片 ≥48 高；术法按钮从 24px 图标放大到 44×44（含 8px 内边距）
- **安全区**：沿用 `env(safe-area-inset-*)`（现有 10 处已用，如 [styles.css:150](../src/mobile/src/styles.css#L150)、[2188](../src/mobile/src/styles.css#L2188)）；**横屏时左右 inset 目前没覆盖**，宠物页要补
- **横竖屏**：手机竖屏为唯一主形态，横屏不破版即可（不强制支持）；平板允许横屏两栏。舞台高度用 `vh` 而非桌面固定 560px
- **平板**：图鉴/纪念册用双列卡片，声音图鉴 8 组并排；不做简单拉伸

### 7.1.1 底栏形态（V11 已拍板 · 冻结）

**结论：5 个页签 + 1 个「更多」入口，共 6 格。**不再做形态探索，后续设计/开发按此执行。

**① 留在底栏的 5 项**

| 位 | 页签 | 留在底栏的理由（按手机端实际频次） |
| --- | --- | --- |
| 1 | 首页 `home` | 落地页 + 今日任务汇总；也是 Android 返回键的默认落点（现有返回逻辑"非 home 则回 home"） |
| 2 | 收拾 `habits` | 每日打卡主循环，孩子每天必开；`HabitsScreen` 921 行，是第二大的页面 |
| 3 | 学习 `study` | 与收拾并列的每日任务；`StudyScreen` 1331 行，是最大的页面 |
| 4 | 勋章 `badges` | 兑换入口 + 领养货架落点，孩子主动访问动机强（看勋章、换奖励） |
| 5 | 养成 `pets`（新增） | 宠物体系主入口；与打卡联动，需要每天回来看成长与形态 |
| 6 | 更多 | 收走余下 4 项 |

**判定依据**：前 3 项是"每天必须做"的任务面；勋章是"做完想去看"的反馈面；养成是"每天想看"的陪伴面。剩下 4 项里，`作品`（展示/分享）、`动态`（家长看）、`记账`（家长用）、`设置`（低频）都不是孩子的日频动作。

**② 更多面板怎么分组**

| 组 | 项 | 说明 |
| --- | --- | --- |
| 回顾与分享 | 作品 `works`、动态 `feed` | 孩子会偶尔看，家长会看动态 |
| 家长工具 | 记账 `ledger`、设置 `settings` | 基本是家长操作；与上一组之间加分隔线，降低孩子误入 |

- 每项一行卡片：56px 图标 + 标题 + 一行说明，整行可点，行高 ≥52px
- 面板不做搜索/排序（只有 4 项），不做二级页

**③ 形态与交互**

| 维度 | 冻结方案 | 理由 |
| --- | --- | --- |
| 形态 | **底部半屏 Sheet**，高度 ≈46vh、上限 420px | 复用现成 [Sheet.tsx](../src/mobile/src/components/Sheet.tsx)（portal + 遮罩 + `aria-modal` + 锁 body 滚动），零新依赖 |
| 为什么不用全屏页 / 侧滑 | 全屏页会丢上下文（孩子不知道自己在哪）；侧滑与 Android 边缘返回手势冲突 | — |
| 关闭方式 | 点遮罩、右上 ✕、Android 返回键 | 下滑关闭**不做**：与页面纵向滚动冲突 |
| 返回键顺位 | ①Sheet 开 → 关 Sheet ②诗卡开 → 关诗 ③`tab ≠ home` → 回 home ④最小化 | 接在 [App.tsx:76-86](../src/mobile/src/App.tsx#L76) 的 `onSystemBack` 最前面，沿用现有四段结构 |
| 深链/外部进入 | `tab` 是 `useState`，**没有 URL 路由**，只需 `setTab(key)`；若目标 ∈ 更多（works/feed/ledger/settings），底栏「更多」格保持高亮（`active = MORE_KEYS.includes(tab)`），Sheet 不自动弹出 | 现有 Sprout 跳转、`onOpenFeed` 都走 `setTab`，天然兼容 |
| 选中态 | 页签高亮由 `tab` 驱动；「更多」格在 4 个子页时高亮，打开 Sheet 时额外加 `is-open` | `--tab-index` 胶囊位移沿用现有 `translateX` |
| 无障碍 | `role=dialog` + 焦点移入面板首项，关闭后焦点回「更多」按钮 | Sheet 已有 `role`/`aria-label`，补焦点管理即可 |

**④ 5 格宽度与命中区核算（360dp 起算）**

底栏 `width: min(100% - 24px, 560px)`、内边距 7px、每格 `calc((100% - 14px) / var(--tab-count))`：

| 屏宽 | 底栏宽 | 内容宽 | 6 格每格宽 | 判定 |
| --- | --- | --- | --- | --- |
| 360dp | 336 | 322 | **53.7px** | ≥44 ✓ |
| 320dp（老旧小屏） | 296 | 282 | **47.0px** | ≥44 ✓ |
| 对照：7 格 | 336 | 322 | 46.0px | 勉强 ✓ |
| 对照：8 格（现状） | 336 | 322 | 40.3px | ✗ |
| 对照：9 格（直接加养成） | 336 | 322 | 35.8px | ✗ |

- 高度方向：`.tabbar-item` 已是 `min-height: 52px`（[styles.css:2229](../src/mobile/src/styles.css#L2229)），≥44 ✓
- 结论：**6 格是仍能守住 44dp 的上限附近**，所以"5 页签 + 更多"不仅可用，而且几乎用满了安全余量；7 格是硬上限，8 格起必然破 44dp
- 若将来还要加页签，**只能进更多面板，不许加第 7 格**

### 7.2 视觉一致性

| 维度 | 规范 |
| --- | --- |
| 设计令牌 | 复用 [themes.css](../src/mobile/src/themes.css) 的 `--card` / `--line` / `--ink-soft` / `--radius` / `--radius-sm` / `--spring`；**禁止写死圆角**：默认主题 `--radius: 6px`、ink 主题 `16px`（[themes.css:191](../src/mobile/src/themes.css#L191)、[463](../src/mobile/src/themes.css#L463)） |
| 字体 | 4 套主题按 `GrowBuddy KuaiLe / Ink Serif / Ink Brush` 切换（[themes.css:243](../src/mobile/src/themes.css#L243)、[469](../src/mobile/src/themes.css#L469)、[579](../src/mobile/src/themes.css#L579)）；宠物页文案**不要指定 font-family**，继承 `body` |
| 立绘 | 800×800 透明 webp（`pets2d/*.webp`），`object-fit: contain` + `max-height`，**不做裁切**（避免耳朵/叶子被切）；表情层同尺寸叠加，直接复用 `pet2d-sprite-stack` 的绝对定位，天然对齐 |
| 背景 | `room.webp` 1440×1080：手机 `object-fit: cover` 且焦点偏下（宠物脚下），平板可完整显示 |
| 空状态 | 复用 [EmptyState.tsx](../src/mobile/src/components/EmptyState.tsx)（emoji + 标题 + 提示），文案统一"还没领养伙伴 → 去领养" |
| 加载态 | **当前没有骨架组件**（全仓只有 `photo-loading`）→ 新增 1 个 `Skeleton`，养成页首屏用它，避免白屏 |
| 错误态 | 复用 [ErrorBoundary.tsx](../src/mobile/src/components/ErrorBoundary.tsx) + 统一「重试」按钮；分区拉取失败时降级到缓存并标"数据可能不是最新" |
| 动效节奏 | 通用过渡 `--spring` 320–340ms；强动效（术法/进化）≤1.2s；列表进入 ≤200ms；全部响应 `prefers-reduced-motion`（手机已有 3 处 reduce 查询可沿用） |
| 深色主题 | ink / space 下法阵、星星、气泡描边需重新取色；注意 `--ink-soft` 在卡片上的对比 |

### 7.3 质量门槛（可验收）

1. 360×640、390×844、768×1024、1024×768 四档**无横向滚动**（`document.documentElement.scrollWidth <= clientWidth`）
2. 主要按钮命中区 ≥44×44（脚本遍历 `getBoundingClientRect` 可测）；底栏按冻结方案 6 格，360dp 每格 **53.7px**、320dp **47.0px**（不得回退到 7 格以上）
3. 文字对比度：正文 ≥4.5:1、大字 ≥3:1，**4 套主题各测**（深色主题重点看 `--ink-soft`）
4. 关键路径 ≤3 次点击：首页 → 养成 → 术法/照顾；首页 → 声音图鉴 → 回听
5. 首屏：养成页冷启动可交互 ≤2s（中端）/ ≤3s（低端）；分区缓存命中 ≤1.5s
6. 列表滚动 ≥50fps（图鉴 24 张、声音 141 张）；长列表必须分组折叠或虚拟化
7. 术法连续 10 次 ≥30fps，内存两次快照差 <10%
8. 手机竖屏 + 平板横屏各一套截图，覆盖 **4 套主题 × 空/满/加载/错误 4 态**，评审通过并存档

### 7.4 必须真机 / 目检，单测不能代替

| 只能真机或目检 | 原因 |
| --- | --- |
| 安全区 / 刘海 / 手势条 | iOS 与各 Android ROM 差异大，模拟器不足 |
| 触控命中与误触 | 按钮压住滚动区、拇指遮挡、边缘误触；底栏 6 格在 320/360dp 的真机命中与「更多」开关 |
| Android 返回键顺位 | Sheet → 诗卡 → 回首页 → 最小化 四段顺序只能在真机验证（`onSystemBack`） |
| 动效帧率与发热 | 低端平板 GPU 行为无法在桌面模拟 |
| 中文断行与系统字号放大（1.3×） | 破版只在真机字号设置下暴露 |
| 深色主题的"脏色"与对比 | 需肉眼评审 |
| 4 套主题 × 2 形态的视觉评审 | 主观项，必须人工过 |

单测/脚本只能覆盖：分区与 op 逻辑、术法状态机（假时钟）、对比度粗测、命中区尺寸遍历。**不能替代上表任何一项。**

### 7.5 UI 走查与修版人日（单列，不重复计页面本体）

| 项 | 人日 |
| --- | --- |
| 视觉规范与 3 个新页设计稿（手机 + 平板两套、4 主题）+ 更多面板分组 | 1.5–3 |
| 通用骨架 + 底栏重构（5 页签 + 更多，含返回键与深链高亮） | 0.8–1.2 |
| 两轮走查与修版（含 4 主题 × 4 态截图评审） | 2–4 |
| 真机验收与性能 / 字号 / 返回键回归 | 1–2 |
| **合计** | **5–10** |

> **相对上一版的调整（−0.5）**：V11 冻结后省掉了"两版形态 + 两版原型试任务"的探索（原估 0.5–1），但补回更多面板的分组设计、返回键顺位与深链高亮（约 0.5），净减 0.5。**5.5–10.5 → 5–10**。

> 页面本体（`PetsScreen`、图鉴、声音图鉴等）的实现人日已含在期 1 / 期 2 / 期 3 里；本节只计"规范 + 骨架 + 走查修版 + 真机验收"。

---

## 8. 需验证（不编造，给出验证方式）

| # | 待确认点 | 为什么不确定 | 验证方式 |
| --- | --- | --- | --- |
| V1 | "全量渲染端跑 Capacitor"这条路径是否仍在维护/发布 | 代码完整（[db/index.ts](../src/renderer/src/lib/db/index.ts)、[native.ts:280](../src/renderer/src/lib/native.ts#L280)），文档也写"Android 使用 Capacitor SQLite"（[data-and-architecture.md:39](../docs/data-and-architecture.md#L39)），但 `capacitor.config.ts` 的 `webDir=dist-mobile`、无构建脚本产出渲染端 | ① 问维护者该路径最近一次真机验证时间；② 临时把 `webDir` 指向渲染端产物做一次 Android 冒烟（打卡 + 领养 + 重启持久化）；③ 查发布物 `resources/mobile/*.apk` 的设备实际首页截图 |
| V2 | 低端机（Chrome 80 WebView）上 25 张基础立绘 + WAAPI 舞台的实际帧率 | 无真机基准数据 | 用 `npm run android:apk` 装一台低端机，开养成页录 30 秒，看掉帧与内存；对比关闭表情层/粒子 |
| V3 | 手机带宠物语音后的 APK 体积与首启影响 | 图鉴所需 141 条 **1.61MB**（含变体 204 条 2.36MB），叠加立绘 1.5MB，是否触发体积红线未知 | 打三个包对比：现状 / +1.61MB / +2.36MB；测首启到可交互时间与安装包大小 |
| V4 | 手机端领养是否与产品定位冲突 | 现有三处文档明确"养成物仍在电脑端兑换" | 产品决策会拍板；拍板后同步 §5.4 三处文案 |
| V5 | 跨时区/跨零点时"今天"的口径 | 手机与电脑 `todayKey()` 各取本机日期，未统一 | 真机改时区（+8 → -5）+ 23:59 打卡，观察 `careToday`/经验日上限是否错位 |
| V6 | 照顾 op 幂等方案的最终选型 | 仓库无"已应用 op 日志"，`meta` 表只映射固定字段 | 二选一评审：`pets.lastCareOpId`（改表）vs `meta` 增 `appliedOps`（改 mapper + 需清理策略）；选完再定是否动 §5.2 |
| V7 | `pet_dex` 是否可能因多端并发写出现 `maxStage` 回退 | 分区整体替换，`maxStage` 在 `mergePetDex` 中只增不减（[petDiary.ts:163](../src/renderer/src/lib/pets/petDiary.ts#L163)） | 只有手机写图鉴才会发生；若坚持"只桌面写"，风险为 0。需确认是否让手机写 |
| V8 | `block-world` 五章 `days` 全为 14 是否为配置本意 | 按 `chapterProgress` 的绝对累计口径，第 14 天五章同时 `done`，且该主题未配 `reward` | 找产品/策划确认；若本意是 14/28/42/56/70，需改 `packs/block-world.ts` 并补一次 `chapterRewards.test.ts`。**仅影响桌面端，不影响本次手机端范围** |
| V9 | 手机端点亮计数与桌面是否会因"分页拉取"出现偏差 | 图鉴总数 228 由代码常量决定，两端同版本才一致 | 用同一份 `voice/index.json` 与同一 bundle 版本做双端对照（手机 228 / 桌面 228）；版本不一致时在 UI 上标注"以电脑为准" |
| V10 | 低端 Android 平板上完整术法的真实帧率与降级阈值 | 仓里没有移动端性能基准，也没有 tier 判定代码 | 选 2 台低端（3GB / Adreno 5xx）+ 1 台中端，施法 10 次并录屏 + Performance 面板；据实测定 `hardwareConcurrency` / `deviceMemory` 阈值 |
| V11 | ~~九页签形态~~ → **已关闭：底栏 5 页签 + 更多面板（本次拍板，冻结）** | 360dp 下 8 格仅 ≈40px、9 格 ≈36px，硬加必破 44dp；方案与宽度核算见 §7.1.1 | —（已拍板，无需验证；仅剩真机走查项，见 §7.4） |
| V12 | 表情层是否随包、以及重编码后的画质 | 72 张 2.0MB；仓里无图片管线，重编码需引 sharp 或借 ffmpeg | 三版对比：原图 800 / 520 / 不裁；在 2 台真机上按 100% 缩放目检边缘与闪烁，并记录 APK 增量 |
| V13 | 系统字号放大（1.3×）与中文断行是否破版 | 现有手机样式未见 `rem` 为主的行高策略，宠物页气泡/按钮文案偏长 | Android 设置字号 1.3× + iOS 动态字体，四档宽度逐一目检；破版则改行高与 `text-wrap` 策略 |

---

## 附录 A · 工作量估算依据

| 项 | 实测 |
| --- | --- |
| 逻辑层 | catalog 176 + growth 153 + petDiary 406 + sprites 158 + trick 56 = **949 行** |
| 逻辑层测试 | 34 + 240 + 370 + 69 + 78 = **791 行** |
| 组件 | PetsPage 773 + PetArt2D 604 + PetDiary 415 + SoundBook 149 = **1941 行**（其中 store 依赖仅 PetsPage） |
| 样式 | 45:542 + 46:790 + 47:1156 + 48:533 = **3021 行** |
| 美术 | **98 张 / 3.4MB** = 25 张基础立绘（1.4MB）+ 72 张表情层（2.0MB）+ `room.webp`（120K） |
| 音频 | 全量 **291 条 / 3.44MB**；宠物+植物 **204 条 / 2.36MB**（非变体 141 条 **1.61MB** + 变体 63 条 0.75MB）；小芽 87 条 / 1.08MB（手机已带）；小剧场 34 条 / 357KB（含在 141 条内） |
| 声音图鉴 | **8 组 / 228 张卡**（小芽 87；猫 21 / 狗 21 / 兔 21 / 狐 21；卷心菜 19 / 胡萝卜 19 / 小麦 19） |
| 表 | 全库 **41 张**，养成链路 **6 张** |
| 同步 | **9 个分区**，硬编码 4 处 |
| 术法实现 | `trick.ts` 56 行 + `PetsPage` 429–475（状态机）+ 499–570（按钮/法阵/14 星）+ CSS 932–1156（按钮/动效/reduced-motion） |
| 表情层 | 72 张 / 2.0MB，800×800，单张 35–50KB；`EXPRESSION_SETS` 24 组 × 3 表情 |
| 手机页签 | 8 个；360dp 下每格 ≈40px（`min(100% - 24px, 560px)` − 14px 内边距，再 ÷ `--tab-count`）→ 第 9 个 ≈36px |
| 参照页 | HabitsScreen 921 / StudyScreen 1331 / BadgesScreen 641 行 |

> 单位说明：1 人日 = 1 名熟悉本仓库的前端开发 1 个工作日，含自测；不含跨端真机回归与产品/设计评审。

## 附录 B · 关键证据索引

| 结论 | 位置 |
| --- | --- |
| 宠物代码零 Electron 依赖 | `src/renderer/src/lib/pets/*.ts`、`components/pets2d/*.tsx` 的 import 仅 `@shared/types`、`@shared/voice`、相对 lib |
| 宠物无专用 IPC | `src/preload/index.ts:64-65`（只有 `data:load` / `data:save`）；全仓 `grep 'pet' src/main` 无宠物业务 |
| Phaser 只在游戏 | `src/renderer/src/lib/games/scenes/*.ts` 7 处；宠物目录 0 处 |
| 手机打卡不加经验 | `applyCheckinGrowth` 仅 2 处调用（store 1189/1317）；手机 op 路径 `incoming.ts` 无 growth |
| 9 分区硬编码 4 处 | `shared/sync/types.ts:37`、`snapshot.ts:71/159`、`merge.ts:11`、`server/src/routes/sync.ts:8` |
| 手机不用 SQLite | `src/mobile/src/lib/storage.ts`（JSON/KV）；`@capacitor-community/sqlite` 仅 `renderer/src/lib/db/index.ts:100` |
| 手机只带小芽语音 | `scripts/sync-mobile-voice.mjs` 注释与过滤；`.gitignore:97` |
| 缺失分区容错已写好 | `src/mobile/src/lib/sync.ts:414`（400 跳过） |
| Chrome80 目标 | `vite.mobile.config.ts:27`；`petDiary.ts:90` 用 `replaceAll` |
| 声音图鉴 228 张、291 是音频条数 | `shared/voice/gallery.ts:58`（跳过 `variant` 再去重）+ `public/voice/index.json` 实测 291 条 / 228 个 `role\|text` |
| 手机端不记"听过" | 全仓 `setVoiceHeardSink` 仅 `renderer/src/store.tsx:2854`；`src/mobile` 无调用 |
| 小剧场顺序播放已现成 | `lib/voice/index.ts:144` `speakSequence`；`shared/voice/theater.ts:79` `theaterLinesFor` |
| 小剧场音频 34 条 / 357KB | `index.json` 中 `id` 以 `theater.` 开头共 34 条 |
| 章节需超过 60 天历史 | `snapshot.ts:14` `CHECKIN_DAYS = 60`；`packs/pet-garden.ts` 第三章 `days: 90` |
| 章节主题依赖 `fragmentStates`（未同步） | `shared/fragments/logic.ts:209` `effectiveThemeId`；`fragmentStates` 不在 9 分区内 |
| 章节奖励天然幂等 | `chapterRewards.ts:81-91`（确定性 `claimId` + 已领取直接返回） |
| 现有边界文案 | `docs/pets.md:142`、`docs/mobile.md:3`、`docs/features.md:195`、`docs/packaging.md:259` |
| 术法不写库 | `PetsPage.tsx:435-475` 只调 `setTrick/setTrickLine/playCastPop/speakPet`，无 `actions.*` 写操作 |
| 术法无专用家长开关 | `shared/types.ts:1467-1489` `SproutSettings` 仅 enabled/muted/voiceEnabled/voiceVolume/voiceRoles/dailyBubbles |
| 14 星与滤镜 | `PetsPage.tsx:551-568`（14 颗）+ `47-pet-sprite.css:1052-1058`（逐颗 `drop-shadow`）+ `1093-1108`（整图 filter 动画） |
| reduced-motion 已支持 | `47-pet-sprite.css:1144-1156`；`PetArt2D.tsx:452,478` |
| 触屏视差 rAF 未关 | `PetArt2D.tsx:477-505`（`cinematic` 且有指针事件即常驻 rAF） |
| 手机无骨架屏 | `grep -r "skeleton\|Skeleton" src/mobile/src` 无结果；仅 `PhotoPicker.tsx:81` 有 `photo-loading` |
| 手机安全区已用 | `styles.css:150/154/1191/2188`、`habits.css:795` 等 10 处 `env(safe-area-inset-*)` |
| 手机主题令牌 | `themes.css:191`（`--radius: 6px`）/`463`（`16px`）+ `--card/--line/--ink-soft/--spring` |
