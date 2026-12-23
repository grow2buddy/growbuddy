# GrowBuddy 操作事务日志（审计 + 单条恢复）可行性方案

- 适用版本：仓库 `growbuddy` v1.20.0（package.json:3）
- 分析日期：2026-12-19
- 交付性质：**只做可行性分析与方案设计**，不含实现代码，不改动仓库业务文件
- 口径：**日志独立于 SQLite，落盘为文件日志**。数据丢失常是整库损坏（如 `quarantineDatabase` 把坏库改名后重建空库，见 `src/main/db/index.ts:59-70`），因此日志不能存在数据库里。
- 范围：本次只做「操作审计 + 删除类单条恢复」；不做任意时点还原（整库还原继续复用现有备份/恢复能力）。

---

## 0. 结论摘要

| # | 结论 | 关键依据 |
| --- | --- | --- |
| 1 | 仓库**没有**事务日志：既没有通用 undo 栈，也没有 soft delete 列、历史表、本地审计表。现有最接近的三样东西是服务端 `admin_actions`（只管管理后台）、客户端 `medal_adjustments`（只管勋章流水）和 electron-log 里的 `audit` 文本行（只记 3 个不可逆操作）。 | `server/src/db/index.ts:161-172`、`src/shared/db/schema.ts:806-810`、`src/main/index.ts:147,1856-1865`、`src/renderer/src/store.tsx:2044,3864-3880` |
| 2 | 业务数据**只有一个持久化出口**：渲染层改内存 → `saveData` → IPC `data:save` → `MainDataStore.saveRenderer` → `writeData` → `saveAppData`（一次事务全量 upsert + 按 id 差分 DELETE）。主进程另有 16 处 `store.mutate()`（硬件打卡、语音、设置）也汇到同一个 `writeData`。 | `src/renderer/src/lib/store/useRuntimeEffects.ts:138-144`、`src/main/index.ts:1882-1894`、`src/main/homebridge/store.ts:73-93`、`src/shared/db/repository.ts:125-166` |
| 3 | 因为出口唯一，**在主进程 `writeData` 前后做差分，可以 100% 覆盖**所有写路径（含手机 op、硬件、语音），但不带「操作名/操作者」，只有净差分。要可读的操作语义，需要在 store 层补 intent 标签。 | 同上 + `src/renderer/src/store.tsx` 内 120 处 `commit(` |
| 4 | 日志落盘方案：`userData/journal/` 下按天 JSONL，单文件 8MB 切段，跨天 gzip；每条含 `seq` 单调序号 + `prev` 上一条哈希；**先提交 DB 事务、后追加日志**，保证「日志 ⊆ 数据库」；仅高危操作额外写 intent。 | 本报告 §2、§3 |
| 5 | 恢复只做**同一批次级联恢复**：删除打卡会连带目标进度、勋章收回、deduction 行、图片文件；单恢复打卡会把余额和勋章算错。恢复前必须校验 id 不存在且父实体存在（幂等），恢复动作本身也写一条日志。 | `src/renderer/src/lib/checkins.ts:32-67`、`src/renderer/src/lib/badges.ts:1163-1203`、`src/renderer/src/store.tsx:1578-1632` |
| 6 | 日志**不进手机同步分区**（同步分区是白名单，日志不在其中），也**不上云**；本地明文保存（否则无法还原原始值），家长中心内默认脱敏展示 + PIN 门；导出允许但必须写日志。 | `src/shared/sync/types.ts:45-57`、`src/shared/sync/opKinds.ts:9-34`、`src/renderer/src/components/PinGate.tsx:9-17` |
| 7 | 容量：单条约 1KB；典型家庭 30–80 条/天 ≈ 50KB/天；压力口径 1000 条/天 ≈ 1MB/天，90 天约 90–135MB（gzip 后 15–25MB）。建议默认 **90 天 + 256MB 双控**，gzip 后清理。 | §6 |
| 8 | 分期：P1 采集 + 只读查询 + 导出（6–9 人日）；P2 单条恢复 + 操作语义标签（8–12 人日）。因为**不动数据库 schema**，回退只是关开关，无数据迁移风险。 | §7 |
| 9 | 残余风险无法消除：日志与数据库同盘同 SSD，整机/整盘故障一起没。缓解是「每日备份默认带上日志目录」+「可选的第二位置镜像（默认关闭）」。 | §2.8、§8 |

---

## 1. 现状盘点

### 1.1 已有的类似机制（逐项核对）

| 机制 | 位置 | 覆盖什么 | 缺口 |
| --- | --- | --- | --- |
| 服务端管理后台审计 `admin_actions` | 建表 `server/src/db/index.ts:161-172`；写入 `server/src/db/repository.ts:408-431`（`recordAdminAction`）；查询 `server/src/db/repository.ts:466-490`；路由 `server/src/routes/admin-console.ts:135`、`server/src/routes/admin-auth.ts:33,88,137`；文档 `docs/admin-console.md:330-339` | 管理员登录/登出/改配置/吊销设备等：`admin_id, action, target_type, target_id, detail, ip, created_at` | 只服务云端管理后台；**没有前后值**；**没有恢复**；家庭业务操作完全不在其中（中继只存账号/家庭/令牌哈希） |
| 客户端勋章流水 `medal_adjustments` | 建表 `src/shared/db/schema.ts:806-810`；类型 `src/shared/types.ts:666+`；汇总 `src/shared/medalAdjust.ts:75-101`；撤销审计行 `src/renderer/src/lib/badges.ts:1163-1203` | 勋章的增减：`amount, reason, by, kind, refundOf, occurredAt, sourceId, ruleId` | 只覆盖勋章；存在 SQLite 里（整库坏了就没了）；`kind='deduction'` 只是审计行，不参与余额 |
| 每日自动备份 | `src/main/backup/index.ts:246-300`；默认配置 `src/main/backup/plan.ts:15-22`（`enabled:true, time:'22:00', includeMedia:true, keep:7`）；默认落非系统盘 `src/main/backup/volume.ts:66-140` | 整库快照 + 媒体目录（`works`/`child-photos`/`recordings`，`src/main/backup/index.ts:203-209`）+ `manifest.json` | 只能整库还原，粒度是天；**不含 `logs/`，也不会有新的 journal 目录**（需显式加进去） |
| 恢复点 / 启动快照 / 兜底快照 | 恢复点 `src/main/backup/restore.ts:134-186`（`RESTORE_POINT_KEEP=5`）；启动快照 `src/main/db/restore.ts:5-9`（`SNAPSHOT_KEEP=7`）+ `src/main/db/index.ts:285-305`；写库失败兜底 `src/main/db/index.ts:239-262`（`RESCUE_KEEP=5`） | 整库文件级回退 | 同上：整库粒度，不能回答「昨天那条打卡是谁删的」 |
| 文本审计 `(audit)` scope | 定义 `src/main/index.ts:147`；入口 `src/main/index.ts:1856-1865`（`app:log-event`）；调用方 `src/renderer/src/store.tsx:2044`（删孩子）、`3864-3880`（恢复示例/清空全部）、`src/renderer/src/lib/store/helpers.ts:47-59`（打卡一行文本）；文档 `docs/data-and-architecture.md:169-177` | 只有人可读的字符串 | 无结构、无前后值、无查询、无恢复；日志本身 30 天、单日 20MB 上限（`src/main/logFiles.ts:4`、`src/main/logger.ts:116-127`），会被轮转覆盖 |
| 领域补偿（undo） | `src/renderer/src/lib/checkins.ts:32-67`（`undoCheckinInData`）；`src/renderer/src/store.tsx:1420`（`undoCheckin`）、`1578-1632`（`undoLedgerEntry`）、`2708-2741`（`undoRedeem`）、`991`（`undoCoachAdoption`） | 「当场反悔」的业务补偿：回退目标进度、收回勋章、回补库存、级联删宠物 | **不是通用 undo 栈**：只存在于内存操作序列里，重启即无；条件受限（如已使用的屏幕时间券直接拒绝，`store.tsx:2709-2719`） |
| 软删除 | `activities.archived`（`src/renderer/src/store.tsx:2087`）、`rewards.archived`（`2347`）、`memories.status='archived'`（`329`）；类型 `src/shared/types.ts:140,419,1142` | 只对活动/奖励/记忆生效，行保留、可复原 | 打卡、记账、录屏、勋章、计时器、兑换、孩子档案**都是硬删**；schema 里没有 `deletedAt` 之类的通用列（`src/shared/db/schema.ts:704-940`） |
| 历史表 / 按天分区 | — | — | **找不到**（表清单见 `src/shared/db/schema.ts:704-940`，无 audit/history/partition 相关表） |
| 本地事务日志（journal） | — | — | **找不到**（全仓 `journal` 仅出现在 SQLite `journal_mode` 诊断里，`src/main/db/index.ts:167`） |

