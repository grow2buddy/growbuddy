import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { app } from 'electron'

const execFileAsync = promisify(execFile)
const FFMPEG_BINARY = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'

let cachedFfmpeg: string | null | undefined

/** 查找内置 ffmpeg：安装包 resources、开发态项目 resources，最后回退系统 PATH */
export function resolveFfmpegPath(): string | null {
  if (cachedFfmpeg !== undefined) return cachedFfmpeg
  const dirs: string[] = []
  if (app.isPackaged) dirs.push(join(process.resourcesPath, 'ffmpeg'))
  dirs.push(join(app.getAppPath(), 'resources', 'ffmpeg'))
  dirs.push(join(process.cwd(), 'resources', 'ffmpeg'))
  for (const dir of Array.from(new Set(dirs))) {
    const candidate = join(dir, FFMPEG_BINARY)
    if (existsSync(candidate)) {
      cachedFfmpeg = candidate
      return candidate
    }
  }
  cachedFfmpeg = null
  return null
}

/** 执行一次 ffmpeg 命令，统一超时与窗口隐藏 */
export async function runFfmpeg(args: string[], timeoutMs = 30 * 60 * 1000): Promise<void> {
  const ffmpeg = resolveFfmpegPath()
  if (!ffmpeg) throw new Error('内置 ffmpeg 缺失')
  await execFileAsync(ffmpeg, args, {
    timeout: timeoutMs,
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024
  })
}

/** 把浏览器录制的 WebM 转成兼容性更好的 MP4（无音轨，faststart 便于边下边播） */
export async function transcodeToMp4(input: string, output: string): Promise<void> {
  await runFfmpeg([
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-i',
    input,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-an',
    output
  ])
}
