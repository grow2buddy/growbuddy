import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServerConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import type { RelayHub } from '../relay/hub.js'
import type { HttpMetrics } from '../observability/metrics.js'
import { createAdminAuth } from '../auth/admin.js'

/**
 * 本地指标查询：管理员登录后可看接口耗时、错误数与 P95。
 * 这里只返回技术字段，不返回家庭 / 设备标识或业务内容。
 */
export function registerMetrics(
  app: FastifyInstance,
  repo: Repository,
  config: ServerConfig,
  metrics: HttpMetrics,
  hub: RelayHub
): void {
  const authenticateAdmin = createAdminAuth(repo, config.sessionSecret)

  const guard = async (request: FastifyRequest, reply: FastifyReply) => {
    const admin = authenticateAdmin(request)
    if (!admin) return reply.code(401).send({ ok: false, error: '未登录或会话已过期' })
    ;(request as unknown as { __admin?: unknown }).__admin = admin.admin
  }

  app.get('/admin/api/metrics', { preHandler: [guard] }, async (request) => {
    const query = (request.query ?? {}) as Record<string, unknown>
    const route = typeof query.route === 'string' && query.route.trim() ? query.route.trim() : undefined
    const method =
      typeof query.method === 'string' && query.method.trim() ? query.method.trim() : undefined
    const limit = Math.min(200, Math.max(1, Number(query.limit) || 100))
    const snapshot = metrics.snapshot({ route, method })
    const online = hub.listOnline()

    return {
      ok: true,
      apm: {
        enabled: Boolean(config.apm?.enabled),
        serviceName: config.apm?.serviceName ?? 'growbuddy-relay',
        endpointConfigured: Boolean(config.apm?.metricsEndpoint),
        exportIntervalMs: config.apm?.exportIntervalMs ?? 60_000
      },
      online: {
        families: new Set(online.map((entry) => entry.familyId)).size,
        devices: online.length
      },
      ...snapshot,
      routes: snapshot.routes.slice(0, limit)
    }
  })
}
