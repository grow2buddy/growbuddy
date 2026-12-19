# GrowBuddy 管理后台界面美化 · 独立验收报告

- 验收对象：`feat/admin-ui-polish`（HEAD `5271507`，交付说明）；基线 `origin/main` = `ab39f61`
- 制品：`admin-ui-polish-5271507.tar.gz`
  - 给定 SHA256：`f34eeb5dd23138174d89e01ebf5ae7b4153550bbe93430b923dfc38daae90dd5`
  - 实测 SHA256：`f34eeb5dd23138174d89e01ebf5ae7b4153550bbe93430b923dfc38daae90dd5` ✅ 一致
- 验收环境：Linux 沙箱，Node v22.23.4，Chrome 157.0.8103.38（headless，CDP/Playwright-Core），服务端由 `server/src` 真实启动（`tsx src/index.ts`，端口 8899，本机 SQLite）
- 验收方式：只读验收，未修改仓库代码；仓库工作区 `git status` 为空
- 报告与证据目录：`/trae/shared/agv2_206171ed25e0f4ff4add194b9e70800c32c858c4/admin-ui-polish-acceptance/`

## 0. 结论速览

| 项目 | 结论 | 级别 |
| --- | --- | --- |
| 1 改动面与构建/测试 | 通过 | A + S |
| 2 DOM 契约 | 通过 | A + S |
| 3 重点质疑（devices/backups 接口） | 按给定判定规则**不构成 P1 功能回退**；但发现阶段二材料与当前基线不一致，需确认 | A + S |
| 4 回归（11 页 / 控制台 / 窄屏） | 通过（附 1 项 P2 视觉缺陷） | S |
| 5 可访问性 | 通过 | S |
| 6 证据独立复核 | 通过 | S |

**总体结论：通过（有条件）。**

- 无 P0 / P1 阻塞，未写 `blocking-issues.md`。
- 存在 **P2 × 1**（备份页“恢复流程”步骤 2–4 文字重叠、不可读）与 **P3 × 1**（指标页 resize 防抖 180ms 内切换导航会被重绘回指标页）。
- 另有 **基线一致性问题（待确认）**：阶段二验收材料声称已实现并有 200 响应的 `GET /admin/api/devices`、`GET /admin/api/backups`，在本仓库 `ab39f61` 的代码与运行时均不存在。
- 发布建议：修复 P2 前不建议对外发布；P3 建议同批修复。

测试级别说明：**A 静态**、**S 沙箱**、**B 真实依赖**、**C 真实部署**、**D 真机**。本次仅执行 A / S；B 不涉及外部服务、C 未部署、D 未真机，均不判通过。

---

## 1. 改动面与复跑校验

**前置**：制品 SHA256 已校验；基线仓库可读；`server` 依赖已在沙箱安装（`npm ci --ignore-scripts`，`better-sqlite3` 使用包内预编译二进制）。

**步骤**

1. 解包制品，列出内容并逐文件比对 SHA256 与交付 README 声明值。
2. 在仓库 `ab39f61` 工作区执行 `diff -rq server/admin-ui <制品>/admin-ui`，检查工作区 `git status --porcelain`。
3. 将仓库复制到沙箱独立目录（`server/` + 根部 `src/` 以满足 `../../../src/shared/...` 引用），仅覆盖交付的 3 个文件，复跑：
   - `node --check admin-ui/app.js`
   - `npx vitest run`（等价根脚本 `npm run server:test` → `npm --prefix server test`）
   - `npx tsc -p tsconfig.json`（等价 `npm run server:build`）

**预期 / 失败判定**

- 制品只含 `admin-ui/{index.html,styles.css,app.js}`（README 为交付说明，非代码）。
- 除这 3 个文件外，`server/src`、路由、schema、测试零 diff。
- 三条命令全部成功（退出码 0）；任一失败判不通过。

**证据**

- `evidence/scope-and-artifact.txt`：HEAD、工作区状态、tar 清单、SHA256、`diff -rq` 结果、制品中无 `src/`、`test/`。
- `evidence/logs/node-check.log`：`node --check app.js: PASS`
- `evidence/logs/server-test.log`：`Test Files 11 passed (11)` / `Tests 138 passed (138)` / `vitest exit=0`
- `evidence/logs/server-build.log`：`tsc exit=0`，产出 `dist/server-test/src/index.js`
- 交付 3 文件 SHA256 与 README 声明完全一致（`2cd26edd…` / `5a8e31bc…` / `24f792da…`）。

**状态：通过（A + S）**

**限制（必须记录）**

