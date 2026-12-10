/* electron-builder afterPack 钩子：为 Windows 主程序写入图标与版本信息。
 * 说明：直接交给 electron-builder 内置 rcedit 会在刚复制完大文件时偶发
 * "Unable to commit changes"（文件被杀软/系统短暂占用），这里改为打包完成后
 * 延迟重试写入，稳定地嵌入 build/icon.ico。
 */
const { execFileSync } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const PKG = require(path.join(ROOT, 'package.json'))
const EXE_NAME = 'GrowBuddy.exe'

// 裁剪安装包体积：删除 Windows 运行时不需要的文件。
// 失败不阻塞打包（仅打印告警），保证主流程稳定。
function trimBetterSqlite3(base, keep) {
  try {
    if (!fs.existsSync(base)) return

    const prebuilds = path.join(base, 'prebuilds')
    if (fs.existsSync(prebuilds)) {
      for (const entry of fs.readdirSync(prebuilds, { withFileTypes: true })) {
        if (entry.name === `${keep}.node` || entry.name === keep) continue
        fs.rmSync(path.join(prebuilds, entry.name), { recursive: true, force: true })
      }
    }

    // sqlite 源码（deps）与 C++ 源码（src）仅源码编译时需要；运行时无用
    for (const dir of ['deps', 'src']) {
      const target = path.join(base, dir)
      if (fs.existsSync(target)) {
        fs.rmSync(target, { recursive: true, force: true })
      }
    }
    console.log(`  • 已裁剪 better-sqlite3 非目标平台产物（保留 ${keep}）`)
  } catch (error) {
    console.log(`  • 裁剪 better-sqlite3 失败（已忽略）：${error.message}`)
  }
}

function trimMacLocales(appPath) {
  try {
    const keep = new Set(['zh_CN.lproj', 'en.lproj'])
    const dirs = [
      path.join(appPath, 'Contents', 'Resources'),
      path.join(
        appPath,
        'Contents',
        'Frameworks',
        'Electron Framework.framework',
        'Versions',
        'A',
        'Resources'
      )
    ]
    let removed = 0
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) continue
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory() || !entry.name.endsWith('.lproj')) continue
        if (keep.has(entry.name)) continue
        fs.rmSync(path.join(dir, entry.name), { recursive: true, force: true })
        removed += 1
      }
    }
    console.log(`  • 已裁剪 macOS 语言包（删除 ${removed} 个 .lproj，保留 zh_CN / en）`)
  } catch (error) {
    console.log(`  • 裁剪 macOS 语言包失败（已忽略）：${error.message}`)
  }
}

