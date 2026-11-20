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

/**
 * 把 4K 看板图片编码成可被电视视频通道播放的 MP4。
 * 使用 1fps 静态帧，编码快；电视端按视频平面输出，清晰度明显优于图片通道。
 */
export async function encodeDashboardVideo(
  pngPath: string,
  mp4Path: string,
  seconds: number
): Promise<void> {
  const ffmpeg = resolveFfmpegPath()
  if (!ffmpeg) throw new Error('内置 ffmpeg 缺失，无法生成高清视频')
  const duration = Math.max(20, Math.min(320, Math.round(seconds)))
  const args = [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-loop',
    '1',
    '-framerate',
    '1',
    '-i',
    pngPath,
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=44100:cl=stereo',
    '-t',
    String(duration),
    '-r',
    '1',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-tune',
    'stillimage',
    '-crf',
    '20',
    '-profile:v',
    'high',
    '-level',
    '5.1',
    '-pix_fmt',
    'yuv420p',
    '-g',
    '30',
    '-c:a',
    'aac',
    '-b:a',
    '64k',
    '-shortest',
    '-movflags',
    '+faststart',
    mp4Path
  ]
  await execFileAsync(ffmpeg, args, {
    timeout: Math.max(60_000, duration * 600),
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024
  })
}