### 1.2 删除行为分类：哪些硬删、哪些软删

| 对象 | 触发处 | 语义 | 副作用 |
| --- | --- | --- | --- |
| 作品型打卡 | `store.tsx:1362-1378`（`deleteWorkCheckin`）、`1420+`（`undoCheckin`） | **硬删**：数组过滤 → `saveAppData` 差分 DELETE（`repository.ts:139-145`） | 同步删图片文件 `helpers.ts:62-68`；回退目标进度；收回勋章并写 deduction 行（`checkins.ts:36-59`） |
| 记账 | `store.tsx:1578-1632` | **硬删** | 收回勋章；若带 `checkinId` 则级联撤销打卡；零花钱规则不回收 |
| 录屏 | `store.tsx:1389-1403` | **硬删** | 视频与封面文件一起删（`helpers.ts:71-77`） |
| 孩子档案 | `store.tsx:2007-2047` + `src/shared/childPurge.ts:14-62` | **硬删**，级联 30+ 集合 | 图片/录屏文件物理删除（`2034-2036`） |
| 目标/规则/记忆/任务/成长/学习记录 | `store.tsx:1741,1778,1820,1865,1913,2184,2317,338,395` | **硬删**（数组过滤） | 无级联或少量级联 |
| 勋章（award） | `badges.ts:1163-1203` | **硬删 award 行** + 追加 deduction 审计行 | 余额派生变化，无独立余额表 |
| 计时器 | `store.tsx:2643-2653`（`ackTimer`） | **硬删** | 主进程到点调度不再触发 |
| 兑换 | `store.tsx:2708-2741` | **硬删**（已使用则拒绝） | 库存回补（`restoreStock`）、`companion` 类型级联删宠物 |
| 活动 / 奖励 | `store.tsx:2087 / 2347` | **软删**（`archived:true`） | 历史打卡仍引用它 |
| 记忆 | `store.tsx:329` | **软删**（`status:'archived'`） | 无 |
| `token_usage` | `src/main/db/index.ts:364` | **硬删**（90 天保留） | 无 |

结论：**待恢复的主体是硬删**，单条恢复必须依赖日志里的「删除前全量快照」；软删对象反而不需要日志恢复。

### 1.3 核心实体的写入路径分布

| 实体 | 渲染层（主要） | 主进程直写 | 手机/平板 | 能否单层拦截 |
| --- | --- | --- | --- | --- |
| 打卡 checkins | `store.tsx:1159-1231`（`checkin`）、`1233+`（补签）、`1362-1378`（删）、`1448+`（记账联动） | `src/main/homebridge/actions.ts:73-130`（RFID/计时硬件打卡，`store.mutate`） | `opKinds.ts:10-11`（`checkin.create/delete`）→ `store.tsx:3655-3672` 逐条 apply | 能（都在 `writeData` 汇合） |
| 记账 ledger | `store.tsx:1448`（新增）、`1578-1632`（删） | 无 | `ledger.create/delete` | 能 |
| 作品/录屏 recordings | `store.tsx:1380-1387`（新增）、`1389-1403`（删） | 录屏落盘在 `src/main/recorder/`，元数据由渲染层写 | 不在同步分区（`types.ts:45-57` 无 recordings） | 能（元数据），**文件不在库内** |
| 勋章 awards | `badges.ts:875`（`calibrateBadges`）、`1124-1156`（`auditUnsupportedAwards`）、`1163-1203`（收回）；调用点 `store.tsx:1199-1202`、`useRuntimeEffects.ts:57-59`、`store.tsx:3694` | 无 | 派生 | 能 |
| 计时器 timers | `store.tsx:2599-2624`（新建）、`2626-2641`（结束）、`2643-2653`（删除） | 主进程只做调度与到点动作：`src/main/mi/index.ts:211-220`（`startTimerScheduler`/`notifyTimerEvent`） | `timers` 在同步分区（`types.ts:39`） | 能（数据），**到点外部动作不可撤** |
| 兑换 redemptions | `store.tsx:2354`（`redeem`）、`2708`（撤销） | 无 | `redemption.create` | 能 |
| 养成物 pets | `store.tsx:2796+`、`src/renderer/src/lib/epics/progress.ts` | 无 | `pet.*` | 能 |
| 设置 settings | 多处 `commit` | 16 处 `store.mutate`（`src/main/homebridge/*`、`src/main/voiceprint/index.ts:204-226`、`src/main/voicebridge/main.ts:277`） | 不在同步分区 | **注意：settings 不在 `COLLECTIONS` 里**，是 `settings` 表一个 JSON 大字段（`repository.ts:99-108,153`），差分要单独处理 |

### 1.4 是否能在单一层拦截

能，但只能拿到「净差分」：

- 收口点：`MainDataStore.saveRenderer`（`src/main/homebridge/store.ts:86-93`）与 `mutate`（`73-84`）都调 `options.writeData`，最终到 `src/main/db/index.ts:230-237` 的 `writeData`，而 `writeData` 内部串行队列 `writeQueue`（`17,233`）+ 事务写库（`repository.ts:127`）。
- 差分的现成素材：`saveAppData` 本来就在算 `diffIds(existingKeys, nextKeys)`（`repository.ts:131-139`），并逐表执行 DELETE/UPSERT（`mappers.ts:54-84`）。
- 拿不到的东西：操作名、操作者、来源设备、删除原因、`commit` 的语义（120 处 `commit(` 只在渲染层，见 `store.tsx`）；以及 200ms 防抖会把多次操作合并成一次保存（`useRuntimeEffects.ts:138-144`）。

