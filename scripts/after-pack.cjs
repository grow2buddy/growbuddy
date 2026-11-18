/* electron-builder afterPack 钩子：为 Windows 主程序写入图标与版本信息。
 * 说明：直接交给 electron-builder 内置 rcedit 会在刚复制完大文件时偶发
 * "Unable to commit changes"（文件被杀软/系统短暂占用），这里改为打包完成后
 * 延迟重试写入，稳定地嵌入 build/icon.ico。
 */
const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '..')
const PKG = require(path.join(ROOT, 'package.json'))
const EXE_NAME = 'GrowBuddy.exe'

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
  if (context.electronPlatformName !== 'win32') return

  const exe = path.join(context.appOutDir, EXE_NAME)
  const icon = path.join(ROOT, 'build', 'icon.ico')
  const rcedit = findRcedit()

  if (!fs.existsSync(exe)) {
    throw new Error(`afterPack: 找不到主程序 ${exe}`)
  }
  if (!rcedit) {
    console.log(
      '  • 跳过图标与版本写入：未找到 rcedit-x64.exe（可设置 RCEDIT_PATH 指定路径）'
    )
    return
  }

  const args = [
    exe,
    '--set-icon',
    icon,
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
  for (let attempt = 1; attempt <= 6; attempt += 1) {
    try {
      execFileSync(rcedit, args, { stdio: 'pipe' })
      console.log(`  • 已写入应用图标与版本信息（第 ${attempt} 次尝试）`)
      return
    } catch (error) {
      const detail = error.stderr ? error.stderr.toString().trim() : error.message
      console.log(`  • 写入图标失败（第 ${attempt} 次）：${detail}`)
      if (attempt === 6) throw error
      await sleep(attempt * 3000)
    }
  }
}
