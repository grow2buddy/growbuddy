/**
 * 本地安装更新脚本
 *
 * 在修改功能后，一键完成：类型检查 → 单元测试 → 构建 → 打包 → 更新本地已安装的应用。
 *
 * 用法：
 *   node scripts/update-local.cjs [选项]
 *
 * 选项：
 *   --skip-test   跳过类型检查与单元测试，直接构建打包
 *   --quick       快速模式：打包为免安装目录并直接覆盖到安装目录（不走 NSIS 安装器，更快）
 *   --no-kill     不结束正在运行的应用进程（可能导致文件被占用而安装失败）
 *   --no-launch   安装完成后不自动启动应用（默认会自动启动）
 *   --no-typecheck 仅跳过类型检查（仍跑单元测试）
 *   --install-dir <路径> 自定义安装目录（仅 --quick 模式生效；NSIS 安装固定为 D:\GrowBuddy）
 *   --help        显示本帮助
 *
 * 默认流程（NSIS 静默安装）：
 *   1. npm run typecheck
 *   2. npm test
 *   3. taskkill 结束 GrowBuddy.exe
 *   4. electron-vite build
 *   5. electron-builder --win 生成 NSIS 安装包
 *   6. 运行安装包 /S 静默安装（保留用户数据）
 *   7. 验证安装结果并自动启动应用（--no-launch 可关闭）
 *
 * 用户数据保存在 %APPDATA%\GrowBuddy\growup.db（SQLite），安装更新不会清除。
 */

const HELP_TEXT = `GrowBuddy（宝贝快长大） — 本地安装更新脚本

用法：
  node scripts/update-local.cjs [选项]

选项：
  --skip-test       跳过类型检查与单元测试，直接构建打包
  --quick           快速模式：打包为免安装目录并直接覆盖到安装目录（不走 NSIS 安装器，更快）
  --no-kill         不结束正在运行的应用进程（可能导致文件被占用而安装失败）
  --no-launch       安装完成后不自动启动应用（默认会自动启动）
  --no-typecheck    仅跳过类型检查（仍跑单元测试）
  --install-dir <路径>  自定义安装目录（仅 --quick 模式生效；NSIS 安装固定为 D:\\GrowBuddy）
  --help            显示本帮助

默认流程（NSIS 静默安装）：
  1. npm run typecheck
  2. npm test
  3. taskkill 结束 GrowBuddy.exe
  4. electron-vite build
  5. electron-builder --win 生成 NSIS 安装包
  6. 运行安装包 /S 静默安装（保留用户数据）
  7. 验证安装结果；若 NSIS 安装不完整，自动回退到快速覆盖模式
  8. 自动启动应用（--no-launch 可关闭）

用户数据保存在 %APPDATA%\\GrowBuddy\\growup.db，安装更新不会清除。
`

const { execSync, spawn, spawnSync } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const join = path.join
const ROOT = path.resolve(__dirname, '..')
const PKG = require(path.join(ROOT, 'package.json'))
const EXE_NAME = 'GrowBuddy.exe'
const PRODUCT_NAME = PKG.build.productName
// 固定安装目录（未通过 --install-dir 指定时使用）
const DEFAULT_INSTALL_DIR = 'D:\\GrowBuddy'

function log(msg) {
  process.stdout.write(`${msg}\n`)
}

function fail(msg, code = 1) {
  process.stderr.write(`\n❌ ${msg}\n`)
  process.exit(code)
}

function run(cmd, opts = {}) {
  log(`\n$ ${cmd}`)
  execSync(cmd, { stdio: 'inherit', cwd: ROOT, ...opts })
}

function parseArgs(argv) {
  const args = {
    skipTest: false,
    quick: false,
    noKill: false,
    noLaunch: false,
    noTypecheck: false,
    installDir: null,
    help: false
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    switch (a) {
      case '--skip-test':
        args.skipTest = true
        break
      case '--quick':
        args.quick = true
        break
      case '--no-kill':
        args.noKill = true
        break
      case '--no-launch':
        args.noLaunch = true
        break
      case '--no-typecheck':
        args.noTypecheck = true
        break
      case '--install-dir':
        args.installDir = argv[++i]
        break
      case '--help':
      case '-h':
        args.help = true
        break
      default:
        if (a.startsWith('--install-dir=')) {
          args.installDir = a.slice('--install-dir='.length)
        } else {
          fail(`未知参数：${a}\n使用 --help 查看用法`)
        }
    }
  }
  return args
}

