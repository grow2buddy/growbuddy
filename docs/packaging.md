# 打包与发布

[返回文档索引](README.md)

面向维护者：图标、Windows 与 macOS 安装包、各端自动更新、开机自启、卸载与本地更新。开发命令见 [开发与构建](development.md)。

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
| `npm run pack:mac` | macOS `.app` 目录版（`release/mac-arm64` 或 `release/mac`），需在 Mac 上执行 |
| `npm run dist:mac` | macOS `dmg` + `zip`（arm64 / x64 各一份），需在 Mac 上执行 |
| `npm run dist:mac:arm64` | 只出 Apple Silicon 版本 |
| `npm run dist:mac:x64` | 只出 Intel 版本 |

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
- `mac`：图标取 `build/icons/icon-1024.png`（electron-builder 自动转 `.icns`）；`category` 为教育类；`darkModeSupport` 开启；目标为 `dmg` + `zip`，默认同时出 arm64 与 x64。
- `mac.artifactName` 固定为 `${productName}-${version}-${arch}.${ext}`，确保发行脚本和自动更新能可靠区分 Apple Silicon 与 Intel 的 DMG。
- `mac.extendInfo`：`CFBundleDisplayName` 与相机/麦克风用途说明（`NSCameraUsageDescription`、`NSMicrophoneUsageDescription`），供系统权限弹窗展示。

`build/nsis-uninstall.nsh` 同时把安装目录固定为 `D:\GrowBuddy`（NSIS 会消费 `/D=` 参数，因此安装时不可改目录）。

## 原生模块残留清理

`better-sqlite3` 使用 Node-API 预编译包（`node_modules/better-sqlite3/prebuilds/`），`npmRebuild` 保持关闭。但 13.2.0 起它的加载顺序变了：**本地存在自行编译的产物时会优先加载** `node_modules/better-sqlite3/build/`，而不是预编译包。

本机换过 Node / Electron 版本后残留的 `build/` 会被静默打进安装包，表现是「本地能跑、装机版报 `NODE_MODULE_VERSION` 不匹配」。因此 `dist`、`pack`、`dist:mac*`、`pack:mac` 都会先执行：

```bash
npm run native:clean     # 等价于 node scripts/clean-native.mjs
```

脚本删除 `node_modules/better-sqlite3/build`，并检查当前 `platform-arch` 的预编译包是否存在；没有残留时只打印一行提示，不影响打包。

**升级 Electron 后必须重新打包并单独验证数据库读写与迁移**——预编译包是 Node-API 的，ABI 稳定不等于数据层无风险。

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
- macOS 走系统「登录项」：`app.setLoginItemSettings({ openAtLogin, args: ['--hidden'] })`，开关逻辑与托盘菜单一致；首次开启后可在「系统设置 → 通用 → 登录项」里看到 GrowBuddy，若显示「需要批准」需手动允许。
- 实现集中在 `src/main/autoLaunch.ts`，`main/index.ts` 只负责状态同步与托盘刷新。

## macOS 支持

桌面端主进程已做跨平台适配，macOS 目标为 macOS 12+（Apple Silicon 与 Intel 双架构）。**`.dmg` 只能在 Mac 上打**，Windows 机器无法交叉编译出可用包。

```bash
# 在 Mac 上（先 npm install）
npm run dist:mac          # dmg + zip，arm64 与 x64 各一份
npm run dist:mac:arm64    # 只出 Apple Silicon
```

要点：

- **原生模块**：`better-sqlite3` 使用 Node-API 预编译，包内自带 `darwin-arm64.node` / `darwin-x64.node`，无需 `electron-rebuild`；`npmRebuild` 保持关闭。
- **签名**：默认由 electron-builder 自动查找证书；本机没有证书时会跳过签名（日志出现 `skipped macOS application code signing`），产物仍可运行。首次打开需在 Finder 里右键 →「打开」，或执行 `xattr -dr com.apple.quarantine /Applications/宝贝快长大.app`。正式分发建议配置 `CSC_LINK` / `CSC_KEY_PASSWORD` 并做公证（notarize）。
- **托盘**：macOS 的 `nativeImage` 不能读 PNG 压缩条目的 `.ico`，菜单栏改用 `resources/icon.png` 缩放到 18pt。
- **应用菜单**：macOS 不设应用菜单会导致 Cmd+Q / Cmd+C / Cmd+V 全部失效，`buildApplicationMenu()` 会注册应用、编辑、显示、窗口四组菜单；Windows 保持“无菜单”原状。
- **窗口行为**：关闭窗口只隐藏，点 Dock 图标或菜单里的「显示 宝贝快长大」恢复；Cmd+Q 走标准退出流程（会先执行各模块的 shutdown）。
- **防火墙**：macOS 没有 netsh 规则，摄像头取流、投屏、局域网同步端口由系统在首次监听时弹窗询问，所以这三个防火墙状态在 macOS 直接返回 `granted`，界面不会提示“去授权”。
- **系统权限**：录屏功能需要「屏幕录制」权限（系统设置 → 隐私与安全性 → 屏幕录制），未授权时 `desktopCapturer` 返回空列表，主进程日志会打印当前权限状态；相机/麦克风用途在 `mac.extendInfo` 里已声明。
- **原生二进制**：见下一节，`adb-*`、`go2rtc-*`、`ffmpeg-*` 均按当前平台与架构取用，非 Windows 平台下载后会自动补 `chmod 755`。
- **分发**：`npm run release:gitee` 会识别 `release/` 里的 macOS DMG 与 ZIP 并上传；DMG 文件名必须显式包含 `arm64` 或 `x64`，无法识别架构会直接报错。自动更新只使用与当前架构一致的 DMG，ZIP 仅供手动下载。脚本仍需在安装包所在机器上运行（通常是 Windows），Mac 出包后把产物复制过来即可。

