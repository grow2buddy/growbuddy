# gb-rlcd 固件（最小闭环）

> **已归档（2026-12-16）**：v1 在真机上跑通过（打卡、阅读、照片、配网），v2 改用 ESP-IDF 重做后冻结，本目录只作行为参考，不再修改。

GrowBuddy 作业钟的设备端固件，跑在 **微雪 ESP32-S3-Touch-RLCD-4.2B** 上。
只做一件事：**今天做没做、做了多久**。

---

## 它现在能做什么

- **界面全中文**：孩子名、今日累计、状态、按钮、提示都是中文，自带 GB2312 一级字 3755 个 + ASCII 共 3878 字形点阵字体。
- **换网不用插电脑**：配网模式开热点 `GrowBuddy-XXXXXX`，手机连上填 SSID/密码即可（详见「配网」一节）。
- 屏幕常显：当前孩子、当前时间、今天累计分钟数、状态、本段时长。
- **短按侧键 KEY** → 开始计时；再短按 → 暂停；再短按 → 继续。
- **屏幕上两个触摸大按钮**（400×300 底部，各 176×58）：
  - 左键：`开始` → `暂停` → `继续`，跟侧键完全等价；
  - 右键：`结束`，等价于长按侧键 2 秒，结算本段。
  - 触摸控制器是 CST836U（I2C，板级库已注册成 LVGL indev），按钮不走图形库的按下变色效果——这块屏一次更新就整屏重刷，按下变色会让整屏闪一下。
- **长按左上角孩子名 0.7 秒 → 切到下一个孩子**：列表来自电脑端 `/children`，切人时如果正在计时会先把这一段结算给原孩子，再切过去，避免记错账。
- **长按 KEY 满 2 秒** → 结束本段，把这一段分钟数记进当日累计，屏上显示 `+N MIN` 并停留 4 秒。
- 单段不足 60 秒直接丢弃，不进账（防误触）。
- 联网后每 45 秒向电脑端拉一次 `/state?child=<id>`，用电脑的 `serverTime` 校时（差值 >90 秒才写 RTC）；同时把当天累计分钟数对齐成电脑端那个孩子的值。
- 每次结束产生一条 `checkin` 事件（payload 带 `childId`），先进本地队列，再按 3 秒间隔补传，断网也不丢。

## 中文字体怎么来的

- 源字体 `C:\Windows\Fonts\simhei.ttf`（黑体），用 `lv_font_conv` 生成 16px / 20px 两档 1bpp 点阵，字符集是 GB2312 一级汉字 3755 个 + **ASCII 0x20–0x7E（95 个，含空格、数字、`%`）** + 常用中文标点，实测共 3878 个字形。
- **坑（2026-12-11 踩过）**：第一版字符集只有汉字 + 全角标点，漏了 ASCII，结果「已连接 78%」「本段 -- 分钟」「侧键2秒」里所有数字、空格、`%` 全显示成空心方块。中文字体必须显式把 ASCII 加进去，LVGL 默认没有 fallback 字体。
- 生成脚本：`hardware/tools/gen-cjk-font.cjs`，产物是 `firmware/gb-rlcd/src/gb_font_16.c`、`gb_font_20.c`（生成物不进 git，固件目录已整体忽略）。
- 只有 1bpp：中文在小字号下没有灰阶，笔画靠点阵直接表现，远看够清楚；大号数字仍用 LVGL 自带 montserrat 48。
- 想换字重/字号就改脚本里的 `SIZES` 重跑，注意每加一档约涨 150KB flash。
- 覆盖率自查：把固件里所有非 ASCII 字符按 GB2312 编码对比生成集，352 个字符里只有 3 个缺字形，而且都在注释里（「」渲），界面上不会出现方块；ASCII 侧由 `range_start=32, range_length=95` 的 cmap 覆盖。

## 上机实拍修正（2026-12-11 第二轮）

- 用户拍照反馈：中文、时间、按钮都对，但状态行「已连接」后面的电量、「本段 … 分钟」里的数字、底部「侧键2秒」的 2 都是空心方块。
- 根因：字符集漏 ASCII（见上一节）。补上 0x20–0x7E 后重新生成字库、重编、烧写，Flash 从 1,705,607 → **1,708,687（54%）**，只多 3KB。
- 顺手把 `info` 加了一行 `now=YYYY-MM-DD HH:MM state=XXX`，并把 RTC 那行日志改成打印「实际生效时间」——原来打的是校正前的旧 RTC 值，很容易误判成对时失败。

