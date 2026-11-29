# 打包与发布

[返回文档索引](README.md)

面向维护者：图标、Windows 安装包、开机自启、卸载与本地更新。开发命令见 [开发与构建](development.md)。

## 应用图标

图标是手写 SVG（小狐狸头像），不依赖任何外部素材：

- `build/icon.svg`：矢量源文件。
- `build/icons/icon-{16,24,32,48,64,128,256,512,1024}.png`：多尺寸 PNG 源资产。
- `build/icon.png`：512×512，主窗口 / 任务栏图标（打包时复制到 `resources/icon.png`）。
- `build/icon.ico`：Windows 图标（16/24/32/48/64/128/256），主窗口、任务栏、托盘和安装包共用。
- `build/icon-alert.ico`：托盘提醒图标（右下角红点），尺寸同上。

修改 SVG 后执行：

```bash
npm run icons
```

会重新生成全部尺寸与 ico。

## 打包命令

| 命令 | 产物 |
| --- | --- |
| `npm run pack` | 免安装目录版，输出到 `release/win-unpacked` |
| `npm run dist` | NSIS 安装包，输出到 `release/` |
| `npm run update:local` | 类型检查 → 单测 → 构建 → 打包 → 静默安装到本机 |

## electron-builder 配置要点

配置在 `package.json` 的 `build` 字段：

- `appId`：`com.growbuddy.app`；`productName`：`宝贝快长大`；`executableName`：`GrowBuddy`。
- `directories.output`：`release`。
- `asarUnpack`：`node_modules/better-sqlite3/**`，保证原生模块可加载。
- `files`：打包 `out/**/*` 与 `package.json`，排除 Capacitor 依赖。
- `extraResources`：
  - `build/icon.png` → `resources/icon.png`
  - `build/icon.ico` → `resources/icon.ico`
  - `build/icon-alert.ico` → `resources/icon-alert.ico`
  - `resources/ffmpeg` → `resources/ffmpeg`
  - `resources/tv` → `tv`、`resources/tv-web` → `tv-web`
- **不内置** `resources/adb`、`resources/mobile`、`resources/go2rtc` 与 `out/renderer/pets`：它们改由首次使用时从 Gitee 发行版下载，详见下一节。
- `win.target`：NSIS x64；`win.icon`：`build/icon.ico`；`signAndEditExecutable: false`。
- `nsis`：非一键安装、创建桌面快捷方式（`宝贝快长大`）、安装/卸载图标、引入 `build/nsis-uninstall.nsh`。

`build/nsis-uninstall.nsh` 同时把安装目录固定为 `D:\GrowBuddy`（NSIS 会消费 `/D=` 参数，因此安装时不可改目录）。

## 写入图标与版本信息

打包时 `scripts/after-pack.cjs` 会在 `afterPack` 阶段调用 `rcedit`，把图标与版本信息写入 `GrowBuddy.exe`：

- 优先使用 `RCEDIT_PATH`，其次 `node_modules/rcedit/bin/`，最后从 electron-builder 的 `winCodeSign` 缓存查找。
- 写入图标、文件版本、产品版本、ProductName、FileDescription、CompanyName、LegalCopyright、InternalName、OriginalFilename。
- 刚复制完的 exe 可能被杀毒软件短暂占用，脚本会自动延时重试（最多 6 次）。

## 开机自启

- 写入当前用户注册表：
  - `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\GrowBuddy`
  - 值为 `"<安装目录>\GrowBuddy.exe" --hidden`
- 程序启动时对比该路径与当前 exe：安装位置变化、重装或路径失效会自动改写。
- 开发模式（`npm run dev`）不会写入。
- 开机后带 `--hidden` 静默启动：只进托盘，不显示主窗口；启动后前 2 分钟不自动弹成长看板，之后按展示设置正常生效。
- 重复启动会激活已有窗口（单实例），不会出现第二个托盘图标。

## 卸载

`build/nsis-uninstall.nsh` 在卸载时清理：

- `HKCU\...\Run\GrowBuddy` 与 `HKCU\...\StartupApproved\Run\GrowBuddy`
- 旧名称 `BaobeiKuaiZhangDa` 的同名注册项
- 防火墙规则 `GrowBuddy go2rtc` 与 `GrowBuddy TV Cast`

