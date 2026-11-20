# GrowBuddy 🌱（宝贝快长大）

儿童课外打卡 + 勋章奖励的 Windows 桌面应用。面向小学生：大按钮、卡片、进度条和勋章插画，全部使用 emoji 与 CSS/SVG 自绘，不依赖网络图片和在线字体。

技术栈：Electron + React + TypeScript + Vite，数据保存在本机 SQLite（`growup.db`），electron-builder 打包 Windows 安装包；另提供 Android 平板（Capacitor）构建。

- 项目地址：<https://gitee.com/xl_wenqiang/growbuddy>
- 许可：个人、家庭等非商业用途免费，商业用途需事先授权（见 [LICENSE](LICENSE)）
- 问题反馈：<https://gitee.com/xl_wenqiang/growbuddy/issues>

## 功能亮点

- **多孩子与课外打卡**：每个孩子独立档案；阅读、运动、生活习惯、家务、才艺五类行为打卡 + 动手创造作品打卡，支持每周目标与必打卡漏打扣章。详见 [功能详解](docs/features.md#孩子档案与课外打卡)。
- **目标、作品与勋章**：长周期目标带里程碑，可绑定打卡自动推进；作品集支持展示给家人；13 类勋章规则自动颁发，勋章墙展示已获得、未获得与当前进度。详见 [功能详解](docs/features.md#勋章系统)。
- **奖励兑换与记账本**：勋章按铜/银/金/彩虹等级折算兑换价值；实物、活动与屏幕时间奖励支持库存和兑换限制；记账本记录零花钱收支，并自动完成「记一笔」打卡。详见 [功能详解](docs/features.md#奖励与兑换)。
- **通用计时器**：看电视、阅读、写作业、练琴、洗澡、刷牙等常用场景一点即开始；全局浮条显示倒计时，到点响铃并由小爱音箱播报，可自动关电视。详见 [功能详解](docs/features.md#计时器)。
- **史诗探险**：内置「古诗词 · 诗境之旅」与「Python 入门 · 代码魔法师」，拼诗碑、配画面、拼代码块等玩法；孩子讲给家人听、由家人点亮后才计完成并发放史诗勋章。详见 [史诗探险](docs/epics.md)。
- **家长中心**：13 个管理页签，家长 PIN 保护；支持代打卡、按日期补记、目标管理、记账代记、勋章规则与勋章调整。详见 [功能详解](docs/features.md#家长中心功能矩阵)。
- **成长看板与桌面体验**：工作日到点自动全屏展示今日清单、连续天数、周进度与鼓励语；托盘常驻、关闭即隐藏、开机自启。详见 [使用指南](docs/usage.md#成长看板)。
- **米家联动与电视投屏**：小爱音箱播报打卡提醒、成功、新勋章与计时提醒；自动关电视；到点把今日打卡情况以 4K 视频投到小米/红米电视。详见 [设备联动](docs/devices.md)。
- **智能助手**：接入任意 OpenAI 兼容模型，提供成长总结、主动提醒、长期记忆、成长洞察、作品点评、作业检查、上学提醒与书桌检查。详见 [智能助手](docs/assistant.md)。
- **本地数据与隐私**：全部数据写入本机 SQLite，离线可用；API Key 加密保存，作品与作业图片默认不上送。详见 [数据与架构](docs/data-and-architecture.md)。

## 快速开始

需要 Node.js ≥ 22.5（`node:sqlite` 单元测试与 better-sqlite3 版本要求）。

```bash
npm install
npm run dev        # Electron 开发模式（热更新）
npm run dev:web    # 纯浏览器预览：http://localhost:5180
npm run dist       # 生成 Windows 安装包
```

Electron 下载较慢时可先设置 `$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"`。

首次启动自带示例孩子、打卡记录与勋章规则；家长 PIN 默认 `1234`，进入家长中心后可在「设置」中修改。完整命令、测试、目录结构与 Android 构建见 [开发与构建](docs/development.md)。

## 文档

| 文档 | 内容 |
| --- | --- |
| [功能详解](docs/features.md) | 产品定位、孩子端与家长端功能、勋章与兑换、记账本 |
| [使用指南](docs/usage.md) | 首次使用、家长模式、打卡、兑换、计时器、看板、托盘 |
| [史诗探险](docs/epics.md) | 古诗词与 Python 入门两部史诗的章节、玩法、称号与亲子确认 |
| [智能助手](docs/assistant.md) | 模型与隐私、总结、提醒、记忆、洞察、AI 工具 |
| [设备联动](docs/devices.md) | 小爱音箱、自动关电视、电视投屏、摄像头与书桌检查 |
| [开发与构建](docs/development.md) | 环境要求、命令表、目录结构、测试与扩展 |
| [数据与架构](docs/data-and-architecture.md) | 进程架构、数据流、SQLite 表与存储位置 |
| [打包与发布](docs/packaging.md) | 图标、安装包、开机自启、卸载与本地更新 |

更多文档见 [文档索引](docs/README.md)。

## 许可协议

个人、家庭等非商业用途可免费使用、复制、修改和分发；任何商业用途（含企业内部生产经营性使用、对外销售、集成到商业产品或服务、以 SaaS 方式提供）须事先取得版权持有人的书面授权。分发时须保留版权声明与本许可。完整条款见 [LICENSE](LICENSE)。

## 贡献与反馈

- 问题与建议：<https://gitee.com/xl_wenqiang/growbuddy/issues>
- 提交改动前请运行 `npm run typecheck` 与 `npm test`。
- 欢迎 Fork 后提交 Pull Request，请说明改动目的与影响范围；涉及界面的改动建议附上截图。