function killApp() {
  log('\n🛑 结束正在运行的应用进程...')
  let killed = false
  // 最多重试 5 次，确保所有 Electron 子进程都被结束并释放文件句柄
  for (let i = 0; i < 5; i += 1) {
    if (!isAppRunning()) break
    try {
      execSync(`taskkill /F /IM ${EXE_NAME}`, { stdio: 'pipe' })
      killed = true
    } catch {
      // 继续循环，直到 isAppRunning 返回 false
    }
    // 给系统一点时间释放文件句柄
    execSync('ping -n 2 127.0.0.1 >nul', { stdio: 'pipe' })
  }
  if (isAppRunning()) {
    log(`  ⚠️ 仍有 ${EXE_NAME} 进程残留，后续将尝试通过单实例锁激活窗口`)
  } else if (killed) {
    log(`  已结束 ${EXE_NAME}`)
  } else {
    log('  应用未在运行，跳过')
  }
}

function findInstaller() {
  const releaseDir = path.join(ROOT, 'release')
  if (!fs.existsSync(releaseDir)) return null
  // NSIS 安装包命名：<productName> Setup <version>.exe
  // release/ 里可能残留旧版本的安装包，必须按本次构建的版本号挑选，
  // 不能直接取第一个匹配项，否则会运行旧版本安装包导致校验失败。
  const installers = fs
    .readdirSync(releaseDir)
    .filter((f) => /\.exe$/i.test(f) && /setup/i.test(f))
    .map((f) => path.join(releaseDir, f))
  if (installers.length === 0) return null

  const expected = `${PRODUCT_NAME} Setup ${PKG.version}.exe`
  const exact = installers.find((f) => path.basename(f) === expected)
  if (exact) {
    cleanStaleInstallers(installers, exact)
    return exact
  }

  // 版本号没对上时退回最新生成的安装包，并给出提示
  installers.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
  log(`  ⚠️ 未找到本版本安装包「${expected}」，改用最新生成的：${path.basename(installers[0])}`)
  return installers[0]
}

/**
 * 清理 release/ 中旧版本的安装包（连同对应 .blockmap），只保留本次构建的产物。
 */
function cleanStaleInstallers(installers, keep) {
  const removed = []
  for (const file of installers) {
    if (file === keep) continue
    try {
      fs.rmSync(file, { force: true })
      fs.rmSync(`${file}.blockmap`, { force: true })
      removed.push(path.basename(file))
    } catch (error) {
      log(`  ⚠️ 旧安装包删除失败：${path.basename(file)}（${error.message}）`)
    }
  }

  // 安装包已不存在但 .blockmap 残留的情况也一并清掉
  const releaseDir = path.dirname(keep)
  for (const file of fs.readdirSync(releaseDir)) {
    if (!/\.exe\.blockmap$/i.test(file)) continue
    const exe = join(releaseDir, file.slice(0, -'.blockmap'.length))
    if (fs.existsSync(exe)) continue
    try {
      fs.rmSync(join(releaseDir, file), { force: true })
      removed.push(file)
    } catch (error) {
      log(`  ⚠️ 残留 .blockmap 删除失败：${file}（${error.message}）`)
    }
  }

  if (removed.length > 0) {
    log(`  🧹 已清理旧安装包：${removed.join('、')}`)
  }
}

function hashFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

/**
 * 验证安装目录中的文件是否为本次构建的产物。
 * exe 只是外壳，不同版本的 exe 大小/哈希可能完全相同，不能用它判断；
 * 真正的业务代码在 resources/app.asar 中，以它的 SHA256 为准。
 */