- 本仓库为**浅克隆**（`git rev-list --count HEAD = 1`，存在 `.git/shallow`），交付 commit `5271507` 的对象不在本地，无法对 commit 树做 `git diff ab39f61..5271507`。
- 因此“只有三个文件”是通过**制品内容 + 覆盖后 diff** 证明的，而非 commit 级 diff。制品确实不含 `server/src`、`server/test` 等任何后端/测试文件，覆盖后仅 3 个文件变化。

---

## 2. DOM 契约

**前置**：基线 `ab39f61` 的 `server/admin-ui/app.js`（1353 行）与交付 `app.js`（135424 字节）均在本地。

**步骤**

1. 静态提取两版 `id="..."` 与 `data-*` 集合，做双向差集。
2. 对基线独有 ID 逐个定位交付侧的生成位置。
3. 真实浏览器逐页检查必需 ID 是否存在于 DOM（含分页等动态 ID）。
4. 全仓检索测试 / 脚本 / e2e 是否依赖后台选择器。

**预期 / 失败判定**

- 现有测试与脚本依赖的选择器必须保留；`audit-target-type`、`audit-target-id`、各页面容器 ID、表格行类名不得改名或删除。
- 任一被改名/删除且存在外部依赖 → 不通过。

**结果**

- `audit-target-type`、`audit-target-id`、`audit-action`、`audit-admin`、`audit-from`、`audit-to`、`audit-search`、`audit-reset`、`audit-rows`、`audit-count`、`audit-prev`、`audit-next`：**全部保留**（交付 app.js 2356–2458 行）。
- 页面容器：`#app` 保留，新增 `#main-content`；`#rows`、`#count`、`#prev`、`#next`、`#search`、`#search-btn` 保留。
- 表格行：家庭列表仍为 `<tr class="clickable" data-id="…" tabindex="0">`，运行时 4 行全部命中 `#rows tr.clickable[data-id]`。
- 静态差集中“基线独有”的 9 个 ID（`count/prev/next/diag-count/diag-prev/diag-next/audit-count/audit-prev/audit-next`）并非删除，而是改由通用 `pager()` 动态生成（`app.js:658/907/1648/2405`），运行时逐页确认存在。
- `data-*`：基线独有的为 **0**（`data-nav`、`data-id`、`data-edit-device`、`data-revoke-device` 均保留），另新增 16 个仅供新页面使用。
- 审计“对象类型”下拉的 `value` 仍为 `""/admin/family/device/config/setting`（仅展示文案中文化），API 参数契约未变。
- 全仓 `server/test`、`e2e`、`scripts` 对 `audit-target-type`、`audit-target-id`、`#rows`、`audit-rows`、`device-search-input` 的引用：**0 处**（无外部选择器依赖）。
- 交付静态资源 **0 个外链 URL / @import**，与响应头 CSP `script-src 'self'; style-src 'self' …` 兼容。

**证据**：`evidence/dom-contract.txt`、`evidence/ui-results.json`（`pages.*.missing` 全为 `[]`；`pages.list.clickableRows=4`；`pages.actions.targetTypeOptions`）。

**状态：通过（A + S）**

---

## 3. 重点质疑：`GET /admin/api/devices` 与 `GET /admin/api/backups` 是否存在

**前置**：`ab39f61` 检出；服务端可用管理员令牌；交付 UI 已覆盖并由同一服务端挂载。

**步骤**

1. 在 `server/src` 全量检索 `api/devices`、`backup`（大小写不敏感）与路由注册代码。
2. 运行时用 Fastify `printRoutes()` 打印全部 `/admin/api` 路由。
3. 登录管理员，实测 `GET /admin/api/devices`、`GET /admin/api/backups`（带 Bearer 令牌），并与 `GET /admin/api/families` 对照。
4. 用浏览器记录“备份页”和“设备搜索页”实际发出的 `/admin/api/*` 请求。

**预期 / 失败判定**

- 若接口存在而页面不调用、做成静态说明 → P1 功能回退。
- 若接口不存在 → 静态说明/复用现有接口不构成回退（但页面必须仍能给出真实数据或明确说明）。

**结果（关键）**

- 代码：`server/src` 中与 devices 相关的仅有 `PATCH /admin/api/devices/:id`、`POST /admin/api/devices/:id/revoke`；`backup` 关键字在 `server/src`、`server/test` 中 **0 命中**。
- 运行时路由清单（`evidence/route-inventory.txt`）共 13 条管理员路由：`login/logout/me/password/overview/families/families:id/users:id/devices:id(PATCH)/diagnostics/logs/config/actions/speech/voice`；**无 GET devices、无 backups**。
- 实测（`evidence/route-probes.txt`）：
  - `GET /admin/api/devices` → **404 Not Found**
  - `GET /admin/api/backups` → **404 Not Found**
  - `GET /admin/api/families?page=1&pageSize=2` → **200 OK**（对照有效）
