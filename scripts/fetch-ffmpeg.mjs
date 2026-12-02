// 下载 Windows 版 ffmpeg 到 resources/ffmpeg/ffmpeg.exe，供书桌检查使用。
// 用法：npm run fetch:ffmpeg [-- --force]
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
const OUT_DIR = join(ROOT, 'resources', 'ffmpeg')
const BINARY = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
const OUT = join(OUT_DIR, BINARY)
const FORCE = process.argv.includes('--force')
const DOWNLOAD_URL = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip'

if (existsSync(OUT) && !FORCE) {
  console.log(`已存在 ${OUT}，跳过。需要重新下载请执行：npm run fetch:ffmpeg -- --force`)
  process.exit(0)
}

if (process.platform !== 'win32') {
  if (process.platform === 'darwin') {
    console.error('macOS 不需要内置 ffmpeg，直接使用系统版本即可：')
    console.error('  brew install ffmpeg')
    console.error('客户端会优先读 FFMPEG_PATH，再读本目录，最后回退系统 PATH 里的 ffmpeg。')
    process.exit(1)
  }
  console.error('当前脚本只提供 Windows 版 ffmpeg。')
  console.error(`请手动把 ${BINARY} 放到 ${OUT_DIR}`)
  process.exit(1)
}

function findBinary(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      const found = findBinary(full)
      if (found) return found
    } else if (entry.name.toLowerCase() === BINARY.toLowerCase()) {
      return full
    }
  }
  return null
}

const work = mkdtempSync(join(tmpdir(), 'growbuddy-ffmpeg-'))

async function main() {
  console.log(`下载 ${DOWNLOAD_URL} …`)
  const response = await fetch(DOWNLOAD_URL)
  if (!response.ok || !response.body) {
    throw new Error(`下载失败：HTTP ${response.status}`)
  }
  const zip = join(work, 'ffmpeg.zip')
  await pipeline(Readable.fromWeb(response.body), createWriteStream(zip))

  console.log('解压中…')
  execFileSync('tar', ['-xf', zip, '-C', work], { stdio: 'inherit' })

  const found = findBinary(work)
  if (!found) throw new Error('压缩包中没有找到 ffmpeg.exe')

  mkdirSync(OUT_DIR, { recursive: true })
  copyFileSync(found, OUT)
  const size = (statSync(OUT).size / 1024 / 1024).toFixed(1)
  console.log(`完成：${OUT}（${size} MB）`)
}

main()
  .catch((error) => {
    console.error(`失败：${error.message}`)
    console.error(`可手动下载 ffmpeg 并放到 ${OUT}`)
    process.exitCode = 1
  })
  .finally(() => rmSync(work, { recursive: true, force: true }))