## 卸载

`build/nsis-uninstall.nsh` 在卸载时清理：

- `HKCU\...\Run\GrowBuddy` 与 `HKCU\...\StartupApproved\Run\GrowBuddy`
- 旧名称 `BaobeiKuaiZhangDa` 的同名注册项
- 防火墙规则 `GrowBuddy go2rtc` 与 `GrowBuddy TV Cast`

用户数据目录 `%APPDATA%\GrowBuddy\` 不会被卸载程序删除，需要时手动清理。

## 按需下载的附加资源

安装包只保留离线必需的大件（ffmpeg、电视端 APK 与 Web）。以下资源改为首次使用时下载：

- 缓存目录：`%APPDATA%\GrowBuddy\artifacts\`（macOS 为 `~/Library/Application Support/GrowBuddy/artifacts/`，两者都由 `app.getPath('userData')` 派生）
  - `adb/adb.exe` + 两个 DLL（macOS 只有 `adb`）
  - `mobile/GrowBuddyMobile.apk`
  - `go2rtc/go2rtc.exe`（macOS 为 `go2rtc`）
  - `poetry/`：按年级拆分的古诗词素材包
  - `release.json`：最近一次成功读取的发行版信息
- 附件命名规则：`<组件>-<平台>-<架构>[.exe]`，平台为 `win` / `darwin` / `linux`，架构为 `x64` / `arm64`。
- 下载来源：
  - adb：优先 Gitee 发行版附件 `adb-<平台>-<架构>.zip`，失败回退 Google 官方 platform-tools（Windows / macOS / Linux 都有对应包）。
  - 其余：Gitee 发行版附件 `GrowBuddyMobile.apk`、`go2rtc-<平台>-<架构>[.exe]`、按年级拆分的 `poetry-*.zip`。
  - ffmpeg：优先 Gitee 附件 `ffmpeg-<平台>-<架构>[.exe]`；macOS 上也可 `brew install ffmpeg`，客户端会直接使用系统 PATH 里的 ffmpeg。
- `artifacts.json` 里的每条记录只在文件名与当前平台产物一致时用于校验，避免拿别的平台的哈希去校验下载结果。
- 非 Windows 平台下载到的二进制会自动 `chmod 755`，否则 `spawn` 会报 EACCES。
- 完整性：读取同发行版的 `artifacts.json`，下载后校验大小与 sha256。
- 命中缓存后不再联网；删除缓存目录即可强制重新下载。
- 客户端代码：`src/main/artifacts/`（Gitee API、下载校验、缓存、诗词素材协议）与 `src/main/tvsetup/adb.ts`（解析顺序）。

## 语音包（TTS）

TTS 语音包与上面的附加资源分开管理：**不随安装包分发**，`package.json` 的 `files` / `extraResources` 没有语音包条目，因此安装包体积不增加。实现代码在 `src/main/speech/models.ts`，配置与链路见 [终端语音与声纹](terminal-voice.md)。

- **按需下载**：只有链路真的走到 `sherpa` 时才下载；启动后的 idle 预热只加载盘上已有的语音包，不联网。
- **位置**：`<userData>/models/tts/<id>/`（Windows 为 `%APPDATA%\GrowBuddy\models\tts\<id>\`，macOS 为 `~/Library/Application Support/GrowBuddy/models/tts/<id>/`）。
- **manifest 校验**：必须包含 `license`、`source`，以及每个文件的 `path` / `url` / `sha256` / `size`；缺任何一项都拒装。
- **安装方式**：先写 `<id>.downloading/`，逐文件校验 sha256 与大小，全部通过才原子改名为 `<id>/`；中断或异常会清掉半成品。
- **失败回落**：未下载、下载失败、sha256 / size 不符、manifest 缺字段或已装包事后校验失败时，`sherpa` 报不可用并**继续链上下一个可用引擎**，不影响其它引擎；校验失败的已装包会在下次使用时删除重下。
- **来源**：仓库不内置语音包清单，语音包 id 与 manifest 地址由家长端语音页填写（`settings.voice.tts.modelId` / `modelManifestUrl`）；为空时 `sherpa` 直接按不可用处理。

### 发布前待办：清理 / 配额 / 卸载（F5）

本版**不新增实现**，现状与打算如下，发布前需补齐：

- **现状**：语音包只增不减；没有总容量上限，也不在 idle 或退出时清理；卸载程序只删安装目录与注册表，`%APPDATA%\GrowBuddy\models\tts\` 会保留（与用户数据目录策略一致）；异常中断的 `<id>.downloading/` 要等下次同 id 安装时才会被覆盖。
- **清理**：计划给每个包记录 `lastUsedAt` 与目录实际占用，按「最近最少使用」在 idle 时清理超出保留数量的包；启动时扫描并删除超过 24 小时的 `.downloading/` 残留；家长端语音页提供「清理未使用语音包」。
- **配额**：计划在设置里加总容量上限（默认按 2 GB 量级）与单包上限，下载前先算大小，超限直接拒绝并提示可清理的包；家长端显示已用 / 上限与每个包的大小。
- **卸载**：计划在 NSIS 卸载页增加可选项「同时删除已下载的语音包」（默认不勾选，避免误删用户已下载内容）；macOS 无安装器，保持「删除应用不删 `userData`」，在文档与家长端说明手动清理路径。
- **验收口径**：清理后不影响云端回落；配额拒绝时不留下半成品；卸载勾选后 `models/tts/` 为空且不影响数据库与其它 `artifacts/` 资源。

## 各端自动更新

正式安装版始终先解析 Gitee `releases/latest` 及同发行版的 `artifacts.json`，不会从渲染进程接收任意下载地址或安装路径。当 Windows 安装包超过 Gitee 单附件 100MB 上限时，安装包改挂到 GitHub Release，`artifacts.json` 的 `desktopInstallers` 条目通过 `url` 记录镜像直链；更新器优先使用该直链，没有直链时再按文件名匹配 Gitee 附件。

清单里没有 `desktopInstallers`（例如用 `--skip-installer` 只发手机版）时，桌面端更新器匹配不到本平台且版本号相同的安装包，会安静地显示「已是最新」，不会误装旧包；这种情况桌面端只能靠 `npm run update:local` 在本机更新。

| 平台 | 更新判定与安装方式 |
| --- | --- |
| Windows | 数字段比较版本号，只选 `win32/x64/nsis`；确认后由脱离主进程的 PowerShell 等待旧进程退出，执行 NSIS `/S`，成功后重启，异常时记录日志并尝试重开旧版本 |
| macOS | 只选与当前 `arm64` / `x64` 一致的 DMG；确认后打开 DMG 并退出，由用户在卷宗中拖放替换，不解压 ZIP 覆盖 `.app` |
| Android | 只接受远端 `versionCode` 大于本机的 `GrowBuddyMobile.apk`；安装前复验，必要时引导未知来源授权，最终由系统安装界面确认 |

共同约束：

- 桌面启动后检查一次、每 6 小时再检查；Android 还会在符合 6 小时间隔的回前台时检查。手动桌面检查会绕过 10 分钟内存缓存。
- 发现新版本后自动下载，但只在下载、大小与 SHA-256 校验全部通过后请求用户确认，不自动降级。
- 桌面缓存位于 `<userData>/updates/<version>/<原始文件名>`；Android 缓存位于应用 `cacheDir/updates/<versionCode>-GrowBuddyMobile.apk`。已有缓存必须重新校验才能复用，`.part` 文件不能安装。
- 自动网络或下载失败只更新设置页状态并写日志，不反复打断孩子；用户可重试或打开发行页。
- 桌面开发模式、`BKHZD_USER_DATA` 测试数据目录、移动 Web / 非 Android 环境均不执行真实自动更新。
- 更新沿用正常退出和数据关闭流程，不清除数据库、配对信息或设置。Windows 辅助安装日志为现有日志目录下的 `update.log`。
- GrowBuddyTV 和 Web 不在应用自更新范围内，也没有第二下载源或独立更新服务器。
- 电视端 `versionCode` 不再手写：`android/tvapp/build.gradle` 从根 `package.json` 取版本，按 `major*10000 + minor*100 + patch` 计算（1.16.6 → 11606），`scripts/build-tv-apk.mjs` 传 `-PtvVersionCode` 并把同一个值写进 `resources/tv/manifest.json`，保证「版本号变了系统就认得出」。
- 电视端升级仍由电脑端 `adb install` 推送：`/tv-link/ping` 与 `/tv-link/hello` 会带回电脑端内置 APK 的 `tvAppVersionCode`，电视端 MENU 浮层据此提示「电脑端已有新版本」；`/tv-link/app` 供电视查询内置 APK 的版本、大小与 SHA-256，不提供下载安装。

实现位于 `src/main/updater/`、`src/main/artifacts/`、`android/app/src/main/java/com/growbuddy/app/AppUpdatePlugin.java` 与 `src/mobile/src/lib/appUpdate.ts`。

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
4. 生成 `release/artifacts.json`：除组件版本、大小与 SHA-256 外，`artifacts.desktopInstallers` 还记录每个 Windows / macOS 安装包的 `versionName`、`platform`、`arch` 与 `format`；
5. 上传安装包、`GrowBuddyMobile.apk`、`adb-win-x64.zip`、`go2rtc-win-x64.exe`、诗词素材包、`artifacts.json`；
6. 将 Windows NSIS 写成 `win32/x64/nsis`，将架构明确的 macOS DMG 写成 `darwin/arm64` 或 `darwin/x64`；桌面条目版本必须等于 `package.json` 版本，ZIP 不进入自动下载清单。

> 版本口径：当前版本为 **v1.23.0**（`package.json` 与 `src/shared/version.ts` 一致），内容是第六部史诗「指尖星球」46 关。`v1.22.1` 是 12 月 23 日补发的事务日志 P1、多钱包与云资源用量；`v1.22.0` 是 12 月 23 日先发的标签；`v1.20.1` 是**不含 P2/P3 批次的先行标签**，只用于当时的分支验证；请勿把 `v1.20.1` 当作 v1.20 的完整版本。发版前以 `npm run release:check` 的版本一致性检查为准。

注意：Gitee 单个附件上限 100MB，仓库附件总量 1GB。Windows 安装包超限时不再挂到 Gitee：先跑 `npm run release:github` 把安装包传到 GitHub（脚本回写 `release/github-assets.json` 直链映射），再跑 `npm run release:gitee`，清单条目带 `url` 镜像直链、不占用 Gitee 附件配额；`release:all` 已按「先 GitHub 后 Gitee」排序。其余公共资源仍受 100MB 约束，超限时脚本会中止（实测每个完整版本约 207MB，只保留最近 3～4 个版本的附件即可，旧版本的附件可用 API 删除释放配额）。只更新手机端时可用 `--skip-installer`，此时不写 `desktopInstallers`；重复运行会跳过已存在的同名附件，只有需要覆盖同名文件时才用 `--force`。完整用法见 `scripts/gitee-release.mjs` 头部注释与 `npm run release:check` 的自检输出（仓库不再维护 `.trae/skills/...` 内部技能文档）。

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

如果 Gradle 报 `repo.maven.apache.org` 的 TLS 握手被中断（`Remote host terminated the handshake`，拉 `protobuf-java-util` 之类依赖时出现），是本地网络不通 Maven Central，不是工程问题。用阿里云镜像重跑即可：

```bash
npm run build:mobile && cd android
gradlew.bat assembleDebug --init-script ../scripts/gradle-aliyun-mirror.gradle
cd .. && copy android\app\build\outputs\apk\debug\app-debug.apk resources\mobile\GrowBuddyMobile.apk
```

`npm run android:apk` 的最后一步就是这行复制，跑完镜像构建后手动补上即可让发行脚本找到 APK。

Capacitor 配置见 `capacitor.config.ts`（`appId`、`appName`、`webDir: dist-mobile`、`cleartext: true`）。手机端只包含打卡、作品、记账、动态与同步设置；勋章、目标、兑换、计时、养成、史诗等能力仍在电脑端。详细说明见 [手机与平板端](mobile.md)。

## 发布前检查

- `npm run typecheck` 与 `npm test` 通过；涉及界面/桌面能力时再跑 `npm run test:ui`。
- `build/` 下图标齐全，必要时已执行 `npm run icons`。
- `resources/ffmpeg` 与 `resources/go2rtc` 已就绪（书桌检查与摄像头需要）。
- `package.json` 版本号与更新日志 `src/renderer/src/lib/changelog.ts` 一致；Android `versionName` 同步，`versionCode` 必须高于上一版。
- 执行 `npm run release:gitee -- --dry-run`，核对 Windows、macOS、APK 的版本、平台、架构、大小与 SHA-256。
- 安装包安装到干净环境验证：启动、托盘、开机自启、数据迁移、卸载清理。
- 使用更高版本的测试发行版验证自动检查、自动下载、缓存复用、哈希失败拒绝、手动重试和确认安装；macOS 分别验证两种架构，Android 验证未知来源授权与系统安装确认。
