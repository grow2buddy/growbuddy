import type { FastifyInstance, FastifyReply } from 'fastify'
import { isMobileOpKind } from '../../../src/shared/sync/opKinds.js'
import type { Repository } from '../db/repository.js'
import type { RelayHub, RelayResult } from '../relay/hub.js'
import { DesktopOfflineError } from '../relay/hub.js'
import { authenticate } from '../auth/middleware.js'

// 分区白名单需与 src/shared/sync/types.ts 的 SYNC_PART_NAMES 保持一致；
// 服务端为 NodeNext 编译，不直接引入带相对导入的 types 模块。
const PART_NAMES = new Set([
  'meta',
  'checkins',
  'ledger',
  'awards',
  'redemptions',
  'medalAdjustments',
  'timers',
  'study',
  'habits',
  'pets',
  'voice',
  'starEnergy'
])

function sanitizeOps(value: unknown): { id: string; kind: string; payload: unknown }[] {
  if (!Array.isArray(value)) return []
  const ops: { id: string; kind: string; payload: unknown }[] = []
  for (const item of value.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue
    const candidate = item as Record<string, unknown>
    if (typeof candidate.id !== 'string' || !candidate.id) continue
    if (!isMobileOpKind(candidate.kind)) continue
    if (!candidate.payload || typeof candidate.payload !== 'object') continue
    ops.push({
      id: candidate.id.slice(0, 80),
      kind: candidate.kind,
      payload: candidate.payload
    })
  }
  return ops
}

function sendRelay(reply: FastifyReply, result: RelayResult): FastifyReply {
  if (result.status === 304) return reply.code(304).send()
  if (result.status >= 400) {
    return reply.code(result.status).send({
      ok: false,
      error: result.message || result.code || '电脑端处理失败',
      code: result.code
    })
  }
  if (result.headers) {
    for (const [key, value] of Object.entries(result.headers)) {
      if (typeof value === 'string') reply.header(key, value)
    }
  }
  return reply.code(result.status).send(result.body ?? { ok: true })
}

export function registerSync(app: FastifyInstance, repo: Repository, hub: RelayHub): void {
  app.get('/v1/desktop/status', async (request, reply) => {
    const auth = authenticate(repo, request, 'mobile')
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const online = hub.has(auth.familyId)
    return { ok: true, online, lastSeenAt: online ? new Date().toISOString() : null }
  })

  app.get('/v1/sync/manifest', async (request, reply) => {
    const auth = authenticate(repo, request, 'mobile')
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const connection = hub.get(auth.familyId)
    if (!connection) return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑未连接' })
    try {
      const result = await connection.request('manifest', {}, 10_000)
      return sendRelay(reply, result)
    } catch (error) {
      if (error instanceof DesktopOfflineError) {
        return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑未连接' })
      }
      throw error
    }
  })

  app.get('/v1/sync/part/:name', async (request, reply) => {
    const auth = authenticate(repo, request, 'mobile')
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const { name } = request.params as { name?: string }
    if (!name || !PART_NAMES.has(name)) {
      return reply.code(400).send({ ok: false, error: '未知的数据分区' })
    }
    const connection = hub.get(auth.familyId)
    if (!connection) return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑未连接' })
    const ifNoneMatch = request.headers['if-none-match']
    try {
      const result = await connection.request(
        'part',
        { name, headers: { 'if-none-match': ifNoneMatch } },
        12_000
      )
      return sendRelay(reply, result)
    } catch (error) {
      if (error instanceof DesktopOfflineError) {
        return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑未连接' })
      }
      throw error
    }
  })

  app.post('/v1/sync/ops', async (request, reply) => {
    const auth = authenticate(repo, request, 'mobile')
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const body = (request.body ?? {}) as { ops?: unknown }
    const ops = sanitizeOps(body.ops)
    if (!ops.length) return reply.code(400).send({ ok: false, error: '没有可同步的操作' })
    const connection = hub.get(auth.familyId)
    if (!connection) return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑未连接' })
    try {
      const result = await connection.request('ops', { payload: { ops } }, 30_000)
      return sendRelay(reply, result)
    } catch (error) {
      if (error instanceof DesktopOfflineError) {
        return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑未连接' })
      }
      throw error
    }
  })
}
