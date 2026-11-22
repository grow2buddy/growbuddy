# GrowBuddy 🌱（宝贝快长大）

> **GrowBuddy**｜书写专属成长史诗，慢慢解锁更好的自己

**GrowBuddy**是面向家长 + 孩子双端、部署在自家电脑上、数据优先本地存储的课外成长打卡系统；以打卡任务为主线，串联时间管理、成长叙事、成果留存、激励兑换、零花钱财商启蒙、智能家居联动，用习惯记忆 + 个性化史诗故事做软引导，不靠网游化强刺激，服务孩子课外自律、兴趣、身心健康发展。

- 项目地址：<https://gitee.com/xl_wenqiang/growbuddy>
- 许可：个人、家庭等非商业用途免费，商业用途需事先授权（见 [LICENSE](LICENSE)）
- 问题反馈：<https://gitee.com/xl_wenqiang/growbuddy/issues>

## 典型场景

| 场景 | 用起来是什么样 |
| --- | --- |
| 放学回家 | 电脑自动全屏亮起今日清单，并把打卡情况投屏到电视；孩子点几下完成阅读、运动、整理房间，彩带庆祝，勋章进度往前走。 |
| 阅读 / 练琴 / 看电视 | 点一下计时器就开始，屏幕上的浮条一直倒数；到点响铃、小爱音箱播报，看电视还能自动关机。 |
| 周末下午 | 做手工、画画或编程小作品，拍照存进作品集；AI 能给作品点评，展示给家人还能拿作品类勋章。 |
| 睡前半小时 | 闯一关「古诗」或「Python」史诗，讲给家人听，家长点「点亮」后才算完成并拿到史诗勋章。 |
| 零花钱 | 孩子用「记一笔」记录收入和支出，自动完成记账打卡、攒记账勋章；家长可代记和核对。 |
| 周末兑换 | 孩子用攒下的勋章换屏幕时间、玩具或一次出游，家长输密码确认。 |
| 家长复盘 | 智能助手生成一周成长总结与洞察，主动提醒今天还没做的事；需要时点评作品、检查作业，或调用摄像头查看书桌、提醒孩子按时上学。 |

