import type { FastifyInstance } from 'fastify'
import type { Repository } from '../db/repository.js'
import type { RelayHub } from '../relay/hub.js'
import { DesktopOfflineError } from '../relay/hub.js'
import { authenticate } from '../auth/middleware.js'

const MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp'
}

function sanitizeMediaName(value: unknown): string {
  if (typeof value !== 'string') return ''
  const name = value.trim()
  if (!/^[a-zA-Z0-9._-]{1,80}$/.test(name)) return ''
  return name
}

export function registerMedia(app: FastifyInstance, repo: Repository, hub: RelayHub): void {
  app.post('/v1/media', async (request, reply) => {
    const auth = authenticate(repo, request, 'mobile')
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const connection = hub.get(auth.familyId)
    if (!connection) return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑未连接' })

    const name = sanitizeMediaName(request.headers['x-file-name'] ?? request.headers['x-name'])
    if (!name) return reply.code(400).send({ ok: false, error: '图片文件名无效' })
    const mime = String(request.headers['content-type'] ?? '')
      .toLowerCase()
      .split(';')[0]
      .trim()
    if (!MIME_EXT[mime]) {
      return reply.code(415).send({ ok: false, error: '只支持 PNG / JPG / WebP 图片' })
    }
    const declared = Number(request.headers['content-length'])
    const size = Number.isFinite(declared) && declared > 0 ? declared : undefined
    if (size && size > 10 * 1024 * 1024) {
      return reply.code(413).send({ ok: false, error: '图片太大，最多 10MB' })
    }

    const stream = request.body as AsyncIterable<Buffer> | undefined
    if (!stream || typeof (stream as AsyncIterable<Buffer>)[Symbol.asyncIterator] !== 'function') {
      return reply.code(400).send({ ok: false, error: '图片内容为空' })
    }

    try {
      const result = await connection.uploadMedia(stream, { name, mime, size })
      return { ok: true, name: result.name, size: result.size, mime }
    } catch (error) {
      if (error instanceof DesktopOfflineError) {
        return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑未连接' })
      }
      const message = error instanceof Error ? error.message : '图片上传失败'
      if (message.includes('太大')) return reply.code(413).send({ ok: false, error: message })
      return reply.code(502).send({ ok: false, code: 'transfer_aborted', error: message })
    }
  })

  app.get('/v1/media/:name', async (request, reply) => {
    const auth = authenticate(repo, request, 'mobile')
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const { name } = request.params as { name?: string }
    const safeName = sanitizeMediaName(name)
    if (!safeName) return reply.code(400).send({ ok: false, error: '图片文件名无效' })
    const connection = hub.get(auth.familyId)
    if (!connection) return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑未连接' })

    try {
      const media = await connection.downloadMedia(safeName)
      reply.hijack()
      // hijack 之后不会走 @fastify/cors 与 helmet 的钩子，跨域头要自己补，
      // 否则浏览器预览里的 <img>/fetch 会因缺少 ACAO 直接失败。
      const origin = typeof request.headers.origin === 'string' ? request.headers.origin : ''
      const headers: Record<string, string | number> = {
        'Content-Type': media.mime,
        'Cache-Control': 'private, max-age=3600',
        'Access-Control-Allow-Origin': origin || '*',
        'Access-Control-Expose-Headers': 'etag, content-length',
        Vary: 'Origin',
        'Cross-Origin-Resource-Policy': 'cross-origin'
      }
      if (media.size > 0) headers['Content-Length'] = media.size
      reply.raw.writeHead(200, headers)
      // 桌面端中途报错（例如图片被移走）时，流会 destroy(error)；把连接直接断掉，
      // 让 <img> 立刻失败重试，而不是挂到 60s 超时
      media.stream.on('error', () => {
        if (!reply.raw.destroyed) reply.raw.destroy()
      })
      media.stream.pipe(reply.raw)
    } catch (error) {
      if (error instanceof DesktopOfflineError) {
        return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑未连接' })
      }
      const message = error instanceof Error ? error.message : '图片读取失败'
      if (message.includes('不存在') || message.includes('not_found')) {
        return reply.code(404).send({ ok: false, error: '图片不存在' })
      }
      return reply.code(502).send({ ok: false, code: 'transfer_aborted', error: message })
    }
  })
}
