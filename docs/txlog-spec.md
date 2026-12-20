# GrowBuddy v1.22 事务日志（P1）规格

> 状态：定稿（与 v1.22 P1 产品口径一致，冲突以产品最新定稿为准）
> 范围：采集 + 查询 + 导出 + 清空；**不含 P2 单条恢复**
> 存储：仅本机 `userData/txlog/`，不写 SQLite、不进同步分区、不上云

## 1. 目录与文件

```
userData/txlog/
  segments/tx-YYYY-MM-DD-0001.jsonl      当天明文段（可追加）
  segments/tx-YYYY-MM-DD-0001.jsonl.gz   跨天后压缩的旧段
  manifest.jsonl                         只追加审计链：trim/clear/pin_failed/export/export_failed/gaps_head
  gaps.jsonl                             业务日志追加失败缺口，独立哈希链
  state.json                             当前 chainId / 全局 seq / 各链 head / 当前段
  config.json                            保留天数（90 / 180）
```

- `manifest.jsonl` **只追加不删**；10MB 只是告警阈值，不删除、不滚动。
- `trim`、`clear`、`pin_failed`、`export`、`export_failed` 永不因容量删除。
- 业务备份默认只含 `growup.db` 与媒体目录，**不含 txlog**；txlog 单独导出。
- 诊断包不含 txlog（避免把家庭操作轨迹带出本机），txlog 走独立导出。

## 2. 条目与哈希

### 2.1 条目字段

| 字段 | 说明 |
| --- | --- |
| `seq` | 全局单调递增，跨段、跨清空都不重置 |
| `ts` | 写入时刻，UTC epoch **毫秒整数**；页面固定按 Asia/Shanghai 显示 |
| `chainId` | 当前链；应用内清空后换新，外部删除 userData 后重新 genesis |
| `op` | create/update/delete/batch/restore/import/migrate/sync/intent/result |
| `entity` | 集合名；批量/恢复/导入为 `*`；设置项为 `settings` |
| `entityId` | 本地原始业务 ID（UUID 原样）；无单条主键为 null |
| `before` | 删除时全量 before；更新时为旧值（白名单化，至少含 changed 字段）；新增为 null |
| `after` | 新增/更新时白名单化 after；删除为 null |
| `changed` | 变更字段名数组；敏感字段写作 `field:[redacted]` |
| `prevHash` | 同 chain 上一条 hash；首条为 null，或等于 manifest trim checkpoints |
| `hash` | 本条 SHA-256 小写 hex |

### 2.2 规范化 JSON

- 键按字典序、UTF-8、无空白、显式 null、整数不加小数点；
- 字符串不做 Unicode 归一化（`é` 与 `e` + 组合重音不合并）；
- 嵌套 before/after/changed 使用字典序规范化；
- 顶层哈希输入为除 `hash` 外 10 字段，键按**字典序**：
  `after, before, chainId, changed, entity, entityId, op, prevHash, seq, ts`；
- 缺失字段显式 `null`；SHA-256 输出小写 hex。

**已知向量**（测试 `src/main/txlog/hash.test.ts`）：

```
输入：{"seq":1,"ts":1700000000000,"chainId":"chain-a","op":"create","entity":"children","entityId":"c1","before":null,"after":{"id":"c1","name":"小明"},"changed":null,"prevHash":null}
规范化：{"after":{"id":"c1","name":"小明"},"before":null,"chainId":"chain-a","changed":null,"entity":"children","entityId":"c1","op":"create","prevHash":null,"seq":1,"ts":1700000000000}
SHA-256：99f557d154481a610fe08940e1cb6a364e96df7d978e9e4cc5b32f4030ccf521
```

**验收向量**（TC-02-05，测试 `src/main/txlog/hash.test.ts`）：

