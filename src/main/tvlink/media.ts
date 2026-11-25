import { createReadStream, existsSync, promises as fs, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.map': 'application/json; charset=utf-8'
}

export function contentTypeOf(name: string): string {
  return CONTENT_TYPES[extname(name).toLowerCase()] ?? 'application/octet-stream'
}

/** 媒体文件名只允许 works / recordings 目录内的单层文件名 */
export function isSafeFileName(name: string): boolean {
  return Boolean(name) && name !== '.' && name !== '..' && !name.includes('..') && !/[\\/]/.test(name)
}

function parseRange(header: string, total: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const [, rawStart, rawEnd] = match
  if (!rawStart && !rawEnd) return null
  let start = 0
  let end = total - 1
  if (!rawStart) {
    const length = Number(rawEnd)
    if (!Number.isFinite(length) || length <= 0) return null
    start = Math.max(0, total - length)
  } else {
    start = Number(rawStart)
    if (rawEnd) end = Number(rawEnd)
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null
  start = Math.max(0, Math.min(start, total - 1))
  end = Math.max(start, Math.min(end, total - 1))
  return { start, end }
}

/** 支持 Range 的静态文件输出，电视播放器只会按需拉取视频片段 */
export function serveFileWithRange(
  request: IncomingMessage,
  response: ServerResponse,
  filePath: string,
  cacheControl = 'no-cache'
): void {
  let size = 0
  try {
    const stat = statSync(filePath)
    if (!stat.isFile()) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      response.end('not found')
      return
    }
    size = stat.size
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('not found')
    return
  }
  const type = contentTypeOf(filePath)
  const range = request.headers.range
  const parsed = range ? parseRange(range, size) : null
  if (parsed) {
    response.writeHead(206, {
      'Content-Type': type,
      'Content-Length': parsed.end - parsed.start + 1,
      'Content-Range': `bytes ${parsed.start}-${parsed.end}/${size}`,
      'Accept-Ranges': 'bytes',
      'Cache-Control': cacheControl
    })
    if (request.method === 'HEAD') {
      response.end()
      return
    }
    createReadStream(filePath, { start: parsed.start, end: parsed.end })
      .on('error', () => response.destroy())
      .pipe(response)
    return
  }
  response.writeHead(200, {
    'Content-Type': type,
    'Content-Length': size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl
  })
  if (request.method === 'HEAD') {
    response.end()
    return
  }
  createReadStream(filePath)
    .on('error', () => response.destroy())
    .pipe(response)
}

/** 从指定目录读取单个媒体文件，拒绝路径穿越 */
export function serveMediaInDir(
  request: IncomingMessage,
  response: ServerResponse,
  dir: string,
  name: string
): void {
  if (!isSafeFileName(name)) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('not found')
    return
  }
  const target = resolve(join(dir, name))
  if (!target.startsWith(resolve(dir) + sep)) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('forbidden')
    return
  }
  serveFileWithRange(request, response, target, 'no-cache')
}

/** 电视 Web 构建目录：环境变量 → 安装包资源 → 开发目录 */
export function tvWebDir(): string | null {
  const resourcesPath = (process as unknown as { resourcesPath?: string }).resourcesPath
  const candidates = [
    process.env.GROWBUDDY_TV_WEB_DIR,
    resourcesPath ? join(resourcesPath, 'tv-web') : '',
    join(process.cwd(), 'resources', 'tv-web'),
    join(__dirname, '../../../resources/tv-web')
  ].filter((value): value is string => Boolean(value))
  return candidates.find((dir) => existsSync(join(dir, 'index.html'))) ?? null
}

/** 提供 /tv-ui/* 静态资源；找不到文件时回退 index.html，兼容哈希路由 */
export async function serveTvWeb(
  request: IncomingMessage,
  response: ServerResponse,
  pathname: string
): Promise<void> {
  const root = tvWebDir()
  if (!root) {
    response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('电视端界面尚未构建：请运行 npm run build:tvweb')
    return
  }
  let relative = ''
  try {
    relative = decodeURIComponent(pathname.replace(/^\/tv-ui\/?/, ''))
  } catch {
    relative = ''
  }
  if (relative.includes('..') || relative.includes('\\')) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('not found')
    return
  }
  if (!relative) relative = 'index.html'
  let target = resolve(join(root, relative))
  if (!target.startsWith(resolve(root) + sep) && target !== resolve(root)) {
    response.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('forbidden')
    return
  }
  if (!existsSync(target)) {
    // 资源文件缺失时返回 404；页面路径交给单页应用处理
    if (extname(relative)) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      response.end('not found')
      return
    }
    target = join(root, 'index.html')
  }
  const index = await fs.stat(target).catch(() => null)
  if (!index?.isFile()) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('not found')
    return
  }
  serveFileWithRange(request, response, target, 'no-store')
}