用户数据目录 `%APPDATA%\GrowBuddy\` 不会被卸载程序删除，需要时手动清理。

## 按需下载的附加资源

安装包只保留离线必需的大件（ffmpeg、电视端 APK 与 Web）。以下资源改为首次使用时下载：

- 缓存目录：`%APPDATA%\GrowBuddy\artifacts\`
  - `adb/adb.exe` + 两个 DLL
  - `mobile/GrowBuddyMobile.apk`
  - `go2rtc/go2rtc.exe`
  - `pets/`：养成物 3D 模型（桌面端通过 `app-pets://` 协议读取）
  - `release.json`：最近一次成功读取的发行版信息
- 下载来源：
  - adb：优先 Gitee 发行版附件 `adb-win-x64.zip`，失败回退 Google 官方 platform-tools。
  - 其余：Gitee 发行版附件 `GrowBuddyMobile.apk`、`go2rtc-win-x64.exe`、`pets-models.zip`。
- 完整性：读取同发行版的 `artifacts.json`，下载后校验大小与 sha256。
- 命中缓存后不再联网；删除缓存目录即可强制重新下载。
- 客户端代码：`src/main/artifacts/`（Gitee API、下载校验、缓存、app-pets 协议）与 `src/main/tvsetup/adb.ts`（解析顺序）。

## Gitee 发行版发布

```bash
npm run release:gitee -- --dry-run   # 只校验产物与说明
$env:GITEE_TOKEN = "xxx"             # 令牌需 projects 权限
npm run release:gitee                # 创建发行版并上传
```

脚本会：

1. 从 `package.json` 取版本，用 `v<version>` 作为标签；
2. 从 `src/renderer/src/lib/changelog.ts` 生成发行说明；
3. 打包 `resources/adb` 为 `release/adb-win-x64.zip`；
4. 生成 `release/artifacts.json`（版本、大小、sha256）；
5. 上传安装包、`GrowBuddyMobile.apk`、`adb-win-x64.zip`、`go2rtc-win-x64.exe`、`pets-models.zip`、`artifacts.json`。

注意：Gitee 单个附件上限 100MB，仓库附件总量 1GB；超限时脚本会中止。只更新手机端时可用 `--skip-installer`，重复上传同名附件用 `--force`。完整用法见 `.trae/skills/gitee-release/SKILL.md`。

## 本地更新安装

`scripts/update-local.cjs` 默认流程（NSIS 静默安装）：

1. `npm run typecheck`
2. `npm test`
3. 结束正在运行的 `GrowBuddy.exe`
4. `electron-vite build`
5. `electron-builder --win` 生成 NSIS 安装包
6. 运行安装包 `/S` 静默安装到 `D:\GrowBuddy`
7. 验证安装结果；不完整时自动回退到快速覆盖模式

常用参数：

| 参数 | 说明 |
| --- | --- |
| `--skip-test` | 跳过类型检查与单元测试，直接构建打包 |
| `--quick` | 打包为免安装目录并直接覆盖安装目录，更快 |
| `--no-kill` | 不结束正在运行的应用（可能导致文件占用） |
| `--no-launch` | 安装完成后不自动启动应用 |
| `--no-typecheck` | 仅跳过类型检查（仍跑单元测试） |
| `--install-dir <路径>` | 自定义安装目录（仅 `--quick` 模式生效） |

安装更新不会清除 `%APPDATA%\GrowBuddy\growup.db`。

## 手机 / 平板打包

手机与平板使用独立的轻量应用（`src/mobile/`），Capacitor 工程在 `android/`：

```bash
npm run android:assets   # 生成 Android 图标等资源
npm run android:sync     # 构建 dist-mobile/ 并同步到 android/
npm run android:open     # 用 Android Studio 打开
npm run android:apk      # 生成调试 APK，并复制到 resources/mobile/
```

Capacitor 配置见 `capacitor.config.ts`（`appId`、`appName`、`webDir: dist-mobile`、`cleartext: true`）。手机端只包含打卡、作品、记账、动态与同步设置；勋章、目标、兑换、计时、养成、史诗等能力仍在电脑端。详细说明见 [手机与平板端](mobile.md)。

## 发布前检查

- `npm run typecheck` 与 `npm test` 通过；涉及界面/桌面能力时再跑 `npm run test:ui`。
- `build/` 下图标齐全，必要时已执行 `npm run icons`。
- `resources/ffmpeg` 与 `resources/go2rtc` 已就绪（书桌检查与摄像头需要）。
- `package.json` 版本号与更新日志 `src/renderer/src/lib/changelog.ts` 一致。
- 安装包安装到干净环境验证：启动、托盘、开机自启、数据迁移、卸载清理。
