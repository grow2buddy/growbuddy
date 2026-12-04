import { randomBytes, randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'

const MAX_MEDIA_BYTES = 10 * 1024 * 1024

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp'
}

const EXT_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp'
}

function detectMime(header: Buffer): string | null {
  if (header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    header.length >= 8 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47 &&
    header[4] === 0x0d &&
    header[5] === 0x0a &&
    header[6] === 0x1a &&
    header[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (
    header.length >= 12 &&
    header.subarray(0, 4).toString('ascii') === 'RIFF' &&
    header.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}

export function safeMediaName(value: string): boolean {
  return /^[a-zA-Z0-9._-]{1,80}$/.test(value) && !value.includes('..')
}

/** 兼容旧数据里可能带上的 works/ 前缀，统一成 works 目录内的文件名 */
export function normalizeMediaName(value: string): string {
  return value.trim().replace(/^works[\\/]/i, '')
}

function finalName(requested: string, mime: string): string {
  const ext = MIME_EXT[mime] || 'jpg'
  if (safeMediaName(requested)) {
    const dot = requested.lastIndexOf('.')
    const requestedExt = dot > 0 ? requested.slice(dot + 1).toLowerCase() : ''
    if (MIME_EXT[mime] && requestedExt === MIME_EXT[mime]) return requested
    return `${requested.slice(0, dot > 0 ? dot : requested.length)}.${ext}`
  }
  return `${Date.now()}-${randomBytes(6).toString('hex')}.${ext}`
}

export interface UploadedMedia {
  name: string
  size: number
  mime: string
}

export async function saveUploadedMedia(
  stream: AsyncIterable<Buffer>,
  options: { worksDir: string; requestedName: string }
): Promise<UploadedMedia> {
  const dir = options.worksDir
  await fs.mkdir(dir, { recursive: true })
  const temp = join(dir, `.upload-${randomUUID()}.tmp`)
  const handle = await fs.open(temp, 'w')
  let header = Buffer.alloc(0)
  let total = 0
  try {
    for await (const chunk of stream) {
      total += chunk.length
      if (total > MAX_MEDIA_BYTES) throw new Error('图片太大，最多 10MB')
      if (header.length < 12) {
        header = Buffer.concat([header, chunk.subarray(0, 12 - header.length)])
      }
      await handle.write(chunk)
    }
    const mime = detectMime(header)
    if (!mime) throw new Error('不是有效的 PNG / JPG / WebP 图片')
    let name = finalName(options.requestedName, mime)
    let target = join(dir, name)
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        await fs.access(target)
        name = finalName('', mime)
        target = join(dir, name)
      } catch {
        break
      }
    }
    await handle.close()
    await fs.rename(temp, target)
    return { name, size: total, mime }
  } catch (error) {
    await handle.close().catch(() => undefined)
    await fs.rm(temp, { force: true }).catch(() => undefined)
    throw error
  }
}

export function mediaMime(name: string): string {
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
  return EXT_MIME[ext] || 'application/octet-stream'
}

export async function resolveMediaPath(
  worksDir: string,
  name: string,
  variant: 'thumb' | 'full'
): Promise<{ path: string; mime: string; size: number } | null> {
  const safe = normalizeMediaName(name)
  if (!safeMediaName(safe)) return null
  const candidates =
    variant === 'thumb'
      ? [join(worksDir, 'thumbs', safe), join(worksDir, safe)]
      : [join(worksDir, safe)]
  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate)
      if (stat.isFile()) {
        return { path: candidate, mime: mediaMime(name), size: stat.size }
      }
    } catch {
      // try next
    }
  }
  return null
}
