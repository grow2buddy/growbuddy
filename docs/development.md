# 开发与构建

[返回文档索引](README.md)

## 环境要求

- Node.js ≥ 22.5（`node:sqlite` 单元测试与 better-sqlite3 版本要求）。
- Windows 10/11 或 macOS 12+（Apple Silicon / Intel）。Windows 与 macOS 的开发、构建命令一致；`.dmg` 只能在 Mac 上打，`.exe` 只能在 Windows 上打。
- 电视投屏、米家、摄像头的防火墙放行只在 Windows 有 netsh 规则，macOS 由系统首次监听端口时自行询问。

## 安装

```bash
npm install
```

如果 Electron 下载较慢，可使用国内镜像：

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm install
```

## 命令

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | Electron 开发模式（热更新） |
| `npm run dev:web` | 纯浏览器预览：<http://localhost:5180> |
| `npm run build` | 编译主进程 / preload / 渲染进程到 `out/` |
| `npm run preview` | 预览构建产物 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm test` | Vitest 单元测试（含 SQLite 真实读写） |
| `npm run test:ui` | 构建后启动 Electron 跑端到端 UI 测试 |
| `npm run test:all` | 单元测试 + 端到端测试 |
| `npm run icons` | 根据 SVG 重新生成全部图标尺寸与 ico |
| `npm run demo:assets` | 驱动真实界面截图并生成 `docs/assets/demo/` 演示 GIF / MP4（需先 build、有图形会话） |
| `npm run demo:epic` | 生成史诗关卡演示（古诗词/星空/Python/智能硬件共 24 段），写入 `docs/assets/demo/epic-*`；可用 `-- --only=epic-star-moon` 单独重录（需先 build、有图形会话） |
| `npm run demo:hardware` | 只生成智能硬件工坊的 6 段演示，写入 `docs/assets/demo/epic-hardware-*`；可用 `-- --only=epic-hardware-ai` 单独重录（需先 build、有图形会话） |
| `npm run demo:pets` | 只生成养成小屋的 5 段演示，写入 `docs/assets/demo/pets-*`；可用 `-- --only=pets-care` 单独重录（需先 build、有图形会话） |
| `npm run demo:study` | 只生成作业与学习的 5 段演示，写入 `docs/assets/demo/study-*`；可用 `-- --only=study-review` 单独重录（需先 build、有图形会话） |
| `npm run demo:sync` | 本地起一台真实中继服务器并生成云端同步的 2 段演示，写入 `docs/assets/demo/sync-*`（需先 build 与 server:build、有图形会话） |
| `npm run demo:habits` | 只生成习惯提醒的 3 段演示（孩子端修复、家长端记一条、公约/周报/设置），写入 `docs/assets/demo/habits-*`；可用 `-- --only=habits-record` 单独重录（需先 build、有图形会话） |
| `npm run demo:mobile` | 本地起中继服务器与桌面端，再用 Chromium 手机视口打开真实手机端 Web，生成配对/首页打卡/收拾页 3 段演示，写入 `docs/assets/demo/mobile-*`（需先 build、server:build 与 build:mobile、有图形会话） |
| `npm run demo:poem` | 生成古诗背诵的 3 段演示（过关打分、背错逐条明细、进度与学段筛选），写入 `docs/assets/demo/mobile-poem-*`。演示服务器读 `server/.env` 的腾讯云 SOE 密钥，朗读用 Chromium 的 `--use-file-for-fake-audio-capture` 送进麦克风；样例音频先跑 `pwsh -NoProfile -File scripts/make-poem-demo-audio.ps1` 生成到 `scripts/demo-audio/`（需先 build、server:build 与 build:mobile、有图形会话） |
| `npm run demo:theme` | 生成方块大陆主题演示（默认世界 → 挖碎片 → 家长试看 → 切主题 → 回退），写入 `docs/assets/demo/theme-block-world.{mp4,gif}`（需先 `npm run dev:web`，用 Chromium 录屏后由内置 ffmpeg 编码） |
| `npm run fetch:ffmpeg` | 下载内置 ffmpeg 到 `resources/ffmpeg`（已存在则跳过） |
| `npm run voice:bake` | 增量烘焙角色语音包，只补新增 / 改文案的句子（`-- --force` 全量） |
| `npm run voice:check` | 校验台词表 ↔ `index.json` ↔ 磁盘文件与 sha256，不调用合成 |
| `npm run moon:art` / `moon:audio` | 同一轮月亮下：下载并转换人物 / 小年立绘与十二册开卷朗读音轨 |
| `npm run moon:link` / `moon:queries` / `moon:snapshot` / `moon:refs` | 同一轮月亮下：Wikidata 依据的链接、查询、快照与引用核对 |
| `npm run release:check` / `release:github` / `release:all` | 发版前检查、上传 GitHub 资产、按「先 GitHub 后 Gitee」发布 |
| `npm run build:tvweb` | 构建电视端 Web 界面到 `resources/tv-web` |
| `npm run dev:tvweb` | 单独调试电视端 Web：<http://localhost:5181>（数据代理到 18760） |
| `npm run fetch:adb` | 下载 adb 到 `resources/adb`（开发用；打包版首次连接时自动下载） |
| `npm run android:tv` | 构建电视端原生 APK 到 `resources/tv` |
| `npm run pack` | 免安装目录版，输出到 `release/win-unpacked` |
| `npm run dist` | NSIS 安装包，输出到 `release/` |
| `npm run release:gitee` | 创建 Gitee 发行版并上传安装包、手机 APK、adb 与校验清单 |
| `npm run update:local` | 类型检查 → 单测 → 构建 → 打包 → 静默安装到本机 |
| `npm run dev:mobile` | 手机 / 平板端浏览器预览：<http://localhost:5181> |
| `npm run build:mobile` | 构建手机 / 平板端到 `dist-mobile/` |
| `npm run android:sync` | 构建并同步到 Capacitor Android 工程 |
| `npm run android:open` | 用 Android Studio 打开工程 |
| `npm run android:apk` | 同步后由 `scripts/android-apk.mjs` 构建：Linux/macOS 用 `gradlew`，Windows 用 `gradlew.bat` |
| `npm run android:install` | 构建调试 APK 并通过内置 adb 覆盖安装到已连接的手机 / 平板 |
| `npm run android:install:wireless` | 通过无线 adb 安装调试 APK（手机 / 平板无需插线） |
| `npm run android:assets` | 生成 Android 图标等资源 |
| `npm run server:dev` | 启动云端同步服务器（开发模式） |
| `npm run server:test` | 运行服务器集成测试 |
| `npm run server:loadtest` | 服务器压测 |
| `npm run server:build` | 编译服务器到 `server/dist` |
| `npm run server:up` | Docker Compose 启动服务器 |

