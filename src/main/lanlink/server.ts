import { createReadStream } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { hostname } from 'node:os'
import type { MobileOp } from '../../shared/types'
import { isMobileOpKind } from '../../shared/sync/opKinds'
import type { SyncHandlers, SyncResult } from '../sync/handlers'
import { saveUploadedMedia, resolveMediaPath } from '../sync/media'
import { hashToken, type LanAuthStore } from './auth'
import { LAN_HTTP_PORT } from './firewall'
import { recordClientLog } from '../clientLogs'

const MAX_OPS_BODY = 256 * 1024
const MAX_LOG_BODY = 48 * 1024

export interface LanServerOptions {
  handlers: SyncHandlers
  auth: LanAuthStore
  worksDir: () => string
  version: string
  port?: number
}

function cors(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, X-File-Name, X-Mime, If-None-Match'
  )
  res.setHeader('Access-Control-Expose-Headers', 'ETag, Content-Type, Content-Length')
  res.setHeader('Access-Control-Max-Age', '86400')
  res.setHeader('Cache-Control', 'no-store')
}

function sendJSON(res: ServerResponse, status: number, body: unknown): void {
  cors(res)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

function sendResult(res: ServerResponse, result: SyncResult): void {
  if (result.status === 304) {
    cors(res)
    if (result.headers) {
      for (const [key, value] of Object.entries(result.headers)) res.setHeader(key, value)
    }
    res.writeHead(304)
    res.end()
    return
  }
  if (result.status >= 400) {
    sendJSON(res, result.status, {
      ok: false,
      code: result.code,
      error: result.message || '电脑端处理失败'
    })
    return
  }
  cors(res)
  if (result.headers) {
    for (const [key, value] of Object.entries(result.headers)) res.setHeader(key, value)
  }
  res.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(result.body ?? { ok: true }))
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > limit) {
        reject(new Error('payload too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function bearerToken(req: IncomingMessage): string {
  const header = req.headers.authorization
  if (typeof header !== 'string') return ''
  return header.replace(/^Bearer\s+/i, '').trim()
}

function sanitizeOps(value: unknown): MobileOp[] {
  if (!Array.isArray(value)) return []
  const ops: MobileOp[] = []
  for (const item of value.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue
    const candidate = item as Partial<MobileOp>
    if (typeof candidate.id !== 'string' || !candidate.id) continue
    if (!isMobileOpKind(candidate.kind)) continue
    if (!candidate.payload || typeof candidate.payload !== 'object') continue
    ops.push({ id: candidate.id.slice(0, 80), kind: candidate.kind, payload: candidate.payload })
  }
  return ops
}

export function startLanServer(options: LanServerOptions): Promise<Server> {
  const port = options.port ?? LAN_HTTP_PORT
  const server = createServer(async (req, res) => {
    try {
      if (req.method === 'OPTIONS') {
        cors(res)
        res.writeHead(204)
        res.end()
        return
      }
      const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`)
      const path = url.pathname

      if (req.method === 'GET' && path === '/lan/ping') {
        sendJSON(res, 200, {
          ok: true,
          app: 'growbuddy',
          name: hostname(),
          port,
          version: options.version
        })
        return
      }

      const token = bearerToken(req)
      if (!token || !options.auth.hasHash(hashToken(token))) {
        sendJSON(res, 401, { ok: false, error: '设备未配对' })
        return
      }

      if (req.method === 'GET' && path === '/lan/manifest') {
        sendResult(res, options.handlers.manifest())
        return
      }

      // 手机/平板端出问题时把现场信息回传，电脑端按天存档
      if (req.method === 'POST' && path === '/lan/log') {
        let parsed: unknown
        try {
          parsed = JSON.parse((await readBody(req, MAX_LOG_BODY)).toString('utf8'))
        } catch {
          sendJSON(res, 400, { ok: false, error: '请求格式不正确' })
          return
        }
        const count = recordClientLog(parsed, req.socket.remoteAddress?.replace(/^::ffff:/, '') ?? '')
        sendJSON(res, count ? 200 : 400, { ok: count > 0, count })
        return
      }

      if (req.method === 'GET' && path.startsWith('/lan/part/')) {
        const name = decodeURIComponent(path.slice('/lan/part/'.length))
        const ifNoneMatch = req.headers['if-none-match']
        sendResult(res, options.handlers.part(name, Array.isArray(ifNoneMatch) ? ifNoneMatch[0] : ifNoneMatch))
        return
      }

      if (req.method === 'POST' && path === '/lan/ops') {
        let parsed: { ops?: unknown }
        try {
          parsed = JSON.parse((await readBody(req, MAX_OPS_BODY)).toString('utf8')) as {
            ops?: unknown
          }
        } catch {
          sendJSON(res, 400, { ok: false, error: '请求格式不正确' })
          return
        }
        const ops = sanitizeOps(parsed.ops)
        if (!ops.length) {
          sendJSON(res, 400, { ok: false, error: '没有可同步的操作' })
          return
        }
        sendResult(res, await options.handlers.ops(ops))
        return
      }

      if (req.method === 'POST' && path === '/lan/media') {
        const header = req.headers['x-file-name'] ?? req.headers['x-name']
        const requestedName = Array.isArray(header) ? header[0] : header ?? ''
        try {
          const saved = await saveUploadedMedia(req, {
            worksDir: options.worksDir(),
            requestedName: requestedName ?? ''
          })
          sendJSON(res, 200, { ok: true, ...saved })
        } catch (error) {
          const message = error instanceof Error ? error.message : '保存图片失败'
          sendJSON(res, message.includes('太大') ? 413 : 400, { ok: false, error: message })
        }
        return
      }

      if (req.method === 'GET' && path.startsWith('/lan/media/')) {
        const name = decodeURIComponent(path.slice('/lan/media/'.length))
        const variant = url.searchParams.get('size') === 'thumb' ? 'thumb' : 'full'
        const media = await resolveMediaPath(options.worksDir(), name, variant)
        if (!media) {
          sendJSON(res, 404, { ok: false, error: '图片不存在' })
          return
        }
        cors(res)
        res.writeHead(200, {
          'Content-Type': media.mime,
          'Content-Length': String(media.size),
          'Cache-Control': 'private, max-age=3600'
        })
        createReadStream(media.path).pipe(res)
        return
      }

      sendJSON(res, 404, { ok: false, error: 'Not found' })
    } catch (error) {
      sendJSON(res, 500, {
        ok: false,
        error: error instanceof Error ? error.message : '局域网服务异常'
      })
    }
  })

  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '0.0.0.0', () => {
      server.removeListener('error', reject)
      resolve(server)
    })
  })
}