- 页面实际行为（`evidence/page-requests.json`）：
  - 备份页：`apiRequests: []`（0 次接口调用，纯静态运维说明）
  - 设备搜索：`GET /admin/api/families?page=1&pageSize=100` + 4 次 `GET /admin/api/families/:id`，命中 3 台设备，页面展示真实数据。
- 因此，**设备搜索页并非“静态说明”**，而是复用现有家庭/详情接口做跨家庭聚合（上限 200 家庭、5 分钟缓存，页面有明示）；备份页确实是静态说明，但客观上也**没有可接的接口**。
- 按用户给定判定规则：**不判 P1 功能回退**。

**需确认的基线一致性问题（P2，非本次 UI 改动引入）**

- 团队共享盘中的阶段二验收材料明确把 `GET /admin/api/devices?q=&page=&pageSize=` 与 `GET /admin/api/backups` 列为已实现，并附有 200 响应与测试日志：
  `admin-phase2-acceptance/acceptance-checklist-admin-phase2.md:94,98`、`acceptance-report-admin-phase2.md:186`、`evidence/behavior-check.json:343,353`。
- 但本仓库 `ab39f61` 的代码与运行时都没有这两条路由；且仓库为浅克隆，无法用 `git log -S` 追查“是否曾合并后回退”。
- 结论：**“阶段二已实现”这一前提在当前基线不成立**。请确认 `ab39f61` 是否为包含阶段二管理接口的基线；如果按产品预期这两条接口应存在，则缺失属于基线/发布链路问题，需先补齐接口，再要求 UI 接回真实数据（届时当前备份页静态说明才会升级为 P1）。

**状态：通过（按规则不判 P1）；附基线一致性风险待确认（A + S）**

---

## 4. 回归：11 页逐页打开、控制台、窄屏

**前置**：真实服务端 + 交付 UI；种子数据 4 个家庭 / 4 台设备 / 4 条诊断日志 / 28 条审计流水。

**步骤**

1. 逐页打开 11 页：登录、概览与家庭列表、家庭详情、设备搜索、诊断日志、运行指标、备份与恢复、审计流水、注册设置、语音评测、语音对话。
2. 采集 `console.error`、`pageerror`、所有 `/admin/api/*` 响应状态。
3. 宽度 360 / 768 下逐页检查 `documentElement.scrollWidth` 与可交互控件矩形；窄屏抽屉展开后再检查一次。
4. 设备搜索执行真实关键词检索并核对结果行。

**预期 / 失败判定**

- 页面正常渲染、控制台 0 错、接口无 4xx/5xx。
- 360 / 768 无文档级横向溢出、无控件被裁切（表格内部允许横向滚动）。

**结果**

- 控制台错误 **0**、`pageerror` **0**；62 次 `/admin/api/*` 请求 **全部 < 400**（`badRequests: []`）。
- 11 页均渲染成功（`ui-results.json` 中 `pages.*.missing` 全空）；登录页截图 01、列表 02、详情 04、设备 05、诊断 06、指标 07、备份 08、审计 09、注册 10、评测 11、对话 12。
- 设备搜索：命中 3 台，状态栏“已扫描 4 个家庭 · 命中 3 台设备”。
- 360 / 768：所有页面 `overflow = 0`；无“非滚动容器内”的控件越界；360 抽屉展开后 9 个导航项全部在视口内（`linksOutsideX: 0`、`belowFold: 0`），Esc 关闭并把焦点交回 `#nav-toggle`。
- 表格在窄屏内横向滚动（`.table-wrap`），不影响文档宽度。

**发现的缺陷**

**P2｜备份与恢复页“恢复流程”步骤 2–4 排版错乱（文字重叠、不可读）**

- 现象：`.step-list li { display: grid; grid-template-columns: 22px minmax(0,1fr) }` 与行内 `<code>` 组合后，文本片段和 `<code>` 各自成为独立 grid item，被塞进 22px 列；实测 `<code>` 宽度仅 22px，与相邻文字重叠。
- 取证：`evidence/backup-step-list.json`（`display: grid`、`columns: 22px 1063px`、`CODE` 元素 `w: 22`）；`evidence/shots/26-backup-steps-crop.png` 可见 `data/整体复制一份到`、`restore-points/`、`growup-accounts.db`、`PRAGMA integrity_check` 行内重叠。
- 同类影响：注册设置页“配置优先级”第 2 条（`环境变量 ALLOW_REGISTRATION / REGISTRATION_INVITE_CODE`）也出现代码片段错位（程度较轻，见 10-config-light）。
- 影响：说明性文案可读性受损；不影响功能与数据。
- 建议：`.step-list li` 改为 `display:flex` 或把 `::before` 用绝对定位/`grid-area` 固定，`li` 内容包一层 `<span>`；或对 `.step-list code` 设 `display:inline`。

