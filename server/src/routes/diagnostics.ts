import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServerConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import { authenticate, readClientMeta } from '../auth/middleware.js'
import { createAdminAuth } from '../auth/admin.js'

const LEVELS = new Set(['info', 'warn', 'error'])
const MAX_ENTRIES = 50
const MAX_MESSAGE_LEN = 500
const MAX_TOPIC_LEN = 60
const MAX_EXTRA_LEN = 2000

interface DiagnosticEntry {
  level?: string
  topic?: string
  message?: string
  at?: string
  extra?: unknown
}

interface DiagnosticBody {
  entries?: DiagnosticEntry[]
  context?: Record<string, unknown>
}

function normalizeLevel(value: unknown): 'info' | 'warn' | 'error' {
  return typeof value === 'string' && LEVELS.has(value) ? (value as 'info' | 'warn' | 'error') : 'info'
}

function normalizeTopic(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim().replace(/\s+/g, ' ').slice(0, MAX_TOPIC_LEN)
  return text || null
}

function normalizeMessage(value: unknown): string {
  if (typeof value !== 'string') return '（空日志）'
  const text = value.trim().slice(0, MAX_MESSAGE_LEN)
  return text || '（空日志）'
}

function normalizeExtra(value: unknown): string | null {
  if (value === undefined || value === null) return null
  try {
    const text = JSON.stringify(value)
    return text && text !== '{}' ? text.slice(0, MAX_EXTRA_LEN) : null
  } catch {
    return null
  }
}

export function registerDiagnostics(
  app: FastifyInstance,
  repo: Repository,
  config: ServerConfig
): void {
  // 手机 / 平板端上报临时诊断日志（走与同步相同的 Bearer 设备鉴权）
  app.post('/v1/diagnostics/logs', async (request, reply) => {
    const auth = authenticate(repo, request, 'mobile')
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })

    const body = (request.body ?? {}) as DiagnosticBody
    const rawEntries = Array.isArray(body.entries) ? body.entries : []
    const entries = rawEntries.slice(0, MAX_ENTRIES)
    if (!entries.length) return reply.code(400).send({ ok: false, error: '没有可上报的日志' })

    const meta = readClientMeta(request)
    const context = body.context && typeof body.context === 'object' ? body.context : {}
    const contextExtra = normalizeExtra(context)
    const device = auth.device

    let count = 0
    for (const entry of entries) {
      const message = normalizeMessage(entry?.message)
      const topic = normalizeTopic(entry?.topic)
      const level = normalizeLevel(entry?.level)
      const entryExtra = normalizeExtra(entry?.extra)
      const extra =
        contextExtra && entryExtra
          ? `${contextExtra}\n${entryExtra}`.slice(0, MAX_EXTRA_LEN)
          : contextExtra ?? entryExtra
      repo.addDiagnosticLog({
        familyId: auth.familyId,
        deviceId: device.id,
        deviceName: device.name,
        appVersion: meta.appVersion ?? device.app_version,
        platform: meta.platform ?? device.platform,
        level,
        topic,
        message,
        extra
      })
      count += 1
    }

    // 上报时顺手清理过期日志，避免表无限增长
    repo.cleanupDiagnosticLogs(14)
    return { ok: true, count }
  })

  // 后台读取诊断日志（管理员会话鉴权）
  const authenticateAdmin = createAdminAuth(repo, config.sessionSecret)
  const guard = async (request: FastifyRequest, reply: FastifyReply) => {
    const admin = authenticateAdmin(request)
    if (!admin) return reply.code(401).send({ ok: false, error: '未登录或会话已过期' })
    ;(request as unknown as { __admin?: unknown }).__admin = admin.admin
  }

  app.get('/admin/api/diagnostics/logs', { preHandler: [guard] }, async (request) => {
    const query = (request.query ?? {}) as Record<string, unknown>
    const familyId = typeof query.familyId === 'string' && query.familyId ? query.familyId : undefined
    const rawLevel = typeof query.level === 'string' ? query.level.trim() : ''
    // 非法级别按「不过滤」处理，避免拼出空结果让管理员误以为没有日志
    const level = LEVELS.has(rawLevel) ? rawLevel : undefined
    const topic = typeof query.topic === 'string' ? query.topic.trim().slice(0, MAX_TOPIC_LEN) : ''
    const deviceId = typeof query.deviceId === 'string' ? query.deviceId.trim().slice(0, 80) : ''
    const q = typeof query.q === 'string' ? query.q.trim().slice(0, 60) : ''
    const page = Number(query.page) || 1
    const pageSize = Number(query.pageSize) || 20
    const { total, items } = repo.listDiagnosticLogs({
      familyId,
      level,
      topic: topic || undefined,
      deviceId: deviceId || undefined,
      q,
      page,
      pageSize
    })
    return { ok: true, total, page, pageSize, items }
  })
}