function verifyInstall(installDir) {
  if (!installDir || !fs.existsSync(join(installDir, EXE_NAME))) return false
  const buildAsar = join(ROOT, 'release', 'win-unpacked', 'resources', 'app.asar')
  const installedAsar = join(installDir, 'resources', 'app.asar')
  if (!fs.existsSync(buildAsar)) return true // 没有构建产物可比，跳过校验
  if (!fs.existsSync(installedAsar)) return false
  try {
    return hashFile(installedAsar) === hashFile(buildAsar)
  } catch {
    return false
  }
}

function getInstallDir() {
  // 安装目录固定：命令行 --install-dir 优先，否则用 DEFAULT_INSTALL_DIR
  return global._args.installDir || DEFAULT_INSTALL_DIR
}

function silentInstallNsis() {
  const installer = findInstaller()
  if (!installer) {
    fail('未找到 NSIS 安装包，请确认 electron-builder 已成功输出到 release/ 目录')
  }
  log(`\n📦 运行安装包（静默安装）：${path.basename(installer)}`)
  // 安装目录由安装包的 customInit 固定为 D:\GrowBuddy（NSIS 会自行消费 /D 参数，
  // 无法通过 /D 覆盖），因此这里只传 /S
  const result = spawnSync(installer, ['/S'], { stdio: 'inherit' })
  if (result.status !== 0) {
    log(`  安装包退出码：${result.status}`)
    log('  NSIS 静默安装可能未完整执行，尝试回退到快速覆盖模式...')
    quickOverwrite()
    return
  }

  // 安装后验证：确认 exe 确实被更新
  const installDir = getInstallDir()
  if (installDir && verifyInstall(installDir)) {
    log('  安装完成并验证通过')
  } else {
    log('  ⚠️ 安装后验证未通过（app.asar 未更新，可能被安全软件锁定），自动回退到快速覆盖模式...')
    quickOverwrite()
  }
}

function quickOverwrite() {
  const unpackedDir = path.join(ROOT, 'release', 'win-unpacked')
  if (!fs.existsSync(unpackedDir)) {
    fail('未找到免安装构建产物 release/win-unpacked，请确认 electron-builder --dir 已执行')
  }
  const installDir = getInstallDir()
  log(`\n📋 快速覆盖安装目录：${installDir}`)

  if (!fs.existsSync(installDir)) {
    fs.mkdirSync(installDir, { recursive: true })
  }

  // 使用 robocopy 同步
  // /IS /IT 强制覆盖相同文件（避免同大小文件被跳过）
  // /NODCOPY 不复制目录属性（避免安全软件阻止目录属性修改）
  const RC_ARGS = ['/IS', '/IT', '/NODCOPY', '/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/R:1', '/W:1']
  const copy = (mode) => spawnSync('robocopy', [unpackedDir, installDir, mode, ...RC_ARGS], { stdio: 'inherit' }).status

  let status = copy('/MIR')
  // robocopy 退出码 0-7 均表示成功
  if (status !== null && status > 7) {
    // 旧文件可能被安全软件锁定导致 /MIR 删除失败，改为覆盖式复制（不删除多余文件）
    log(`  /MIR 退出码：${status}，改用 /E 覆盖式复制（不删除安装目录中的旧文件）...`)
    status = copy('/E')
    if (status !== null && status > 7) {
      fail(
        `文件复制失败，robocopy 退出码：${status}\n` +
          `  目标目录可能被安全软件锁定，可用 --install-dir 指定其他目录后重试。`
      )
    }
    log('  ⚠️ 已用覆盖方式更新，安装目录中可能残留旧版本的多余文件（不影响运行）')
  }

  global._lastInstallDir = installDir
  if (!verifyInstall(installDir)) {
    fail(`覆盖后校验失败：${path.join(installDir, 'resources', 'app.asar')} 与构建产物不一致`)
  }
  log('  覆盖完成并校验通过')
}

function isAppRunning() {
  try {
    const out = execSync(`tasklist /FI "IMAGENAME eq ${EXE_NAME}" /NH`, {
      stdio: 'pipe',
      encoding: 'utf8'
    })
    return out.includes(EXE_NAME)
  } catch {
    return false
  }
}

function waitForApp(seconds = 10) {
  for (let i = 0; i < seconds; i += 1) {
    execSync('ping -n 2 127.0.0.1 >nul', { stdio: 'pipe' })
    if (isAppRunning()) return true
  }
  return false
}