更多日常玩法见 [使用指南](docs/usage.md#典型的一天)。

## 演示视频

| 打卡与庆祝 | 多孩子切换 | 计时器 |
| --- | --- | --- |
| [![打卡演示](docs/assets/demo/checkin.gif)](docs/assets/demo/checkin.mp4) | [![多孩子演示](docs/assets/demo/children.gif)](docs/assets/demo/children.mp4) | [![计时器演示](docs/assets/demo/timers.gif)](docs/assets/demo/timers.mp4) |
| 一键打卡，彩带和勋章一起到来 | 小满、小月各自独立的打卡与勋章 | 阅读、练琴、兑换电视平板都能倒计时 |

| 我的目标 | 记账本 | 史诗闯关 |
| --- | --- | --- |
| [![目标演示](docs/assets/demo/goals.gif)](docs/assets/demo/goals.mp4) | [![记账演示](docs/assets/demo/ledger.gif)](docs/assets/demo/ledger.mp4) | [![史诗演示](docs/assets/demo/epics.gif)](docs/assets/demo/epics.mp4) |
| 长周期目标推进一格，自动算里程碑 | 收入和支出记一笔，零花钱清清楚楚 | 拼诗碑闯关，讲给家人听 |

| 勋章墙 | 勋章兑换 | 我的作品与视频 |
| --- | --- | --- |
| [![勋章演示](docs/assets/demo/badges.gif)](docs/assets/demo/badges.mp4) | [![兑换演示](docs/assets/demo/rewards.gif)](docs/assets/demo/rewards.mp4) | [![作品演示](docs/assets/demo/works.gif)](docs/assets/demo/works.mp4) |
| 已获得和未获得勋章一目了然 | 勋章换屏幕时间，家长验证后生效 | 作品照片和制作视频一起收藏 |

| Python 闯关 | 智能助手 | 作品 AI 点评 |
| --- | --- | --- |
| [![Python 演示](docs/assets/demo/python.gif)](docs/assets/demo/python.mp4) | [![智能助手演示](docs/assets/demo/assistant.gif)](docs/assets/demo/assistant.mp4) | [![作品 AI 点评演示](docs/assets/demo/review.gif)](docs/assets/demo/review.mp4) |
| 拼代码块写 Python，让比特开口说话 | 提醒、长期记忆与成长洞察都在本机 | AI 看懂作品，给出亮点和下一步建议 |

| 录屏与回看 | 成长看板 | 家长中心 |
| --- | --- | --- |
| [![录屏演示](docs/assets/demo/recorder.gif)](docs/assets/demo/recorder.mp4) | [![看板演示](docs/assets/demo/board.gif)](docs/assets/demo/board.mp4) | [![家长中心演示](docs/assets/demo/parent.gif)](docs/assets/demo/parent.mp4) |
| 整个屏幕或窗口一键录制并自动转 MP4 | 电视大屏轮播孩子的打卡与勋章 | 长按进入，统一管理打卡、作品与数据 |

> GIF 为静音预览，点击任意一张可播放完整 MP4。

## 功能亮点

- **多孩子与课外打卡**：每个孩子独立档案；把亲子阅读、户外运动、睡前刷牙、整理房间、练琴画画等日常场景做成一点即完成的大按钮打卡，另有动手创造作品打卡，支持每周目标与必打卡漏打扣章。详见 [功能详解](docs/features.md#孩子档案与课外打卡)。
- **目标、作品与勋章**：长周期目标带里程碑，可绑定打卡自动推进；作品集支持展示给家人；13 类勋章规则自动颁发，勋章墙展示已获得、未获得与当前进度。详见 [功能详解](docs/features.md#勋章系统)。
- **录屏与视频回放**：整个屏幕或应用窗口一键录制作品制作、打卡与史诗闯关，自动转 MP4 并生成封面；视频只存本机，可在「我的作品 · 视频」回看与展示给家人。详见 [功能详解](docs/features.md#录屏与视频回放)。
- **奖励兑换与记账本**：勋章按铜/银/金/彩虹等级折算兑换价值；实物、活动与屏幕时间奖励支持库存和兑换限制；记账本记录零花钱收支，并自动完成「记一笔」打卡。详见 [功能详解](docs/features.md#奖励与兑换)。
- **通用计时器**：看电视、阅读、写作业、练琴、洗澡、刷牙等常用场景一点即开始；全局浮条显示倒计时，到点响铃并由小爱音箱播报，可自动关电视。详见 [功能详解](docs/features.md#计时器)。
- **史诗探险**：内置「古诗词 · 诗境之旅」与「Python 入门 · 代码魔法师」，拼诗碑、配画面、拼代码块等玩法；孩子讲给家人听、由家人点亮后才计完成并发放史诗勋章。详见 [史诗探险](docs/epics.md)。
- **家长中心**：13 个管理页签，家长 PIN 保护；支持代打卡、按日期补记、目标管理、记账代记、勋章规则与勋章调整。详见 [功能详解](docs/features.md#家长中心功能矩阵)。
- **成长看板与桌面体验**：工作日到点自动全屏展示今日清单、连续天数、周进度与鼓励语；托盘常驻、关闭即隐藏、开机自启。详见 [使用指南](docs/usage.md#成长看板)。
- **米家联动与电视投屏**：小爱音箱播报打卡提醒、成功、新勋章与计时提醒；自动关电视；到点把今日打卡情况以 4K 视频投到小米/红米电视。详见 [设备联动](docs/devices.md)。
- **智能助手**：接入任意 OpenAI 兼容模型，提供成长总结、主动提醒、长期记忆、成长洞察、作品点评、作业检查、上学提醒，还能调用摄像头做书桌检查。详见 [智能助手](docs/assistant.md)。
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

> 技术栈：Electron + React + TypeScript，数据保存在本机 SQLite（`growup.db`），可打包 Windows 安装包，也可构建 Android 平板版。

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