**P3｜指标页 resize 防抖与导航竞态**

- 复现：在运行指标页触发一次窗口 resize，**180ms 内**点击其他导航（如“备份与恢复”），新页面会被 `renderMetrics()` 重绘覆盖，停留在指标页。
- 代码：`app.js:3251-3257` 的 `resize` 监听在事件发生时判断 `state.view === 'metrics'`，但 `setTimeout(renderMetrics, 180)` 触发时不再校验；`openMetrics()`（`app.js:1986-1999`）在 `await` 返回后也无视图校验。
- 取证：`evidence/race-repro.txt`
  - `resize 后 0ms 点击备份` → `h1: 运行指标`、`activeNav: metrics`
  - `resize 后 300ms 点击备份` → `h1: 备份与恢复`、`activeNav: backup`
- 影响：真实用户拖拽窗口后立刻点菜单，可能看到“点了没反应/页面被换回”；再次点击可恢复，无数据影响。
- 说明：本项由自动化全页截图（会触发一次 resize）稳定复现，正常节奏逐页打开不受影响（最终回归结果为 0 错）。

**状态：通过（S）；附 P2 × 1、P3 × 1**

---

## 5. 可访问性

**前置**：同第 4 项环境；键盘为唯一输入方式（除窄屏抽屉展开用鼠标以验证视觉）。

**步骤**

1. 纯键盘：Tab 到邮箱 → 输入 → Tab 密码 → 输入 → Tab 提交 → Enter；再 Tab 到搜索框输入并 Enter；Tab 到家庭行 Enter 进详情；Tab 到“修改名称”Enter；Tab 到“保存”Enter；重新打开弹窗后 Esc。
2. 弹窗语义：`role="dialog"`、`aria-modal`、`aria-labelledby` 指向存在的节点；焦点进入弹窗；连按 25 次 Tab 是否越出；Esc 后焦点是否回到触发按钮。
3. 对比度：遍历可见文本，计算有效前景/背景对比度（含半透明混合），正文阈值 4.5:1、大字阈值 3:1；浅色 9 页 + 登录、详情，深色登录、详情。
4. 表格语义：每张表是否有 `caption`、`th` 是否都带 `scope`。

**预期 / 失败判定**

- 键盘可完成登录 → 搜索 → 详情 → 保存 → Esc 全链路；任一环节必须用鼠标即失败。
- `aria-modal` 缺失、焦点不进入/不回收、Tab 越出弹窗 → 失败。
- 抽检对比度 < 4.5:1（正文）→ 失败。
- 表格缺表头语义 → 失败。

**结果**

- 键盘链路全部通过：
  - 登录：1 次 Tab 到邮箱，Tab 顺序 `email → password → login-submit`，Enter 登录成功；
  - 搜索：15 次 Tab 到 `#search`，输入“陈家”+ Enter，命中 1 行；
  - 详情：18 次 Tab 到家庭行，Enter 进入；
  - 编辑：18 次 Tab 到 `#edit-family`，Enter 打开；2 次 Tab 到 `#editor-save`，Enter 保存成功（页面出现新名称 `陈家小院-验收8693`）；
  - Esc：弹窗关闭，焦点从 `edit-family` 回到 `edit-family`（`restored: true`）。
- 弹窗：`aria-modal="true"`、`aria-labelledby` 可解析、初始焦点在 `editor-field-0`、25 次 Tab 全部留在弹窗内（`trapOk: true`）。
- 对比度：全部 0 失败，最低值——
  - 浅色：列表 4.6、诊断 4.97、指标 4.6、备份 4.6、审计 4.97、注册 4.6、评测 4.6、对话 4.6、详情 4.6（89 个样本）、登录 5.18；
  - 深色：登录 6.49、详情 6.72。
  - 说明：登录左侧渐变宣传区与面包屑因祖先含 `background-image` 被自动脚本跳过（无法可靠推算渐变底色），已人工目检，深底白字/浅底灰字对比充分；该部分不计入自动通过率。
- 表格：列表 6 个 `th`、诊断 8 个、指标 9 个、审计 6 个，全部带 `scope`，且均有 `caption`（`sr-only`）。

