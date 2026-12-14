# 小狐狸模型优化 · 美术规范符合性说明

> 对象：养成系统「小狐狸」`animal-fox.glb`（Quaternius CC0 原始模型，骨骼蒙皮 + 动画）
> 目标：在不改变接入路径、不增加 loader 依赖的前提下，提升视觉精度与质感，统一到产品美术规范，并验证可在系统内实时渲染。

---

## 1. 关键指标对比

| 指标 | 原始 | **优化后** | 猫（同系统） | 狗（同系统） | 兔（同系统） |
|---|---|---|---|---|---|
| 三角面 | 1,848 | **7,392**（×4.0） | 2,448 | 1,950 | 8,284 |
| 顶点 | 3,752 | **3,985** | — | — | — |
| 材质 | 5（纯色无贴图） | 5（保持不变） | 纯色 | 纯色 | 纯色 |
| 动画片段 | 24（含 12 段 `AnimalArmature\|` 重复副本） | **12**（去重） | — | — | — |
| 骨骼关节 | 51 | 51（保持不变） | — | — | — |
| 文件体积 | 937.7 KB | **592.6 KB（−36.8%）** | 233 KB | 831 KB | 526 KB |
| glTF 扩展依赖 | 无 | **无 required extensions** | — | — | — |

> 指标由独立脚本读取 GLB JSON/BIN chunk 复核（非估算）。系统内文件与交付件 MD5 完全一致。

---

## 2. 优化项与美术规范符合性

### 2.1 视觉精度升级（面数与法线）

- **Loop 细分 ×1**：三角面 1,848 → 7,392，约 ×4，达到「高精度」目标（与同系统面数最高的兔 8,284 相当）。
- **顶点焊接（precision 1e-6）**：原始模型为平面着色、顶点逐面重复拷贝，直接细分会把所有边当作边界边导致蜂窝状凹凸退化。细分前先按位置焊接，确保 Loop 细分正确生成平滑曲面。
- **面积加权平滑法线**：细分后重算法线，表面过渡连续，在不同分辨率（含 PetViewer 约 400px 小画布）下轮廓与明暗均清晰细腻，无明显棱角。

### 2.2 材质与质感（PBR）

