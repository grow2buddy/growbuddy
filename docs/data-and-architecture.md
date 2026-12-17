# 数据与架构

[返回文档索引](README.md)

## 进程架构

| 层 | 位置 | 职责 |
| --- | --- | --- |
| 主进程 | `src/main/` | 窗口、托盘、单实例、IPC、开机自启、展示模式、数据读写、米家、AI 网关、摄像头、电视投屏 |
| 预加载 | `src/preload/index.ts` | 通过 contextBridge 暴露 `window.babyAPI` |
| 渲染进程 | `src/renderer/` | React 界面、全局 store、打卡/勋章/兑换/记账/史诗/计时器逻辑、内置游戏（Phaser） |
| 共享层 | `src/shared/` | 类型定义、奖励与兑换规则（`rewards.ts`）、手机操作裁决与重放（`sync/applyRedemptionOp.ts`）、史诗类型、SQLite schema / 行映射 / 仓储、AI 上下文与提示词 |

主进程内的模块：

- `main/db/`：SQLite 驱动、初始化、旧 `data.json` 导入、损坏隔离。
- `main/mi/`：小米账号登录、MiNA 请求、音箱播报与电视控制。
- `main/ai/`：模型配置加密与 AI SDK 网关。
- `main/assistant/`：主动提醒、成长总结、上学提醒调度。
- `main/camera/`：go2rtc / RTSP 设备配置、ffmpeg 抓帧、防火墙。
- `main/tvcast/`：DLNA 发现与控制、4K 视频编码、投屏时间调度、防火墙。
- `main/recorder/`：屏幕/窗口采集源、录屏落盘、转码与封面写入。
- `main/media/`：内置 ffmpeg 路径解析与转码命令封装（tvcast 与录屏共用）。
- `main/backup/`：自动备份配置与状态、每日调度、数据库快照、媒体拷贝与旧备份清理。

## 数据流

```
renderer store
  → window.babyAPI（preload）
  → IPC
  → main/db writeData（串行写队列）
  → shared/db repository（事务内按 id 差异增删改）
  → SQLite growup.db
```

- 渲染进程持有一份完整的 `AppData`，操作后整体保存；主进程在事务中按 id 对比增删改，单次保存即可保持一致。
- 桌面端写操作都在事务内完成，避免中途失败留下半套数据。
- 浏览器预览降级为 localStorage（`growbuddy:data:v1`）；Android 使用 Capacitor SQLite 驱动（`src/renderer/src/lib/db/`）。

### 成长教练数据流（v1.18，不新增表）

```
AppData（打卡 / 周目标 / 学习 / 公约修复）
  → shared/ai/coach/rules.ts（7 条本地规则 → facts + 本地标题）
  → shared/ai/coach/prompt.ts（只传结构化 facts）
  → 模型（1 次，temperature 0.3，maxTokens ≤300，20 秒超时）
  → shared/ai/coach/validate.ts（数字白名单 / 姓名 / 动作 / 长度）
  → 失败：shared/ai/coach/templates.ts 本地模板
  → insights（kind=parentSuggestion，data.coach 存事实、动作、状态与来源）
  → settings.assistant.coach.days（按日聚合，保留 90 天）
```

- 卡片状态以 `insight.data.coach.state` 为准（unread / exposed / opened / adopted / snoozed / dismissed），不依赖 `insights.read`。
- 采纳任务只写 `sourceInsightId` 反查来源，不改 `assistant_tasks.source` 枚举；采纳提醒时在 `data.coach.adoptedReminder` 保存 id、标题与时间快照。
- 任务被删除时先把 7 日完成结论写进 `data.coach.adoptedTask` 快照，再级联清理 `task_runs`，保证完成率仍可复算。
- 通知开关、教练开关与助手开关的关闭分别写 append-only 事件（`settings.assistant.coach.events`），可区分统计。

## 手机 / 平板同步

手机端是独立应用（`src/mobile/`），不直接打开 SQLite，而是通过桌面端的同步接口读写数据：

```
手机（打卡 / 记账 / 作品）
  ├─ 局域网直连 http://电脑IP:18770  ─┐
  └─ 云端中继 https://服务器 ─────────┴─▶ 电脑 main/sync
                                        → 家长中心业务逻辑（幂等应用）
                                        → SQLite（唯一权威数据源）
```

