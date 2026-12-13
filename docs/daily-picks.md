# 今日三问：吃什么、看什么、玩什么

> 面向 GrowBuddy（宝贝快长大）的“每日决策”内容选型与接入方案：家长每天要替孩子做三次选择，本方案把这件事做成一次抽签、一张卡、一条打卡。
> 版本基线：`1.16.6`；许可与条款核验日期：2026-12-12。

## 1. 结论摘要

- 家长缺的不是内容，是**当场可执行的选择**。菜谱站、动画平台、亲子游戏清单都不缺，缺的是“现在、家里这些材料、这个时长、这个年龄，就这个”。
- 因此不做三个内容频道，做一个**“今日三问”抽签层**：抽签（消除选择）→ 约束过滤（时间/预算/库存/年龄/屏幕余额）→ 一键落地（清单、计时器、采购单、观看券）→ 反馈（孩子打星）→ 留痕（打卡接勋章）。
- 三条线共用一套代码与一个内容包机制，**不需要改数据库**：冰箱库存、口味黑名单、孩子评分先存 `settings` 的 JSON 字段；落地动作全部复用现有的 `activities`、`timers`、`rewards`、`redemptions`。
- 内容底座只有一个真正干净的来源：**HowToCook（Unlicense，公有领域）**。它的菜谱自带“必备原料 + 克数 + 难度星级”，是“冰箱里有什么 → 今晚能做什么”的唯一可行底座。
- 三个必须避开的坑：PhET 是 **CC BY-NC**，与“商业需授权”的模式冲突；公版老动画**公版 ≠ 适合儿童**，且美国公版 ≠ 中国公版；Open Food Facts 是 **ODbL**，数据一落库就有相同方式共享义务。
- 建议顺序：**吃什么（差异化最强）→ 玩什么（纯文本、零许可风险）→ 看什么（涉及视频分发与电视端播放，最重）**。

## 2. 问题定义

三个问题表面无关，结构完全相同：

| 维度 | 吃什么 | 看什么 | 玩什么 |
| --- | --- | --- | --- |
| 触发时刻 | 每天 17:30–18:30 | 周末下午、饭后、下雨天 | “好无聊”“别玩手机了” |
| 真实约束 | 冰箱有什么、几个人吃、多久能做好 | 时长、适龄、要不要陪、屏幕余额 | 室内外、几个人、材料、脏不脏、多久能收 |
| 失败成本 | 做砸了要重做一顿饭 | 看到一半不合适，孩子闹 | 玩五分钟就散，家长更累 |
| 现有产品的缺口 | 菜谱按“菜”组织，不按“我家冰箱”组织 | 平台按算法推荐，不按家长规则组织 | 清单很长，但没有“现在就能开始”的那一张 |

结论：**要做的不是内容库，是约束求解器 + 落地按钮。** 内容只需要“够用的一小撮”，质量与可执行性优先于数量。

## 3. 现有架构可复用什么

| 关注点 | 现状 | 位置 |
| --- | --- | --- |
| 今日清单 | 打卡项按日期生成、支持代打卡与补记 | `src/shared/db/schema.ts`（`activities`、`checkins`） |
| 计时 | 通用计时器 + 预设 + 全局浮条 + 到点响铃/音箱播报 | `timers`、`timer_presets`、`components` 计时层 |
| 屏幕时间 | 勋章折算屏幕时间，兑换需家长 PIN | `rewards`、`redemptions` |
| 电视投屏 | 今日/学习/成长/史诗/作品五个路由，4K 投屏 | `src/tv/routes.ts`、`src/tv/screens/` |
| 内容包 | 史诗内容为 TS 内容包 + 单测 + 白名单校验 | `src/renderer/src/lib/epics/packs/` |
| 许可登记 | 第三方许可文本集中存放 | `src/renderer/public/licenses/` |
| 助手 | 小芽可调工具、可新建任务与提醒 | `src/main/assistant/`、`src/shared/ai/` |

结论：主路径清晰。缺口只有三处——**内容包目录、抽签纯函数、一个入口组件**。数据库可以先不动。

## 4. 三条线的设计