- 保留全部 5 个材质及原始 baseColor（`Main` 狐狸橙 / `Main_Light` 奶油 / `Grey` / `Black` / `Eyes`），**不改变产品既有色设定**。
- 修正非物理参数：`metallic` 统一 → **0**（产品哑光调性，原始存在非零金属度）；`roughness` 身体 → **0.72**、眼部 → **0.42**。
- 与系统运行时一致：PetViewer 加载后会再次覆盖材质（roughness clamp 到 `[0.55, 1]`、`metalness = 0`、`envMapIntensity = 0.7`），见 [PetViewer.tsx#L180-L188](file:///d:/products/growbuddy/src/renderer/src/components/pets/PetViewer.tsx#L180-L188)，与本优化方向一致。

### 2.3 色彩体系一致性

- 预览图背景使用产品底色 **`#fff7ec`**（[00-foundation.css#L2](file:///d:/products/growbuddy/src/renderer/src/styles/00-foundation.css#L2)），与养成页整体暖奶油底一致。
- 狐狸橙 / 奶油 / 灰与产品暖色板（珊瑚 `#ff7a59`、阳光 `#ffc94a`）同属暖色系，未引入产品色板外的新颜色。
- 采用与猫/狗/兔相同的「纯色材质、无外部贴图」路径，资源结构统一。

### 2.4 光影表现

预览渲染管线 **100% 复刻 PetViewer**（[PetViewer.tsx#L79-L117](file:///d:/products/growbuddy/src/renderer/src/components/pets/PetViewer.tsx#L79-L117)），因此预览观感即系统内观感：

- `ACESFilmicToneMapping`，exposure **1.05**，输出 `SRGBColorSpace`
- 环境光 `0xfff6ec` @ **0.55**（偏暖提亮）
- 主光 `0xffffff` @ **1.6**，位置 `(3, 5, 4)`，PCF 软阴影
- 冷色补光 `0xdde9ff` @ **0.6**，位置 `(-4, 2, -3)`，提亮暗部
- 地面 `ShadowMaterial` opacity **0.18**（柔和接触阴影）

### 2.5 风格统一（需用户复核的差异点）⚠️

- 同系统的猫 / 狗 / 兔目前均为**平面着色低多边形**风格；本次优化后小狐狸为**平滑着色**（高面数 + 平滑法线）。
- 这是为满足「视觉精美度升级」有意为之，模型造型与配色仍与兄弟姐妹同宗（同一资产包、同材质路径），但**着色质感存在差异**。
- **请用户决策**：若要求养成系统内所有宠物着色风格完全统一，可选：
  1. 保留本次平滑版（狐狸更精致，其余维持低多边形，主次有别）；
  2. 将狐狸回退为平面着色（仍保留 7,392 高面数，轮廓更圆润但带棱角切面）；
  3. 对猫 / 狗 / 兔执行同样的焊接 + Loop 细分，全系统统一为平滑高面数。

### 2.6 动画

- 去重 24 → 12 段（剔除 `AnimalArmature|` 前缀的重复副本），保留全部 51 关节骨骼与 12 段唯一动画（Idle / Walk / Attack / Death / Eating / Gallop / Gallop_Jump / Idle_HitReact_Left / Idle_HitReact_Right / Jump_ToIdle / Idle_2 / Idle_2_HeadLow）。
- PetViewer 按关键词匹配动画（`name.toLowerCase().includes(want)`），保留的短名仍匹配；`dance` 回退到 `idle`，行为与原始一致。
- 细分时新边顶点合并两端骨骼影响（同关节权重相加 → 取 top4 → 归一化），**蒙皮权重完整保留**，动画驱动下网格自然变形、无接缝断裂（已目视验证 Walk 姿态）。
- **动作多样性（告别单一动作）**：PetViewer 新增「待机轮换」——在 `stage.idleAnimations` 命中的多个片段间随机 `crossFade` 切换（幼年 3–5.5s / 其余 5–8.5s）；歪头 / 蹦跳 / 进食等一次性活泼动作播完自动回到待机循环。
- **照顾反馈**：`stage.careAnimations` 映射 `feed/water/play` → 一次性反馈动画（幼年狐狸：喂食→`Eating`、浇水→`Jump_ToIdle`、玩耍→`Idle_HitReact_Left/Right` 随机），养成页照顾按钮点击即触发，播完回待机。
- **幼年更可爱**：幼年阶段轮换更频繁、活泼动作触发概率更高（45% vs 30%），并叠加轻微上下浮动（幅度 0.012），更灵动。
- **匹配健壮性**：统一用「去 `|` 前缀短名」匹配，命中多个时随机取（顺带修复原 dog 模型 `idle` 误命中 `Idle_HitReact` 的问题）；缺失片段直接跳过，绝不兜底到 Attack/Death。
- **阶段形态变化**：`CompanionStage` 新增 `materialTints`（按材质名覆盖毛色，sRGB→linear，与 GLTFLoader 原色处理一致）与 `boneScales`（按骨骼节点名设置运行时 scale——取景前先应用一次以正确计算包围盒，animate 每帧在 `mixer.update` 后再强制一次，避免动画 scale 轨道覆盖）。让幼年/少年/成年三阶段不只是等比放大：**幼年** = 大头（Head×1.45）+ 大耳（Ear×1.3）+ 奶橘浅毛；**少年** = 头略大（Head×1.12）+ 中间橙；**成年** = 蓬松大尾（Tail1×1.25）+ 深橙红毛，三阶段一眼可辨。零新模型资产，纯运行时调整；未配置该字段的植物/其他宠物行为完全不变。

---

## 3. 性能与前端实时渲染适配

- **零接入改动**：原地替换 `/pets/pets/fox/animal-fox.glb`，[catalog.ts#L103-L113](file:///d:/products/growbuddy/src/renderer/src/lib/pets/catalog.ts#L103-L113) 三个成长阶段路径不变，零代码改动。
- **无扩展依赖**：纯 glTF 2.0，无 `KHR_draco_mesh_compression` / `KHR_mesh_quantization` 等 required extension，GLTFLoader 无需额外配置，避免引入 loader 侧改动风险。
- **体积下降**：937.7 KB → 592.6 KB（−36.8%），去重动画 + 重建紧凑 buffer 贡献主要降幅。
- **面数可控**：7,392 面低于同系统已稳定运行的兔（8,284 面），实时渲染无压力。

---

## 4. 交付物清单

| 文件 | 说明 | 体积 |
|---|---|---|
| [animal-fox-original.glb](file:///d:/products/growbuddy/art/fox/animal-fox-original.glb) | 原始模型备份（回退用） | 937.7 KB |
| [animal-fox-optimized.glb](file:///d:/products/growbuddy/art/fox/animal-fox-optimized.glb) | 优化后标准格式（单文件，已接入系统） | 592.6 KB |
| [animal-fox-optimized.gltf](file:///d:/products/growbuddy/art/fox/animal-fox-optimized.gltf) + [.bin](file:///d:/products/growbuddy/art/fox/animal-fox-optimized.bin) | 优化后源文件（JSON + BIN 分离，便于编辑） | 219.5 + 478.5 KB |
| [preview-front.png](file:///d:/products/growbuddy/art/fox/screenshots/preview-front.png) | 正面渲染预览（1024×1024，`#fff7ec` 底） | 70.0 KB |
| [preview-side.png](file:///d:/products/growbuddy/art/fox/screenshots/preview-side.png) | 左侧面渲染预览 | 111.4 KB |
| [preview-back.png](file:///d:/products/growbuddy/art/fox/screenshots/preview-back.png) | 背面渲染预览 | 83.8 KB |
| [preview-side-right.png](file:///d:/products/growbuddy/art/fox/screenshots/preview-side-right.png) | 右侧面渲染预览（额外视角） | 117.5 KB |
| [in-app-verification.png](file:///d:/products/growbuddy/art/fox/screenshots/in-app-verification.png) | 真实应用内 PetViewer 渲染验收截图 | 188.6 KB |
| [render.html](file:///d:/products/growbuddy/art/fox/render.html) | 渲染预览页（复刻 PetViewer 管线，`?angle=` 切换视角） | — |
| [three-local/](file:///d:/products/growbuddy/art/fox/tools/three-local) | 自包含 three.js r187 运行时（渲染用，不依赖项目 node_modules） | — |
| [optimize-fox-model.mjs](file:///d:/products/growbuddy/scripts/optimize-fox-model.mjs) | 优化脚本（可复现：焊接 + Loop 细分 + 动画去重 + 材质修正 + 重建 buffer） | — |
| [render-fox-previews.mjs](file:///d:/products/growbuddy/scripts/render-fox-previews.mjs) | 预览图生成脚本（静态服务 + Playwright 截图） | — |

> 系统内生效文件：[src/renderer/public/pets/pets/fox/animal-fox.glb](file:///d:/products/growbuddy/src/renderer/public/pets/pets/fox/animal-fox.glb)（与 `animal-fox-optimized.glb` MD5 一致）。

---

## 5. 验证记录

| 验证项 | 方式 | 结果 |
|---|---|---|
| 结构合规 | 独立脚本解析 GLB chunk，复核面数/顶点/材质/动画/骨骼 | 与上表一致，glTF 2.0 无 required extensions |
| 多角度渲染 | Playwright + 复刻 PetViewer 管线，截取 `#c` 画布 | 正/侧/背/右四视角表面光滑、造型准确、软阴影正确 |
| 动画播放 | three.js AnimationMixer 播放 Idle / Walk | 无报错，骨骼驱动网格自然变形，无接缝 |
| **真实应用集成** | 启动 `dev:web` → 商店领养小狐狸 → 养成页 PetViewer | **canvas 渲染成功，0 console error，0 network failure**（见 screenshots/in-app-verification.png） |

---

## 6. 复现方式

```powershell
# 1) 从备份恢复原始，再重新生成优化模型
Copy-Item art\fox\animal-fox-original.glb src\renderer\public\pets\pets\fox\animal-fox.glb -Force
node scripts/optimize-fox-model.mjs

# 2) 重新渲染四视角预览图（输出到 art/fox/screenshots/preview-*.png）
node scripts/render-fox-previews.mjs
```

`render.html` 参数：`?angle=0` 正面 / `90` 左侧 / `180` 背面 / `270` 右侧（狐狸朝 +Z），`?debug=1` 显示调试浮层。