## 它现在还不能做什么（诚实清单）

- **断网时孩子名单是旧的**：断网时沿用上一次存进 NVS 的名单，名单为空则显示"未选择"。
- **不显示秒**：这块屏是整屏重刷（`bsp_display_flush` 里 `(void)area;` 忽略刷新区域，`LV_DISPLAY_RENDER_MODE_FULL`），秒级刷新会明显闪。所以界面只在分钟变化时改文本。
- **已接后端**：电脑端已有 `GET /state`、`GET /children`、UDP 8788 应答、打卡 `minutes` 累加（v29 迁移）。但要电脑端 App 里**开启家庭桥**，设备才可能从 `WIFI` 走到 `PAIRED`。

## 真机验证结果（2026-12-11，已跑通）

- 板子 MAC `e8:f6:0a:a6:69:f4`，设备号取 MAC 低 3 字节 = **`A669F4`**，`link` 状态 `0=无WiFi / 1=有WiFi未配对 / 2=已配对`。
- 实测：`link=2`，`/state ok serverTime=... minutes=...`，串口 `info` 回 `date=2026-12-11 today=N min link=2 queued=0`。
- 验证方法（无需按按键）：串口发 `sim 8` → 板子累加并上报 → 电脑端 `/state` 的 `minutes` 同步涨 8 → 板子 45 秒内回读到同样的数。
- **踩过的坑**：`WiFi.macAddress()` 在 `WiFi.mode()` 之前调用返回全 0，导致设备号全是 `000000`；`ESP.getEfuseMac()` 的字节序是**低位对应 MAC[0]**，取 MAC[3..5] 要用 `chip>>24 / >>32 / >>40`。

## 中文界面 + 切孩子（2026-12-11 已上机验证）

- 编译占用 **1,705,607 bytes（54%）**，加字体比原版多约 311KB，app 分区 3MB 够用。
- 串口实测：`kids` 回 3 个孩子（东东 / 小提提 / 测试）；`tap 2` 切到小提提，`/state ok minutes=0`；`sim 3` 上报后电脑端 `/state?child=小提提` 变成 3，东东仍是 0——**两个孩子的账完全分开**。
- 计时中切换（RUN 状态按 `tap 2`）：先打印 `finish 2 s`（不足 60 秒丢弃），再 `切到 测试`，没有把一段记到别人头上。
- 换人长按阈值：LVGL 9 没有 `lv_obj_set_long_press_time`，长按时长是 per-indev 的，改用 `lv_indev_set_long_press_time(bsp_display_get_input_dev(), 700)`。

## 配网（SoftAP 网页，2026-12-11 已上机验证）

**什么时候进配网模式**

- 开机发现 NVS 里没有 SSID；
- 存了 SSID，但开机 20 秒还连不上（换过路由器/改过密码）；
- 串口敲 `ap`。

**怎么配**

1. 板子开热点 `GrowBuddy-A669F4`（= `GrowBuddy-` + 设备号），密码 `growbuddy2026`。
2. 手机/电脑连这个热点，浏览器会自动弹配网页（captive portal）；没弹就手动开 `http://192.168.4.1/`。
3. 页面里 WiFi 名称是从扫描结果里挑（同一个名字的多个 BSSID 已去重、按信号强弱排序），也可以直接手输；填密码，点「保存并重启」。
4. 板子写 NVS → 重启 → 连新网络。屏幕在配网期间显示：状态「配网中」、`连热点 GrowBuddy-A669F4`、`浏览器打开 192.168.4.1`，右上角是「配网」。

**实测**：串口 `ap` → PC 扫到 `GrowBuddy-A669F4` → 连上拿到 `192.168.4.2` → `GET /` 返回配网页（列出 Lys1314 / 1901 / HUAWEI-1B9Y20 三个去重后的网络，默认值预填当前 SSID）→ `POST /save` 交同样的账号密码 → 返回「已保存」→ 板子自动重启 → 重连回 `Lys1314`、重新配对、`/state ok`。全程 PC 的以太网没断。

**为什么不用屏上输密码**：400×300、没有键盘，滚轮选字符输 12 位密码体验极差；手机填表 20 秒解决。

