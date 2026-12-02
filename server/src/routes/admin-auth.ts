import type { FastifyInstance } from 'fastify'
import type { ServerConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import { fakeVerify, verifyPassword } from '../auth/password.js'
import { createAdminToken } from '../auth/admin-token.js'
import { createAdminAuth } from '../auth/admin.js'

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

export function registerAdminAuth(app: FastifyInstance, repo: Repository, config: ServerConfig): void {
  const authenticateAdmin = createAdminAuth(repo, config.sessionSecret)

  app.post(
    '/admin/api/login',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>
      const email = normalizeEmail(body.email)
      const password = typeof body.password === 'string' ? body.password : ''

      const admin = email ? repo.findAdminByEmail(email) : null
      if (!admin) {
        await fakeVerify(password)
        return reply.code(401).send({ ok: false, error: '邮箱或密码不正确' })
      }
      if (admin.disabled) {
        return reply.code(403).send({ ok: false, error: '管理员账号已停用' })
      }
      if (!(await verifyPassword(password, admin.password_hash, admin.password_salt))) {
        return reply.code(401).send({ ok: false, error: '邮箱或密码不正确' })
      }

      repo.touchAdminLogin(admin.id)
      const token = createAdminToken({ sub: admin.id, email: admin.email }, config.sessionSecret)
      return { ok: true, token, admin: { id: admin.id, email: admin.email } }
    }
  )

  app.post('/admin/api/logout', async (request, reply) => {
    // P1：会话为短期 JWT，登出由前端清除令牌；预留服务端作废钩子
    return { ok: true }
  })

  app.get('/admin/api/me', async (request, reply) => {
    const auth = authenticateAdmin(request)
    if (!auth) return reply.code(401).send({ ok: false, error: '未登录或会话已过期' })
    return { ok: true, admin: { id: auth.admin.id, email: auth.admin.email } }
  })
}