function launchApp() {
  const installDir = global._lastInstallDir || getInstallDir()
  const exe = installDir && path.join(installDir, EXE_NAME)
  if (!exe || !fs.existsSync(exe)) {
    log(`\n⚠️ 未找到 ${exe || '应用可执行文件'}，跳过自动启动`)
    return false
  }
  const wasRunning = isAppRunning()
  if (wasRunning) {
    log(`\n🚀 应用已在运行，尝试激活窗口：${exe}`)
  } else {
    log(`\n🚀 启动应用：${exe}`)
  }
  // 优先通过资源管理器启动：应用挂在 explorer 下，
  // 即使脚本运行在受限终端或作业对象中，也不会随终端退出被一起结束。
  // 若应用已在运行，启动第二个实例会触发 Electron 单实例锁的 second-instance 事件，
  // 从而激活已有窗口（主进程会调用 showMainWindow）。
  try {
    spawn('explorer.exe', [exe], { detached: true, stdio: 'ignore' }).unref()
  } catch (error) {
    log(`  通过资源管理器启动失败：${error.message}`)
  }
  if (waitForApp()) {
    log(wasRunning ? '  应用窗口已激活' : '  应用已启动')
    return true
  }

  // 兜底：直接启动
  log('  改用以独立进程方式重试...')
  try {
    spawn(exe, [], {
      cwd: installDir,
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    }).unref()
  } catch (error) {
    log(`  启动失败：${error.message}`)
  }
  if (waitForApp()) {
    log(wasRunning ? '  应用窗口已激活' : '  应用已启动')
    return true
  }

  log('  ⚠️ 未检测到应用进程，可能被安全软件拦截；请手动双击桌面快捷方式启动')
  return false
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  global._args = args
  if (args.help) {
    log(HELP_TEXT)
    return
  }

  log(`═══════════════════════════════════════════`)
  log(`  ${PRODUCT_NAME} 本地安装更新`)
  log(`  版本：${PKG.version}`)
  log(`  模式：${args.quick ? '快速覆盖（免安装目录）' : 'NSIS 静默安装（失败自动回退快速覆盖）'}`)
  log(`  测试：${args.skipTest ? '跳过' : args.noTypecheck ? '仅单元测试' : '类型检查 + 单元测试'}`)
  if (args.installDir) log(`  安装目录：${args.installDir}`)
  log(`═══════════════════════════════════════════`)

  // 1. 类型检查
  if (!args.skipTest && !args.noTypecheck) {
    log('\n🔍 运行类型检查...')
    run('npm run typecheck')
  }

  // 2. 单元测试
  if (!args.skipTest) {
    log('\n🧪 运行单元测试...')
    run('npm test')
  }

  // 3. 结束运行中的进程
  if (!args.noKill) {
    killApp()
  }

  // 4. 构建
  log('\n🏗️  构建应用...')
  run('npm run build')

  // 4.5 内置电视端 APK 跟版本对齐（旧包被一路带出门过一次：安装包里的还是 1.16.23）
  log('\n📺 校验内置电视端 APK...')
  run('node scripts/tv-apk-guard.mjs')

  // 5. 打包 + 安装
  if (args.quick) {
    log('\n📦 打包免安装目录...')
    run('npx electron-builder --win --dir')
    quickOverwrite()
  } else {
    log('\n📦 打包 NSIS 安装包...')
    run('npx electron-builder --win')
    silentInstallNsis()
  }

  // 6. 启动（默认自动拉起，可通过 --no-launch 禁用）
  const shouldLaunch = !args.noLaunch
  const launched = shouldLaunch ? launchApp() : false

  log(`\n✅ 本地安装已更新到 v${PKG.version}`)
  if (shouldLaunch && launched) {
    log('   应用已自动启动；如需静默安装不启动，加 --no-launch 参数。')
  } else if (shouldLaunch) {
    log(`   自动启动未成功，请手动运行 ${join(getInstallDir(), EXE_NAME)}`)
  } else {
    log(`   手动启动：开始菜单 / 桌面快捷方式，或运行 ${join(getInstallDir(), EXE_NAME)}`)
  }
}

main()
