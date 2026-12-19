import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServerConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import type { RelayHub } from '../relay/hub.js'
import type { HttpMetrics } from '../observability/metrics.js'
import type { AlertMonitor } from '../observability/alerts.js'
import { createAdminAuth } from '../auth/admin.js'

/**
 * 中继观测：连接 / 消息 / 媒体字节 / 配对结果 + HTTP 5xx 率与 P95。
 * 全部为进程内计数，重启清零；不返回家庭、设备标识或业务内容。
 */
export function registerObservability(
  app: FastifyInstance,
  repo: Repository,
  config: ServerConfig,
  metrics: HttpMetrics,
  hub: RelayHub,
  alerts: AlertMonitor
): void {
  const authenticateAdmin = createAdminAuth(repo, config.sessionSecret)

  const guard = async (request: FastifyRequest, reply: FastifyReply) => {
    const admin = authenticateAdmin(request)
    if (!admin) return reply.code(401).send({ ok: false, error: '未登录或会话已过期' })
    ;(request as unknown as { __admin?: unknown }).__admin = admin.admin
  }

  app.get('/admin/api/observability', { preHandler: [guard] }, async () => {
    const httpTotals = metrics.snapshot().totals
    const window = metrics.windowTotals(10 * 60 * 1000)
    return {
      ok: true,
      generatedAt: new Date().toISOString(),
      relay: hub.stats.snapshot(),
      http: {
        requests: httpTotals.requests,
        errors: httpTotals.errors,
        clientErrors: httpTotals.clientErrors,
        window: {
          ...window,
          errorRatePercent: Math.round(window.errorRate * 10000) / 100
        }
      },
      alerts: alerts.snapshot()
    }
  })
}
