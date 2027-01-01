import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { ensureFfmpegPath } from '../media/ffmpeg'

const execFileAsync = promisify(execFile)

/**
 * 把 4K 看板图片编码成可被电视视频通道播放的 MP4。
 * 使用 1fps 静态帧，编码快；电视端按视频平面输出，清晰度明显优于图片通道。
 */
export async function encodeDashboardVideo(
  pngPath: string,
  mp4Path: string,
  seconds: number
): Promise<void> {
  const ffmpeg = await ensureFfmpegPath()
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
    // 120 秒 4K 在快机器上约 40 秒编完；老机器 / 同时在跑别的大任务时会慢到两倍以上。
    // 原来按 duration*600（120 秒视频只给 72 秒）太紧，一超时就被当成「视频通道不可用」
    // 降级成图片，整场投屏都回不到清晰画面。
    timeout: Math.max(180_000, duration * 1200),
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024
  })
}
