# 开源小游戏选型与接入方案

> 面向 GrowBuddy 内置游戏体系，调研可直接嵌入的开源、成熟、有趣的小游戏，并给出可执行的接入方案。
> 版本基线：`1.4.0`（Phaser `4.2.1`）；许可与仓库信息核验日期：2026-11-24。

## 1. 结论摘要

- 现有架构（Phaser 场景 + 纯逻辑模块 + 游戏目录 + 奖励券）足以承载更多小游戏，新增一款游戏不需要改数据库。
- 第一批建议先上 **俄罗斯方块、数字华容道、扫雷、记忆翻牌**：都是低风险、离线、儿童友好，且能复用现有方向键/指针交互。
- 第二批补充 **数独、推箱子、口算闯关、四子棋、打砖块**；中国象棋、黑白棋等投入较高，放到第三批。
- 最重要的许可结论：**Phaser 官方示例仓库与 selfboot 游戏合集看起来最合适，但都未声明许可证，不能直接拷贝代码**；Games Fair 为 AGPL，与项目许可模式冲突。可安全复用的是明确 MIT 的 Tetris、Sudoku 生成器、Sokoban 关卡等单个仓库。
- 接入策略：**复用纯逻辑或关卡数据 + 自研 Phaser 渲染**，不整包搬运第三方 UI/素材，延续「不含第三方美术与音频素材」的现有原则。

## 2. 现有内置游戏架构

| 关注点 | 现状 | 位置 |
| --- | --- | --- |
| 游戏宿主 | 720×720 画布，`Phaser.Scale.FIT`，CANVAS 渲染 | `src/renderer/src/components/game/PhaserGame.tsx` |
| 游戏目录 | `GameMeta`：id、名称、emoji、文案、年龄提示、默认成本/时长/局数、`supports` | `src/renderer/src/lib/games/catalog.ts` |
| 懒加载 | `switch(gameId)` 动态 import 场景，避免 Phaser 进首屏包 | `src/renderer/src/lib/games/loader.ts` |
| 游戏实现 | 每款 = 纯逻辑模块 + 单测 + Phaser 场景（`onReady/onScore/onRoundEnd`） | `lib/games/logic/*.ts`、`lib/games/scenes/*.ts` |
| 控制器 | `direction/restart/pause/resume`；方向类游戏额外显示 D-pad | `lib/games/types.ts`、`components/game/GamePlayModal.tsx` |
| 控制方式判断 | 硬编码 `gameId === '2048' \|\| 'snake'` 才显示方向键 | `GamePlayModal.tsx` |
| 奖励联动 | 家长端奖励表单遍历 `GAME_CATALOG`，新增游戏自动出现在下拉框 | `ParentPanel.tsx` |
| 数据兼容 | `rewards/redemptions.gameId` 为自由文本，新增 id 无需迁移 | `src/shared/db/schema.ts` |
| 既有测试 | 目录断言固定为三款；e2e 使用贪吃蛇局数模式 | `catalog.test.ts`、`e2e/games.e2e.test.ts` |
| 许可 notices | 已有 Blockly、Phaser 的 LICENSE 文本 | `src/renderer/public/licenses/` |
| 文档触点 | 游戏列表与说明 | 根 `README.md`、`docs/features.md`、`docs/usage.md#内置游戏`、`docs/development.md` |

结论：主路径清晰，但「控制方式」需要从硬编码升级为元数据，否则扫雷、数独、记忆翻牌等指针类游戏无法正确复用游玩界面。

## 3. 开源来源与许可核验

### 3.1 核验方法与判定规则

- 通过 GitHub API 的 `license` 字段与仓库 LICENSE 文件确认许可；无声明（`null`）按「保留所有权利」处理。
- 只引入显式 **MIT / BSD / Apache-2.0** 许可的代码，保留原始版权头。
- 优先复用纯逻辑或关卡数据，渲染层自研；不引入第三方美术、字体与音频。
- 每个引入项在 `src/renderer/public/licenses/` 增加 `<repo>-LICENSE.txt`，并在本文「技术来源」登记。
- GPL / AGPL 与许可不明确的仓库只做玩法参考，不复制代码。

### 3.2 来源核验表

