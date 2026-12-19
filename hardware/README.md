# 硬件区

GrowBuddy 把「今天做没做、做了多久」搬到孩子书桌上，这件事试过四种形态、三份方案、六套代码。
到 2026-12-16，**只有一条线还在演进**：`firmware/gb-terminal/`（方案三 v2，已经上了「小芽」语音助手）。
其余方案与固件全部只读留档，统一收在 `archive/`。

## 当前在做什么

- 固件：`firmware/gb-terminal/` — ESP-IDF 6 + 官方 factory 骨架，单色 400×300 1bpp；已编译、已烧录、已上板，
  语音链路（唤醒「小鸭小鸭」→ PTT/免按 → 腾讯云 ASR → 模型 → TTS + 表情）真机跑通，业务口令与技术细节见固件仓内
  `firmware/gb-terminal/docs/小芽整合-进度.md`（该目录属独立固件仓，在本仓库里点不开）。
- 蓝图：`docs/hardware-terminal.md`（v2 完整产品文档）与 `docs/phase1-display-reminder.md`（第一阶段范围）。
  注意这两份写于 2026-12-12/13，带日期的历史状态以文内日期为准；当前进度以本文「当前在做什么」与固件仓的进度文档为准，phase1 顶部状态与 §14 实机验收记录已同步。
- 方案：固件仓内 `firmware/gb-terminal/docs/小智整合方案.md` — 小芽语音助手的完整方案与 M0–M6 里程碑（同样需在固件仓打开）。
- 选型：`docs/hardware-selection.md` — **一页结论**：为什么是这块板、另外两条路为什么淘汰、哪些坑别再试、什么情况下才该重新选型。
  原始推理在 `archive/v1-plans/` 的三份方案里，即使归档哪天被清掉，这一页仍能独立看懂。

## 目录

```
hardware/
├─ README.md                 ← 你正在看的索引
├─ docs/                     当前方案文档（三份，都是 v2）
│   ├─ hardware-selection.md       一页选型结论：为什么这块板、坑在哪、何时重选
│   ├─ hardware-terminal.md        v2 完整蓝图：8 项信息板、语音播报、电脑端设置、能力边界
│   └─ phase1-display-reminder.md  第一阶段范围：只做展示与提醒，2 个 App
├─ firmware/
│   └─ gb-terminal/          唯一的在演进固件（独立 git 仓，自带 docs/ 与 tools/）
├─ tools/                    现役脚本：gen-cjk-font.cjs（字库生成）、wifi-config.ps1（配网）
└─ archive/                  历史归档，索引见 archive/README.md
    ├─ v1-plans/             三份 v1 方案 + 方案一外壳（01 / 02 / 03 / enclosure.scad）
    ├─ v1-firmware/          五套旧固件（gb-checkin、gb-checkin-clock、gb-clock、gb-rlcd、lx04-app）
    └─ v2-ui-mockups/        v2 界面三版选型图（已落地，代码不再引用）
```

## v1 沿革（已归档，一句话各自）

| 方案 | 硬件 | 成本 | 结局 |
| --- | --- | --- | --- |
| **01** 2.8 寸 LCD | ESP32-S3-LCD-2.8B | ¥160 上下 | 选型定稿后再没往下走：屏幕发光、要打印外壳 |
| **02** LX04 刷机 | 闲置小爱触屏音箱 | ¥0 | 验证到刷机包可下，没刷；它是台安卓设备，还得换第三方系统 |
| **03** 4.2 寸 RLCD | ESP32-S3-Touch-RLCD-4.2B | ¥160 上下 | **赢了**：不发光、单色、自带支架、能读短文；v1 上机后 v2 重做 |

02 不算白试：它先把后端契约（`/state`、提醒表、同日同活动幂等累加）跑通，03 顺着同一套协议写，返工少。

v1 固件里唯一上过真机的是 `archive/v1-firmware/gb-rlcd/`（Arduino + 手写 LVGL，作业计时 + 阅读 + 照片 + 配网）。
它现在的作用是行为参考：界面节奏、分页断行、配网流程这些在真机上调过的东西，比文档可信。

## 和后端的关系（所有形态共用）

不管用哪块硬件，后端要改的都是同一处：`Checkin` 加 `minutes`、`events.ts` 放行 `minutes` 与 `note`、
`actions.ts` 改同日同活动幂等累加、新增 `GET /state`。细节写在
[`archive/v1-plans/01-lcd28-桌面作业钟.md`](archive/v1-plans/01-lcd28-桌面作业钟.md) 第八节。

阅读场景在此之上多了 `/content/list`、`/content/item/:id` 两个接口和家长端「阅读库」页面。

## 归档规则

进 `archive/` 的条件：已经不再改、但还有参考价值（选型依据、真机结论、可复用的代码片段）。
只搬位置、不改内容，每条在 `archive/README.md` 里写清「是什么 / 状态 / 为什么归档 / 还能干什么」。

## 版本库约定

两个仓，各管各的：

- **父仓（growbuddy）跟踪本目录的文档、归档和脚本**：`README.md`、`docs/`、`archive/`、`tools/`。
  父仓 `.gitignore` 里放开 `hardware/`，但排除 `hardware/firmware/gb-terminal/`，并把被根级 `tools/` 规则连带忽略的 `hardware/tools/` 放回来。
- **`firmware/gb-terminal/` 是独立 git 仓**，固件源码、构建说明、小芽文档都在它自己的历史里。

所以归档区和选型文档现在有 git 兜底；固件的改动要在 `gb-terminal` 目录里单独提交。

## 一句提醒

这些文档里凡是写「已验证」的，只有下载链接、硬件参数、协议字段这种能查证的东西；凡是写「未验证」「计算值」
「估算」的，就是真的没验过——包括刷机流程、屏幕刷新表现、功耗数字、电池保护板。别把草稿当说明书用。
