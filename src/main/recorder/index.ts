import { app, desktopCapturer, ipcMain, session, systemPreferences } from 'electron'
import { existsSync, promises as fs } from 'node:fs'
import { join, normalize, sep } from 'node:path'
import log from '../logger'
import { transcodeToMp4 } from '../media/ffmpeg'
import { isSafeRecordingName, RECORDING_MAX_BYTES } from '../../shared/recordings'
import type { CaptureSource, SaveRecordingInput, SavedRecording } from '../../shared/types'

const logger = log.scope('recorder')
const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
const THUMB_MAX_BYTES = 4 * 1024 * 1024

/** 录屏文件目录：<userData>/recordings */
export function recordingsDir(): string {
  return join(app.getPath('userData'), 'recordings')
}

function insideRecordings(target: string): boolean {
  const base = normalize(recordingsDir()).toLowerCase()
  const resolved = normalize(target).toLowerCase()
  return resolved.startsWith(base + sep)
}

/** 最近一次由渲染层选中的采集源，供 getDisplayMedia 使用 */
let pendingSourceId: string | null = null

function decodeThumb(dataUrl: string): { buffer: Buffer; ext: 'jpg' | 'png' } | null {
  const comma = dataUrl.indexOf(',')
  if (comma < 0) return null
  const match = /^data:image\/(jpeg|jpg|png);base64$/i.exec(dataUrl.slice(0, comma).trim())
  if (!match) return null
  try {
    const buffer = Buffer.from(dataUrl.slice(comma + 1), 'base64')
    if (buffer.byteLength === 0 || buffer.byteLength > THUMB_MAX_BYTES) return null
    return { buffer, ext: match[1].toLowerCase() === 'png' ? 'png' : 'jpg' }
  } catch {
    return null
  }
}

async function saveRecording(input: SaveRecordingInput): Promise<SavedRecording | null> {
  if (!input || typeof input !== 'object') return null
  if (typeof input.id !== 'string' || !ID_PATTERN.test(input.id)) return null
  const inputMime = typeof input.mime === 'string' ? input.mime.split(';')[0].trim().toLowerCase() : ''
  if (inputMime !== 'video/webm' && inputMime !== 'video/mp4') return null
  const data = input.data
  if (!(data instanceof ArrayBuffer) || data.byteLength === 0) return null
  if (data.byteLength > RECORDING_MAX_BYTES) return null

  const dir = recordingsDir()
  await fs.mkdir(dir, { recursive: true })
  const webmName = `${input.id}.webm`
  const webmPath = join(dir, webmName)
  await fs.writeFile(webmPath, Buffer.from(data))

  let fileName = webmName
  let outputMime = 'video/webm'
  let size = data.byteLength
  const mp4Name = `${input.id}.mp4`
  const mp4Path = join(dir, mp4Name)
  try {
    await transcodeToMp4(webmPath, mp4Path)
    await fs.unlink(webmPath).catch(() => undefined)
    const stat = await fs.stat(mp4Path)
    fileName = mp4Name
    outputMime = 'video/mp4'
    size = stat.size
  } catch (error) {
    logger.warn('录屏转 MP4 失败，保留 WebM', error)
  }

  let thumbName: string | undefined
  if (typeof input.thumb === 'string' && input.thumb) {
    const decoded = decodeThumb(input.thumb)
    if (decoded) {
      thumbName = `${input.id}.${decoded.ext}`
      await fs.writeFile(join(dir, thumbName), decoded.buffer)
    }
  }

  return { path: fileName, thumb: thumbName, size, mime: outputMime }
}

async function deleteRecordingFile(relativePath: string, thumb?: string): Promise<boolean> {
  if (typeof relativePath !== 'string' || !isSafeRecordingName(relativePath)) return false
  const base = relativePath.replace(/\.(mp4|webm)$/i, '')
  const names = new Set([relativePath, `${base}.mp4`, `${base}.webm`])
  if (typeof thumb === 'string' && isSafeRecordingName(thumb)) names.add(thumb)
  let ok = false
  for (const name of names) {
    const target = join(recordingsDir(), name)
    if (!insideRecordings(target)) continue
    try {
      await fs.unlink(target)
      ok = true
    } catch {
      // 文件可能已经被手动删除，忽略
    }
  }
  return ok
}

async function clearRecordingFiles(): Promise<boolean> {
  try {
    await fs.rm(recordingsDir(), { recursive: true, force: true })
    return true
  } catch (error) {
    logger.warn('清空录屏目录失败', error)
    return false
  }
}

function registerDisplayMediaHandler(): void {
  try {
    session.defaultSession.setDisplayMediaRequestHandler(
      (_request, callback) => {
        const sourceId = pendingSourceId
        pendingSourceId = null
        if (!sourceId) {
          callback({})
          return
        }
        desktopCapturer
          .getSources({ types: ['screen', 'window'] })
          .then((sources) => {
            const source = sources.find((item) => item.id === sourceId)
            callback(source ? { video: source } : {})
          })
          .catch((error) => {
            logger.warn('获取录屏源失败', error)
            callback({})
          })
      },
      { useSystemPicker: false }
    )
  } catch (error) {
    logger.warn('注册屏幕采集处理器失败', error)
  }
}

export function initRecorder(): void {
  registerDisplayMediaHandler()

  // macOS 需要「屏幕录制」权限，未授权时 desktopCapturer 会返回空列表
  if (process.platform === 'darwin') {
    try {
      logger.info(`屏幕录制权限：${systemPreferences.getMediaAccessStatus('screen')}`)
    } catch (error) {
      logger.warn('读取屏幕录制权限失败', error)
    }
  }

  ipcMain.handle('recorder:list-sources', async (): Promise<CaptureSource[]> => {
    try {
      const sources = await desktopCapturer.getSources({
        types: ['screen', 'window'],
        thumbnailSize: { width: 320, height: 180 },
        fetchWindowIcons: false
      })
      return sources.map((source) => ({
        id: source.id,
        name: source.name || '未命名窗口',
        kind: source.id.startsWith('screen:') ? ('screen' as const) : ('window' as const),
        thumbnail: source.thumbnail.isEmpty() ? undefined : source.thumbnail.toDataURL()
      }))
    } catch (error) {
      logger.warn('列出录屏源失败', error)
      return []
    }
  })

  ipcMain.handle('recorder:select-source', (_event, id: unknown): boolean => {
    if (typeof id !== 'string' || !id) return false
    pendingSourceId = id
    return true
  })

  ipcMain.handle('recorder:save', async (_event, input: SaveRecordingInput) => {
    try {
      return await saveRecording(input)
    } catch (error) {
      logger.error('保存录屏失败', error)
      return null
    }
  })

  ipcMain.handle('recorder:delete', async (_event, path: unknown, thumb: unknown) => {
    if (typeof path !== 'string') return false
    return deleteRecordingFile(path, typeof thumb === 'string' ? thumb : undefined)
  })

  ipcMain.handle('recorder:clear', async () => clearRecordingFiles())

  logger.info('录屏模块已初始化', { dir: recordingsDir(), hasDir: existsSync(recordingsDir()) })
}