> 加 `WebServer` + `DNSServer` 后 Flash 从 1,708,687 → **1,748,811（55%）**，多 40KB，仍有 1.4MB 余量。

## 配对流程（两步，不用在板子上输码）

1. 板子开机、连上 WiFi，会每 2.5 秒往 `255.255.255.255:8788` 广播
   `{"gb":"hello","dev":"A1B2C3","fw":1}`。
2. 电脑端 App 打开「家庭桥」并点「生成配对码」，窗口内收到 hello 就配好，
   回一包 `{"gb":"bridge","port":8787,"token":"...","child":"哥哥"}`，板子存进 NVS。
3. 之后板子重启会带着旧 token 喊一声，电脑端认令牌直接放行，不需要再点配对。

> 板子没法输入 6 位码，所以默认 hello 不带 `code`，靠「配对窗口只在人工点击后开 2 分钟」来兜底。
> 想强制校验就在串口写一次 `code 123456`，之后 hello 带上它，电脑端必须对得上。

## 串口配置（115200）

| 命令 | 作用 |
| --- | --- |
| `wifi <SSID>\|<密码>` | 存进 NVS 并重启（无头备用通道） |
| `ap` | 进 SoftAP 配网模式（热点 `GrowBuddy-XXXXXX`，密码 `growbuddy2026`） |
| `reboot` | 立即重启（配网模式没有「退出」，重启即回正常模式） |
| `time 2026-12-10 21:30` | 对时（写 RTC，按北京时间理解） |
| `code 123456` | 强制配对码校验（默认不校验，靠配对窗口兜底） |
| `child 哥哥` | 存孩子名（对齐电脑端） |
| `token <43字符>` | 手工写入设备令牌（等于跳过自动配对，用于无头调试） |
| `act act_homework` | 指定上报的活动 ID，默认就是 `act_homework`（写作业） |
| `sim 8` | 调试用：模拟计时 8 分钟并立刻上报，不碰按键 |
| `tap 0` / `tap 1` / `tap 2` | 调试用：等效点屏幕左键（开始/暂停/继续）/右键（结束）/长按孩子名（切换） |
| `kids` | 列出电脑端给的孩子名单（编号 + 名字 + id） |
| `kid 1` | 直接切到第 1 个孩子（编号看 `kids`） |
| `info` | 打印当前日期、今日分钟、链路状态、队列长度 |
| `help` | 列命令 |

或者直接跑 `hardware\tools\wifi-config.ps1 -Ssid "..." -Password "..."`。

## 时间的两条约定（踩过坑）

- RTC 里存的是**北京时间**的墙钟值。
- 内部 epoch 是**真 UTC 秒**，所以 `gb_make_epoch()` 要减 8 小时，显示端统一 `+8h` 再 `gmtime_r`。
- 首次开机会用固件编译时间给 RTC 兜底（RTC 比编译时间早/晚一天以上就判定没对过表），之后再被电脑端 `serverTime` 校正。

---

## 按键语义

| 动作 | 操作 | 结果 |
| --- | --- | --- |
| 开始 | IDLE 下短按 | RUN，从 0 开始累加 |
| 暂停 | RUN 下短按 | PAUSE，计时冻结 |
| 继续 | PAUSE 下短按 | RUN，接着累加 |
| 结束 | 任意状态长按 2 秒 | RESULT，本段入账 + 上报 |
| 丢弃 | RUN/PAUSE 下本段 < 60 秒即长按 | 不记账，回 IDLE |

长按判定用原始电平轮询（`bsp_button_get_pressed(BSP_BUTTON_ID_USER, ...)`），短按用 board_config 自带的消抖计数（`bsp_user_button_get_press_count()`）。两者读的是同一个 GPIO18。

---

## 阅读场景（短文打卡）

设备上的第二个场景：家长在电脑端挑好短文，孩子在这块屏上读，读完按「读完」记一次亲子阅读。

**版式**：屏上 **23 个汉字 × 10 行 = 一屏**（16px 字体，行距 20px）。分页在电脑端 `src/main/homebridge/readings.ts` 做，固件只负责把一屏文本贴上去——不在 MCU 上做中文排版。单篇上限按 **≤600 字（约 3 屏）** 规划，固件最多收 8 屏。

