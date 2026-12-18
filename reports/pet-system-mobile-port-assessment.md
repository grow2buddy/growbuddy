# 养成体系移植手机 / 平板端 · 可行性评估

> 评估对象：桌面端（Electron）养成小屋全部能力 → `src/mobile/`（Capacitor Android/iOS WebView）轻客户端
> 评估方式：按仓库现状逐文件盘点（代码行数、依赖、IPC、表结构、同步分区、资源体积），不含推测
> 代码基线：分支 `trae/agent-5840e66c5b7256c6`，提交 `0aa624f`（版本 1.19.2）

---

## 0. 结论先行

| 问题 | 结论 |
| --- | --- |
| 能否"全部移植" | **技术上可以，但不能"照搬"，也不建议一次全搬**。养成链路的可视化与规则层 0 处依赖 Electron 专有 API，可平移；瓶颈在手机端没有养成数据通路、没有养成页面、没有家长语音控制开关 |
| 现在能不能直接跑 | **不能**。手机端 8 个页签无养成入口；9 个同步分区不含 `pets` 系列 6 张表中的任何一张；手机端打卡目前**不会**给养成物加经验 |
| 建议范围 | 期 1 做「领养 + 打卡成长 + 图鉴查看」，期 2 做「照顾 + 纪念册/明信片 + 进化仪式 + **完整术法** + 每周小剧场」，期 3 单开「声音图鉴」；**章节奖励明确保留桌面专属，不移植**（见 §6.3） |
| 工作量量级 | 期 1 **9–14 人日**；期 2 **12–22 人日**（含小剧场 + 完整术法 + 语音家长设置）；期 3（声音图鉴）**3–6 人日**；跨端联调与真机回归 **4–6 人日**；合计 **28–48 人日** |
| 最大风险 | ①手机端打卡当前不触发养成经验（必须补，属功能断点）②照顾动作缺幂等键，重试会重复计数 ③家长静音/免打扰设置不在同步分区里 ④规则层代码在 `renderer/` 下、不在 `shared/`，与"共享层"定位不符 ⑤章节进度依赖超过 60 天的历史打卡，手机本地算不出来（见 §6.3） |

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
| 2D 立绘 / 表情层 / 房间背景 | [sprites.ts](../src/renderer/src/lib/pets/sprites.ts)（158 行，98 张图映射）、[PetArt2D.tsx](../src/renderer/src/components/pets2d/PetArt2D.tsx)（604 行） | 静态资源，`BASE_URL + /pets2d/…` | 无（`import.meta.env.BASE_URL` 是 Vite 能力，非 Electron） | 组件直接复用，资源需搬运与裁剪 |
| 进化仪式弹窗 | [PetDiary.tsx:76](../src/renderer/src/components/pets2d/PetDiary.tsx#L76) `EvolutionModal`；触发队列 [PetsPage.tsx:107-125](../src/renderer/src/components/PetsPage.tsx#L107) | `pets.celebratedStage` | 无 | 组件可复用，触发逻辑需重做 |
| 图鉴（物种 × 最高阶段） | [PetDiary.tsx:208](../src/renderer/src/components/pets2d/PetDiary.tsx#L208) `PetDexPanel`；写入 [petDiary.ts:192](../src/renderer/src/lib/pets/petDiary.ts#L192) `confirmEvolution` + `upsertDex` | `pet_dex`（每孩子×物种一行，`maxStage` 只增不减） | 无 | 组件可复用，需同步分区支撑 |
| 形态预览（大图/前后翻） | [PetDiary.tsx:208](../src/renderer/src/components/pets2d/PetDiary.tsx#L208) 内嵌预览，支持 `Esc`/左右键 | `pet_dex` | 无 | 需重做交互（触摸替代键盘） |
| 纪念册（进化记录 + 明信片） | [PetDiary.tsx:331](../src/renderer/src/components/pets2d/PetDiary.tsx#L331) `MemoryBookPanel` | `pet_memories`（`type`: evolve / postcard / chapter） | 无 | 组件可复用，需同步分区 |
| 探险明信片结算 | [petDiary.ts:282](../src/renderer/src/lib/pets/petDiary.ts#L282) `settleAdventure`；[PetsPage.tsx:128-134](../src/renderer/src/components/PetsPage.tsx#L128) 进页触发 | `pet_adventures` + `pet_memories` | 无 | 桌面结算、手机只读展示最省 |
| 调皮术法 | [trick.ts](../src/renderer/src/lib/pets/trick.ts)（56 行，按立绘去重抽形态）；UI [PetsPage.tsx:435-475](../src/renderer/src/components/PetsPage.tsx#L435)（12 秒自动还原、14 个粒子） | 纯展示，不写库 | 无 | 需重做（动效裁剪） |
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
- 但 `capacitor.config.ts` 的 `webDir` 是 `dist-mobile`，`build:mobile` 只构建 `src/mobile`。**没有任何脚本把渲染端构建进 Android 工程** → 该路径状态见 §7「需验证」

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
| F. 资源搬运与裁剪 | 新增 `scripts/sync-mobile-pets.mjs`（仿 voice 脚本）、`.gitignore`、`package.json`；只带 25 张基础立绘（7 主形态 + 18 阶段图，约 1.5MB 含房间背景），不带 72 张表情层（2.0MB） | 1–1.5 | 全量 3.4MB，其中表情层占 2.0MB，对低端机不划算 |
| G. `replaceAll` 兼容 | [petDiary.ts:90](../src/renderer/src/lib/pets/petDiary.ts#L90) 改 `split/join` | 0.2 | 构建目标是 Chrome 80 WebView |

> 声音图鉴与每周小剧场的适配件**不在本档展开**（`voice` 分区、`voice.heard` op、音频脚本、sink 接线），单列在 **§6**，合计 3.5–7.5 人日。

### 档 3 · 需重做（合计约 9–14.5 人日）

| 项 | 说明 | 量级 |
| --- | --- | --- |
| 移动端养成页 | 桌面 [PetsPage.tsx](../src/renderer/src/components/PetsPage.tsx) 773 行、左右两栏大舞台，手机必须改为"上舞台 + 下操作 + 列表抽屉"。参照同仓手机页面规模（`HabitsScreen` 921 行、`StudyScreen` 1331 行、`BadgesScreen` 641 行），新页面约 700–900 行 | 3.5–5.5 |
| 领养货架进勋章页 | 桌面货架在 [RewardsPage.tsx:799-899](../src/renderer/src/components/RewardsPage.tsx#L799)，手机 `BadgesScreen` 无对应区块；还要处理"手机只兑实物/屏幕时间"的现有文案 | 1–1.5 |
| 底部导航与路由 | `TabKey` 8 → 9、`TabBar`、`App.tsx`、`SPROUT_PAGE_OF` 映射、返回键行为 | 0.5 |
| 图鉴形态预览 + 纪念册列表 | 键盘 `Esc`/方向键改触摸；长列表分组与分页 | 1.5–2.5 |
| 进化仪式 / 术法动效 | 12 秒计时 + 14 粒子 + WAAPI 抖动在低端 WebView 有掉帧风险，需裁剪并尊重 `prefers-reduced-motion` | 1–2 |
| 4 套主题适配 | 宠物 CSS 3021 行（45/46/47/48），其中 `45-pets-2d.css` 542 行 + `46-pet-diary.css` 790 行可基本复用（类名 `pet2d-*` / `pd-*` 前缀冲突风险低）；`47-pet-sprite.css` 1156 行是桌面 HUD 版式，手机不复用；34 处 `var(--…)` 需按 ink/space/block-world 校准 | 1.5–3 |

### 档 4 · 不做 / 桌面专属

> 声音图鉴与每周小剧场**已移出本档**，改为可做（见 §6.1、§6.2）。

| 项 | 处置 | 原因 |
| --- | --- | --- |
| **章节奖励（`chapter_claims`）** | **桌面专属，不移植（产品已拍板）** | ①手机端没有主题世界（碎片 / 开箱 / 装备 / 试穿），章节是那个世界的旅程，孤立移植只剩一张奖励清单；②章节按"累计真实照料天数"判定，`pet-garden` 最长为 **90 天**，而手机拿到的 `checkins` 分区只有 **60 天窗口**（`CHECKIN_DAYS`），本地算不出正确进度与达成日期；③技术上要额外下发"已装备主题 + 章节进度快照"，成本 3.5–6.5 人日，收益仅是"手机上也能领 3/8 枚勋章"；④奖励发放已经落在 `medal_adjustments` 与纪念册上，桌面领取后手机端在对应页面能看到结果，不存在信息缺失 |
| 探险明信片**写路径** | 不做 | 里程由"当天真实打卡（排除补签）"结算，跨天不补；多端离线易重复/漏结算。保留桌面结算、手机只读展示 |
| 72 张表情层立绘 + 指针视差 | 不做 | 收益是桌面大屏细节；手机体积（2.0MB）与帧率不划算 |
| 调皮术法 | 降级或不做 | 纯视觉彩蛋，成本 1–2 人日，本期最低价值项 |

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

### 期 2 · 完整 + 小剧场（8.5–16 人日）

**范围**：照顾（喂食/浇水/玩耍，每日 3 次）+ 心情回落 + 进化仪式 + 纪念册/明信片只读 + 形态预览 + 术法裁剪版 + **每周小剧场（§6.2）** + `settings.sprout` 家长语音设置

| 依赖 | 说明 |
| --- | --- |
| `pet.care` op + 幂等键 | 档 2-C；若不接受改表，则期 2 只能"看得到、照顾回电脑做" |
| `pet_memories` / `pet_adventures` 全量进分区 | 档 2-A 扩展 |
| `settings.sprout` 进 meta | 档 2-E（小剧场的家长静音/角色开关依赖它，必须做） |
| 小剧场音频 34 条 / 357KB + 顺序播放 | 播放器 `speakSequence` 已现成，仅需搬音频与接 UI |
| 当前伙伴（音色）来源 | 期 1 的 `pets` 分区提供；无伙伴时按钮置灰，与桌面一致 |

**验收口径**

1. 手机照顾同一只第 4 次时按钮置灰并显示"今天还能照顾 0 次"；电脑端 `careToday` 与手机一致
2. 跨天后首次进入：心情按 `MOOD_DECAY_PER_DAY = 10` 回落一次，最低 0；照顾 +15 心情（上限 100）
3. 同一照顾操作因网络重试重放 3 次，`careToday` 只 +1、`exp` 只 +1、`mood` 只 +15
4. 进化后手机首次进入弹出进化仪式，关闭后写 `celebratedStage` 与 `pet_dex`，纪念册出现一条 `type=evolve`；重启不再重复弹
5. 纪念册明信片只读展示地点、邮戳、文案；手机不产生新的明信片
6. 形态预览可在已解锁范围内左右滑动，未解锁不可预览；立绘缺失回退主形态 → 再回退 emoji
7. 小剧场：有伙伴时可播放本周剧集，5 句按序播完；无伙伴时按钮置灰；验收细节见 §6.2

**风险**

| 风险 | 应对 |
| --- | --- |
| 重复计数（最高风险） | 给 `pets` 增 `lastCareOpId`；或在 `meta` 里落最近 N 条已应用 op id（`meta` 是 key/value，但当前只映射固定字段，需一并改 mapper） |
| 跨天/时区 | 手机与电脑可能不同时区或跨零点；`todayKey()` 取本机本地日期，需统一以**电脑端本地日期**为准，op 里只传动作不传日期 |
| 性能 | 98 张图 + 表情层 + 粒子；期 2 只上 25 张基础立绘、关掉表情层与视差，`prefers-reduced-motion` 时全部静态 |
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
| 期 2 | 照顾 + 心情 + 进化仪式 + 纪念册/明信片只读 + 形态预览 + 术法裁剪 + **每周小剧场** + `settings.sprout` | 8.5–16 | 17.5–30 |
| 期 3 | **声音图鉴**（228 张卡 / +1.61MB 音频 / `voice` 分区） | 3–6 | 20.5–36 |
| 联调回归 | 双端一致性、离线重放、真机性能与体积 | 4–6 | **24.5–42** |
| —— | **章节奖励：桌面专属，不计入手机端工作量** | 0 | 24.5–42 |

> 若想更早看到"声音"，可把期 3 与期 2 并行（两者唯一共享项是 `settings.sprout` 与音频脚本），但串行时总量不变。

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
| [src/mobile/src/App.tsx](../src/mobile/src/App.tsx) | 加 `pets` 页签分支、`SPROUT_PAGE_OF`、返回键栈 |
| [src/mobile/src/components/TabBar.tsx](../src/mobile/src/components/TabBar.tsx) | `TabKey` 加 `pets`、`TABS` 增一项（8 → 9），图标建议 `paw` 风格 SVG |
| **新增** `src/mobile/src/screens/PetsScreen.tsx` | 养成主页（舞台 / 我的伙伴 / 图鉴 / 纪念册） |
| `src/mobile/src/screens/BadgesScreen.tsx` | 领养货架（期 1） |
| `src/mobile/src/styles.css` 或新增 `pets.css` | 引入 `45-pets-2d.css` / `46-pet-diary.css` 的移动版；4 套主题 token |
| **新增** `scripts/sync-mobile-pets.mjs` + `package.json`（`dev:mobile` / `build:mobile` 前置） + [.gitignore](../.gitignore) | 仿 `sync-mobile-voice.mjs`：只拷 25 张基础立绘；`/src/mobile/public/pets2d/` 不入库 |
| [scripts/sync-mobile-voice.mjs](../scripts/sync-mobile-voice.mjs) | 扩成"小芽 + 宠物/植物非变体 141 条"，并裁 `index.json`（图鉴/小剧场用）；产物仍 `src/mobile/public/voice/`，已 gitignore |
| `src/mobile/src/lib/theme.ts` / `themes.css` | 若宠物用独立配色，补主题变量（非必须） |

### 5.4 文档（按 [doc-sync-checklist.md](../docs/doc-sync-checklist.md)）

| 文件 | 必改点 |
| --- | --- |
| [docs/pets.md](../docs/pets.md) | 第 142 行「仅桌面端提供养成页；手机同步与电视端暂不展示养成物」→ 改为分期口径；「声音图鉴与每周小剧场」段补手机端；「撤销与数据」补手机端通路；「已知限制」更新 |
| [docs/pets.md](../docs/pets.md) · 章节奖励 | 明确写"章节奖励为桌面专属"，避免手机端用户找不到入口又以为是故障 |
| [docs/mobile.md](../docs/mobile.md) | 第 3 行"养成…仍在电脑端完成"；「页面」表加养成页与声音图鉴；「勋章兑换」段（"养成物会显示'这类奖励请到电脑上兑换'"） |
| [docs/devices.md](../docs/devices.md) | 「平台差异」表加"养成"行；第 117 行"只负责打卡、作品、记账…"的能力描述 |
| [docs/data-and-architecture.md](../docs/data-and-architecture.md) | 第 61–64 行"按 9 个分区传输"→ **11 个**并补 `pets` / `voice` 说明；第 39 行 Android 存储口径；表分类里 `chapter_claims` 仍标桌面专属 |
| [docs/features.md](../docs/features.md) | 第 25/26 行功能全景、第 33 行"孩子端底部共 10 个页签"（桌面），第 195 行手机兑换边界 |
| [docs/packaging.md](../docs/packaging.md) | 第 259 行"手机端只包含打卡、作品…养成…仍在电脑端" |
| [README.md](../README.md)、[docs/README.md](../docs/README.md) | 对外能力描述、手机端演示段数 |
| [docs/doc-sync-checklist.md](../docs/doc-sync-checklist.md) | 新增"新增同步分区"行（当前清单没有同步分区这一变更类型，建议补） |
| [docs/voice-pack.md](../docs/voice-pack.md) | 必须改：当前写"手机只带小芽 87 条"，改为"手机带小芽 + 宠物/植物非变体 141 条（+1.61MB），变体仍桌面专属"；§10 体积表同步；顺手校正"291 条"与图鉴"228 张"的口径差异 |

---

## 6. 补充评估：声音图鉴与每周小剧场（章节奖励转为桌面专属）

### 6.0 三项处置一览

| 项 | 可行性判断 | 人日 | 排期 |
| --- | --- | --- | --- |
| 声音图鉴 | **可完整上手机**（228 张卡全可点亮 / 回听） | **3–6** | 期 3 单开 |
| 每周小剧场 | **可完整上手机**（依赖"当前伙伴"与语音资产） | **0.5–1.5** | 并入期 2（跟着照顾一起上） |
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
- 顺带发现（不影响本次决策，供桌面端自检）：`block-world` 五章 `days` 全为 14，而 `chapterProgress` 按**绝对累计**判定，会在第 14 天五章同时变 `done`；且该主题章节未配置 `reward`（只产生纪念条目、不发勋章）。是否为配置本意见 §7 V8

---

## 7. 需验证（不编造，给出验证方式）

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