| 来源 | 内容 | 许可 | 可复用性 | 结论 |
| --- | --- | --- | --- | --- |
| [Phaser 4 官方示例](https://phaser.io/oss/examples)（Breakout / Card Memory / Minesweeper / Sliding Puzzle / Emoji Match / Flood Fill / Coin Clicker / Avoid the Germs / Bank Panic） | 与项目同引擎版本的完整小游戏 | [phaserjs/examples](https://github.com/phaserjs/examples) 仓库无 LICENSE，API `license: null` | 只能参考玩法与实现思路，**不可直接拷贝代码** | 参考来源 |
| [selfboot/ai_gallery](https://github.com/selfboot/ai_gallery)（扫雷、数独、推箱子、华容道、七巧板、俄罗斯方块、中国象棋等） | React 实现的经典游戏合集 | 仓库无 LICENSE，API `license: null` | 只能参考交互与关卡设计，**不可直接拷贝代码** | 参考来源 |
| [Games Fair](https://games-fair.github.io/Games-Fair/en/)（App Fair Project） | 经典棋牌/解谜/街机合集 | **AGPL-3.0** | 与本项目「非商业免费、商业需授权」的许可模式冲突 | 排除 |
| [gabrielecirulli/2048](https://github.com/gabrielecirulli/2048) | 2048 | MIT | 已自行实现，作为规则参考 | 已接入 |
| [jakesgordon/javascript-tetris](https://github.com/jakesgordon/javascript-tetris) | 俄罗斯方块 | MIT，约 740★，2025 年仍有提交 | 逻辑与手感可移植到 Phaser 场景 | 推荐 |
| [robatron/sudoku.js](https://github.com/robatron/sudoku.js) | 数独生成 + 求解库 | MIT，约 500★，2025 年更新 | 只复用生成/求解逻辑，UI 自研 | 推荐 |
| [shunyue1320/sokoban](https://github.com/shunyue1320/sokoban) | 推箱子，100 关 | MIT，约 38★ | 复用关卡数据与规则，渲染自研 | 推荐 |
| [lengyanyu258/xiangqiboardjs](https://github.com/lengyanyu258/xiangqiboardjs) | 中国象棋棋盘 UI | MIT，约 62★ | 仅棋盘交互，规则与 AI 需另做 | 备选 |
| [syqking/jschess](https://github.com/syqking/jschess) | 中国象棋规则/对战 | MIT，约 16★ | 需评估规则完整度与 AI 强度 | 备选 |
| [igameproject/Breakout](https://github.com/igameproject/Breakout) | 打砖块 | MIT，约 21★ | 玩法参考，用 Phaser Arcade 自研更稳 | 备选 |
| [Hextris/hextris](https://github.com/Hextris/hextris) | 六边形消除 | `NOASSERTION`（自定义许可） | 许可不明确 | 排除 |
| [Open Source Games List](https://trilarion.github.io/opensourcegames/games/web.html) | 开放游戏清单，含许可与成熟度 | 索引站 | 可持续检索候选 | 检索来源 |

### 3.3 关键风险

1. **无许可合集不能直拷**：Phaser 官方示例与 selfboot 合集的代码质量高、覆盖广，但没有 LICENSE，只能照着重写。实际开发时把它们当作「玩法与交互参考」，逻辑与渲染全部自研。
2. **AGPL 传染性**：Games Fair 功能完整，但 AGPL 与本项目许可不兼容，不引入任何代码或资源。
3. **第三方素材**：现有游戏明确「不含第三方美术与音频素材」，新增游戏沿用 Emoji、几何图形与内置音效，避免素材授权问题。
4. **引擎版本**：Phaser 官方示例基于 4.1.0，项目为 4.2.1；跨版本参考需以项目实际 API 为准，接入前先跑通最小场景。

## 4. 候选游戏矩阵

| 游戏 | 类型 | 来源 / 许可 | 成熟度 | 与现有架构契合 | 儿童价值 | 工作量 | 优先级 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 俄罗斯方块 | 经典街机 | jakesgordon（MIT） | 高 | 方向键，复用 `GameController` | 空间感、反应 | 低 | P0 |
| 数字华容道 | 益智解谜 | 规则公有，自研 | — | 点击 + 方向键 | 逻辑、耐心 | 低 | P0 |
| 扫雷 | 益智解谜 | 规则公有，自研（参考官方示例玩法） | — | 指针 + 右键/长按标记 | 推理 | 低-中 | P0 |
| 记忆翻牌 | 益智解谜 | 自研 | — | 纯指针 | 记忆力，低龄友好 | 低 | P0 |
| 数独 | 益智解谜 | robatron/sudoku.js（MIT）生成器 | 高 | 指针 + 数字键盘 | 逻辑推理 | 中 | P1 |
| 推箱子 | 益智解谜 | shunyue1320（MIT）关卡 | 中 | 方向键 + 撤销 | 规划能力 | 中 | P1 |
| 口算闯关 | 教育向 | 自研 | — | 指针/键盘 | 心算，贴合打卡教育 | 低 | P1 |
| 四子棋 | 棋类对战 | 自研 + minimax | — | 指针 | 策略 | 中 | P1 |
| 打砖块 | 经典街机 | 自研（Phaser Arcade） | — | 指针/左右键 | 手眼协调 | 中 | P1 |
| 黑白棋 | 棋类对战 | 自研 + minimax | — | 指针 | 策略、翻转思维 | 高 | P2 |
| 中国象棋 | 棋类对战 | xiangqiboardjs / jschess（MIT） | 中 | 指针 | 传统文化 | 高 | P2 |
| 七巧板 / 3D 魔方 / 华容道滑块 | 益智解谜 | 自研（参考无许可示例） | — | 拖动 | 空间想象 | 高 | P2 |
| ~~Hextris / Games Fair / 官方示例直拷~~ | — | 许可不符 | — | — | — | — | 排除 |

按类型的补充说明：

- **益智解谜**：与「闯关—完成—勋章」的产品逻辑最贴合，单局时长短、失败成本低，适合儿童反复挑战。
- **经典街机**：趣味性最高，但需要控制节奏与时长，建议默认时长 10 分钟、局数 1–2 局。
- **棋类对战**：五子棋已跑通「和电脑下」的模式，四子棋、黑白棋可复用同一套 minimax 思路；中国象棋规则复杂，放到后面。
- **教育向**：口算闯关成本最低且与打卡教育强相关；识字、成语类需要内容库，建议后续结合现有 `pinyin-pro` 与史诗内容再做。

## 5. 推荐落地顺序

- **第一批 P0（低风险，先跑通流程，已接入）**：俄罗斯方块、数字华容道、扫雷、记忆翻牌。
- **第二批 P1（内容深度）**：数独、推箱子、口算闯关、四子棋、打砖块。
- **第三批 P2（高投入）**：黑白棋、中国象棋、七巧板/魔方类。

建议每批不超过 2–3 款并行，先完成「目录 → 场景 → 奖励券 → 局数/计时 → 测试」全链路，再扩内容。

## 6. 接入方案

### 6.1 每款游戏的标准步骤

1. `src/renderer/src/lib/games/logic/<id>.ts`：纯函数状态机，不依赖 Phaser，可在 node 环境用 vitest 测试。
2. `logic/<id>.test.ts`：覆盖初始化、合法/非法操作、胜负判定与边界。
3. `src/renderer/src/lib/games/scenes/<id>.ts`：720×720、`PAD=24`、统一字体常量；`create()` 调用 `onScore(0)` 与 `onReady(this)`；结束时调用 `onRoundEnd({ score, win })`；`restart()` 使用 `scene.restart()`。
4. `catalog.ts`：新增 `GameMeta`，补齐 emoji、tagline、description、ageHint、默认成本/时长/局数、`supports`，并新增 `controls`。
5. `loader.ts`：新增 `case` 动态 import。
6. `GamePlayModal.tsx`：按 `meta.controls` 决定是否显示 D-pad 与操作提示。
7. `catalog.test.ts`：更新固定 id 列表断言；后续新增游戏必须同步。
8. 文档：根 `README.md`、`docs/features.md`、`docs/usage.md#内置游戏`、`docs/development.md` 的 `lib/games` 说明；引入第三方代码时补 `public/licenses` 与「技术来源」。
9. 验收：`npm run typecheck`、`npm test`；涉及交互时手动跑 `npm run dev:web` 或 `npm run dev`。

### 6.2 各游戏设计

- **俄罗斯方块**：10×20 棋盘、7-bag 随机、左右移动 + 旋转 + 软降 + 硬降、随消行加速；触顶结束；得分按消行。键盘 WASD/方向键，D-pad 增加旋转与速降。
- **数字华容道**：3×3 / 4×4 难度，可解性洗牌；点击相邻块或方向键移动；提供复位与步数统计；完成即结束，按步数计分（越少越好）。
- **扫雷**：8×8 / 10 雷（儿童档），首点必安全、空白递归展开、右键或长按插旗；踩雷失败、清完获胜；记录用时。
- **记忆翻牌**：4×4、8 对 Emoji/水果；翻牌配对、按步数计分；全部配对结束（无失败态）。
- **数独**：4×4 / 6×6 / 9×9 三档；复用 MIT 生成/求解库；画布内数字键盘、候选标记与 1 次提示；完成即结束。
- **推箱子**：取 MIT 仓库前 20 个儿童友好关卡；方向键移动、撤销、重置；每关为一局，按步数计分。
- **口算闯关**：按年龄出加减乘除，20 题或 60 秒；答对计分，结束展示正确率。
- **四子棋**：7×6，孩子先手，minimax 深度 4–5，胜负结束。
- **打砖块**：Phaser Arcade 物理，3 条命，清砖或命尽结束。
- **黑白棋 / 中国象棋**：P2；先做规则与基础 AI，再评估上线。

### 6.3 需要的一次性架构改造

| 编号 | 改造 | 原因 | 影响文件 |
| --- | --- | --- | --- |
| A1 | `GameMeta` 增加 `controls: 'direction' \| 'pointer' \| 'mixed'` | 替换 `GamePlayModal` 的硬编码判断 | `catalog.ts`、`GamePlayModal.tsx`、`catalog.test.ts` |
| A2 | `GameController` 增加可选 `rotate?()`、`drop?()` | 俄罗斯方块需要旋转/速降，D-pad 需扩展 | `types.ts`、`GamePlayModal.tsx` |
| A3 | 按能力检测渲染 D-pad 按钮 | 指针类游戏不显示方向键，避免误触 | `GamePlayModal.tsx` |
| A4 | 第三方许可登记 | MIT 代码合规 | `src/renderer/public/licenses/`、文档 |
| A5 | 统一结束语义 | 每局必须有明确 `score` 与 `win?`，保证局数模式可计数 | 各场景 |

不改数据库结构；新增 `gameId` 会被奖励表单与历史记录自动识别。

### 6.4 许可合规清单

- 仅引入 MIT / BSD / Apache-2.0 代码，保留原始版权声明。
- 不引入无 LICENSE 仓库的代码（可参考玩法，重写实现）。
- 不引入 AGPL 代码。
- 不引入第三方美术、字体与音频；使用 Emoji、几何图形与项目内置音效。
- 引入后在 `src/renderer/public/licenses/` 增加许可文本，并在本文「技术来源」补充仓库地址与用途。

## 7. 排除项

| 对象 | 原因 |
| --- | --- |
| Games Fair | AGPL-3.0，与项目许可不兼容 |
| Hextris | 许可为自定义 `NOASSERTION`，无法确认复用条件 |
| Phaser 官方示例直拷 | 仓库无 LICENSE，只能参考 |
| selfboot/ai_gallery 直拷 | 仓库无 LICENSE，只能参考 |
| iframe / 整页静态页嵌入 | 破坏离线一致性、计时联动与统一视觉，不采用 |

## 8. 验收与后续

- 首批上线后观察：首次打开率、平均单局时长、是否主动重玩、家长兑换意愿。
- 每款游戏至少覆盖：正常结束、失败结束、重新开始、暂停/恢复、局数模式计数。
- 新增游戏后同步更新本文优先级与 `catalog.test.ts`。

## 9. 参考链接

- [Phaser 4 官方示例](https://phaser.io/oss/examples)
- [phaserjs/examples](https://github.com/phaserjs/examples)
- [selfboot/ai_gallery](https://github.com/selfboot/ai_gallery)
- [Games Fair](https://games-fair.github.io/Games-Fair/en/)
- [gabrielecirulli/2048](https://github.com/gabrielecirulli/2048)
- [jakesgordon/javascript-tetris](https://github.com/jakesgordon/javascript-tetris)
- [robatron/sudoku.js](https://github.com/robatron/sudoku.js)
- [shunyue1320/sokoban](https://github.com/shunyue1320/sokoban)
- [lengyanyu258/xiangqiboardjs](https://github.com/lengyanyu258/xiangqiboardjs)
- [syqking/jschess](https://github.com/syqking/jschess)
- [igameproject/Breakout](https://github.com/igameproject/Breakout)
- [Hextris/hextris](https://github.com/Hextris/hextris)
- [Open Source Games List · Web](https://trilarion.github.io/opensourcegames/games/web.html)