```
输入：{"seq":1,"ts":1766188800000,"chainId":"chain-20251220-0001","op":"create","entity":"children","entityId":"c1","before":null,"after":{"id":"c1","name":"小明","createdAt":"2025-12-20T00:00:00.000Z"},"changed":["createdAt","id","name"],"prevHash":null}
规范化：{"after":{"createdAt":"2025-12-20T00:00:00.000Z","id":"c1","name":"小明"},"before":null,"chainId":"chain-20251220-0001","changed":["createdAt","id","name"],"entity":"children","entityId":"c1","op":"create","prevHash":null,"seq":1,"ts":1766188800000}
SHA-256：7341a2d3cbca703f7cfd7d0c3062f948f440f19037654f82a80ea54b4281c283
```

### 2.3 changed 结构

- `changed: string[]`，只列顶层字段名，按字典序；
- 普通字段：`"minutes"`；
- 永久敏感字段：`"photo:[redacted]"`、`"parentPin:[redacted]"`；
- 自由文本（非白名单）：**不出现**在 changed，也不出现在 before/after；
- 更新条目 `before` 为旧值（白名单化，至少含 changed 字段），`after` 为新值全量；删除条目 `before` 为全量白名单化记录、`after=null`。

## 3. batch 头与分片

- 每批业务变更必须先写一个 `batch` 头：
  - `op='batch'`、`entity='*'`、`entityId=batchId`；
  - `after={batchId, action, source, count, intentId?}`；
- 头后紧跟逐条 `create/update/delete` 条目；**ID 清单不能替代逐条条目**；
- 每 1000 条逐条条目一个 batch 头（不含头本身）；
- 同一事务所有分片头与条目**一次性 AppendBatch 写入**：单次 write，失败截断回原大小，不允许部分条目；
- 失败写 `gaps.jsonl`（txnId、时间、错误、影响条数），页面顶部显示「日志缺口」警告。

## 4. commit-only 与 intent

- DB 事务成功后才追加日志；回滚/失败不写业务条目；
- 日志追加失败**不回滚业务**，写 gap；
- 高危写（删孩子、删账目、一次删除 ≥10 条、恢复整库）：
  - 事务前写 `intent`；**intent 写失败则中止业务事务**，高危无 intent 不执行；
  - 提交后写 `result`；result 写失败不回滚业务，写 gap；
  - 重启扫描无 result 的 intent，追加 `result(status='unfinished')`，不猜成功/失败。

## 5. 覆盖边界

### 5.1 会写

| 场景 | 记录方式 |
| --- | --- |
| `writeData` 正常增删改 | batch 头 + 逐条 |
| 主进程 `MainDataStore.mutate` | 同一 `writeData` 通道，同上 |
| 同步落库（经渲染层/主进程写入） | 同一 `writeData` 通道，source=`writeData` |
| 导入 `data.json` | 一条 `import`，entity=`*`，after 含 source/count/counts |
| 恢复整库 | 一条 `restore`，entity=`*`，after 含 source/count/backupFolder；不逐行复制整库 |
| 迁移/回填改业务数据 | 经 `writeData` 的 diff 记录 |
| 会改业务数据的校准/勋章重算 | 经 `writeData` 的 diff 记录 |
| 设置变更 | `entity='settings'`，只记 changed 字段名，不落值；敏感字段 `[redacted]` |

### 5.2 不写

| 场景 | 原因 |
| --- | --- |
| 读数据、`data:load` | 无业务变化 |
| UI 导航、`activeChildId` 切换 | meta 导航状态，不入日志 |
| 纯派生值重算且无数据变化 | diff 为空 |
| 备份文件生成 | 不改业务库 |
| `hardwareAiUsage` 等派生计数 | 主进程派生元数据 |
| 日志查询/导出/清空本身 | 审计进 manifest，不进业务段 |

## 6. 轮转、压缩与保留