### 4.1 吃什么

**做法**

1. 家长在家长中心维护“冰箱常备”（鸡蛋、西红柿、土豆、五花肉……），MVP 存 `settings.pantry: string[]`。
2. 抽签时按约束过滤：总时长 ≤ 家长设定的上限（工作日默认 30 分钟）、难度 ≤ 2 星、避开过敏原、避开“再也不想吃”的黑名单、优先补本周蔬菜缺口。
3. 输出**一荤一素一汤**。配菜数量直接借用 HowToCook 自己的公式：N 人时素菜 `a = floor(N/2)`、荤菜 `b = ceil(N/2)`，再加一道汤。
4. 一键落地三件事：生成本周采购清单（差什么、差多少克）、把“今天我掌勺”加进今日清单、开一个做饭计时器。
5. 完成后打卡，接“动手创造”类勋章；孩子给菜打星，低分进黑名单，下次不再出现。

**关键点：冰箱反查**

HowToCook 每道菜都有结构化的“必备原料”，这恰好是做一个倒排索引的前提：`食材 → 菜谱 id`。没有这个索引，产品就只是“又一个菜谱浏览器”；有了它，才能回答“我只有鸡蛋和西红柿，今晚能做什么”。

**零食识标签**

用 Open Food Facts 的条码接口**实时查询、不落库**（避免 ODbL 的相同方式共享义务），把结果翻译成孩子能懂的三个灯：糖、盐、加工程度。做成“识标签”小关卡，接科学素养。中国商品覆盖有限，定位是科普工具而不是查询工具。

**边界**

只做“这周吃了几次蔬菜、几次水产、几次油炸”的粗略计数，**不做热量计算、不做营养建议**。推荐量只作为参考配额展示，页面注明“参考《中国学龄儿童膳食指南（2022）》，不构成医疗或营养建议”。

### 4.2 看什么

**做法**

1. 片单只存**元数据**：标题、时长、适龄、是否需要陪看、内容提示（战斗/角色死亡/刻板印象/无对白）、许可与署名、官方下载地址。
2. 视频不塞安装包。现有安装包已经不小，塞短片会让更新包翻倍；做法是“官方地址 + 手动导入 + 本地缓存”，导入后离线可播。
3. 播放入口有两个：电脑端“放映厅”，电视端新增 `pick` 路由（现有 `today/study/growth/epic/gallery` 之外）。
4. 与屏幕时间打通：**没有券余额就不给播**。这不是限制功能，是把“看什么”从“无限刷”改成“用自己挣的时间看一部完整的片子”。
5. 时长硬约束来自国家卫健委：中小学生非学习目的使用电子屏幕**单次不宜超过 15 分钟、每天累计不宜超过 1 小时**，学习用屏 30–40 分钟后应远眺休息 10 分钟。这条规则同时约束片单上限和计时器默认值。

**分级示例**

| 片目 | 时长 | 适龄 | 陪看 | 内容提示 |
| --- | --- | --- | --- | --- |
| Caminandes: Llama Drama | 1 分 30 秒 | 3+ | 否 | 无对白，追逐打闹 |
| Caminandes: Gran Dillama | 2 分 26 秒 | 4+ | 否 | 无对白，翻越围栏的“违规”示范 |
| Big Buck Bunny | 约 10 分钟 | 6+ | 是 | 有欺凌与报复情节，需要讲一句 |
| Sintel | 14 分 48 秒 | 12+ | 是 | 战斗、失去同伴，情绪重 |

绘本线走 StoryWeaver（CC BY 4.0）的 PDF/ePub：可离线、可打印，适合“亲子共读”打卡。中文条目存在，但**存量与质量必须逐本抽样**，不能默认中文库够用。

### 4.3 玩什么

**做法**

