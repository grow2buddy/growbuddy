# GrowBuddy 🌱（宝贝快长大）

> **GrowBuddy**｜书写专属成长史诗，慢慢解锁更好的自己

**GrowBuddy（宝贝快长大）** 是一套装在自己家电脑里、手机平板端直连、数据不出门的儿童成长打卡系统：孩子端管每天的课外习惯，家长端管规则和边界，一条打卡主线把时间管理、学习学情、作品留存、成长档案、勋章兑换、零花钱记账、史诗闯关、智能硬件和智能家居串起来。

它解决的是一个很具体的家庭问题：**孩子知道该做什么，却坚持不下来；家长知道要鼓励，却天天催成了对抗。** GrowBuddy 不加第三张打卡表，而是让「做到」这件事变得看得见、有回响——

- **一眼知道今天做什么**：工作日到点，电脑自动全屏亮起今日清单，同一份清单投到客厅电视；孩子点几下大按钮，阅读、运动、整理房间就算完成。
- **做完马上有回响**：彩带庆祝、勋章进度、连续天数、宠物升级，反馈即时发生；奖励来自现实生活，不靠网游化的数值刺激。
- **坚持下来有故事**：古诗词、星空、Python、智能硬件与「同一轮月亮下」五部史诗，把知识拆成一关一关的亲子任务，孩子讲给家人听、家长点亮，才算真的完成。
- **几年之后有痕迹**：作品、录屏、勋章、目标，加上家长记下的第一次、奖状、身高视力，自动汇成一条成长时间线。
- **学习也不再散着**：作业拍照记下、完成后留档，可顺手勾上写作业打卡；小芽给鼓励式点评，家长补批阅与等级。成绩可录入或拍成绩单识别，知识点按 FSRS 排下次复习，学情只在本机算。
- **每天有一句话垫底**：学习页、打卡首页、成长看板和电视投屏各挂一句名人名句或格言，带出处、能换一句；同一天四个位置互不重复，孩子问「这是谁说的」就是一次对话。
- **给出奖励也有边界**：勋章折算成屏幕时间、内置游戏、实物或一次出游，有库存和兑换上限，家长输密码确认。

三条原则贯穿始终：**打卡聚焦课外与日常**（阅读、运动、习惯、家务、才艺、动手创造；作业与成绩单独成体系，不混进勋章竞赛）；**家长始终握着开关**（PIN 保护、代打卡、补记、规则修改都留痕）；**数据留在本机**（SQLite 离线可用，作品、作业与录屏默认不上传）。

适合家里有一到两个小学生、想少吼两句、又愿意把屏幕时间变成「自己挣来的」的家庭。桌面端（Windows / macOS）、Android 手机平板轻量端、家庭电视大屏，手机可局域网直连，也可通过自建云端中继与电脑同步。