- 数据按 9 个分区传输：`meta`（孩子/项目/目标/勋章规则/奖励/设置）、`checkins`、`ledger`、`awards`、`redemptions`、`medalAdjustments`、`timers`、`study`、`habits`（公约 / 记录 / 习惯设置）。每区带 ETag，未变化返回 304。
- 手机本地修改先立即生效，同时进入 `ops-queue`；桌面按记录 id 幂等写入，删除也会同步到其他设备。
- 云端服务器只保存账号、家庭、设备令牌哈希与配对码，转发请求与图片二进制，不落盘任何业务数据；唯一例外是孩子的背诵录音——家长要回听，所以按 `DATA_DIR/recordings/<familyId>/` 存成 WAV，每户 200 条 / 400MB 上限，可在后台关掉存档（见 [云端同步服务器](server.md) 的「背诵录音存档」）。
- 作品照片先压缩上传，成功后再提交带远程文件名的打卡记录；上传成功后删除手机本地原图。
- 电脑离线时手机保留缓存与队列，恢复后自动补传。详见 [手机与平板端](mobile.md) 与 [云端同步服务器](server.md)。

## 数据库表

共 40 张表（`src/shared/db/schema.ts`）：

| 分类 | 表 |
| --- | --- |
| 元信息 | `meta`、`settings` |
| 孩子与打卡 | `children`、`activities`、`checkins` |
| 目标 | `goals` |
| 记账 | `ledger`、`ledger_allowances` |
| 勋章 | `rules`、`awards`、`badge_rounds`、`medal_adjustments` |
| 奖励与兑换 | `rewards`、`redemptions` |
| 养成 | `pets`、`pet_memories`、`pet_dex`、`pet_adventures` |
| 主题章节 | `chapter_claims` |
| 计时器 | `timers`、`timer_presets` |
| 史诗 | `epic_enrollments`、`epic_stage_records` |
| 录屏 | `recordings` |
| 习惯提醒 | `habit_rules`、`habit_observations` |
| 成长档案 | `growth_metrics`、`growth_measurements`、`growth_moments` |
| 作业与学习 | `study_homework`、`study_scores`、`study_knowledge` |
| 智能助手 | `memories`、`assistant_tasks`、`task_runs`、`insights` |
| 硬件终端 | `hw_events`、`hw_drafts` |
| 主题与碎片 | `fragment_states` |
| 用量统计 | `token_usage` |

`recordings` 保存录屏元信息：`id`、`childId`、来源 `kind`（`work` / `checkin` / `epic` / `free`）与可选的 `activityId` / `epicId` / `stageId`、`title`、`path`（文件名）、`thumb`、`durationSec`、`size`、`mime`、`date`、`at`、`by`、`shared` / `sharedAt`；视频与封面本体存放在 `recordings/` 目录，数据库只记录文件名。

游戏奖励复用 `rewards` 与 `redemptions`：`rewards` 增加 `gameId`、`playMode`（`time` / `rounds`）、`plays`；`redemptions` 增加 `gameId`、`playMode`、`plays`、`playsUsed`。时间模式复用 `timers`（`source = 'reward'`），局数模式通过 `playsUsed` 记录进度。

`epic_stage_records.recite` 存古诗脱稿背诵的最近一次成绩：JSON 文本列（v19 迁移建列），结构为 `EpicReciteRecord`（见 `src/shared/speech.ts`）——`at`、总分 `score`、`accuracy`、`fluency`、`completion`、是否过关 `pass`、当时的过关线 `passScore`、评测方 `provider`、第几次录音 `attempts`，以及错字 `misses` 与明细 `missDetails[]`（`word` / 原文下标 `index` / 类型 `kind`: `missing`（漏了）｜`wrong`（读错）｜`unclear`（没听清，引擎没给音准分，不算错）｜`weak`（音准偏，只提醒） / 该字得分 `accuracy` / 上下文 `context`）。列是 TEXT + JSON，加字段不需要再迁移。

养成数据见 [养成小屋](pets.md)：

- `pets` 保存每只养成物的 `id`、`childId`、`speciesId`、`name`、`stageIndex`、`exp`、`mood`、`lastCareDate`、`careToday`、`createdAt`、`redemptionId`，以及已播放进化仪式的最高阶段 `celebratedStage`；领养记为 `redemptions` 中 `type = 'companion'` 的兑换（`redemptions` 增加 `speciesId`），撤销该兑换时级联删除对应养成物。
- `pet_memories` 是养成纪念册：`type`（`evolve` / `postcard` / `chapter`）、`at`、`title`、`text`、`stageIndex`、`locationId`、`themeId`、`chapterId`、`imageKey`、`source`。
- `pet_dex` 以 `childId` + `speciesId` 唯一，记录历史最高阶段 `maxStage`，只增不减。
- `pet_adventures` 每个孩子一条，记录已结算日期、当日已结算打卡数、距下一张明信片的里程 `progress`、累计明信片数。
- `chapter_claims` 以 `childId` + `themeId` + `chapterId` 唯一，保存达成日期、领取时间、`rewardVersion` 与奖励快照。
- 章节奖励的勋章写入 `medal_adjustments`，`kind = 'chapter_reward'`，`by = 'system'`。
- 旧存档加载时（`schemaVersion < 28`）会把宠物 `0 / 8 / 20`、植物 `0 / 5 / 15 / 30` 的旧经验按阶段比例映射到新曲线；缺少 `celebratedStage` 的养成物按当前阶段初始化，图鉴则由当前养成物聚合初始进度。物种定义是代码常量（`src/renderer/src/lib/pets/catalog.ts`），不入库。

