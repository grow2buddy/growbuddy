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
 *   --launch      安装完成后自动启动应用
 *   --no-typecheck 仅跳过类型检查（仍跑单元测试）
 *   --help        显示本帮助
 *
 * 默认流程（NSIS 静默安装）：
 *   1. npm run typecheck
 *   2. npm test
 *   3. taskkill 结束 BaobeiKuaiZhangDa.exe
 *   4. electron-vite build
 *   5. electron-builder --win 生成 NSIS 安装包
 *   6. 运行安装包 /S 静默安装（保留用户数据）
 *
 * 用户数据保存在 %APPDATA%\baobei-kuai-zhang-da\data.json，安装更新不会清除。
 */

const HELP_TEXT = `宝贝快长大 — 本地安装更新脚本

用法：
  node scripts/update-local.cjs [选项]

选项：
  --skip-test       跳过类型检查与单元测试，直接构建打包
  --quick           快速模式：打包为免安装目录并直接覆盖到安装目录（不走 NSIS 安装器，更快）
  --no-kill         不结束正在运行的应用进程（可能导致文件被占用而安装失败）
  --launch          安装完成后自动启动应用
  --no-typecheck    仅跳过类型检查（仍跑单元测试）
  --install-dir <路径>  指定安装目录（用于 --quick 模式或 NSIS 静默安装的 /D 参数）
  --help            显示本帮助

默认流程（NSIS 静默安装）：
  1. npm run typecheck
  2. npm test
  3. taskkill 结束 BaobeiKuaiZhangDa.exe
  4. electron-vite build
  5. electron-builder --win 生成 NSIS 安装包
  6. 运行安装包 /S 静默安装（保留用户数据）
  7. 验证安装结果；若 NSIS 安装不完整，自动回退到快速覆盖模式

用户数据保存在 %APPDATA%\\baobei-kuai-zhang-da\\data.json，安装更新不会清除。
`

const { execSync, spawnSync } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const join = path.join
const ROOT = path.resolve(__dirname, '..')
const PKG = require(path.join(ROOT, 'package.json'))
const EXE_NAME = 'BaobeiKuaiZhangDa.exe'
const PRODUCT_NAME = PKG.build.productName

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
    launch: false,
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
      case '--launch':
        args.launch = true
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
  try {
    execSync(`taskkill /F /IM ${EXE_NAME}`, { stdio: 'pipe' })
    log(`  已结束 ${EXE_NAME}`)
  } catch {
    log('  应用未在运行，跳过')
  }
  // 给系统一点时间释放文件句柄
  execSync('ping -n 2 127.0.0.1 >nul', { stdio: 'pipe' })
}

function findInstaller() {
  const releaseDir = path.join(ROOT, 'release')
  if (!fs.existsSync(releaseDir)) return null
  const files = fs.readdirSync(releaseDir)
  // NSIS 安装包命名：<productName> Setup <version>.exe
  const installer = files.find((f) => /\.exe$/i.test(f) && /setup/i.test(f))
  return installer ? path.join(releaseDir, installer) : null
}

/** 从注册表查找安装目录（NSIS 写入的 UninstallString） */
function findInstallDirFromRegistry() {
  const keys = [
    `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall`,
    `HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall`,
    `HKLM\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall`
  ]
  for (const base of keys) {
    try {
      const out = execSync(`reg query "${base}" /s /f "${PRODUCT_NAME}"`, {
        stdio: ['pipe', 'pipe', 'pipe']
      }).toString()
      const match = out.match(/UninstallString\s+REG_(?:EXPAND_)?SZ\s+(.+)/i)
      if (match) {
        const uninstall = match[1].trim().replace(/^"|"$/g, '')
        const dir = path.dirname(uninstall)
        if (fs.existsSync(path.join(dir, EXE_NAME))) return dir
      }
      const locMatch = out.match(/InstallLocation\s+REG_(?:EXPAND_)?SZ\s+(.+)/i)
      if (locMatch) {
        const dir = locMatch[1].trim().replace(/^"|"$/g, '').replace(/\\$/, '')
        if (fs.existsSync(path.join(dir, EXE_NAME))) return dir
      }
    } catch {
      // 该注册表项不存在，继续下一个
    }
  }
  return null
}

/** 在常见默认路径中查找安装目录 */
function findInstallDirByDefault() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'Programs', PRODUCT_NAME),
    path.join(process.env.PROGRAMFILES || '', PRODUCT_NAME),
    path.join(process.env['PROGRAMFILES(X86)'] || '', PRODUCT_NAME)
  ]
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, EXE_NAME))) return dir
  }
  return null
}

function findInstallDir() {
  return findInstallDirFromRegistry() || findInstallDirByDefault()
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
  // 优先使用命令行指定的安装目录
  if (global._args.installDir) return global._args.installDir
  return findInstallDir()
}

function silentInstallNsis() {
  const installer = findInstaller()
  if (!installer) {
    fail('未找到 NSIS 安装包，请确认 electron-builder 已成功输出到 release/ 目录')
  }
  log(`\n📦 运行安装包（静默安装）：${path.basename(installer)}`)
  const args = ['/S']
  // 若指定了安装目录，用 /D 传给 NSIS（必须是最后一个参数，不加引号）
  if (global._args.installDir) {
    args.push(`/D=${global._args.installDir}`)
  }
  const result = spawnSync(installer, args, { stdio: 'inherit' })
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
  let installDir = getInstallDir()

  // 若未找到已安装目录，使用默认路径或命令行指定路径
  if (!installDir) {
    installDir = global._args.installDir || path.join(process.env.LOCALAPPDATA || '', 'Programs', PRODUCT_NAME)
    log(`\n📋 未找到已安装目录，将全新安装到：${installDir}`)
  } else {
    log(`\n📋 快速覆盖安装目录：${installDir}`)
  }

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

function launchApp() {
  const installDir = global._lastInstallDir || getInstallDir()
  if (installDir && fs.existsSync(path.join(installDir, EXE_NAME))) {
    const exe = path.join(installDir, EXE_NAME)
    log(`\n🚀 启动应用：${exe}`)
    spawnSync(exe, [], { stdio: 'ignore', detached: true })
  } else {
    log('\n⚠️ 未找到安装目录，跳过自动启动')
  }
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

  // 6. 启动
  if (args.launch) {
    launchApp()
  }

  log(`\n✅ 本地安装已更新到 v${PKG.version}`)
  if (!args.launch) {
    log('   如需启动应用，加 --launch 参数，或手动从开始菜单/桌面快捷方式打开。')
  }
}

main()