1. 60 张“活动卡”，字段固定：室内/户外、1 人/2 人、材料、脏乱度 1–3、收拾分钟、能量高低、步骤 3–5 条。
2. 入口是“无聊救急包”：孩子说“好无聊”，一键抽一张，卡片默认 ≤ 20 分钟、脏乱度 ≤ 2（家长可放开）。
3. 三类内容来源：**公有规则**（老鹰捉小鸡、跳房子、石头剪刀布、翻花绳——游戏规则本身属于思想，不受版权保护，文案自己写）、**项目自制**（结合硬件史诗与手工）、**开源文本**（Wikijunior 等 CC BY-SA 科普，需逐条署名）。
4. 与内置游戏互补：内置游戏是“兑券玩”，活动卡是“不用券也能玩”。这条区分很重要——不能让孩子形成“不花勋章就没得玩”的认知。

## 5. 许可核验方法与判定规则

- 逐条打开来源的官方 LICENSE 或条款页，记录核验日期；GitHub 仓库以 LICENSE 文件为准，API 的 `license: null` 按“保留所有权利”处理。
- 区分四类许可：**代码**（MIT/BSD/Apache）、**数据**（ODbL/CC0）、**内容**（CC BY/CC BY-SA）、**素材**（字体、音效、美术）。
- 只内置 PD / CC0 / CC BY / MIT 级别；CC BY 必须可查署名；CC BY-SA 会传染，默认不引入。
- 数据事实（推荐摄入量、营养成分数值）不受版权保护，可引用；表达（表格图、排版、描述文字）受保护，必须自己重画重写。
- 公版按**地域**判断：美国进入公有领域不等于中国也进入，逐件核。

## 6. 来源核验表

### 6.1 A 档：许可明确，可内置