因此方案定为：**主进程差分兜底（保证不漏）+ 渲染层 intent 增补（保证可读）**，详见 §3。

---

## 2. 日志模型（独立文件，不进 SQLite）

### 2.1 存放位置与目录结构

不放 `logs/`（electron-log 走 30 天 / 单日 20MB 上限，会覆盖：`src/main/logFiles.ts:4`、`src/main/logger.ts:116-127`），也不放备份目录（备份目录是可换盘的外部位置，`backup/plan.ts:15-22`）。

建议：

```
<userData>/journal/
  journal-2026-12-19.jsonl          # 当天正在写
  journal-2026-12-19.1.jsonl        # 当天第 2 段（超 8MB 切段）
  journal-2026-12-18.jsonl.gz       # 已封存（跨天后 gzip）
  payloads/
    b_7f3a92.jsonl.gz               # 大批量 sidecar（见 §3.3）
  journal.state.json                # lastSeq / lastHash / 本轮启停 / 上次检查点
```

- `userData` 路径与其他落到 `app.getPath('userData')` 的目录（`growup.db`、`works/`、`recordings/`）同级：`src/main/db/index.ts:97`、`src/main/index.ts:634-639`。
- 目录创建/校验参考现有 `snapshotDatabase` 的写法（`src/main/db/index.ts:295-297`）：启动时 `mkdir -p`，失败只降级不阻断启动。

### 2.2 文件名与轮转规则

| 规则 | 取值 | 理由 |
| --- | --- | --- |
| 按天切分 | `journal-YYYY-MM-DD.jsonl`（本地日期，与 `dailyLogFileName` 一致 `src/main/logFiles.ts:10-13`） | 与业务「按天看操作」对齐；跨零点自动换文件 |
| 单文件上限 | 8MB，超出切 `.1`、`.2`… | 单日灌入大量记录时不产生巨文件，便于打开与校验 |
| 封存压缩 | 跨天后 gzip 成 `.jsonl.gz`，压缩失败保留原文并下轮重试 | JSONL 重复键多，gzip 常见 5–7 倍 |
| 当日文件不被读出方锁定 | 读取时允许读到不完整末行，丢弃即可（§2.6） | 允许边写边查 |

### 2.3 记录格式（JSONL，逐条可解析）

一行一条，UTF-8，`\n` 结尾。字段：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| `v` | int | ✓ | 格式版本，当前 1 |
| `seq` | int | ✓ | 单调递增序号，进程内单写者分配，跨重启从 `journal.state.json` 续 |
| `ts` | string | ✓ | 本地时间带偏移，如 `2026-12-19T21:14:05.231+08:00`（便于与 `checkins.date` 的本地日期口径对齐，`types.ts:272-273`） |
| `batch` | string | ✓ | 一次 `writeData` 事务的批次 id，如 `b_7f3a92` |
| `op` | string | ✓ | 操作名：`checkin.delete`、`ledger.create`、`journal.restore`…；P1 阶段可能是 `data.save`（无标签） |
| `entity` | string | ✓ | 集合名，与 `COLLECTIONS` 的 key 一致（`schema.ts:24-699`，共 38 个） |
| `id` | string | ✓ | 实体主键（`fragmentStates` 用 `childId`，见 `mappers.ts:44-51`） |
| `childId` | string? | | 归属孩子，便于按孩子筛 |
| `actor` | object | ✓ | `{kind:'child'|'parent'|'system'|'hardware'|'voice', deviceId?:string, deviceName?:string}` |
| `source` | string | ✓ | `desktop-main` / `mobile` / `hardware` / `voice` / `backup` |
| `reason` | string? | | 用户可读原因（删除原因、批量来源） |
| `before` | object? | | 变更前全量实体；新增时为 null |
| `after` | object? | | 变更后全量实体；删除时为 null |
| `changed` | string[]? | | 更新类操作变更的字段名（便于列表展示，不用比对整个对象） |
| `rev` | bool | ✓ | 可逆标记：仅「删除类 + 无不可逆副作用」为 true |
| `revWhy` | string? | | 不可逆原因（`media-file-removed`、`external-action-fired`、`child-purged`…） |
| `cascade` | string[]? | | 同批次连带变更的 `entity:id` 列表，恢复时按此展开 |
| `relatedBatch` | string? | | 恢复动作指向被恢复的批次 |
| `prev` | string | ✓ | 上一条记录的哈希（前 16 位 hex），首条为 `"genesis"` 或上一个保留文件的末条哈希 |
| `h` | string | ✓ | 本条核心字段（不含 `h`）规范化 JSON 的 SHA-256 前 16 位 |

示例（删除一条作品打卡，同批次含级联）：

```json
{"v":1,"seq":10231,"ts":"2026-12-19T21:14:05.231+08:00","batch":"b_7f3a92","op":"checkin.delete","entity":"checkins","id":"ck_01J8Z9","childId":"c_01H2","actor":{"kind":"parent","deviceId":"desktop-main"},"source":"desktop-main","reason":"家长删除作品","before":{"id":"ck_01J8Z9","childId":"c_01H2","activityId":"act_read","date":"2026-12-19","at":"2026-12-19T20:58:11.004+08:00","by":"child","note":"读了 10 页","images":[{"path":"works/2026/12/19-2058.jpg"}]},"after":null,"changed":null,"rev":false,"revWhy":"media-file-removed","cascade":["goals:g_01","awards:aw_01","medalAdjustments:ded_checkin_ck_01J8Z9_aw_01","files:works/2026/12/19-2058.jpg"],"prev":"9f2c1a7b3d4e5f60","h":"a1b2c3d4e5f60718"}
```

### 2.4 前后值：全量快照 vs 关键字段 diff

| 维度 | 全量快照（before + after） | 字段 diff（changed + 新旧值对） |
| --- | --- | --- |
| 删除类恢复 | **必须**全量 before，否则无法重建整行 | 不可用（删除没有「diff 后的完整行」） |
| 更新类 | 写 after 全量 + `changed` 字段名，列表展示便宜 | 省空间 30–50%，但恢复要「按 diff 回放」，一旦某字段被后续操作再改就打不回去 |
| 存储代价 | 单条 checkin ≈ 0.3–0.5KB，ledger ≈ 0.2KB，award ≈ 0.15KB；含框架字段平均 **≈1KB/条** | 平均 ≈0.5–0.7KB/条 |
| 查询代价 | 顺序扫 JSONL；一行即完整事实，无需回放链 | 需按 id 回放多条才能得当前值，查询复杂 |
| 实现风险 | 低（append 即可） | 高（字段级回放、并发覆盖） |

**建议：删除类存全量 `before`；更新类存全量 `after` + `changed` 字段名；不存二进制，媒体只存路径。** 理由：本方案的目标是「可分析 + 单条恢复」，不是「省字节」；`images` 存的是 `{path, thumb?}` 路径（`types.ts:212-266`），`note` 有长度上限（`ledger.note` 40 字，`types.ts:297-298`），单条体积可控。

**是否需要按天分区/按月表**：不需要表，但需要「按天文件」。理由与取舍：