**入口与按钮**：主界面底部「读书」按钮进阅读页；页内四个按钮 `上一页 / 下一页 / 读完 / 返回`。最后一页再点「下一页」翻到下一篇（有的话），不会自动打卡——打卡必须显式点「读完」。阅读中按侧键 = 退出，不会误开作业计时。

**打卡**：按实际停留时长折算分钟（四舍五入，最少 1 分钟），活动固定为 `act_read`（亲子阅读），note 为 `read <标题>`。不写进「今日作业分钟」——`server.ts` 的 `NON_TIMER_ACTIVITIES` 把 `act_read` 排除在 `/state.minutes` 之外，否则屏上「今日 N 分钟」会被阅读时长灌水（这个 bug 实测出现过：读了 1 分钟，屏上显示今日 1 分钟）。

**接口**（家庭桥，`X-Device-Token` 同其他接口）：

| 接口 | 返回 |
| --- | --- |
| `GET /content/list` | `{"ok":true,"n":2,"items":[{"id","title","pages"}]}`，按当前绑定的孩子过滤 |
| `GET /content/item?id=&p=` | `{"ok":true,"title","total","page","chars","text"}`，`text` 已按 23×10 切好，换行是 `\n` |

正文里的 `"` 和 `\` 在电脑端就被替换成全角（固件用的是极简 JSON 解析，会被引号提前截断）。

**家长侧录入**（先给命令行，App 页面后面补）：

```powershell
cd 'E:\products\宝贝快长大'
node scripts/gbcontent.cjs list
node scripts/gbcontent.cjs add --title "蚂蚁搬家为什么" --file D:\短文.txt
node scripts/gbcontent.cjs add --title "给东东的" --file a.txt --child 东东   # 不加 --child 就是所有孩子可见
node scripts/gbcontent.cjs del 80ce69b5
```

内容存在 `%APPDATA%\GrowBuddy\readings.json`，家庭桥每次请求现读，**加完不用重启 App**，板子上返回再进「读书」就能看到。

**串口调试**：`read`（进阅读页）、`nx` / `pv`（翻页）、`rdone`（打卡）。

### 按键手感（2026-12-11 第三轮，实测数据）

用户反馈"点按钮反应很慢"，查下来是三个纯软件问题，都不是屏或触摸的问题：

1. **HTTP 每个请求白等 900ms**：`httpRequest()` 原来是"900ms 收不到新数据才退"，Node 的 `Connection: keep-alive` 下几乎每个请求都跑满。改成解析 `Content-Length`、收满即走。改后 `/content/list` + 2 页正文三个请求合计 **142ms**（≈45ms/请求）。
2. **翻页每次走一次网络**：`gb_read` 现在打开文章时把该篇所有页一次取回放内存（≤8 屏 ≈ 6KB），`nx`/`pv` 纯本地换文本；只有"翻到最后一页再按下一页"才会去取下篇。
3. **重绘被 500ms 节流吞掉**：`render()` 里 `now - lastRenderMs < 500` 会让按键后的立即重绘经常直接 return。改成 `GB_RENDER_EVERY_MS 400`，且按键分支先 `lastRenderMs = 0` 强制这一帧立刻画。

顺带修的**真 bug**：`gb_ui_read_show()` / `gb_ui_read_hide()` 是从主循环调的，原来没拿 `bsp_display_lock` 就改 LVGL 对象（其它界面都在锁内改），会和 LVGL 任务抢对象。现在自己加锁。

实测（串口 `info` / `tap 0` / `tap 1` 首字节回显）：主循环调度延迟 **18–160ms**，剩下的是 RLCD 整屏刷新的物理时间（这块屏 flush 忽略 area，任何文本变化都是整屏重刷，改不了）。

---

## 编译与烧写

```powershell
$acli='C:\Users\codel\bin\arduino-cli.exe'
$fqbn='esp32:esp32:esp32s3:USBMode=hwcdc,CDCOnBoot=cdc,FlashSize=16M,PSRAM=opi,PartitionScheme=app3M_fat9M_16MB'

# 编译（固定复用这个 build-path，别换目录，否则 LVGL 600+ 文件要重编 20 分钟）
& $acli compile --fqbn $fqbn --build-path C:\Users\codel\bin\buildgb `
    'E:\products\宝贝快长大\hardware\firmware\gb-rlcd'

# 烧写（板子开好机、插 USB 数据线，串口是 COM3）
& $acli upload -p COM3 --fqbn $fqbn --input-dir C:\Users\codel\bin\buildgb
```