## 浏览器预览

```bash
npm run dev:web       # 桌面界面预览，http://localhost:5180
npm run dev:mobile    # 手机 / 平板界面预览，http://localhost:5181
```

- 数据保存到 localStorage，键名 `growbuddy:data:v1`。
- 开机自启、全屏置顶、防息屏、托盘、米家、电视投屏、摄像头与真实应用自动更新不可用，其余功能一致。
- 浏览器预览适合调界面和普通交互，不用于验证桌面能力；移动 Web 也不会调用 Android 更新插件或请求发行版。

## 目录结构

```
src/
  shared/types.ts        共享数据类型与 preload API 定义
  shared/epic.ts         史诗内容包、关卡记录与亲子任务类型
  shared/db/             SQLite 表结构、行映射、全量同步仓储与旧 JSON 结构迁移
  shared/ai/             上下文、提示词、记忆、统计、任务、解析与总结
  main/index.ts          Electron 主进程（窗口、托盘、单实例、IPC、开机自启、展示模式）
  main/db/               桌面端 SQLite 驱动、数据库初始化、旧数据导入与损坏恢复
  main/artifacts/        Gitee 发行版、附件清单与带 SHA-256 校验的流式下载
  main/updater/          桌面应用更新策略、状态机、6 小时调度与平台安装
  main/mi/               米家账号登录、MiNA 请求与打卡提醒 / 播报调度
  main/ai/               模型配置加密与 AI SDK 网关
  main/assistant/        主动提醒、总结与上学提醒调度
  main/camera/           go2rtc / RTSP 设备配置与 ffmpeg 抓帧
  main/tvcast/           DLNA 电视投屏、4K 视频编码、时间调度与防火墙
  main/tvlink/           电视端数据接口、媒体流与点亮请求桥
  main/tvsetup/          adb 扫描、无线连接、APK 安装与连接诊断
  main/sync/             手机同步共用处理器：分区清单、待办应用与作品图片落盘
  main/cloudsync/        云端隧道、RPC、配置与同步状态
  main/lanlink/          局域网直连服务（HTTP 18770、令牌哈希鉴权；UDP 发现见 discovery）
  main/discovery/        通用局域网发现 v2：18771 广播与查询应答、服务清单、一次性票据（见 lan-discovery.md）
  main/recorder/         屏幕/窗口采集源、录屏落盘、转码与封面写入
  main/media/            内置 ffmpeg 路径解析与转码命令封装
  tv/                    电视端 Web 预览（React，哈希路由五页，vite.tv.config.ts 构建到 resources/tv-web）
  android/tvapp/         电视端原生 APK 工程（系统 View 五页；`npm run android:tv`；电视上实际运行的是它，不是 Web）
  android/app/           手机 / 平板 Capacitor 壳（含 MobileDiscovery、ScreenTimeOverlay、AppUpdate 原生插件）
  mobile/                手机 / 平板独立轻量应用（React，vite.mobile.config.ts 构建）
  preload/index.ts       contextBridge 暴露 babyAPI
  renderer/
    index.html
    src/
      App.tsx            主框架、底部导航、展示模式调度
      store.tsx          全局状态与打卡 / 勋章 / 兑换 / 记账逻辑
      lib/               日期、勋章、打卡、目标、记账、计时器、示例数据、存储、音效、展示规则
      lib/recorder.ts    屏幕录制状态机、封面生成与录屏地址
      lib/assistant/     智能助手引擎、作品点评、作业 / 上学 / 书桌检查
      lib/epics/         史诗进度、称号、诗人卡与内容包（packs/poetry.ts、packs/star.ts、packs/python.ts、packs/hardware/、packs/moon.ts）
      lib/games/         内置游戏目录、纯逻辑（2048 / 贪吃蛇 / 五子棋 / 俄罗斯方块 / 数字华容道 / 扫雷 / 记忆翻牌）、Phaser 场景与加载器
      lib/pets/          养成物种目录（catalog.ts）与成长 / 照顾纯函数（growth.ts）
      lib/db/            Android Capacitor SQLite 驱动与数据库初始化
      components/        今日打卡、计时器、目标、记账、勋章墙、兑换、家长中心、成长看板等
      components/epic/   史诗关卡游戏（拼诗、配画、代码积木、连线等）
      components/game/   游戏全屏层与 Phaser 画布
      styles.css         设计系统与全部界面样式
e2e/                      Electron 端到端 UI 测试与 fixtures
docs/                    项目文档
docs/assets/demo/         README 与各功能文档的演示 GIF / MP4（含 epic-* 关卡演示、pets-* 养成、study-* 作业学习、habits-* 习惯提醒、mobile-* 手机端、sync-* 云端配对与 theme-block-world 主题演示）
resources/ffmpeg/        内置 ffmpeg
resources/go2rtc/        开发用 go2rtc（打包版改为摄像头首次使用时下载）
resources/adb/           开发用 adb（`npm run fetch:adb`；打包版改为首次连接时下载）
resources/mobile/        手机 / 平板 APK（`npm run android:apk`；打包版不内置）
resources/tv/            内置电视端 APK（`npm run android:tv`）
resources/tv-web/        电视端 Web 构建产物（`npm run build:tvweb`）
build/                   图标源文件、NSIS 脚本
scripts/                 图标生成、ffmpeg 下载、打包后处理、本地更新、Android 资源、演示素材生成（capture-demo.mjs / capture-sync-demo.mjs）
```