- 按天文件在查询「昨天做了什么」时只读 1–2 个文件，成本最低；
- 按月合并表会牺牲可读性且封存后再压缩仍需天粒度索引；
- 需要补一个 `payloads/` 旁路存放大批量 sidecar（§3.3），保证主日志行始终是「一行一事实」。
- 若要加速筛选，可在封存时生成每日 `index.json`（首末 seq、行数、每实体增删改计数、涉及 childId 集合），避免每次全扫。

### 2.5 序号与哈希链

- `seq`：进程内单写者（只有主进程 journal 模块分配），从 `journal.state.json` 的 `lastSeq` 续；启动时额外扫最后一个文件的末行校正，防止 state 文件丢失导致重号。
- `prev`：上一条记录的 `h`；每个文件首条指向**上一个保留文件**的末条 `h`；首个文件用 `"genesis"`。
- `h`：`sha256(JSON.stringify(coreFields))` 取前 16 位。目的不是防篡改（本机拥有者可改），而是**发现缺口与截断**：缺行、乱序、被外部工具改写都能在校验时暴露。
- 校验时机：查询页打开时、导出前、清理前各校验一次；断链只影响展示（显示「日志链在 seq N 处断裂，之后内容仅供参考」），绝不阻断业务。
- 保留期删除最旧文件时，链起点自然断开：在 `journal.state.json` 记录 `truncatedBeforeSeq/ts`，UI 明确显示「日志自 X 起保留」。

### 2.6 写入时序：intent 还是 commit

**主路径采用 commit-only（DB 提交成功后再追加）**：

1. `writeData(data)` 进入既有串行队列（`src/main/db/index.ts:230-237`）；
2. `saveAppData` 事务提交（`repository.ts:127`）；
3. 事务成功后，用 `(prev, next)` 差分生成批次记录并追加、`fdatasync`；
4. 任何日志异常都被吞掉并计数，绝不影响 `writeData` 返回值（见 §8 风险 1）。

好处：**日志永远是数据库的子集**，不会出现「日志说删了、库里其实还在」——这是恢复安全的前提。代价：崩溃时最末尾几百毫秒到几秒的操作不会进日志。

**高危操作额外写 intent**（低频、丢失代价大）：删除孩子档案、清空全部数据、恢复示例数据、备份恢复、批量导入、单条恢复。

- 提交前先追加 `{"op":"intent.<op>","phase":"intent","batch":...,"targets":[...]}`；
- 成功后追加 `{"phase":"commit","counts":{...}}`。
- 崩溃后若只有 intent：重启时用数据库校验——目标 id 还在 → 操作未落地（视为 noop）；目标 id 已不存在 → 操作已落地（commit 行丢失，按已落地补写一条 `phase:"recovered"`）。

**fsync 与缓冲的取舍**：

| 方案 | 丢日志窗口 | 代价 | 结论 |
| --- | --- | --- | --- |
| 每条 fsync | ≈0 | 1–5ms/条，1000 条/天不必 | 不采用 |
| **每批 fsync**（一次 `writeData` 一次） | 0（相对该批） | ≈1–5ms/批，落在 200ms 防抖里可忽略 | **默认** |
| 纯缓冲、定时 flush | 最长 1s | 最省 | 仅作兜底上限：缓冲满 64KB 或 1s 强制 flush |

额外强制 flush 时机：应用退出（`before-quit`）、备份前、恢复前、导出前。参照 electron-log 已用 `sync: true`（`src/main/logger.ts:125`），说明本机对日志落盘的强度已有先例。

**崩溃/断电判定表**：

| 现象 | 判定 | 处理 |
| --- | --- | --- |
| 末行 JSON 不完整 | 断电截断 | 丢弃末行，`seq` 从上一行续；记一条 `warn` |
| 有 intent 无 commit | 结果不确定 | 用 DB 校验目标是否存在（见上） |
| 有 commit 无对应 DB 行 | 不应发生（commit 后写） | 恢复前状态校验会拦住；同时标红该记录 |
| `prev` 与上一行 `h` 不符 | 缺行/被改 | 标记断链点，只读展示 |

### 2.7 保留期与容量（双控）

- **默认：90 天 或 256MB，先到先清**。清理粒度是「整天文件」，不切割单文件（保证链完整）。
- 清理时机：启动 + 每 6 小时一次（复用 `src/main/logger.ts:98-106` 的定时清理模式）；清理前先校验链，避免删掉仍在被引用的 payload。
- 清理顺序：先删 `payloads/` 里已无引用的旧旁路包，再删最旧的封存文件；当日文件永不删。
- 上限可配置（家长中心 → 数据与关于），并显示「当前占用 / 上限 / 最早可查时间」。
- 与现有日志的策略对照：electron-log 是 30 天 + 单日 20MB（`src/main/logFiles.ts:4`、`logger.ts:116-127`）；journal 是结构化业务事实，保留期给到 90 天更合理，体积用 gzip + 256MB 兜住。

### 2.8 损坏与缺失时的降级行为

| 情况 | 行为 |
| --- | --- |
| 目录不可写（磁盘满/权限） | 连续失败 3 次或 60s 内 5 次 → 关闭 journal 写入、释放句柄，UI 显示「操作日志已暂停（磁盘不足）」，业务不受影响 |
| 文件损坏/断链 | 只读展示到断点，恢复入口仅对断点前记录开放 |
| 目录整体丢失 | 视为「无日志」，提示「仅能整库还原」，引导去备份页（`backup/index.ts:393-420`） |
| 日志版本 `v` 高于当前应用 | 只读，不解析未知字段，提示升级 |

### 2.9 同盘损坏的残余风险与第二位置

残余风险：`journal/` 与 `growup.db` 同在 `userData`、同一块盘。整盘/整机故障时两者一起没；`quarantineDatabase`（`src/main/db/index.ts:59-70`）只能救「库文件坏」，救不了「目录被清空/盘坏」。

评估与建议：

| 手段 | 默认 | 理由 |
| --- | --- | --- |
| 每日备份包内附带最近 30 天 journal | **开启** | 备份已经写到非系统盘（`backup/volume.ts:66-140`、`defaultBackupRoot`），加一个目录几乎零成本；备份体积增量见 §6.4 |
| 实时镜像到备份盘（append-only + 每日封存同步） | **关闭** | 备份盘可能是移动硬盘/U 盘，实时同步会引入写延迟、拔盘报错、双写一致性等新问题；对「还原昨天误删」也无必要（次日备份即可） |
| 手动导出（家长主动，选路径） | 可用 | 见 §5.3 |

---

## 3. 采集点

### 3.1 三种做法对比

