# 文档同步清单

[返回文档索引](README.md)

用于 v1.17.0 稳态交付：代码里的数据表、孩子端页签、家长中心页签、勋章规则类型发生变化时，按本清单同步文档，避免数量、索引与实现再次漂移。本清单只管文档；`schema.ts`、`mappers.ts`、`repository.ts`、`types.ts` 等代码同步仍按开发规范执行。

## 变更与必改文件

| 变更类型 | 必须同步的文档 | 核对代码 |
| --- | --- | --- |
| 改表（新增 / 删除表、迁移新增列） | `docs/data-and-architecture.md`（表总数 + 分类表 + 字段说明）、`docs/features.md`（对应功能章节）、`README.md`（对外可见能力）、`docs/<功能>.md`（有独立文档时）、`docs/README.md`（新增文档时） | `src/shared/db/schema.ts`、`src/shared/db/mappers.ts`、`src/shared/db/repository.ts`、`src/shared/types.ts` |
| 加孩子端页签 | `docs/features.md`（「功能全景」与「孩子端页签」清单）、`README.md`（新能力亮点）、`docs/usage.md`（操作路径）、`docs/<功能>.md`（有独立文档时）、`docs/README.md`（新增文档或演示时） | `src/renderer/src/App.tsx` 的 `type Tab` 与 `TABS` |
| 加家长中心页签 | `docs/features.md`（「家长中心功能矩阵」）、`README.md`（管理页签数量）、`docs/usage.md`（家长模式与设置路径）、`docs/<功能>.md`（有独立文档时）、`docs/README.md`（新增文档时） | `src/renderer/src/components/ParentPanel.tsx` 的 `type PanelTab` 与 `TABS` |
| 加勋章规则类型 | `docs/features.md`（「勋章系统 · 规则类型」数量与表格）、`README.md`（规则类数）、`docs/habits.md`（涉及文明瞬间时）、`docs/<功能>.md`（有独立文档时） | `src/shared/types.ts` 的 `export type RuleType`、`src/renderer/src/lib/constants.ts` 的类型名称 |
| 新增 / 改名 / 删除文档 | `docs/README.md`（文档列表与阅读路径）、`README.md`（相关入口链接）、被移动文档内的「返回文档索引」 | `docs/` 目录 |
| 新增 / 删除功能演示 | `docs/README.md`（对应文档的「含 N 段演示」）、`docs/features.md`（「功能演示」数量与表格）、`docs/<功能>.md`（独立文档的演示段） | `docs/assets/demo/` |

## 三个高频变更的落地顺序

### 1. 改表

1. 先数 `schema.ts` 里的实际表数，再改 `docs/data-and-architecture.md` 的「数据库表」总数。
2. 把新表放进分类表；不要只加总数不加表名。
3. 若新表承载用户可见能力，同步 `docs/features.md` 对应章节与 `README.md` 功能亮点。
4. 若涉及迁移，补 `docs/data-and-architecture.md` 的迁移与备份说明。

核对命令：

```bash
rg -o 'CREATE TABLE IF NOT EXISTS "[a-z_]+"' src/shared/db/schema.ts | sort -u | wc -l
```

当前基线为 36 张表（不含 `ensureColumn` 使用的 `${table}` 模板）。

### 2. 加孩子端页签

1. 改 `docs/features.md` 的「孩子端底部共 N 个页签」清单，按实际底部顺序写全。
2. 若新页签对应新功能模块，补「功能全景」表格与独立功能章节。
3. `README.md` 有对外能力描述时同步；`docs/usage.md` 有操作路径时同步。
4. 若新增了演示 GIF/MP4，更新 `docs/README.md` 的「含 N 段演示」。

核对位置：`src/renderer/src/App.tsx` 的 `type Tab` 与 `TABS`。

### 3. 加家长中心页签

1. 改 `docs/features.md` 的「家长中心功能矩阵」，页签名称与侧栏保持一致。
2. 改 `README.md` 的「N 个管理页签」数量。
3. 新页签若属于「设置」下的分组，补「设置分组」表；若为独立页签，补矩阵行。
4. `docs/usage.md` 的家长模式章节补入口与操作说明。

核对位置：`src/renderer/src/components/ParentPanel.tsx` 的 `type PanelTab` 与 `TABS`。

### 4. 加勋章规则类型

1. 改 `docs/features.md` 的「共 N 类」与规则类型表，新增类型写清统计口径。
2. 改 `README.md` 的「N 类勋章规则」。
3. 若规则与习惯提醒相关，同步 `docs/habits.md` 的文明瞬间章节。
4. 新类型若需要家长操作，补 `docs/usage.md` 或对应功能文档。

核对位置：`src/shared/types.ts` 的 `export type RuleType`，以及 `src/renderer/src/lib/constants.ts` 的中文名称。

## 发版前自检

- [ ] `docs/data-and-architecture.md` 的表总数与 `schema.ts` 一致。
- [ ] `docs/features.md` 的孩子端页签清单与 `App.tsx` 的 `TABS` 一致。
- [ ] `docs/features.md` 的家长中心矩阵与 `ParentPanel.tsx` 的 `TABS` 一致。
- [ ] `docs/features.md` 的勋章规则类型与 `RuleType` 一致。
- [ ] `README.md`、`docs/README.md` 中的数量（表、页签、规则类型、演示段数）与上述文档一致。
- [ ] `docs/README.md` 中所有相对链接指向真实文件；已落地能力不再标「规划中」。
- [ ] 新增或移动文档后，「返回文档索引」与 `docs/README.md` 索引同步更新。