## 测试

- **单元测试**：与源码同目录的 `*.test.ts`，覆盖勋章、打卡、目标、记账、计时器、史诗进度、游戏逻辑（2048 / 贪吃蛇 / 五子棋）、AI 解析、数据库映射等；部分用例会真实读写 SQLite。应用更新另有 `src/main/updater/policy.test.ts` 与 `src/main/artifacts/manifest.test.ts`，覆盖数字版本比较、平台/架构选择、版本一致性和清单元数据。
- **Android 原生测试**：在 `android/` 执行 `./gradlew :app:testDebugUnitTest`；`AppUpdatePluginTest` 只验证版本、SHA-256 与文件校验，不访问真实 Gitee。中文路径若导致测试运行器 `ClassNotFoundException`，可临时用 `subst` 映射为 ASCII 盘符后执行，不影响 APK 构建。
- **端到端测试**：`e2e/` 下使用 `playwright-core` 驱动 Electron，覆盖启动、核心功能、古诗词史诗、星空史诗逐关 UI、Python 史诗、智能助手、电视投屏、数据迁移、必打卡等场景；E2E 独立数据目录会禁用真实应用更新请求。
- **CI**：`.github/workflows/ci.yml` 对 push 与 PR 跑 `npm run typecheck` + 单测（只校验，不产出安装包）；macOS 打包与 Gitee 镜像另有独立工作流。
- 提交改动前至少运行：