- 项目地址：<https://gitee.com/growbuddy/growbuddy>
- GitHub 镜像：<https://github.com/grow2buddy/growbuddy>
- 下载：Windows 安装包与 **macOS（苹果电脑）版本**均在 [GitHub Releases](https://github.com/grow2buddy/growbuddy/releases) 页面下载；macOS 请按芯片选择 Apple Silicon（arm64）或 Intel（x64）对应的 DMG。Android 安装包与公共资源见 [Gitee 发行版](https://gitee.com/growbuddy/growbuddy/releases)。
- 文档仓：<https://gitee.com/growbuddy/growbuddy-docs>（产品文档、设计稿、演示录制）
- 素材仓：<https://gitee.com/growbuddy/growbuddy-media>（诗词插画与朗读音频，主仓以 submodule 引用）
- 服务端仓：<https://gitee.com/growbuddy/growbuddy-server>（云端中继独立仓，与客户端共享同步协议层）
- 硬件仓：<https://gitee.com/growbuddy/growbuddy-hardware>（ESP32-S3 书桌终端固件、选型与蓝图）
- 发行清单仓：<https://gitee.com/growbuddy/growbuddy-releases>（每次发版的 artifacts.json 与校验脚本）
- 许可：个人、家庭等非商业用途免费，商业用途需事先授权（见 [LICENSE](LICENSE)）
- 问题反馈：<https://gitee.com/growbuddy/growbuddy/issues>

## 典型场景

| 场景            | 用起来是什么样                                                       |
| ------------- | ------------------------------------------------------------- |
| 放学回家          | 电脑自动全屏亮起今日清单，并把打卡情况投屏到电视；孩子点几下完成阅读、运动、整理房间，彩带庆祝，勋章进度往前走。      |
| 放学写作业         | 拍照记下老师布置的作业，完成后拍照留档，可顺手勾上写作业打卡；小芽给一段鼓励式点评，家长再补批阅与等级。          |
| 考完试 / 复习      | 拍一张成绩单自动识别多科成绩，录完就能看到趋势；作业和成绩里出现的知识点自动排好下次复习，学情全部在本机算。        |
| 阅读 / 练琴 / 看电视 | 点一下计时器就开始，屏幕上的浮条一直倒数；到点响铃、小爱音箱播报，看电视还能自动关机。                   |
| 周末下午          | 做手工、画画或编程小作品，拍照存进作品集；AI 能给作品点评，展示给家人还能拿作品类勋章。                 |
| 睡前半小时         | 闯一关「古诗」「星空」或「Python」史诗，讲给家人听，家长点「点亮」后才算完成并拿到史诗勋章。             |
| 零花钱           | 孩子用「记一笔」记录收入和支出，自动完成记账打卡、攒记账勋章；家长可代记和核对。                      |
| 周末兑换          | 孩子用攒下的勋章换屏幕时间、内置游戏、玩具或一次出游，家长输密码确认。                           |
| 跟着长大          | 用勋章在「商店 · 养成小屋」领养一只小宠物或种一棵植物，每天打卡它会跟着升级长大，还能喂食、浇水、玩耍陪它更开心。    |
| 家长复盘          | 小芽助手生成一周成长总结与洞察，主动提醒今天还没做的事；需要时点评作品、检查作业，或调用摄像头查看书桌、提醒孩子按时上学。 |

更多日常玩法见 [使用指南](https://gitee.com/growbuddy/growbuddy-docs/blob/main/usage.md#典型的一天)。

## 演示视频

| 打卡与庆祝                                                                 | 多孩子切换                                                                    | 计时器                                                                  |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| [![打卡演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/checkin.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/checkin.mp4) | [![多孩子演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/children.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/children.mp4) | [![计时器演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/timers.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/timers.mp4) |
| 一键打卡，彩带和勋章一起到来                                                        | 小满、小月各自独立的打卡与勋章                                                          | 阅读、练琴、兑换电视平板都能倒计时                                                    |

| 成长看板                                                              | 电视大屏                                                                      | 养成小屋                                                                              |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [![看板演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/board.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/board.mp4) | [![电视看板演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/tv-today.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/tv-today.mp4) | [![养成小屋演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/pets-levelup.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/pets-levelup.mp4) |
| 工作日到点全屏展示今日清单                                                     | 同一份清单投到电视，双孩子进度与阅读倒计时                                                     | 打卡攒经验，小猫升级换新形态                                                                    |

| 我的目标                                                              | 记账本                                                                 | 史诗闯关                                                              |
| ----------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [![目标演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/goals.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/goals.mp4) | [![记账演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/ledger.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/ledger.mp4) | [![史诗演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/epics.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/epics.mp4) |
| 长周期目标推进一格，自动算里程碑                                                  | 收入和支出记一笔，零花钱清清楚楚                                                    | 拼诗碑闯关，讲给家人听                                                       |

| Python 闯关                                                                | 勋章墙                                                                 | 勋章兑换                                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [![Python 演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/python.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/python.mp4) | [![勋章演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/badges.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/badges.mp4) | [![兑换演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/rewards.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/rewards.mp4) |
| 拼代码块写 Python，让比特开口说话                                                     | 已获得和未获得勋章一目了然                                                       | 勋章换屏幕时间、内置游戏，家长验证后生效                                                  |

| 我的作品与视频                                                           | 作品 AI 点评                                                                  | 小芽助手                                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [![作品演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/works.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/works.mp4) | [![作品 AI 点评演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/review.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/review.mp4) | [![小芽助手演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/assistant.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/assistant.mp4) |
| 作品照片和制作视频一起收藏                                                     | AI 看懂作品，给出亮点和下一步建议                                                        | 对话、今日建议、长期记忆与成长洞察都在本机                                                       |

| 成长档案                                                                  | 录屏与回看                                                                   | 家长中心                                                                  |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [![成长档案演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/growth.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/growth.mp4) | [![录屏演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/recorder.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/recorder.mp4) | [![家长中心演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/parent.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/parent.mp4) |
| 第一次、身体曲线与成长时间线一页看完                                                    | 整个屏幕或窗口一键录制并自动转 MP4                                                     | 长按进入，统一管理打卡、作品与数据                                                     |

| 作业与学习                                                                                | 成绩与学情                                                                           | 云端同步                                                                              |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [![记作业演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/study-homework.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/study-homework.mp4) | [![学情复习演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/study-stats.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/study-stats.mp4) | [![云端配对演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/sync-connect.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/sync-connect.mp4) |
| 记作业、完成打卡与 AI 点评连成一条学习记录                                                              | 知识点按 FSRS 复习，掌握度与下次日期即时更新                                                       | 电脑登录云端上线，手机配对后设备出现在列表                                                             |

| 习惯提醒 · 孩子端                                                                          | 手机端打卡                                                                           | 手机端收拾                                                                               |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [![习惯修复演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/habits-repair.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/habits-repair.mp4) | [![手机打卡演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/mobile-home.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/mobile-home.mp4) | [![手机收拾演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/mobile-habits.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/mobile-habits.mp4) |
| 袜子乱丢、玩具没收先给孩子时间自己收拾                                                                 | 手机上一点就完成，进度与电脑同步                                                                | 位置、该做什么、剩余时间都在手机清单里                                                                 |

| 方块大陆主题                                                                                        |
| --------------------------------------------------------------------------------------------- |
| [![方块大陆主题演示](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/theme-block-world.gif)](https://gitee.com/growbuddy/growbuddy-docs/raw/main/assets/demo/theme-block-world.mp4) |
| 打卡攒矿能挖碎片，九块拼齐把整个界面换成方块世界                                                                      |

> GIF 为静音预览，点击任意一张可播放完整 MP4。

## 功能亮点

- **多孩子与课外打卡**：每个孩子独立档案；把亲子阅读、户外运动、睡前刷牙、整理房间、练琴画画等日常场景做成一点即完成的大按钮打卡，另有动手创造作品打卡，支持每周目标与必打卡漏打扣章。详见 [功能详解](https://gitee.com/growbuddy/growbuddy-docs/blob/main/features.md#孩子档案与课外打卡)。
- **目标、作品与勋章**：长周期目标带里程碑，可绑定打卡自动推进；作品集支持展示给家人；14 类勋章规则自动颁发，勋章墙展示已获得、未获得与当前进度。详见 [功能详解](https://gitee.com/growbuddy/growbuddy-docs/blob/main/features.md#勋章系统)。
- **录屏与视频回放**：整个屏幕或应用窗口一键录制作品制作、打卡与史诗闯关，自动转 MP4 并生成封面；视频只存本机，可在「我的作品 · 视频」回看与展示给家人。详见 [功能详解](https://gitee.com/growbuddy/growbuddy-docs/blob/main/features.md#录屏与视频回放)。
- **成长档案**：家长中心集中记录人生第一次、优秀作文、奖状荣誉、身高体重与视力，支持自定义指标曲线与拍照自动识别；作品、勋章、史诗、目标与 AI 洞察自动汇成一条成长时间线。详见 [成长档案](https://gitee.com/growbuddy/growbuddy-docs/blob/main/growth.md)。
- **作业与学习**：按学段与学科记录作业，支持拍照、文字或语音录入，历史作业可一键回填、也能连续布置 3/5/7 天；完成后拍照留档，AI 点评除了评语还给一句话讲解、3 道口头练习与家长陪写提示，家长可补批阅与等级；成绩可手动录入或拍成绩单识别；知识点按 FSRS 安排复习并把同义写法归一，学情页用一张本周小结加知识点热力呈现，全部在本机计算；1440/1024/900 三种窗口与方块大陆皮肤下的排版各有布局用例守着。详见 [作业与学习](https://gitee.com/growbuddy/growbuddy-docs/blob/main/study.md)。
- **奖励兑换与记账本**：勋章按铜/银/金/彩虹等级折算兑换价值；实物、活动、屏幕时间与内置游戏奖励支持库存和兑换限制；记账本记录零花钱收支，并自动完成「记一笔」打卡。详见 [功能详解](https://gitee.com/growbuddy/growbuddy-docs/blob/main/features.md#奖励与兑换)。
- **养成小屋（宠物与植物）**：用勋章在商店领养小猫、小狗、兔子、小狐狸，或种下卷心菜、胡萝卜、小麦；2D 阶段立绘随打卡升级切换形态并保留轻量动效，每天可免费照顾 3 次提升心情。详见 [养成小屋](https://gitee.com/growbuddy/growbuddy-docs/blob/main/pets.md)。
- **主题世界与碎片商店**：把打卡攒成挖矿或种花——每天完成度换能量，挖到碎片，九块拼齐即可把整个孩子端换成《我的世界》质感的**方块大陆**或治愈绘本风的**萌宠花园**；两套世界各有术语、章节旅程与 24 小时试穿，家长可用 PIN 试看 5 分钟，全程不消耗也不售卖。详见 [主题与碎片商店](https://gitee.com/growbuddy/growbuddy-docs/blob/main/theme-and-fragments.md)。
- **内置游戏**：2048、贪吃蛇、五子棋、俄罗斯方块、数字华容道、扫雷、记忆翻牌全部离线运行，可按时间或局数兑换；时间模式联动计时器与托盘提醒，局数模式自动记录进度。详见 [使用指南](https://gitee.com/growbuddy/growbuddy-docs/blob/main/usage.md#内置游戏)。
- **通用计时器**：看电视、阅读、写作业、练琴、洗澡、刷牙等常用场景一点即开始；全局浮条显示倒计时，到点响铃并由小爱音箱播报，可自动关电视。详见 [功能详解](https://gitee.com/growbuddy/growbuddy-docs/blob/main/features.md#计时器)。
- **史诗探险**：内置「古诗词 · 诗境之旅」「星空探索 · 银河漫游」「Python 入门 · 代码魔法师」「智能硬件 · 家里的发明家」与「同一轮月亮下 · 世界史认出九十六个人」，拼诗碑、配画面、连星图、拨月相、拼代码块、接 ESP32 装置、认人闯关等玩法；孩子讲给家人听、由家人点亮后才计完成并发放史诗勋章。详见 [史诗探险](https://gitee.com/growbuddy/growbuddy-docs/blob/main/epics.md)。
- **家长中心**：18 个管理页签，家长 PIN 保护；支持代打卡、按日期补记、作业与成绩管理、目标管理、记账代记、习惯提醒、勋章规则与勋章调整。详见 [功能详解](https://gitee.com/growbuddy/growbuddy-docs/blob/main/features.md#家长中心功能矩阵)。
- **成长看板与桌面体验**：工作日到点在本应用前台时自动全屏展示今日清单、连续天数、周进度与鼓励语（窗口收起到托盘或用户在用其他软件时不会自动弹出）；托盘常驻、关闭即隐藏、开机自启。详见 [使用指南](https://gitee.com/growbuddy/growbuddy-docs/blob/main/usage.md#成长看板)。
- **米家联动与电视投屏**：小爱音箱播报打卡提醒、成功、新勋章与计时提醒；自动关电视；到点把今日打卡情况以 4K 视频投到小米/红米电视。详见 [设备联动](https://gitee.com/growbuddy/growbuddy-docs/blob/main/devices.md)。
- **GrowBuddy 首页与每日小结**：孩子端落地页就是和小芽的对话首页——顶栏显示资产，今日安排卡片化，五张快捷提问一点即问，孩子可以点选让它打卡、开计时、记账、兑换（只给候选，孩子点了才记上）。每天第一次进来，小芽先说一段**近七天打卡小结**：今天还剩几项、这几天打了几次、最稳的是哪一项、和上一个七天比是多是少、本周周目标完成几项；由本地数据算出、不调模型，离线也出，同一天不重复，换孩子各算各的。桌面与手机同一套口径。详见 [GrowBuddy（小芽主页）](https://gitee.com/growbuddy/growbuddy-docs/blob/main/buddy.md)。
- **小芽助手**：接入任意 OpenAI 兼容模型，支持自然语言对话，可直接让小芽新建提醒、任务与记忆，并逐条撤销；同时提供成长总结、主动提醒、长期记忆、成长洞察、作品点评、作业检查、上学提醒，还能调用摄像头做书桌检查。v1.18 起「今日动态」顶部新增灰度「成长教练」卡片：本地规则发现值得做的小动作，模型只写一句有数据依据的建议，可一键采纳为任务或提醒。v1.24 起孩子端的小芽也会每天第一次露面时报一次小结（气泡一句短话 + 语音念一遍），受静音、免打扰与每日主动说话次数控制。详见 [小芽助手](https://gitee.com/growbuddy/growbuddy-docs/blob/main/assistant.md) 与 [小芽全局伙伴](https://gitee.com/growbuddy/growbuddy-docs/blob/main/sprout.md)。
- **本地数据与隐私**：全部数据写入本机 SQLite，离线可用；API Key 加密保存，作品与作业图片默认不上送。详见 [数据与架构](https://gitee.com/growbuddy/growbuddy-docs/blob/main/data-and-architecture.md)。
- **各端自动更新**：Windows、macOS 与 Android 优先读取 Gitee 最新发行版，自动下载并校验安装包；Windows 确认后覆盖重启，Android 走系统安装确认，macOS 引导 DMG 拖放替换。详见 [使用指南](https://gitee.com/growbuddy/growbuddy-docs/blob/main/usage.md#应用更新电脑) 与 [手机与平板端](https://gitee.com/growbuddy/growbuddy-docs/blob/main/mobile.md#应用更新)。

## 快速开始

需要 Node.js ≥ 22.5（`node:sqlite` 单元测试与 better-sqlite3 版本要求）。

```bash
npm install
npm run dev        # Electron 开发模式（热更新）
npm run dev:web    # 纯浏览器预览：http://localhost:5180
npm run dist       # 生成 Windows 安装包
npm run dist:mac   # 生成 macOS 安装包（dmg/zip，需在 Mac 上执行）
```

Electron 下载较慢时可先设置 `$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"`。

首次启动自带示例孩子、打卡记录与勋章规则；家长 PIN 默认 `1234`，进入家长中心后可在「设置」中修改。完整命令、测试、目录结构与 Android 构建见 [开发与构建](https://gitee.com/growbuddy/growbuddy-docs/blob/main/development.md)。

> 技术栈：Electron + React + TypeScript，数据保存在本机 SQLite（`growup.db`），可打包 Windows 与 macOS 安装包。手机 / 平板使用独立的轻量应用（和小芽聊天、打卡、作品、记账、勋章兑换、动态），通过局域网直连或自建云端中继和电脑同步。

## 文档

| 文档                                     | 内容                                                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| [功能详解](https://gitee.com/growbuddy/growbuddy-docs/blob/main/features.md)               | 产品定位、孩子端与家长端功能、勋章与兑换、记账本                                                                                                                   |
| [使用指南](https://gitee.com/growbuddy/growbuddy-docs/blob/main/usage.md)                  | 首次使用、家长模式、打卡、兑换、计时器、看板、托盘、电脑应用更新                                                                                                           |
| [养成小屋](https://gitee.com/growbuddy/growbuddy-docs/blob/main/pets.md)                   | 用勋章领养宠物与植物、打卡成长、照顾限次与心情、2D 阶段立绘与美术资源                                                                                                         |
| [史诗探险](https://gitee.com/growbuddy/growbuddy-docs/blob/main/epics.md)                  | 五部史诗总览、章节规模、亲子确认与重置；另见 [古诗词](https://gitee.com/growbuddy/growbuddy-docs/blob/main/epic-poetry.md)、[星空探索](https://gitee.com/growbuddy/growbuddy-docs/blob/main/epic-star.md)、[Python 入门](https://gitee.com/growbuddy/growbuddy-docs/blob/main/epic-python.md)、[智能硬件](https://gitee.com/growbuddy/growbuddy-docs/blob/main/epic-hardware.md)、[同一轮月亮下](https://gitee.com/growbuddy/growbuddy-docs/blob/main/同一轮月亮下-落地说明.md) |
| [成长档案](https://gitee.com/growbuddy/growbuddy-docs/blob/main/growth.md)                 | 记录分类（第一次/优秀作文/奖状）、身体数据与曲线、拍照识别、自动时间线                                                                                                       |
| [作业与学习](https://gitee.com/growbuddy/growbuddy-docs/blob/main/study.md)                 | 学段与学科、作业录入（语音 / 常用作业 / 连续布置）与完成、AI 点评与结构化动作、老师批阅、成绩录入与成绩单识别、知识点复习与归一、学情周报与热力                                                                                             |
| [小芽助手](https://gitee.com/growbuddy/growbuddy-docs/blob/main/assistant.md)              | 模型与隐私、对话、总结、提醒、记忆、洞察、AI 工具                                                                                                                 |
| [设备联动](https://gitee.com/growbuddy/growbuddy-docs/blob/main/devices.md)                | 小爱音箱、自动关电视、电视投屏、摄像头与书桌检查                                                                                                                   |
| [家庭电视大屏](https://gitee.com/growbuddy/growbuddy-docs/blob/main/tv.md)                   | 电视端连接、五个页面（原生界面）、遥控器操作与排错                                                                                                                        |
| [手机与平板端](https://gitee.com/growbuddy/growbuddy-docs/blob/main/mobile.md)               | 独立轻量应用、配对、双通道同步、离线与打包                                                                                                                      |
| [云端同步服务器](https://gitee.com/growbuddy/growbuddy-docs/blob/main/server.md)              | 账号与中继架构（少量功能数据落库）、Docker 部署、接口与安全运维                                                                                                                    |
| [开发与构建](https://gitee.com/growbuddy/growbuddy-docs/blob/main/development.md)           | 环境要求、命令表、目录结构、测试与扩展                                                                                                                        |
| [数据与架构](https://gitee.com/growbuddy/growbuddy-docs/blob/main/data-and-architecture.md) | 进程架构、数据流、SQLite 表与存储位置                                                                                                                     |
| [打包与发布](https://gitee.com/growbuddy/growbuddy-docs/blob/main/packaging.md)             | 图标、安装包、各端自动更新、Gitee 发行清单、开机自启与本地更新                                                                                                         |

更多文档见 [文档索引](https://gitee.com/growbuddy/growbuddy-docs/blob/main/README.md)。

## 招募伙伴

GrowBuddy 的史诗不是一次性内容：每一关的玩法、诗句与拼音标注、天文数据与星图、Python 知识点、诗人卡、星图收集册和亲子确认流程，都需要长期打磨。欢迎愿意一起把它做扎实的伙伴加入。

### 史诗专项

目前已上线五部史诗（古诗词、星空探索、Python、智能硬件、同一轮月亮下），城市规划、商业经营、历史推演仍在按文档逐首开发。可以按整部史诗认领，也可以按专长参与其中一层。

**按史诗认领**

- **古诗词 · 诗境之旅（已上线）**：关卡扩充、诗句校勘、拼音多音字、诗人卡与点读体验。
- **Python 入门 · 代码魔法师（已上线）**：积木白名单、执行动画、调试怪兽与关卡扩充。
- **星空探索 · 银河漫游（已上线）**：月相与轨道模拟数据、星图连线、天文事实审校。
- **城市规划 · 小小城市设计师**：街区搭建指标、隐患搜寻、儿童友好城市案例。
- **商业经营 · 小掌柜大冒险**：定价与利润模型、摊位布局、记账本联动。
- **历史推演 · 时空侦探**：时间线排序、文物修复、因果连线、史实审校。
- **智能硬件 · 家里的发明家（已上线）**：ESP32 装置、传感器、米家联动、AI 安全、开源造物 B 轨道与家庭发布会。 *专属成长打卡的智能硬件也即将上线噢！*
- **同一轮月亮下 · 世界史认出九十六个人（已上线）**：十二册读本、24 个「同一时刻」认人关（三行谜面 + 反转行、三档提示与时间粮）、人名/小年/真假图鉴馆与历史人物卡，欢迎历史老师参与史实审校。

**按专长参与**

| 方向         | 具体内容                                                                          | 适合谁               |
| ---------- | ----------------------------------------------------------------------------- | ----------------- |
| 玩法模板开发     | 拼合、排序、归类、配对、找一找、参数模拟、布局搭建、路径规划、节奏点击、流程连线、代码块、创作画布、动画分镜共 13 种模板；同一模板换皮肤复用到不同史诗 | 前端 / Phaser 场景开发者 |
| 关卡内容与分镜    | 关卡数据、任务卡、分层提示、2–4 幕分镜脚本与章节皮肤配置                                                | 内容策划、语文/科学/历史老师   |
| 学科审校与融合章   | 诗词原文、天体数据、史实年代、商业模型、代码输出的事实核对；融合章至少 3 门学科的组合设计                                | 各学科老师、爱好者         |
| 亲子确认与家长体验  | 「讲给家人听」待确认、家长点亮、代玩补记、史诗重置与家长端试玩预览                                             | 家长、交互设计师          |
| 成就与规则设计    | 学段开放、隐藏关解锁、称号、诗人卡、收集品与勋章发放去重规则                                                | 产品、测试             |
| 内容包与校验     | 内容包结构、白名单校验、版本兼容、家长导入与试玩预览                                                    | 开发者、测试            |
| 美术、音频与素材许可 | 诗境、星空、城市、商铺、档案、代码 6 套皮肤，角色与 UI 九宫格、音效，以及第三方素材来源与许可登记                          | 插画、动效、音频          |
| 朗读、拼音与无障碍  | 点读、整首朗读、语速与多音字标注；键盘可操作、触屏热区不小于 44px、减少动效                                      | 播音/语文老师、无障碍       |
| AI 画画与内容安全 | AI 底图生成、Provider 适配、提示词过滤与图片安全检测、离线降级                                         | AI 工程、安全          |
| 智能硬件与家庭项目  | ESP32 装置清单、米家设备联动、接线与安全说明、家庭发布会流程                                             | 硬件 / 创客           |
| 试玩与学段验收    | 每个学段至少 3 个孩子试玩，记录首次过关用时、提示次数、是否主动重玩、家长是否愿意提交作品                                | 家长、小学/初中老师，无需开发经验 |
| 性能与多端适配    | 场景性能与帧率、低端设备降级、Android 平板横屏、单关资源体积预算                                          | 性能 / 跨端开发者        |
| 维护与回归      | 关卡可达成性、Blockly / Skulpt / Phaser / 拼音库升级后的回归、文档中的关卡数量与称号同步                    | 测试、开发者            |

### 全项目方向

- 打卡、目标、勋章、兑换与记账的规则设计和文案
- 小芽助手提示词与工具、作品 AI 点评
- 小爱音箱、电视投屏、摄像头、录屏等设备联动
- Android 平板适配、打包与发布
- 文档、新手引导与演示素材

### 参与方式

- 邮箱：`codelove1314@live.cn`
- 也欢迎直接在 [Issues](https://gitee.com/growbuddy/growbuddy/issues) 留言说明想参与的方向。

### 上手建议

1. 先用 `npm run dev:web` 玩一遍史诗，或按 [开发与构建](https://gitee.com/growbuddy/growbuddy-docs/blob/main/development.md) 跑 Electron 开发模式。
2. 阅读 [史诗探险](https://gitee.com/growbuddy/growbuddy-docs/blob/main/epics.md) 与 [开发与构建 · 扩展指南](https://gitee.com/growbuddy/growbuddy-docs/blob/main/development.md#扩展指南)。
3. 从 [Issues](https://gitee.com/growbuddy/growbuddy/issues) 挑一个开始，或先提交一份试玩反馈。

## 许可协议

个人、家庭等非商业用途可免费使用、复制、修改和分发；任何商业用途（含企业内部生产经营性使用、对外销售、集成到商业产品或服务、以 SaaS 方式提供）须事先取得版权持有人的书面授权。分发时须保留版权声明与本许可。完整条款见 [LICENSE](LICENSE)。

## 贡献与反馈

- 问题与建议：<https://gitee.com/growbuddy/growbuddy/issues>
- 提交改动前请运行 `npm run typecheck` 与 `npm test`。
- 欢迎 Fork 后提交 Pull Request，请说明改动目的与影响范围；涉及界面的改动建议附上截图。