| 维度 | repository 层统一拦截（当前 = `saveAppData` / `writeData`） | store 层拦截（`commit` 120 处） | 逐操作显式调用 |
| --- | --- | --- | --- |
| 覆盖度 | **100%**：所有集合 + 所有来源（渲染层、主进程 `mutate` 16 处、硬件、语音、手机 op）都汇到 `writeData`（`src/main/db/index.ts:230-237`） | 漏主进程直写：硬件打卡 `homebridge/actions.ts:97`、语音/设置 `voicebridge/main.ts:277`、`voiceprint/index.ts:204-226` | 最差：38 个集合、24 种手机 op（`opKinds.ts:9-34`）靠人工覆盖，必然漏 |
| 能否拿到 before/after | 能（本就要做 `diffIds`，`repository.ts:131-145`） | 能（`current` 与 `next` 都在手） | 要每个调用点自己拼，容易拼错 |
| 操作语义（操作名/操作者/原因） | **拿不到**（只有净差分；200ms 防抖还会合并多次操作，`useRuntimeEffects.ts:138-144`） | 能（`commit` 处最清楚是「家长删作品」还是「补签」） | 能 |
| 崩溃一致性 | 好（DB 提交后才写日志） | 差（可能记了日志但 200ms 内崩溃未落库） | 差 |
| 需要改现有签名 | 不改（只在 `writeData` 内挂钩；比对基准取 `latestData`） | 需要：`commit(next, intent?)` + `saveData(data, intent?)` + IPC 载荷 `{data,intent}` | 需要动 100+ 调用点 |
| 维护成本 | 低（新增集合自动覆盖，因为 `COLLECTIONS` 驱动） | 中（只需给高频操作加标签） | 高 |

**结论**：以 **repository/主进程层差分**为唯一「不漏」的底座，`store` 层只做「贴标签」的增强，**不做逐操作显式调用**。

需要的最小签名改动（P2 才做）：

- `src/renderer/src/lib/storage.ts:98` `saveData(data, intent?)` → `bridge.saveData({ data, intent })`；
- `src/preload/index.ts:65` 与 `src/main/index.ts:1882` 载荷从 `AppData` 改为 `{data, intent?}`（主进程兼容旧结构：非对象或无 `data` 字段时按纯数据对待）；
- `src/renderer/src/store.tsx:230` `commit(next, intent?)`，仅给高频/高危操作传 `{op, reason}`。

### 3.2 采集内容（主进程差分怎么做）

1. `writeData(next)` 内先取基准 `prev`（`latestData`；`null` 时跳过首次导入的巨量差分，改用一条 `bulk` 记录，见 §3.3）；
2. 逐集合按主键比对：`added`（无 before）、`removed`（记全量 before，`rev` 由副作用决定）、`changed`（记 before/after + `changed` 字段名）；
3. `settings` 单独处理：它是 `settings` 表一个 JSON 字段（`repository.ts:99-108,153`），要做**键级 diff**，并按敏感键黑名单剔除值（`token/password/pin/secret/apiKey/authorization`，黑名单口径可直接复用 `src/shared/clientLogs.ts:66-67` 的 `SENSITIVE_KEYS`）。`settings.parentPin`（`types.ts:1585`）与设备 `tokenHash`（`homebridge/store.ts:33-38`）绝不能进日志；API Key 本身不在 `settings.ai` 里（`types.ts:1602`），但仍需防御性过滤。
4. 一次 `writeData` 的所有记录共享同一 `batch`，`seq` 连续分配。

### 3.3 批量操作（导入 / 恢复 / 重置）如何合并

- 天然合并：一次 `commit` + 一次 `saveData` = 一个 `batch`，因为渲染层是整体快照保存（`repository.ts:125-151`）。
- 导入 `data.json`（`src/main/db/index.ts:72-94`）、恢复备份（`backup/restore.ts:159+`，实际是换库文件并重启，日志只需一条 `op:"backup.restore"` 高阶记录）、重置示例 / 清空（`store.tsx:3857-3881`）都会产生上万行差分。
- 阈值策略：单批变更实体数 **> 200** 时，主日志只写 1 条 `op:"bulk"`（含 `counts`、`entities`、`reason`），完整 before 快照写 `payloads/b_xxxx.jsonl.gz`（一行一实体）。理由：避免「清空全部数据」一次性灌 2 万行把日志顶爆，同时仍保留可分析性。
- 这类批次一律 `rev:false`，UI 标注「不可单条恢复，只能整库还原」。

### 3.4 跨进程顺序与不丢

| 环节 | 现状 | 结论 |
| --- | --- | --- |
| 渲染层写入 | `data` 变化 → 200ms 防抖 → `saveData`（`useRuntimeEffects.ts:138-144`） | 顺序由 React 提交顺序决定；窗口内多次操作合并为一个 batch（可接受，差分仍准确） |
| IPC | `ipcRenderer.invoke('data:save')`（`preload/index.ts:65`、`main/index.ts:1882`） | 请求响应式，天然不并发错序 |
| 主进程写入 | `MainDataStore` 单一队列（`homebridge/store.ts:56-67`）+ `writeData` 的 `writeQueue`（`db/index.ts:17,233`） | **全局串行**，`seq` 分配无竞争 |
| 手机 op | 云端/LAN → `OpsBridge` 转发渲染层（`src/main/sync/ops.ts:38-52`）→ `store.tsx:3643-3699` 逐条 apply 后一次 `saveData` | 一个 op 批次 = 一个 batch；`duplicate` 时 `changed=false`，不写日志（天然去重） |
| 硬件/语音 | 主进程 `store.mutate` 直接写（`homebridge/actions.ts:97`） | 在同一队列内，顺序确定 |

**设备标识缺口（需要补）**：`MobileOp` 只有 `id/kind/payload`（`types.ts:1709-1714`），`OpsBridge` 只转发 `{requestId, ops}`（`sync/ops.ts:38-42`）。要记录「来源设备」，需把已鉴权的 `deviceId/deviceName` 挂到 ops 请求信封上（服务端/LAN 鉴权上下文里本来就有设备身份，`server/src/routes/sync.ts` 与 `lanlink/auth.ts`）。拿不到时按 `deviceId:"unknown"` 落盘，不臆造。

**不丢的边界**：主路径只保证「已提交的数据库变更一定有日志」，最末尾一个批次可能丢；高危操作靠 intent 补齐。要「零丢失」需要把日志先写成 WAL 再提交 DB，复杂度与收益不匹配，不推荐。

---

## 4. 恢复语义（只做删除类单条恢复）

### 4.1 恢复流程（8 步）

1. 家长中心 → 数据与关于 → 操作日志（PIN 门 `PinGate.tsx:9-17`，`settings.parentPin`）；
2. 选中一条 `rev:true` 的删除记录 → 预览将被重建的实体与级联项；
3. **校验目标状态**：`entity:id` 当前不存在（防二次写入）；父实体存在（`childId`/`activityId`/`rewardId` 对应的行还在）；`schemaVersion` 与记录一致；
4. 校验文件型附属：`images[].path`、`recordings.path` 是否还在磁盘（多半已被删）；
5. 在渲染层把 before 实体插回对应集合（与业务写入走同一条 `commit` → `saveData` 路径，复用 `mappers`/`saveAppData`，不新增写库通道）；
6. 按 `cascade` 展开同批次级联恢复（目标进度、被收回的勋章、要清掉的 deduction 行等）；
7. 触发一次校准/一致性检查（`calibrateBadges`，`badges.ts:875`），把「补发/仍待核对」的差异显式告诉家长；
8. 正常保存 → 主进程差分自动生成一条 `op:"journal.restore"` 日志（`rev:false`，`relatedBatch` 指向源批次），同时写一条 `audit` 文本日志（`main/index.ts:1856-1865`）。