```bash
npm run typecheck
npm test
```

涉及界面或桌面能力时再运行 `npm run test:ui`。

## 扩展指南

- **新增史诗**：在 `src/renderer/src/lib/epics/packs/` 新建内容包，按 `EpicPack` 类型填写章节、关卡、称号、收集品与勋章，然后在 `src/renderer/src/lib/epics/index.ts` 的 `EPIC_PACKS` 中注册；同时新增独立文档 `docs/epic-<id>.md`，并更新 `docs/epics.md`、`docs/README.md` 与根 `README.md`。
- **新增数据表**：在 `src/shared/db/schema.ts` 增加建表语句，并同步 `mappers.ts`、`repository.ts` 与 `src/shared/types.ts`。
- **新增主进程能力**：在 `src/main/` 实现，通过 `src/preload/index.ts` 暴露方法，并在 `src/shared/types.ts` 声明 `babyAPI`。
- **新增页面**：孩子端页签在 `App.tsx` 的 `TABS` 注册；家长端页签在 `src/renderer/src/components/parent/tabs.ts` 的 `TABS` 注册，并在 `parent/types.ts` 的 `PanelTab` 补类型。
- **可观测接入**：服务端 APM、客户端 RUM、日志主题、埋点标签、隐私脱敏与分批验收见 [可观测接入方案](observability.md)。

## 文档同步清单

完整的变更类型与必改文件见 [文档同步清单](doc-sync-checklist.md)。涉及成长教练时额外要求：

- **新增触发规则**：同步 `docs/assistant.md`（成长教练小节）、`docs/observability.md`（触发与日志字段）、`docs/features.md`（智能助手八个子页保持不变，不新增页签）与 `docs/doc-sync-checklist.md`。
- **新增通知类型**：同步 `docs/assistant.md` 的通知频次与安静时段、`docs/observability.md` 的 `coach.notify.*` 事件与 8 个指标口径。
- **新增卡片动作**：同步 `docs/usage.md` 的操作路径与 `docs/assistant.md` 的采纳/撤销说明；动作类型变化要同时更新 `src/shared/ai/coach/types.ts` 与校验用例。

## 常见问题

| 问题 | 处理方式 |
| --- | --- |
| 浏览器预览端口被占用 | 默认 5180，可在 `vite.web.config.ts` 调整 |
| Electron 下载慢 | 设置 `ELECTRON_MIRROR` 后重新安装 |
| 书桌检查提示缺少 ffmpeg | 运行 `npm run fetch:ffmpeg`，或设置 `FFMPEG_PATH` |
| 开发模式开机自启无效 | 开发模式不写入真实启动项，仅安装版生效 |
| 日志在哪里看 | `%APPDATA%\GrowBuddy\logs\main-YYYY-MM-DD.log`，按天分文件、保留 30 天；Windows 辅助安装另写 `update.log`；崩溃转储在 `crashDumps\` |
| 修改图标后 exe 未更新 | 运行 `npm run icons`，再重新打包；`after-pack.cjs` 会写入图标与版本信息 |

## 待办（阶段 A/B 后续，不阻塞合 main）

- **E2E 进 CI**：把 `npm run build && npm run test:ui` 纳入流水线前，先补 Linux 图形会话与 Electron 依赖，并单独评估耗时与稳定性。
- **lint 全量**：仓库当前没有 ESLint 配置与脚本，先统一规则集再一次性接入，避免本轮混入大规模格式化改动。
- **epic 跨平台阈值**：史诗布局的像素阈值需要 Windows/macOS 双平台基线；`e2e/epic.e2e.test.ts` 的 131 行布局溢出为已知豁免，本期不修断言，发布说明中注明。
- **真机 24 条**：仍需 Windows/macOS 真机与硬件终端复核，本轮不判通过。
- **勋章校准口径**：启动校准只写 `calibration` 审计并在勋章页提示“发现 X 枚待核对”，不自动扣余额；删除打卡/记账照常扣减并写 `deduction` 审计。

## 相关文档

- [数据与架构](data-and-architecture.md)
- [打包与发布](packaging.md)
- [智能助手](assistant.md)
- [家庭电视大屏](tv.md)（用户视角的电视端完整说明）
- [设备联动](devices.md)（米家、电视投屏、摄像头要点）
