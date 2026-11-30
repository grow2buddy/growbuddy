import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'
import { ensureFfmpeg, localFfmpegPath } from '../artifacts'

const execFileAsync = promisify(execFile)

/** 查找可用的 ffmpeg：环境变量、按需下载缓存、旧安装包内置目录，最后回退系统 PATH */
export function resolveFfmpegPath(): string | null {
  const fromEnv = process.env.FFMPEG_PATH?.trim()
  if (fromEnv) return fromEnv
  const local = localFfmpegPath()
  if (local) return local
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 5_000 })
    return 'ffmpeg'
  } catch {
    return null
  }
}

/** 确保 ffmpeg 可用，缺失时从 Gitee 发行版按需下载 */
export async function ensureFfmpegPath(): Promise<string> {
  const existing = resolveFfmpegPath()
  if (existing) return existing
  const ensured = await ensureFfmpeg()
  if (!ensured.ok || !ensured.path) {
    throw new Error(ensured.error ?? 'ffmpeg 下载失败，请检查网络后重试')
  }
  return ensured.path
}

/** 执行一次 ffmpeg 命令，统一超时与窗口隐藏 */
export async function runFfmpeg(args: string[], timeoutMs = 30 * 60 * 1000): Promise<void> {
  const ffmpeg = await ensureFfmpegPath()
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