DB 已损坏/重建为空库时**不允许单条恢复**：没有父实体、没有集合，插回去只会得到悬空记录。此时只指引「整库还原」（`backup/index.ts:393-420`）。这条边界正好符合「只做审计 + 删除类单条恢复，不做任意时点还原」。

### 4.2 各实体连带副作用与回滚清单

| 恢复对象 | 删除时连带发生了什么 | 恢复必须补做什么 | 证据 |
| --- | --- | --- | --- |
| 打卡 checkins | 目标进度回退 + 删除 `goals.history` 行；收回勋章并写 `deduction` 调整；删作品图片；养成物 EXP 已加过（不回退） | 打卡行 + goal 的 `progress/history`（直接还原 before 的 goal 对象最稳）+ 被收回的 award 行 + **清掉该批次的 deduction 行** | `checkins.ts:32-67`、`badges.ts:1163-1203`、`store.tsx:1368-1375` |
| 记账 ledger | 收回勋章；若 `checkinId` 存在还级联撤销打卡；零花钱周期结算位不回退 | 账目行 + award 行 + 关联打卡（同批恢复） | `store.tsx:1585-1605` |
| 录屏 recordings | 视频与封面文件物理删除（不可恢复） | 只能恢复元数据，`rev:false`，`revWhy:"media-file-removed"` | `store.tsx:1389-1403`、`helpers.ts:71-77` |
| 勋章 awards | 余额是**派生值**（awards − redemptions + 调整），无独立余额表 | 还原 award 行后余额自动恢复；但要同时处理 deduction 行（见 §8 风险 2 的口径不一致） | `badges.ts:1233-1248`、`shared/habits.ts:257-273` |
| 计时器 timers | 删除后主进程不再调度 | **不能按 `running` 还原**：`endsAt` 已过会立刻触发结束与外部动作（关电视）。应还原为 `stopped` 并标「历史计时」 | `store.tsx:2643-2653`、`src/main/mi/index.ts:211-220` |
| 兑换 redemptions | 库存回补、`companion` 级联删宠物 | 还原兑换行 + 扣回库存 + 校验宠物是否已重新领养（`redemptionId` 冲突） | `store.tsx:2722-2740` |
| 养成物 pets | 随兑换撤销被删 | 与兑换同批恢复 | `store.tsx:2728-2730` |
| 孩子档案 children | 30+ 集合级联清理 + 媒体文件删除 | **不做单条恢复**（`rev:false`，指向整库还原） | `childPurge.ts:14-62`、`store.tsx:2007-2047` |

### 4.3 不可逆操作与界面标注

| 不可逆操作 | 为什么不可逆 | 标注 |
| --- | --- | --- |
| 媒体文件删除（作品图、录屏、成长照片） | 日志只存路径，文件已 `unlink` | `rev:false / media-file-removed`，恢复按钮置灰 |
| 删除孩子档案 | 跨 30+ 集合 + 文件 | `rev:false / child-purged`，提示「只能整库还原到删除前」 |
| 清空全部数据 / 恢复示例数据 | 巨量差分，走 `bulk` | `rev:false / bulk-reset` |
| 计时器到点外部动作（关电视） | 动作已发出，无法撤回 | 恢复后标「历史」，不重放 |
| 已使用的屏幕时间券 / 已开局游戏 | 业务规则本身拒绝撤销 | 恢复直接拒绝并给原因（对齐 `store.tsx:2709-2719` 的现有口径） |
| 手机端已应用并回执成功的删除 | 本机单条恢复不会反向通知手机 | 恢复后提示「请在手机上刷新，避免两端不一致」 |

UI 约定：列表默认只显示「可恢复」筛选；不可逆项用灰底 + 原因文案，不提供「恢复」按钮，只提供「查看详情 / 去整库还原」。

### 4.4 恢复本身是否写日志

**要写，且不可再被恢复**：

```json
{"v":1,"seq":10388,"op":"journal.restore","entity":"checkins","id":"ck_01J8Z9","rev":false,"revWhy":"restore-action","restoreOf":10231,"relatedBatch":"b_7f3a92","before":null,"after":{...还原后的实体...},"actor":{"kind":"parent"},"prev":"...","h":"..."}
```

同时写一条 `audit` 文本日志，便于现有排障流程看到（`docs/data-and-architecture.md:176` 的审计事件约定）。

---

## 5. 同步与隐私

### 5.1 日志不进手机同步分区

- 同步是**白名单**：分区只有 `meta/checkins/ledger/awards/redemptions/medalAdjustments/timers/study/habits/pets/voice`（`src/shared/sync/types.ts:45-57`），手机可写 op 也是白名单 24 种（`opKinds.ts:9-34`）。日志不在任何一份白名单里，**天然不会同步**，无需额外排除逻辑。
- 为什么不加：
  1. 日志含全量前后值（姓名、金额、作品标题、备注），进同步等于把「家庭完整行为史」复制到手机与网页端，隐私面从「家长本机」扩大到「所有已配对设备」；
  2. 手机端没有「家长中心」承载审计 UI，同步只增加体积与合并冲突；
  3. 日志是 append-only 且只在主进程写，跨端合并会破坏 `seq`/哈希链的单链性质。
- 也**不上云**：中继服务只保存账号、家庭与令牌哈希，业务数据不落地（`docs/server.md` 与团队边界），日志属于业务内容。

### 5.2 是否脱敏 / 仅家长可见

- **落盘不脱敏**：否则恢复出来的是被马赛克的姓名/标题，等于日志失效。落盘明文 + 目录权限沿用 `userData`（与 `growup.db` 同级）。
- **展示分级**（家长中心内）：
  - 默认视图：孩子名显示为「老大/老二」映射、金额显示为「±n 枚」、作品标题/备注折叠为「…」；
  - 点开详情需再验一次 PIN（`PinGate.tsx:9-17`，`settings.parentPin` 默认 `'1234'`，建议在日志页首次进入时提示改 PIN）；
  - 孩子端界面完全不出现日志入口。
- **敏感键永不入库**：`parentPin`、设备 `tokenHash`、`settings.tvClient.token`、`mi` 凭据类字段，差分时按黑名单剔除（§3.2）。口径直接复用 `src/shared/clientLogs.ts:66-67`。

### 5.3 导出

- 允许导出（家长主动）：JSONL 原样（用于排障/留档）与脱敏 CSV（用于人工核对）两种。
- 导出走现有「家长选择路径」的模式，参照诊断包导出 `src/main/diagnostics/index.ts:106`；导出前做链校验，断链则在文件名与内容头部标注。
- **导出写日志**：`op:"journal.export"`，记录范围（seq 区间/日期）、条数、是否脱敏、目标文件名（不记录文件内容）；`rev:false`。
- 导出文件不自动放进备份目录，避免「脱敏导出」与「明文日志」混在一起被二次扩散。参考脱敏工具既有能力：`src/main/diagnostics/redact.ts:98,111,146`。

---

## 6. 性能与容量

### 6.1 每次写操作的增量代价