常用索引：打卡按孩子+日期、记账按孩子+日期、勋章按孩子+规则、史诗记录按孩子+史诗、任务执行按任务+日期、养成纪念按孩子+时间、图鉴按孩子+物种、章节领取按孩子+主题+章节等。

## 存储位置

| 数据 | 位置 |
| --- | --- |
| 主数据库 | `%APPDATA%\GrowBuddy\growup.db` |
| 旧版数据 | `%APPDATA%\GrowBuddy\data.json`（首次启动导入后备份） |
| 作品图片 | `%APPDATA%\GrowBuddy\works\`（含成长档案、作业与成绩照片） |
| 录屏视频与封面 | `%APPDATA%\GrowBuddy\recordings\` |
| 米家登录凭证 | `%APPDATA%\GrowBuddy\mi-auth.json`（仅本机） |
| 模型配置与加密 API Key | `%APPDATA%\GrowBuddy\ai-providers.json`（仅本机） |
| 书桌检查截图 | `%APPDATA%\GrowBuddy\camera\`（只保留最近 10 张） |
| 自动备份配置 | `%APPDATA%\GrowBuddy\backup-config.json`（仅本机） |
| 自动备份状态 | `%APPDATA%\GrowBuddy\backup-status.json`（上次结果、路径与体积） |
| 运行日志 | `%APPDATA%\GrowBuddy\logs\main-YYYY-MM-DD.log`（按天分文件，保留 30 天） |
| 崩溃转储 | `%APPDATA%\GrowBuddy\crashDumps\`（Electron 崩溃转储） |
| 浏览器预览 | localStorage，键名 `growbuddy:data:v1` |

作品图片与录屏视频在数据库中只保存相对路径与元信息，本体分别在 `works/`、`recordings/` 目录，通过主进程注册的 `app-media://` 协议读取：

- `app-media://works/<name>`：作品图片与成长档案照片；
- `app-media://recordings/<name>`：录屏视频与封面，支持 HTTP Range（返回 `206 Partial Content`），保证视频可拖动进度；
- `app-media://habits/<name>`：习惯提醒的定位照。电脑端拍照存于 `habit-photos/`，手机/平板上传存于 `works/`（复用既有媒体上行链路，不另开目录）；协议先查 `habit-photos/`，未命中再回退 `works/`。按设置里的保留天数（默认 7 天）清理，仍被记录引用的文件不删。

## 自动备份

家长中心「设置 → 数据与关于 → 数据备份」选定一个本机文件夹后，每天到点自动生成一份带时间戳的备份：

```text
<备份目录>\GrowBuddy-Backup-YYYYMMDD-HHmmss\
  growup.db        # SQLite 在线备份 API 生成的一致性快照
  manifest.json    # 版本、时间、内容清单、文件数与体积、跳过数
  works\           # 作品照片（开启「包含照片与录屏」时）
  child-photos\    # 孩子照片（同上）
  recordings\      # 录屏与封面（同上）
```

- 配置只保存在本机 `backup-config.json`，不随手机 / 平板同步；默认**开启**、每天 22:00、保留最近 7 份、包含媒体（首次启动没有配置文件时按这套默认值走，用户手动关掉后不会被默认值重新打开）。
- 设置页的「最近 7 天」由 `backup:history` 现读备份目录得到：遍历名字符合 `GrowBuddy-Backup-YYYYMMDD-HHmmss` 的目录，读各自的 `manifest.json`（缺失时用目录名还原时间），按时间倒序返回；渲染层用 `shared/backup.ts` 的 `summarizeRecentDays` 聚合成 7 个格子，显示当天的份数与体积。
- 备份目录没配过时自动挑一个（`main/backup/volume.ts`）：先用 `Win32_LogicalDisk` 枚举本机固定磁盘（`DriveType=3`，排除 U 盘、光驱、网络盘），再按「非系统盘 → 非应用安装盘 → 剩余空间大的」排序，逐个试写 `.growbuddy-write-test`，第一个写得进去的就是默认位置，形如 `D:\GrowBuddy-Backup`。整机只有一块盘、或所有盘都写不进去时，退到「文档」下的同名文件夹；再不行才留空让用户手动选。解析磁盘要起一次 PowerShell，所以放在启动流程之后异步跑完再推状态，不拖慢启动。
- 调度每分钟检查一次：当天到了设定时间且还没有自动备份时执行；手动「立即备份」成功后也算当天已备，避免同日重复。
- 启动后约一分钟会单独检查一次：距上次成功备份（含手动）超过 24 小时就直接补跑一份，避免 22:00 前关机导致整天漏备；补跑失败后按一小时的冷却间隔继续重试，不用等到当天设定时间。
- 数据库快照走 SQLite 在线备份，备份期间应用照常读写，不会拿到半套数据；媒体按目录递归复制，正在录制等被占用的单个文件会跳过并在 `manifest.json` 的 `skipped` 中记录，不影响整次备份。
- 清理只针对带 `manifest.json` 的本应用备份目录，按名字（时间戳）只保留最近 N 份；备份目录不允许选在 `%APPDATA%\GrowBuddy` 内，避免把备份再备份一遍。
- 备份失败会删掉本次半成品目录，并把原因写进 `backup-status.json` 与设置页提示。

