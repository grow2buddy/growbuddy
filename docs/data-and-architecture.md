# 数据与架构

[返回文档索引](README.md)

## 进程架构

| 层 | 位置 | 职责 |
| --- | --- | --- |
| 主进程 | `src/main/` | 窗口、托盘、单实例、IPC、开机自启、展示模式、数据读写、米家、AI 网关、摄像头、电视投屏 |
| 预加载 | `src/preload/index.ts` | 通过 contextBridge 暴露 `window.babyAPI` |
| 渲染进程 | `src/renderer/` | React 界面、全局 store、打卡/勋章/兑换/记账/史诗/计时器逻辑、内置游戏（Phaser） |
| 共享层 | `src/shared/` | 类型定义、史诗类型、SQLite schema / 行映射 / 仓储、AI 上下文与提示词 |

主进程内的模块：

- `main/db/`：SQLite 驱动、初始化、旧 `data.json` 导入、损坏隔离。
- `main/mi/`：小米账号登录、MiNA 请求、音箱播报与电视控制。
- `main/ai/`：模型配置加密与 AI SDK 网关。
- `main/assistant/`：主动提醒、成长总结、上学提醒调度。
- `main/camera/`：go2rtc / RTSP 设备配置、ffmpeg 抓帧、防火墙。
- `main/tvcast/`：DLNA 发现与控制、4K 视频编码、投屏时间调度、防火墙。
- `main/recorder/`：屏幕/窗口采集源、录屏落盘、转码与封面写入。
- `main/media/`：内置 ffmpeg 路径解析与转码命令封装（tvcast 与录屏共用）。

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

## 手机 / 平板同步

手机端是独立应用（`src/mobile/`），不直接打开 SQLite，而是通过桌面端的同步接口读写数据：

```
手机（打卡 / 记账 / 作品）
  ├─ 局域网直连 http://电脑IP:18770  ─┐
  └─ 云端中继 https://服务器 ─────────┴─▶ 电脑 main/sync
                                        → 家长中心业务逻辑（幂等应用）
                                        → SQLite（唯一权威数据源）
```

- 数据按 6 个分区传输：`meta`（孩子/项目/目标/勋章规则/奖励/设置）、`checkins`、`ledger`、`awards`、`redemptions`、`medalAdjustments`。每区带 ETag，未变化返回 304。
- 手机本地修改先立即生效，同时进入 `ops-queue`；桌面按记录 id 幂等写入，删除也会同步到其他设备。
- 云端服务器只保存账号、家庭、设备令牌哈希与配对码，转发请求与图片二进制，不落盘任何业务数据。
- 作品照片先压缩上传，成功后再提交带远程文件名的打卡记录；上传成功后删除手机本地原图。
- 电脑离线时手机保留缓存与队列，恢复后自动补传。详见 [手机与平板端](mobile.md) 与 [云端同步服务器](server.md)。

## 数据库表

共 31 张表（`src/shared/db/schema.ts`）：

| 分类 | 表 |
| --- | --- |
| 元信息 | `meta`、`settings` |
| 孩子与打卡 | `children`、`activities`、`checkins` |
| 目标 | `goals` |
| 记账 | `ledger`、`ledger_allowances` |
| 勋章 | `rules`、`awards`、`badge_rounds`、`medal_adjustments` |
| 奖励与兑换 | `rewards`、`redemptions` |
| 养成 | `pets` |
| 计时器 | `timers`、`timer_presets` |
| 史诗 | `epic_enrollments`、`epic_stage_records` |
| 录屏 | `recordings` |
| 成长档案 | `growth_metrics`、`growth_measurements`、`growth_moments` |
| 作业与学习 | `study_homework`、`study_scores`、`study_knowledge` |
| 智能助手 | `memories`、`assistant_tasks`、`task_runs`、`insights` |

`recordings` 保存录屏元信息：`id`、`childId`、来源 `kind`（`work` / `checkin` / `epic` / `free`）与可选的 `activityId` / `epicId` / `stageId`、`title`、`path`（文件名）、`thumb`、`durationSec`、`size`、`mime`、`date`、`at`、`by`、`shared` / `sharedAt`；视频与封面本体存放在 `recordings/` 目录，数据库只记录文件名。

游戏奖励复用 `rewards` 与 `redemptions`：`rewards` 增加 `gameId`、`playMode`（`time` / `rounds`）、`plays`；`redemptions` 增加 `gameId`、`playMode`、`plays`、`playsUsed`。时间模式复用 `timers`（`source = 'reward'`），局数模式通过 `playsUsed` 记录进度。

养成数据见 [养成小屋](pets.md)：`pets` 保存每只养成物的 `id`、`childId`、`speciesId`、`name`、`stageIndex`、`exp`、`mood`、`lastCareDate`、`careToday`、`createdAt`、`redemptionId`；领养记为 `redemptions` 中 `type = 'companion'` 的兑换（`redemptions` 增加 `speciesId`），撤销该兑换时级联删除对应养成物。物种定义是代码常量（`src/renderer/src/lib/pets/catalog.ts`），不入库。

常用索引：打卡按孩子+日期、记账按孩子+日期、勋章按孩子+规则、史诗记录按孩子+史诗、任务执行按任务+日期等。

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
| 浏览器预览 | localStorage，键名 `growbuddy:data:v1` |

作品图片与录屏视频在数据库中只保存相对路径与元信息，本体分别在 `works/`、`recordings/` 目录，通过主进程注册的 `app-media://` 协议读取：

- `app-media://works/<name>`：作品图片与成长档案照片；
- `app-media://recordings/<name>`：录屏视频与封面，支持 HTTP Range（返回 `206 Partial Content`），保证视频可拖动进度。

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