| 环节 | 增量 | 说明 |
| --- | --- | --- |
| 差分 | 复用 `saveAppData` 已有的 `SELECT pk` + `diffIds`（`repository.ts:131-139`），额外只为「被删/被改」的行补一次按 id 取整行 | 每批通常 0–5 行；纯新增批次几乎零额外查询 |
| 序列化 | ≈1KB/条，`JSON.stringify` | 微秒级 |
| 追加写 | `appendFile` + `fdatasync`，**每批一次** | SSD 上 fsync ≈1–5ms；落在 200ms 防抖窗口内，用户不可感 |
| gzip | 仅跨天封存时一次 | 与业务无关，放启动/空闲时段 |

结论：单次保存 P95 增量目标 **≤15ms**（含 fsync），可用现有 `perfMark`（`useRuntimeEffects.ts:39-42`）对比埋点验证。

### 6.2 容量估算

| 场景 | 条/天 | 原始/天 | 90 天 | 365 天 | gzip 后 365 天 |
| --- | --- | --- | --- | --- | --- |
| 典型家庭（1–2 孩，打卡+记账+兑换+计时） | 30–80 | 30–80KB | 3–7MB | 11–29MB | 2–5MB |
| 活跃家庭（含硬件打卡、习惯、学习） | 200–400 | 0.2–0.4MB | 18–36MB | 73–146MB | 12–25MB |
| 压力口径（用户给的 1000 条/天） | 1000 | ≈1MB | 90–135MB | 365–550MB | 55–90MB |

按 90 天 + 256MB 双控，上述三种场景都不会触发体积清理；1000 条/天也只有约 100MB，仍在限内。超过上限时按「最旧整天文件」删除。

### 6.3 批量导入 / 清空的处理

- 单批 > 200 实体走 `bulk` + `payloads/*.jsonl.gz`（§3.3），主日志只增 1 行。
- 10 万行级导入的 sidecar 用流式写 + gzip，内存占用按行处理，不整包进内存。
- 此类操作 `rev:false`，不提供逐条恢复，避免「从 bulk 里捞一条」的语义歧义。

### 6.4 对备份体积与恢复时间的影响

- 备份目前是「`growup.db` 快照 + 3 个媒体目录 + manifest」（`backup/index.ts:203-209,265-296`），`keep:7`（`plan.ts:15-22`）。
- 建议备份包内附「最近 30 天 journal（gzip）」：典型家庭 +15–25MB/份 × 7 份 ≈ **105–175MB** 额外占用；压力口径约 +300MB。若在意体积，可只附「最近 7 天 + 每月 1 份全量」。
- 恢复时间：单条恢复 = 读一条记录 + 一次正常保存，**<1s**；整库恢复时长不受日志影响。日志重建不参与 DB 恢复，因此不会拉长现有恢复流程（`backup/restore.ts:159-230`）。

---

## 7. 分期与验收

### P1：审计可用（只读，不恢复）

| 项 | 内容 |
| --- | --- |
| 范围 | 主进程差分采集、JSONL + 哈希链、按天/8MB 轮转、gzip 封存、90 天/256MB 双控清理、`bulk` 与 `payloads`、只读查询页（按日期/实体/操作者/孩子筛选，看 before/after）、导出、`journal.state.json` 与断链提示 |
| 涉及文件 | 新增 `src/main/journal/{index.ts,format.ts,diff.ts,rotate.ts,retention.ts}`；改 `src/main/db/index.ts`（`writeData` 挂钩、退出前 flush）、`src/main/index.ts`（初始化、IPC、`before-quit`）、`src/preload/index.ts`（journal API）、`src/renderer/src/components/parent/ParentSettingsTab.tsx`（入口）、新增 `src/renderer/src/components/parent/ParentJournalTab.tsx`；文档 `docs/data-and-architecture.md`、`docs/features.md` |
| **不改** | `src/shared/db/schema.ts`、`mappers.ts`、`repository.ts`、`src/shared/types.ts`（AppData 结构不变）、任何 SQLite 迁移（`schema.ts:1050-1100` 的版本升级链不动） |
| 粗估 | **6–9 人日**（采集与轮转 3、查询页 2、导出与清理 1.5、测试与文档 1.5） |

### P2：单条恢复 + 操作语义

| 项 | 内容 |
| --- | --- |
| 范围 | `commit/saveData/IPC` 增加可选 intent（只给高频与高危操作贴标签，约 15 个）、`op` 语义化、单条恢复（校验 → 级联 → 校准 → 再记日志）、不可逆标注与置灰、恢复历史、`settings` 键级 diff + 敏感键黑名单、手机 op 设备标识补齐 |
| 涉及文件 | `src/renderer/src/store.tsx`（`commit` 签名 + 15 处调用点）、`src/renderer/src/lib/storage.ts:98`、`src/preload/index.ts:65`、`src/main/index.ts:1882`、`src/main/homebridge/store.ts:86-93`、`src/main/sync/ops.ts:38-52`、新增 `src/main/journal/restore.ts`、`ParentJournalTab.tsx`（恢复交互） |
| 粗估 | **8–12 人日**（恢复与级联 4、校验与幂等 2、intent 铺设 2、UI 与文案 1.5、测试 2） |

### 可量化验收（发布门槛）

| # | 验收项 | 判定标准 |
| --- | --- | --- |
| 1 | **写日志不漏** | 构造 200 次混合操作（UI 增/改/删、手机 op、硬件打卡、语音设置、批量导入、清空），逐集合比对「数据库前后差分」与「journal 记录」：一致率 100%；重复 3 轮；`seq` 连续无洞 |
| 2 | **恢复后余额与勋章一致** | 删除一条带勋章的打卡 → 记录余额/勋章 → 恢复 → 余额与勋章恢复原值（差值 0）；再次点恢复被拒绝（幂等命中）；`deduction` 行已清理；桌面 `balanceOf` 与手机 `medalBalanceOf` 结果一致 |
| 3 | **日志体积上限生效** | 注入 20 万条约 200MB → 触发清理后目录 ≤256MB，最早可查日期前移，当日文件完整；清理日志本身不产生新业务影响 |
| 4 | **清理后旧日志不可查但不影响业务** | 查询早于保留期返回「已过保留期」，业务读写、备份、同步全部正常 |
| 5 | **崩溃容忍** | 在保存窗口内 `kill -9` 10 次：重启后末行截断被丢弃、`seq` 续接、无重复 seq；有 intent 无 commit 的高危操作能给出「已落地/未落地」判定 |
| 6 | **损坏降级** | 人为截断/篡改一行：查询页标出断链位置，恢复仅对断点前开放，业务零影响 |
| 7 | **性能** | 1000 条/天回放下，单次保存 P95 增量 ≤15ms；启动增量 ≤50ms |
| 8 | **隐私** | 日志文件中不出现 `parentPin`、`tokenHash`、任何 `token/secret/apiKey` 明文（自动化扫描 0 命中）；未验 PIN 时列表视图不含完整姓名与金额 |

### 不通过时的回退动作

- 关闭开关 `journal.enabled=false`：只停写、释放句柄、保留既有文件，UI 显示「操作日志已暂停」；业务链路不受影响（日志异常不冒泡到 `data:save`）。
- 因**不改 schema、不改 AppData 结构**，回退到旧版本时旧版本完全不认识 `journal/` 目录，无需数据迁移、无需降级脚本；必要时删除目录即可回收空间。
- 单条恢复单独开关（`journal.restore.enabled`），出问题只关恢复，不影响审计。