- 日界：**固定 Asia/Shanghai（UTC+8，无夏令时）**；`ts` 存 UTC epoch ms，页面/查询按 Asia/Shanghai 日期过滤；
- 段按天 + 单段 20MB 切分；**20MB 按写入 UTF-8 字节（含换行）计算**；
- 跨天把旧日期段压成 `.jsonl.gz`（gzip），当前段保持明文便于追加；
- 查询/导出流式读：`.jsonl` 直接流式读，`.jsonl.gz` 经 `createGunzip` 流式解压，不整段载入内存；
- 保留：默认 90 天，可配 180 天；90 天与 256MB **谁先到谁触发**；截止日按同一 UTC+8 日界回推，不受宿主时区/夏令时影响；
- **256MB 按业务段在磁盘上的实际字节统计**（压缩段按压缩后大小）；
- manifest / gaps 不计入 256MB，各自 10MB 仅告警、不删除；
- 删段前先写 `manifest.jsonl` 的 `trim`：
  - 时间、原因（retention/size/clear）、操作者；
  - 删除段名列表、日期范围、条数；
  - 被删最后一条 `hash`、`lastSeq`；
- manifest 自带独立哈希链，不参与业务段链；
- `batch-purge` 单批有界（1–50 段，默认 10），每批先 trim 再删；
- 清空后仍继续执行 90/180 天与 256MB 保留策略。

## 7. 链校验

- 逐条重算 hash，不匹配 → `hash_mismatch`；
- 后续条目 `prevHash` 必须等于上一条 hash，否则 `chain_break`；
- 首个保留条目：
  - `prevHash=null`（genesis），或
  - 等于 manifest 中同 chainId 的 `trim.lastHash`（授权截断）；
  - 否则判「非边界断链」，授权截断不判篡改；
- `seq` 必须严格递增，否则 `seq_regression`；
- 保留段内 chainId 变化 → `chain_change`；
- manifest 链、gaps 链分别重算 hash/prevHash/mseq/gseq；
- manifest 最新 `gaps_head` 必须与 gaps.jsonl 实际末条 head/lastSeq 一致。

## 8. 清空与 genesis

- 应用内清空：PIN → 写 manifest `clear`（时间、操作者、范围、旧 chain 最后 hash/seq、新 chainId）→ 删除全部段 → 新 chainId；
- `seq` **继续全局递增**；
- 清空后的首条 `prevHash=null`；
- `clear` 记录只在 manifest，**不进被清空的 txlog**；
- 外部删除 `userData` / 重装：txlog 目录不存在 → 新 genesis，`seq` 从 1 开始，chainId 新；
- 若仅 state.json 丢失但段仍在：以段内最大 seq / 末条 hash 继续，避免 seq 复用。

## 9. 查询

- 家长端「事务日志」页：按本地日期区间、实体、操作筛选；
- 分页：页码分页 + 游标（`seq > cursor`）两套；游标使用条目自身 `ts` 对应本地日期与 `seq`，单调不回退；
- `getByDate` / `walkRate` 只认条目自身 `ts`，不重写已有条目时间戳；更新是追加新条目；
- 详情展示 before/after/changed；before/after 已经白名单化，不含音频、ASR/TTS 文本、路径、令牌；
- `queryLogs` 返回 `durationMs`；`countLogs` 异常返回 0，**不返回 -1**；count/query 异常归零并在页面提示。

## 10. 导出

- 格式：JSONL / CSV / ZIP；主进程目录选择；
- 审计顺序：PIN → 查询 → **目录内临时文件写入成功 → rename** → 追加 manifest `export` 审计；
- 导出文件**不含本次 export 审计条目**（审计只进 manifest，天然无自引用）；
- 导出失败（未生成文件）→ manifest `export_failed`；
- 文件已生成但 manifest 审计失败 → 不伪报 `export_failed`，写 gap 并提示「审计写入失败」；
- 文件名由主进程生成，目录内临时文件 + rename，路径校验不允许跑出所选目录；
- CSV 固定列（UTF-8 BOM）：
  `seq,ts,chainId,op,entity,entityId,before,after,changed,prevHash,hash`