串口日志 115200，所有输出带 `[gb]` 前缀。

## 依赖

- 核心 `esp32:esp32@3.3.12`
- 库：`lvgl 9.5.0`、`esp_lvgl_port 2.8.0`、`esp_lcd_touch 1.2.1`、`esp_lcd_touch_cst836u 1.0.0`、`board_config 1.0.0`、`esp_codec_dev`
- 库目录 `C:\Users\codel\Documents\Arduino\libraries`（含改过的 `lv_conf.h`）
- 微雪示例包：`C:\Users\codel\wshw\ESP32-S3-Touch-RLCD-4.2B-main`

## 关键引脚（board_config 已封装，改板才需要看）

KEY=GPIO18（低有效）｜BOOT=GPIO0｜电池 ADC=GPIO4（3 倍分压）｜I2C SDA=13 / SCL=14
RLCD：DC=5, TE=6, SCK=11, DIN=12, CS=40, RST=41｜TF：21/38/39｜屏 400×300 1bpp，SPI 40MHz

---

## 文件职责

| 文件 | 职责 |
| --- | --- |
| `gb-rlcd.ino` | 入口。起一个 16KB 栈的任务跑主循环，50ms 轮询一次 |
| `gb_app.cpp` | 状态机、计时累加、按键长短按判定、校时、记账与上报 |
| `gb_ui.cpp` | 400×300 单色布局。文本没变就不动控件，避免整屏重刷 |
| `gb_net.cpp` | WiFi STA、UDP 发现广播、`/state` 轮询、`/event` 上报、队列补传 |
| `gb_prov.cpp` | SoftAP 配网：扫描去重、热点、`http://192.168.4.1/` 表单页、captive portal、保存后重启 |
| `gb_read.cpp` | 阅读页：拉 `/content/list`、按页取 `/content/item`、翻页、读完按 `act_read` 打卡 |
| `gb_store.cpp` | Preferences（命名空间 `gbfw`）存凭据、当日累计、40 条待发队列 |

## 与电脑端的契约

设备广播 `255.255.255.255:8788`：

```json
{"gb":"hello","code":"482913","dev":"A1B2C3","fw":1}
```

电脑回：

```json
{"gb":"bridge","port":18787,"token":"<token>","child":"哥哥"}
```

> 端口来自电脑端 `settings.hardware.port`。默认写的是 8787，但本机 8787 被未知进程占用（`EADDRINUSE`），实际跑在 **18787**；板子以电脑端回的 `port` 为准，改端口不用重烧固件。

设备上报 `POST /event`（头带 `X-Device-Token`）：

```json
{"id":"evt-gb-A1B2C3-17","type":"checkin","at":"2026-12-06T19:43:02+08:00",
 "payload":{"uid":"homework","activityId":"act_homework","minutes":23,"note":"seg 19:20-19:43"}}
```

> `activityId` 从 NVS 的 `act` 读，默认 `act_homework`（电脑端「写作业」的真实 ID）；`uid` 固定 `homework`，只用于绑定查找。

设备轮询 `GET /state`，期望返回：

```json
{"child":"哥哥","childId":"child_xxx","date":"2026-12-06","serverTime":1765021382,"done":1,"total":2,"minutes":23,"streak":5}
```

`serverTime` 是 epoch 秒。设备用它校 RTC，并把 `minutes` 当作当天真实累计（电脑端为准，设备端自己记的只做离线兜底）。

设备拉孩子名单 `GET /children`：

```json
{"children":[{"id":"child_xxx","name":"东东"},{"id":"child_yyy","name":"小提提"}],"serverTime":1765021382}
```

切换孩子后，后续 `/state` 带 `?child=<id>`，上报的 payload 带 `childId`，电脑端就记到那个孩子名下。

## 下一步（按优先级）

1. 断电重启十次，确认 NVS 里的 WiFi/孩子/令牌不会丢（掉电写坏 NVS 是最怕的事）。
2. 阅读场景（`/content/list`、`/content/item/:id`）——字库已就位，短文可以上屏了。
3. 配网页加「恢复出厂」（清 NVS 凭据）按钮，换设备时省事。
## 三件硬能力落地（2026-12-12）

官方示例里那四处"值得抠"的东西，这轮全部拿过来并烧写实测。

### 1. SD 卡照片 → 1bpp（`gb_photo.cpp` + `src/tjpgd.c`）