---

## 8. 风险

### Top 3

**1）日志写入失败是否阻断业务 —— 默认绝不阻断。**
- 风险：日志异常若冒泡到 `data:save`，会命中 `src/main/index.ts:1885-1893` 的兜底分支，触发 rescue 快照并把 `false` 返回给渲染层，用户看到「保存失败」提示（`useRuntimeEffects.ts:152-163`），等于让审计把业务拖垮。
- 缓解：journal 模块内部 `try/catch` 全包，异常只计数 + `warn`；连续失败 3 次或 60s 内 5 次 → 自动暂停并提示；`writeData` 返回值只取决于数据库事务。
- 反向风险：为了不阻断而静默失败 → 用状态条 + 失败计数暴露，不允许「以为在记其实没记」。

**2）恢复造成二次计数。**
- 风险点一：重复点恢复 → 两次插入。缓解：恢复前查 `entity:id` 是否存在（幂等），并在恢复后立即记录 `journal.restore`（`rev:false`），UI 上同一条源记录只能恢复一次。
- 风险点二：只恢复主实体、不恢复级联 → 目标进度少一条 history、勋章被收回后不再补发；或反过来只补勋章不清 deduction 行。
- 风险点三：**两套余额口径不一致**——桌面 `balanceOf` 排除 `kind==='calibration'|'deduction'`（`src/renderer/src/lib/badges.ts:1240-1245`），手机/共享 `medalBalanceOf` 把全部调整都算进去（`src/shared/habits.ts:266-268`）。恢复若留下 deduction 行，手机端余额会比电脑端少。
- 缓解：恢复必须「按 batch 级联」，结束时跑 `calibrateBadges` 并展示差异；deduction 行随源批次一起清理；验收项 2 明确要求两端一致。

**3）跨端/跨路径重复写日志。**
- 风险点：手机网络重试导致同一 op 多次进入（`duplicate`）、渲染层 200ms 防抖合并、主进程 `mutate` 与渲染层旧快照互相覆盖（`mergeRendererData` 只保留主进程拥有的 4 个字段，`homebridge/store.ts:43-52`）。
- 缓解：**差分天然幂等**——内容没变就不产生记录；同一 batch 内按 `entity+id` 去重；手机 op 的 `duplicate=true` 时 `changed=false`，直接不记（`store.tsx:3661,3672`）。再叠加 `batch` + `h` 可在导入/合并时去重。

### 其他

| 风险 | 缓解 |
| --- | --- |
| 日志与数据库同盘，整盘故障一起没 | 备份包默认附 journal（§2.9）；可选镜像默认关闭；导出留给家长主动 |
| 敏感信息进日志（PIN、令牌） | 键级黑名单（复用 `clientLogs.ts:66-67` 口径）+ 验收项 8 自动扫描 |
| 日志体积失控（大字段、批量） | `note` 等字段本身有上限；`images` 只存路径；>200 实体走 bulk + sidecar；90 天/256MB 双控 |
| 时区/跨天口径混乱 | `ts` 带偏移；筛选用 `checkins.date` 同一本地日期口径（`types.ts:272-273`） |
| 日志被外部工具改写 | 哈希链只能发现不能阻止；UI 对断链明确标注，恢复只对断链前开放 |
| 恢复后手机端仍是旧数据 | 恢复后提示下拉刷新；不做反向 op（超出本次范围） |
| 首次导入 `data.json` 产生巨量差分 | 首次 `prev===null` 时只写一条 `bulk`/`baseline` 记录（`db/index.ts:72-94`） |

---

## 附录 A：核心证据索引

| 主题 | 位置 |
| --- | --- |
| 全量保存 = 唯一写库通道 | `src/shared/db/repository.ts:125-166`；差分 DELETE `139-145`；UPSERT `147-150`；`settings` 单字段 `153` |
| 主进程写库串行 | `src/main/db/index.ts:17,230-237`；`src/main/homebridge/store.ts:56-93` |
| IPC 保存入口 | `src/renderer/src/lib/storage.ts:98-117`；`src/preload/index.ts:65`；`src/main/index.ts:1882-1894` |
| 渲染层 200ms 防抖保存 | `src/renderer/src/lib/store/useRuntimeEffects.ts:138-144` |
| 渲染层写入口 `commit` | `src/renderer/src/store.tsx:229-255`（120 处调用） |
| 主进程直写业务 | `src/main/homebridge/actions.ts:73-130`；`src/main/voicebridge/main.ts:277`；`src/main/voiceprint/index.ts:204-226` |
| 软删除 | `src/renderer/src/store.tsx:329,2087,2347` |
| 硬删除与级联 | `src/renderer/src/store.tsx:1362-1378,1389-1403,1578-1632,2007-2047,2184,2317,2643-2653,2708-2741`；`src/shared/childPurge.ts:14-62` |
| 撤销打卡的级联 | `src/renderer/src/lib/checkins.ts:32-67` |
| 勋章收回与 deduction 行 | `src/renderer/src/lib/badges.ts:1163-1203` |
| 两套余额口径 | `src/renderer/src/lib/badges.ts:1233-1248`；`src/shared/habits.ts:257-273` |
| 证书/日志基础设施可复用 | `src/main/logFiles.ts:4-50`；`src/main/logger.ts:98-145`；`src/main/diagnostics/redact.ts:98-146`；`src/shared/clientLogs.ts:66-94` |
| 备份与恢复 | `src/main/backup/index.ts:203-209,246-300,393-420`；`src/main/backup/plan.ts:15-22`；`src/main/backup/volume.ts:66-140`；`src/main/backup/restore.ts:134-230`；`src/main/db/restore.ts:5-9` |
| 同步白名单（日志不在内） | `src/shared/sync/types.ts:45-57`；`src/shared/sync/opKinds.ts:9-34` |
| 家长 PIN | `src/renderer/src/components/PinGate.tsx:9-17`；`src/shared/types.ts:1585` |
| 计时器调度与到点动作 | `src/main/mi/index.ts:211-220`；`src/renderer/src/store.tsx:2643-2653` |

## 附录 B：明确「找不到」的项

- 本地业务的通用 undo 栈：找不到（只有 `undoCheckin/undoLedgerEntry/undoRedeem/undoCoachAdoption` 这类即时补偿函数）。
- 通用软删除列或 tombstone 表：找不到（`schema.ts` 38 个集合无 `deletedAt/deleted_at` 类列）。
- 审计/历史表（本地）：找不到（无 `audit_*`、`*_history`、分区表）。
- 仓库内任何事务日志/journal 落盘实现：找不到（`journal` 仅出现在 SQLite `journal_mode` 诊断，`src/main/db/index.ts:167`）。
- 客户端审计的本地查询界面：找不到（`(audit)` 只写文本日志，仓库里只有服务端管理后台有审计查询页）。
- 手机 op 的来源设备标识：`MobileOp` 与 `OpsBridge` 里找不到设备字段（`types.ts:1709-1714`、`src/main/sync/ops.ts:38-42`），需要新增。