**恢复**：设置页每条备份都有「恢复」（两段确认，避免误点），流程是「先留退路再动文件」：

1. 校验目标是当前备份目录里的合法备份（路径不越界、`growup.db` 存在且非空）；
2. 用 SQLite 在线备份把当前库另存一份到 `%APPDATA%\GrowBuddy\restore-points\YYYYMMDD-HHmmss\growup.db`，这一步失败就整体放弃，现场一点不动；恢复点只保留最近 5 份；
3. 把备份里的库复制成 `growup.db.restore-tmp` 并核对大小；
4. 停库（等待句柄真正关闭）→ 删掉 `growup.db-wal`、`growup.db-shm` → 改名顶替 `growup.db`；
5. `works\`、`child-photos\`、`recordings\` 按目录合并复制（同名覆盖、多出来的旧文件保留）；
6. 重启应用让新库生效；只要停过库（哪怕后面失败），也会重启，避免内存里的旧状态写坏新库。

不想用界面时也可以手动恢复：退出应用后，把某份备份里的 `growup.db` 覆盖回 `%APPDATA%\GrowBuddy\`（同时删除同目录的 `growup.db-wal`、`growup.db-shm`），需要时再把 `works\`、`child-photos\`、`recordings\` 覆盖回同名目录，然后启动应用即可。

## 运行日志

日志由 `electron-log` 写入 `%APPDATA%\GrowBuddy\logs\`，按天分文件：`main-YYYY-MM-DD.log`。

- **按天切分**：写入时按消息日期解析路径，跨过零点自动落到新文件，不需要重启；单日超过 20MB 时归档为 `main-YYYY-MM-DD.old.log`。
- **保留策略**：默认保留 30 天，启动时与每 6 小时清理一次过期文件；老版本遗留的 `main.log` 按修改时间判断，一并清理。
- **记录级别与关键事件**：文件级别为 `info`，控制台在开发模式为 `debug`、安装版为 `warn`。关键事件都有独立日志：应用启动 / 退出、数据库初始化与损坏隔离、旧数据迁移、数据保存失败、渲染进程异常与崩溃、自动备份结果、米家 / 投屏 / 摄像头 / 云同步失败、AI 调用失败。
- **审计事件**：渲染层通过 `logEvent` 上报不可逆操作，写入当天日志的 `(audit)` scope：清空全部数据、恢复示例数据、删除孩子档案，并附带受影响的孩子 / 打卡数量或孩子 ID。
- 渲染进程的异常通过 `app:report-error` 转入主进程，和主进程日志写在同一份当天文件；崩溃事件由 `electron-log` 的 eventLogger 记录，转储文件在 `crashDumps\`。

## 迁移与损坏恢复

- **旧 JSON 迁移**：首次启动若检测到 `data.json` 且数据库为空，会自动导入并改名为 `data.json.bak-<时间戳>`，不会覆盖原文件。
- **数据库损坏**：无法打开时会把 `growup.db`、`-wal`、`-shm` 改名为 `.broken-<时间戳>` 并自动重建空库。
- **安装更新**：更新只替换程序文件，`%APPDATA%\GrowBuddy\` 下的用户数据不受影响。

## 数据边界与隐私

- API Key 使用系统安全存储加密，数据库只保存密文。
- 作品、成长档案、作业照片与书桌画面默认不上送模型；需要开启「图片上送」。
- 米家登录凭证与模型配置只保存在本机，不上传。
- 家长中心「设置」可一键清空数据或恢复示例数据；清空会同时移除 `works/` 下的作品与成长照片、`recordings/` 下的录屏文件。

## 相关文档

- [开发与构建](development.md)
- [打包与发布](packaging.md)
- [智能助手](assistant.md)
- [成长档案](growth.md)