官方 `photo_service.c` 依赖 `esp_new_jpeg`，Arduino 没有这个组件，换成 LVGL 自带的 TJpgDec（`src/tjpgd.c/.h` + 自写 `src/tjpgdcnf.h`，已剥掉 LVGL 依赖）。

流程照抄：`jd_prepare` 先探尺寸 → 按屏大小选 1/1、1/2、1/4、1/8 降采样 → `jd_decomp` 解出灰度 → 8×8 Bayer 有序抖动成 1bpp → 交给 `lv_image` 显示。画布 384×232（stride 48），四周留白等比居中。

踩到的三个坑（都写进代码注释了）：

- **`infunc` 会以 `buf == NULL` 调用**：TJpgDec 跳过不关心的段时只要求"前进 n 字节"，照着 `fread` 就会往空指针 memcpy，实测直接 `Guru Meditation / StoreProhibited`。必须自己实现跳过。
- **`JD_FORMAT 2`（灰度输出）在这个副本里不可用**：`jd_mcu_output` 并没有把 Y 写进 workbuf，出来是残值（实测灰度 `min=0 avg=0`）。改成 `JD_FORMAT 0`（RGB888），在输出回调里 `(77R+150G+29B)>>8` 转灰度，实测 `min=0 avg=142 max=255`。
- **别"先铺白再置位"**：整块填 0xFF 再按条件 `|=` 只会越置越白（实测黑色占比 0.0%）。改成逐行组进 rowbuf，白底与像素点在同一个循环里同时 set/clear。

实测：内置 208×152 测试图 → 43ms 解完并上屏；字符图能看到渐变、圆圈和"GB"字样。SD 挂载失败（无卡）走"没插卡或读不到卡"提示，不崩。

### 2. 提示音（`gb_sound.cpp`）

`bsp_audio_init` + `bsp_audio_codec_speaker_init` + 功放使能，24000Hz 单声道 16bit，缓冲放 PSRAM。音是程序生成的正弦，两端 8ms 淡入淡出避免爆音：

- `gb_sound_ok()`：880→1319Hz 双声上行，一段计时"正儿八经记上账"时响（太短的段不奖励）
- `gb_sound_ding()`：1047Hz 单声，阅读打卡用

### 3. 温湿度（`gb_sensor.cpp`）

`shtc3_init()` + `bsp_sensor_read_environment()`，30 秒读一次，整数上屏在「本段」那行右侧（`(250,120,134)` 右对齐）。实测 15℃ 57%。

### 4. 排版语言（沿用 `rlcd_ui\rlcd_app_header.c`）

- 主界面底部从一整条「读书」拆成 `读书(16,258,180,34)` + `照片(204,258,180,34)`
- 阅读页加页头分隔线 `(14,32,372,2)`，形成"页头 / 细线 / 正文 / 底排按钮"的分栏
- 照片页：顶部 `1/3  IMG_0012.jpg`，中间 384×232 图区，底排 `上一张 / 下一张 / 返回`

### 新增串口调试命令

| 命令 | 作用 |
| --- | --- |
| `ph` | 打开照片页（等价于点「照片」） |
| `phn` / `php` | 下一张 / 上一张 |
| `phc` | 退出照片页 |
| `phl` | 只做挂载+扫描，打印照片清单 |
| `pht` | 用内置测试图走同一条解码链路（无卡时验证用） |
| `phd` | 把当前 1bpp 缓冲按 8×8 打成字符图，核对抖动结果 |
| `env` | 读一次温湿度 |
| `beep` / `beep1` | 双声 / 单声提示音 |

### 还没验的

- **真卡上的照片**：本轮板子没插 TF 卡，`sdmmc_init_ocr` 超时，只验到"挂载失败"分支。插卡后跑 `phl` 看清单、`ph` 上屏、`phd` 核对抖动即可。
- **EXIF 旋转**没做：手机竖拍的照片会横着显示，需要读 EXIF Orientation 再转（下一步）。
- 屏上观感只能靠肉眼：RLCD 写不回来，`phd` 的字符图是远端唯一能自查的手段。

> 注：`src/gb_font_16.c`、`src/gb_font_20.c` 已删（生成物，与现役组件那份逐字节相同）。要重编本工程，先跑 `node hardware/tools/gen-cjk-font.cjs` 生成回来。