| 来源 | 内容 | 许可（核验结论） | 内置方式 | 结论 |
| --- | --- | --- | --- | --- |
| [HowToCook](https://github.com/Anduin2017/HowToCook) | 上百道中文家常菜，四段结构（必备原料/计算/操作/附加），原料带克数、带难度星级 | **Unlicense**（LICENSE 原文为公有领域贡献） | 解析为 `recipes` 内容包，保留出处与作者 | **P0，菜谱底座** |
| [StoryWeaver](https://storyweaver.org.in/) | 多语绘本，可下载 PDF/ePub，可打印 | **CC BY 4.0**（平台统一声明，需署名作者、绘者、译者、资助方） | 逐本生成署名页，存许可与原始链接 | P2，中文库需抽样 |
| [Blender 开放电影](https://peach.blender.org/about/) | Big Buck Bunny、Sintel、Caminandes 系列，1.5–15 分钟 | **CC BY 3.0**（Caminandes 系列为 CC-BY） | 只存元数据 + 官方下载地址，用户导入后本地播放 | P2，需自建分级 |
| [Open Food Facts](https://world.openfoodfacts.org/) | 数百万条包装食品的条码、配料、糖盐、NOVA | 数据 **ODbL**、内容 DbCL、图片 CC BY-SA | **只实时查询，不落库**，页面注明数据来源 | P1，零食识标签 |
| [USDA FoodData Central](https://fdc.nal.usda.gov/) | 食材营养成分 | **CC0 1.0**（公有领域） | 需中英文食材映射，工作量大 | P3，暂缓 |
| [Kenney](https://kenney.nl/assets) | 2D/3D/UI/音效素材 | **CC0**（官方 FAQ 明确可商用、无需署名） | 仅用于新小游戏，需单独登记 | 备选 |

### 6.2 B 档：只能引用或外链，不能打包

| 来源 | 内容 | 许可状况 | 处理 |
| --- | --- | --- | --- |
| 中国营养学会《中国学龄儿童膳食指南（2022）》与膳食宝塔 | 6–10 岁各类食物每日推荐量 | 官方技术文件；**数值可引用，图形与文案受版权保护** | 只引用数值，宝塔图自己重画 |
| 国家卫健委《儿童青少年生长迟缓食养指南（2023 年版）》 | 分地区食谱示例 | 官方指南 | 作参考，不整本转载 |
| 国家中小学智慧教育平台、科普中国 | 课程与科普内容 | 免费但非开放许可 | 仅外链 |
| [PhET](https://phet.colorado.edu/) | 物理/化学互动仿真 | **CC BY-NC 4.0**，商业使用需单独授权 | 与“商业需授权”模式冲突，只做家庭版外链 |
| GCompris / Tux Paint / Sugar | 儿童教育软件 | **GPL** | 只参考玩法，不嵌代码 |
| 儿歌、古诗朗读音频 | 音频 | 乐谱公版 ≠ 录音公版 | 用 TTS 或自录，不搬现成录音 |

### 6.3 C 档：排除

| 对象 | 原因 |
| --- | --- |
| Internet Archive / Cartoon Vault 的 1930–1950 年代公版动画 | 美国公版不等于中国公版；且这批片子普遍含种族刻板印象、枪战、吸烟镜头，作为儿童内容风险过高 |
| 下厨房、美食杰、小红书、B 站等站点的菜谱与视频 | 有版权，抓取、改写、内置均不可 |
| GitHub 上无 LICENSE 的菜谱/清单合集 | 按“保留所有权利”处理，只能参考结构 |
| 直接嵌 iframe 或整页静态页 | 破坏离线一致性、计时联动与统一视觉（沿用 `game-sourcing.md` 的结论） |

## 7. 关键风险

1. **营养与过敏责任**：任何“推荐吃这个”的表述都可能被当成建议。页面必须写清“参考配额，非医疗建议”，过敏原只做提示、不做保证。
2. **儿童安全**：做饭涉及刀与火。儿童参与按“洗、拌、摆盘”为主，标注“需家长在场”，不做“孩子可以独立完成”的承诺。
3. **内容准确性无人审校**：开源菜谱会有错字、分量偏差。上线前至少两人试做；页面留“报错”入口，内容包带版本号。
4. **视频体积与分发**：安装包与更新包已经是主要成本，视频一律不内置，否则每次更新都要重下几百兆。
5. **ODbL 传染**：Open Food Facts 数据一旦落成本地快照，整个衍生数据库都要 ODbL 并回馈修改。只查不存是最省事的合规路径。
6. **公版地域差异**：同一部片子在不同司法辖区状态不同，逐件核、留档。
7. **中文素材质量**：StoryWeaver 中文条目需逐本抽样；低质译文的伤害大于没有内容。

## 8. 候选内容矩阵

| 内容包 | 来源 | 价值 | 工作量 | 许可风险 | 优先级 |
| --- | --- | --- | --- | --- | --- |
| 家常菜 60 道（2 星以下、儿童友好） | HowToCook 筛选改写 | 高 | 中 | 无 | P0 |
| 冰箱食材倒排索引 | HowToCook 原料表解析 | 高 | 中 | 无 | P0 |
| 一周采购清单 | 项目自制 | 中 | 低 | 无 | P0 |
| 零食识标签关卡 | Open Food Facts 实时接口 | 中 | 中 | 低（不落库） | P1 |
| 活动卡 60 张 | 公有规则 + 自制 | 高 | 低 | 无 | P1 |
| 天文/自然观察卡（接星空史诗） | 项目自制 + NASA/ESA 影像 | 中 | 中 | 低（需逐张核） | P1 |
| 绘本 20 本（中文优先） | StoryWeaver 抽样 | 中 | 中 | 低（署名） | P2 |
| 短片 8 部（分级后） | Blender 开放电影 | 中 | 中 | 低（署名） | P2 |
| 电视端放映厅 | 项目自制 | 中 | 中 | 无 | P2 |
| 食材营养库 | USDA FDC 映射 | 低 | 高 | 无 | P3 |

## 9. 推荐落地顺序

- **P0（先跑通全链路）**：吃什么。菜谱包 + 冰箱反查 + 抽签 + 采购清单 + 掌勺打卡。两周量级，验证“家长会不会真的用”。
- **P1（成本最低的扩展）**：玩什么。纯文本活动卡 + 无聊救急包，零许可风险，能直接复用现有打卡与计时。
- **P2（最重，最后做）**：看什么。涉及视频分发、内容分级、电视端播放与券联动，前置条件是 P0/P1 已经证明抽签这件事有人用。
- 每批不超过两条线并行，先把“抽签 → 落地 → 打卡 → 评分”跑通，再谈内容量。

## 10. 接入方案

### 10.1 数据结构

```ts
// src/renderer/src/lib/picks/types.ts
export type PickKind = 'eat' | 'watch' | 'play'

export interface PickBase {
  id: string
  kind: PickKind
  title: string
  emoji: string
  minutes: number
  tags: string[]
  source: { name: string; url: string; license: string; author?: string }
}

export interface Recipe extends PickBase {
  kind: 'eat'
  difficulty: 1 | 2 | 3
  servings: number
  ingredients: { name: string; grams?: number; unit?: string; optional?: boolean }[]
  steps: string[]
  kidRole: 'wash' | 'mix' | 'plate' | 'none' // 儿童参与点，刀与火不在此列
  allergens: string[]
}

export interface ScreenPick extends PickBase {
  kind: 'watch'
  ageMin: number
  needsAdult: boolean
  contentFlags: ('战斗' | '角色死亡' | '刻板印象' | '无对白')[]
  mediaUrl?: string // 官方下载地址，不入安装包
  localPath?: string // 用户导入后的本地文件
}

export interface PlayPick extends PickBase {
  kind: 'play'
  place: 'indoor' | 'outdoor'
  players: 1 | 2
  mess: 1 | 2 | 3
  tidyMinutes: number
  materials: string[]
  steps: string[]
}
```

### 10.2 抽签算法（纯函数，可单测）

```ts
// 同一天、同一个孩子，刷新结果不变；换天或换孩子才变
export function pickDaily<T extends PickBase>(
  pool: T[],
  constraints: Constraints,
  seed: string // `${childId}:${yyyy-mm-dd}`
): { primary: T; alternates: T[] } {
  const matched = pool.filter((it) => matchConstraints(it, constraints))
  const fresh = matched.filter((it) => !recentlyUsed(it.id, 7) && !disliked(it.id))
  const ordered = shuffle(fresh.length ? fresh : matched, hash(seed))
  return { primary: ordered[0], alternates: ordered.slice(1, 3) }
}
```

要点：

- **可复现**：用 `childId + 日期` 做种子，避免“刷新页面换一道菜”带来的选择焦虑，与现有“同一天四个位置的名句互不重复”的设计保持一致。
- **兜底**：全部被黑名单或约束过滤掉时，回退到全量并给一句“今天没得挑，就这个吧”，不允许空结果。
- **权重**：优先补本周蔬菜缺口、优先没做过的；不做协同过滤，数据量不够，会变成伪智能。

### 10.3 需要的文件

| 文件 | 作用 | 新建 |
| --- | --- | --- |
| `src/renderer/src/lib/picks/types.ts` | 三线统一类型 | 是 |
| `src/renderer/src/lib/picks/packs/recipes.ts` | 菜谱内容包（P0） | 是 |
| `src/renderer/src/lib/picks/packs/plays.ts` | 活动卡内容包（P1） | 是 |
| `src/renderer/src/lib/picks/packs/screens.ts` | 片单元数据（P2） | 是 |
| `src/renderer/src/lib/picks/pick.ts` | 约束过滤与抽签 | 是 |
| `src/renderer/src/lib/picks/pick.test.ts` | 过滤、去重、可复现、空结果兜底 | 是 |
| `src/renderer/src/components/picks/PickCard.tsx` | 首页“今日三问”卡 | 是 |
| `src/renderer/src/components/picks/PickSheet.tsx` | 抽签弹层与详情 | 是 |
| `ParentPanel` 「今日三问」页签 | 冰箱库存、口味黑名单、时长与脏乱度上限 | 改 |
| `src/tv/routes.ts`、`src/tv/components/NavRail.tsx` | 新增 `pick` 路由 | 改 |
| `src/tv/screens/PickScreen.tsx` | 电视端放映厅/抽签 | 是 |
| `src/renderer/public/licenses/*.txt` | Unlicense、CC BY 4.0、CC BY 3.0、ODbL 文本 | 是 |
| 设置页「开放内容来源」 | 逐条署名与原始链接，可点开 | 是 |

### 10.4 落地动作如何复用现有能力

| 抽签结果 | 落地动作 | 复用的现有能力 |
| --- | --- | --- |
| 一道菜 | 加进今日清单“今天我掌勺” | `activities` + `checkins` |
| 一道菜 | 开一个 30 分钟做饭计时器 | `timers`、`timer_presets` |
| 一道菜 | 生成采购清单 | 新增本地清单，仅存 `settings` |
| 一部片 | 扣屏幕时间券后播放 | `rewards`、`redemptions` |
| 一部片 | 播放完自动回今日清单 | 电视端 `pick` → `today` |
| 一张活动卡 | 完成即打卡，可拍照作品 | `checkins` + 作品集 |

### 10.5 助手扩展（后期）

给 `src/main/assistant` 增加一个 `pick_today` 工具：家长说“冰箱里有鸡蛋、西红柿、半颗白菜”，小芽返回三个方案并可直接落地成打卡项。这一步放在 P0 稳定之后，避免对话层与内容层同时改。

## 11. 许可合规清单

- 只内置 PD / CC0 / CC BY / MIT / Unlicense 级别的内容；CC BY-SA 默认不引入。
- 每个内容包在文件头写清来源、作者、许可、核验日期；解析脚本保留原始字段，便于回溯。
- CC BY 内容必须有用户可见的署名页（设置页「开放内容来源」），不能只写在代码注释里。
- Open Food Facts 只实时查询，不在本地建快照；界面注明“数据来自 Open Food Facts，ODbL”。
- 官方指南只引用数值，图表自己重画；不整本转载、不扫描件入库。
- 公版内容逐件核地域，留核验记录。
- 新增第三方资源后，在 `src/renderer/public/licenses/` 补许可文本，并在本文「来源核验表」更新。

## 12. 不做的事

- 不做菜谱社区与 UGC：审核成本远超收益，且会把本地优先的产品变成内容运营产品。
- 不做买菜/外卖接口：地域、资质与结算复杂，与本项目“数据不出门”的定位冲突。
- 不做推荐算法：单个家庭的数据量支撑不了协同过滤，抽签 + 黑名单足够。
- 不做“营养评分”“健康分”：一旦给孩子打分，就会变成新的对抗来源。

## 13. 验收与后续

- P0 上线后观察四周：抽签卡打开率、抽中后真正开火的比例、采购清单使用率、孩子评分分布、黑名单增长。
- 判定标准：**抽中后实际执行率 ≥ 40%** 才算跑通；低于 20% 说明约束条件设错了，而不是内容不够。
- 每个内容包至少覆盖：正常抽签、全被黑名单、食材全缺、超时过滤、同日重复刷新一致。
- 新增内容包后同步更新本文矩阵与 `pick.test.ts` 的固定断言。

## 14. 参考链接

- [HowToCook（程序员做饭指南）](https://github.com/Anduin2017/HowToCook)
- [HowToCook LICENSE（Unlicense）](https://raw.githubusercontent.com/Anduin2017/HowToCook/master/LICENSE)
- [StoryWeaver 开放内容说明](https://storyweaver.org.in/open-content)
- [Pratham Books 的 CC 许可说明](https://prathambooks.org/cc/)
- [Big Buck Bunny 许可](https://peach.blender.org/about/)
- [Sintel 许可](https://durian.blender.org/about/)
- [Caminandes 项目](https://www.caminandes.com/about/)
- [Open Food Facts 数据许可](https://world.openfoodfacts.org/data)
- [USDA FoodData Central 许可](https://fdc.nal.usda.gov/api-guide)
- [Kenney 素材许可 FAQ](https://kenney.nl/support)
- [PhET 许可说明](https://phet.colorado.edu/en/licensing)
- [国家卫健委《防控儿童青少年近视核心知识十条》](https://www.gov.cn/zhengce/zhengceku/202307/content_6894284.htm)
- [中国学龄儿童平衡膳食宝塔（2022）](http://dg.cnsoc.org/article/04/xcIUgHazTFS3Rl8ZsPxOQA.html)
- [学龄儿童膳食指南核心推荐](https://cloud.kepuchina.cn/h5/detail?id=7088951993762639872)