- ZIP 内容：
  - `entries.jsonl`：筛选后的日志；
  - `manifest.json`：`{version, exportedAt, count, filters, segments:[{name, hash, plaintextSha256, count}]}`
    - `hash`：段**文件字节**的 SHA-256（压缩段即 `.jsonl.gz` 字节）；
    - `plaintextSha256`：解压后明文字节的 SHA-256（未压缩段与 `hash` 相同）；
    - `count`：该段导出条数。

## 11. PIN 与审计

- 复用家长中心 PIN；
- `settings.pinConfigured` 显式区分「默认 1234」与「用户自设 1234」：
  - 默认 `parentPin='1234'` 且 `pinConfigured=false` 视为未设，普通家长中心仍可用 1234 进入，导出/清空禁用；
  - 用户自设 1234 时写 `pinConfigured=true`，允许导出/清空；
- 自定义 4–6 位数字 PIN 即算已设（4 位可以，不强制 6 位）；
- 未设 PIN 时导出/清空按钮 disabled，不默认放行；
- 家长中心入口（`action=enter`）、导出（`export`）、清空（`clear`）共用同一失败计数与锁定；
- PIN 失败写 manifest `pin_failed`（时间、action、失败次数、lockedUntil），不进业务 txlog；
- 5 次失败锁 5 分钟；锁定期间即使输对 PIN 也拒绝；成功不写失败记录；
- 导出/清空审计均进 manifest：操作者、时间、筛选/范围、条数、文件名/hash。

## 12. 隐私白名单

### 12.1 明文

- 业务 ID（childId/habitId/walletId/activityId 等原始 UUID）；
- 数值、布尔、枚举、日期、金额、计数、状态；
- 名称白名单：
  - `children.name`
  - `activities.name/category`
  - `goals.name/category/unit`
  - `rewards.name/category`
  - `rules.name`
  - `habitRules.title`
  - `growthMetrics.label/unit`
  - `redemptions.reward`
  - `ledgerAllowances.period`

### 12.2 备注/自由文本

- 仅钱包账目明文：`ledger.note`（收支与转账备注）；
- 其他自由文本不记录：如 `checkins.note`、`assistantTasks.title/description` 等。

### 12.3 永不明文

- 音频、录音内容、ASR/TTS 文本；
- 录音/图片/文件路径、dataURL（含 `children.avatar` 路径形态）；
- 令牌、密码、PIN、密钥；
- 手机号、邮箱。

`changed` 中这些字段只记字段名 + `[redacted]`；before/after 中值为 `"[redacted]"`。

### 12.4 entityId

- 使用本地原始 UUID；导出原样带出（需 PIN + 页面警告），不上云。

## 13. 页面与警告位置

- 家长中心 → 事务日志页；
- 缺口警告：页面顶部黄色横幅（`txlog-gap-warning`），显示缺口条数与最近错误；
- manifest 超 10MB：页面状态横幅；
- 清空元记录：页面显示最近清空时间/操作者/范围；
- 校验结果：页面内联展示 hash/chain/manifest/gaps 问题。

## 14. 测试与验收

- 根单测：`src/shared/txlog/txlog.test.ts`、`src/main/txlog/hash.test.ts`、`store.test.ts`、`service.test.ts`；
- E2E：`e2e/txlog.e2e.test.ts` 只走 IPC/UI；直接 `queryLogs` 仅做单测；
- 覆盖：轮转（天/20MB）、压缩、90/180 天、256MB、trim 边界、清空后保留、哈希链篡改/断链、commit-only、AppendBatch 整批回滚、gap 链、intent 失败中止/result 失败 gap/unfinished、PIN 5 次锁、导出三种格式/BOM/ZIP manifest/路径校验/export_failed、隐私白名单、batch 1000 分片。

## 15. 已知边界

- 256MB 上限在追加后异步治理（每小时最多一次检查）；极端单批超过 20MB 时会落在单段内，需后续分片；
- ZIP 打包在内存中组装；JSONL/CSV 内容也先拼接后写临时文件。家庭规模下可接受，超大日志后续可改流式 ZIP；
- 测试环境若缺少 Electron ABI 原生模块，E2E 需在目标机执行，报告会标注「未验证」。