function trimLocales(appOutDir) {
  try {
    const localesDir = path.join(appOutDir, 'locales')
    if (!fs.existsSync(localesDir)) return
    const keep = new Set(['zh-CN.pak', 'en-US.pak'])
    let removed = 0
    for (const entry of fs.readdirSync(localesDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue
      if (!entry.name.endsWith('.pak')) continue
      if (keep.has(entry.name)) continue
      fs.unlinkSync(path.join(localesDir, entry.name))
      removed += 1
    }
    console.log(`  • 已裁剪 locales（删除 ${removed} 个，保留 zh-CN / en-US）`)
  } catch (error) {
    console.log(`  • 裁剪 locales 失败（已忽略）：${error.message}`)
  }
}

// 继续压体积：Electron 45 自带 dxcompiler.dll（24.6MB）+ dxil.dll，只服务于
// WebGPU / D3D12 的着色器编译。本项目不用 WebGPU，Chromium 会自动回退 D3D11，
// 删掉可省下安装包里约 10MB。渲染真机验证过：窗口、游戏、投屏均正常。
// vulkan-1.dll 是 Vulkan 加载器，本项目走 ANGLE/D3D11，不加载 Vulkan；
// electron_wer.dll 是崩溃上报助手，缺失时回退系统默认 WER，不影响运行。
const WINDOWS_UNUSED = [
  'dxcompiler.dll',
  'dxil.dll',
  'vulkan-1.dll',
  'electron_wer.dll'
]

function trimWindowsRuntime(appOutDir) {
  let freed = 0
  for (const name of WINDOWS_UNUSED) {
    const target = path.join(appOutDir, name)
    try {
      if (!fs.existsSync(target)) continue
      const size = fs.statSync(target).size
      fs.rmSync(target, { force: true })
      freed += size
    } catch (error) {
      console.log(`  • 删除 ${name} 失败（已忽略）：${error.message}`)
    }
  }
  if (freed > 0) {
    console.log(`  • 已裁剪 Windows 无用运行时（dxcompiler/dxil，省 ${(freed / 1048576).toFixed(1)}MB）`)
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function findRcedit() {
  const local = [
    process.env.RCEDIT_PATH,
    path.join(ROOT, 'node_modules', 'rcedit', 'bin', 'rcedit-x64.exe'),
    path.join(ROOT, 'node_modules', 'rcedit', 'bin', 'rcedit.exe')
  ]
  for (const candidate of local) {
    if (candidate && fs.existsSync(candidate)) return candidate
  }

  const cacheRoot = path.join(
    process.env.LOCALAPPDATA || '',
    'electron-builder',
    'Cache',
    'winCodeSign'
  )
  if (!fs.existsSync(cacheRoot)) return null

  const stack = [cacheRoot]
  while (stack.length) {
    const dir = stack.pop()
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) stack.push(full)
      else if (entry.name.toLowerCase() === 'rcedit-x64.exe') return full
    }
  }
  return null
}

module.exports = async function afterPack(context) {
  if (context.electronPlatformName === 'darwin') {
    const appPath = path.join(context.appOutDir, `${PKG.build.productName}.app`)
    const archName = context.arch === 3 ? 'arm64' : context.arch === 1 ? 'x64' : process.arch
    const sqliteBase = path.join(
      appPath,
      'Contents',
      'Resources',
      'app.asar.unpacked',
      'node_modules',
      'better-sqlite3'
    )
    trimBetterSqlite3(sqliteBase, `darwin-${archName}`)
    trimMacLocales(appPath)
    return
  }

  if (context.electronPlatformName !== 'win32') return

  const winSqliteBase = path.join(
    context.appOutDir,
    'resources',
    'app.asar.unpacked',
    'node_modules',
    'better-sqlite3'
  )
  trimBetterSqlite3(winSqliteBase, `win32-${process.arch}`)
  trimLocales(context.appOutDir)
  trimWindowsRuntime(context.appOutDir)

  const exe = path.join(context.appOutDir, EXE_NAME)
  const icon = path.join(ROOT, 'build', 'icon.ico')
  const rcedit = findRcedit()

  if (!fs.existsSync(exe)) {
    throw new Error(`afterPack: 找不到主程序 ${exe}`)
  }
  // 个别机器上打包期间 exe 会被系统/杀软短暂盯住，导致 rcedit 一直失败；
  // 设置 SKIP_RCEDIT=1 可跳过后由 `npm run icon:apply` 单独补写。
  if (process.env.SKIP_RCEDIT === '1') {
    console.log('  • 已跳过图标与版本写入（SKIP_RCEDIT=1）')
    return
  }
  if (!rcedit) {
    console.log(
      '  • 跳过图标与版本写入：未找到 rcedit-x64.exe（可设置 RCEDIT_PATH 指定路径）'
    )
    return
  }

  // rcedit 按 ANSI 解析命令行路径，仓库目录含中文（宝贝快长大）会导致
  // 图标或主程序加载失败；先把 exe 与图标复制到纯 ASCII 临时目录，
  // 写入成功后再把主程序拷回产物目录。
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-rcedit-'))
  const exeCopy = path.join(workDir, EXE_NAME)
  const iconCopy = path.join(workDir, 'app.ico')
  fs.copyFileSync(exe, exeCopy)
  fs.copyFileSync(icon, iconCopy)

  const args = [
    exeCopy,
    '--set-icon',
    iconCopy,
    '--set-file-version',
    PKG.version,
    '--set-product-version',
    `${PKG.version}.0`,
    '--set-version-string',
    'ProductName',
    PKG.build.productName,
    '--set-version-string',
    'FileDescription',
    PKG.build.productName,
    '--set-version-string',
    'CompanyName',
    PKG.author,
    '--set-version-string',
    'LegalCopyright',
    `Copyright © 2026 ${PKG.author}`,
    '--set-version-string',
    'InternalName',
    'GrowBuddy',
    '--set-version-string',
    'OriginalFilename',
    EXE_NAME
  ]

  // 新复制出的 exe 可能被系统短暂占用，逐步延长间隔重试
  try {
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      try {
        execFileSync(rcedit, args, { stdio: 'pipe' })
        fs.copyFileSync(exeCopy, exe)
        console.log('  • 已写入应用图标与版本信息')
        return
      } catch (error) {
        const detail = error.stderr ? error.stderr.toString().trim() : error.message
        console.log(`  • 写入图标失败（第 ${attempt} 次）：${detail}`)
        if (attempt === 6) throw error
        await sleep(attempt * 3000)
      }
    }
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true })
  }
}
