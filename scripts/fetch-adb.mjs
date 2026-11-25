// 下载 Android platform-tools，并把 adb 运行所需文件放到 resources/adb，供电视连接向导使用。
// 用法：npm run fetch:adb [-- --force]
import {
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = join(ROOT, 'resources', 'adb')
const BINARY = process.platform === 'win32' ? 'adb.exe' : 'adb'
const OUT = join(OUT_DIR, BINARY)
const FORCE = process.argv.includes('--force')

const URLS = {
  win32: 'https://dl.google.com/android/repository/platform-tools-latest-windows.zip',
  darwin: 'https://dl.google.com/android/repository/platform-tools-latest-darwin.zip',
  linux: 'https://dl.google.com/android/repository/platform-tools-latest-linux.zip'
}

// Windows 上 adb.exe 依赖这两个 DLL
const WIN_LIBS = ['AdbWinApi.dll', 'AdbWinUsbApi.dll']

const DOWNLOAD_URL = URLS[process.platform]

if (!DOWNLOAD_URL) {
  console.error(`暂不支持 ${process.platform}，请手动安装 Android SDK 或把 ${BINARY} 放到 ${OUT_DIR}`)
  process.exit(1)
}

if (existsSync(OUT) && !FORCE) {
  console.log(`已存在 ${OUT}，跳过。需要重新下载请执行：npm run fetch:adb -- --force`)
  process.exit(0)
}

function findFile(dir, name) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      const found = findFile(full, name)
      if (found) return found
    } else if (entry.name.toLowerCase() === name.toLowerCase()) {
      return full
    }
  }
  return null
}

const work = mkdtempSync(join(tmpdir(), 'growbuddy-adb-'))

async function main() {
  console.log(`下载 ${DOWNLOAD_URL} …`)
  const response = await fetch(DOWNLOAD_URL)
  if (!response.ok || !response.body) {
    throw new Error(`下载失败：HTTP ${response.status}`)
  }
  const zip = join(work, 'platform-tools.zip')
  await pipeline(Readable.fromWeb(response.body), createWriteStream(zip))

  console.log('解压中…')
  execFileSync('tar', ['-xf', zip, '-C', work], { stdio: 'inherit' })

  const adb = findFile(work, BINARY)
  if (!adb) throw new Error('压缩包中没有找到 adb')

  mkdirSync(OUT_DIR, { recursive: true })
  copyFileSync(adb, OUT)
  if (process.platform === 'win32') {
    for (const lib of WIN_LIBS) {
      const found = findFile(work, lib)
      if (found) copyFileSync(found, join(OUT_DIR, lib))
    }
  }

  const size = (statSync(OUT).size / 1024 / 1024).toFixed(1)
  console.log(`完成：${OUT}（${size} MB）`)
}

main()
  .catch((error) => {
    console.error(`失败：${error.message}`)
    console.error(`可安装 Android SDK 后，把 platform-tools 下的 adb 复制到 ${OUT_DIR}`)
    process.exitCode = 1
  })
  .finally(() => rmSync(work, { recursive: true, force: true }))