**证据**：`evidence/ui-results.json`（`keyboard`、`a11y.dialog`、`a11y.contrast`、`a11y.tables`）、`evidence/a11y-extra.json`、`evidence/drawer-360.json`。

**状态：通过（S）**

---

## 6. 证据独立复核（自截图）

**前置**：交付 3 文件覆盖到沙箱 `server/admin-ui/`，由 `@fastify/static` 同源挂载；未使用交付方截图。

**步骤**

1. 校验服务端实际返回的 `index.html/styles.css/app.js` SHA256 是否等于制品。
2. 用 headless Chrome（1440×900，浅/深色 `prefers-color-scheme`）自行截取全部页面；关键 4 页浅/深各一张。
3. 记录控制台与网络。

**预期 / 失败判定**

- 线上实际返回的资源必须与制品一致；截图必须来自本次自建服务。
- 关键页浅/深截图齐全；控制台 0 错。

**结果**

- `evidence/served-assets-hashes.txt`：`index.html` / `styles.css` / `app.js` 服务端返回 SHA256 与制品 **逐一相等**（`match=yes`）。
- 关键页浅/深：
  - 登录：`shots/01-login-light.png`、`shots/21-login-dark.png`
  - 家庭详情：`shots/04-detail-light.png`、`shots/20-detail-dark.png`
  - 运行指标：`shots/07-metrics-light.png`、`shots/16-metrics-dark.png`
  - 审计流水：`shots/09-actions-light.png`、`shots/15-actions-dark.png`
- 其余页面与窄屏截图：`shots/02`–`13`（浅色 11 页）、`14`–`19`（深色 6 页）、`22`–`24`（360 窄屏）。
- 所有截图由自建服务 + 自写脚本生成，控制台 0 错、接口 0 4xx/5xx；截图清单与哈希见 `evidence/screenshots-sha256.txt`。

**状态：通过（S）**

---

## 7. 未执行项与限制（不判通过）

| 项目 | 状态 | 原因 |
| --- | --- | --- |
| B 真实依赖（腾讯云 SOE/ASR/TTS、米家、大模型） | 未执行 | 本次为纯前端静态改动，页面未调用外部服务；沙箱未配置外部密钥 |
| C 真实部署（Docker + Caddy 生产环境） | 未执行 | 无部署环境；仅在沙箱以 `tsx` 启动 Fastify |
| D 真机（Windows/macOS 桌面端、Android/TV WebView） | 未执行 | 无真机；管理后台为浏览器页面，未在 Electron/WebView 外壳内验证 |
| commit 级 diff（`ab39f61..5271507`） | 未执行 | 仓库为浅克隆，`5271507` 对象不存在；改用制品内容 + 覆盖 diff |
| 阶段二接口历史追溯 | 未执行 | 浅克隆仅 1 个 commit，`git log -S` 无历史可查 |
| 渐变背景区域的对比度 | 未完全自动化 | 自动脚本跳过渐变祖先，仅人工目检 |

---

## 8. 证据索引

| 文件 | 内容 |
| --- | --- |
| `evidence/scope-and-artifact.txt` | HEAD、工作区状态、tar 清单、SHA256、diff、制品不含后端/测试 |
| `evidence/logs/node-check.log` | `node --check` 结果 |
| `evidence/logs/server-test.log` | 11 文件 / 138 用例通过，退出码 0 |
| `evidence/logs/server-build.log` | `tsc` 退出码 0 |
| `evidence/route-inventory.txt` | 运行时 `/admin/api` 路由清单（无 GET devices / backups） |
| `evidence/route-probes.txt` | 两接口 404、families 200 实测 |
| `evidence/page-requests.json` | 备份页 0 接口调用；设备搜索复用 families/families:id |
| `evidence/dom-contract.txt` | ID / data-* 差集、动态分页 ID 生成位置、外部引用 0 |
| `evidence/ui-results.json` | 11 页 ID 契约、键盘、弹窗、对比度、表格语义、窄屏、控制台与网络 |
| `evidence/a11y-extra.json` | 登录/详情 浅深色对比度、登录表单标签 |
| `evidence/drawer-360.json` | 360 抽屉布局与 Esc 焦点 |
| `evidence/race-repro.txt` | 指标页 resize 竞态复现（0ms vs 300ms） |
| `evidence/backup-step-list.json` | 备份页步骤列表 grid/22px 实测 |
| `evidence/served-assets-hashes.txt` | 服务端返回资源与制品哈希一致 |
| `evidence/screenshots-sha256.txt` | 全部自截图哈希 |
| `evidence/shots/` | 22+ 张自截图（含关键页浅/深、360 窄屏、缺陷特写） |
| `evidence/tools/` | 本次使用的可复跑脚本 |
