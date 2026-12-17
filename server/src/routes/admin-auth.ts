import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { ServerConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import { fakeVerify, hashPassword, verifyPassword } from '../auth/password.js'
import {
  ADMIN_TRUST_COOKIE,
  ADMIN_TRUST_MAX_AGE_SECONDS,
  ADMIN_TRUST_TTL_MS,
  createAdminToken
} from '../auth/admin-token.js'
import { createAdminAuth } from '../auth/admin.js'
import { hashLogId } from '../observability/hash-id.js'

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function trustCookie(token: string, maxAgeSeconds = ADMIN_TRUST_MAX_AGE_SECONDS): string {
  return `${ADMIN_TRUST_COOKIE}=${token}; Path=/admin; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=Strict`
}

function clearTrustCookie(): string {
  return `${ADMIN_TRUST_COOKIE}=; Path=/admin; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Strict`
}

/** 登录成败都落审计；失败时可能连管理员都不存在，用 unknown 占位 */
function auditLogin(
  app: FastifyInstance,
  repo: Repository,
  request: FastifyRequest,
  config: ServerConfig,
  adminId: string,
  action: 'login' | 'login_failed',
  detail: unknown
): void {
  repo.recordAdminAction({
    adminId,
    action,
    targetType: 'admin',
    targetId: adminId === 'unknown' ? null : adminId,
    detail,
    ip: request.ip
  })
  app.log.info(
    {
      event: 'relay.admin.action',
      action,
      targetType: 'admin',
      adminIdHash: adminId === 'unknown' ? null : hashLogId(config.sessionSecret, 'admin', adminId),
      result: action === 'login' ? 'ok' : 'failed'
    },
    '管理员登录事件'
  )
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
        auditLogin(app, repo, request, config, 'unknown', 'login_failed', {
          email: email || null,
          reason: 'unknown_account'
        })
        return reply.code(401).send({ ok: false, error: '邮箱或密码不正确' })
      }
      if (admin.disabled) {
        // 与密码错误返回同一状态码与文案，避免外部探测管理员账号是否被停用
        auditLogin(app, repo, request, config, admin.id, 'login_failed', { reason: 'disabled' })
        return reply.code(401).send({ ok: false, error: '邮箱或密码不正确' })
      }
      if (!(await verifyPassword(password, admin.password_hash, admin.password_salt))) {
        auditLogin(app, repo, request, config, admin.id, 'login_failed', { reason: 'bad_password' })
        return reply.code(401).send({ ok: false, error: '邮箱或密码不正确' })
      }

      repo.touchAdminLogin(admin.id)
      const identity = { sub: admin.id, email: admin.email, ver: admin.token_version ?? 0 }
      const token = createAdminToken(identity, config.sessionSecret)
      const trusted = createAdminToken(identity, config.sessionSecret, ADMIN_TRUST_TTL_MS)
      auditLogin(app, repo, request, config, admin.id, 'login', null)
      reply.header('Set-Cookie', trustCookie(trusted))
      return { ok: true, token, admin: { id: admin.id, email: admin.email } }
    }
  )

  app.post('/admin/api/logout', async (request, reply) => {
    const auth = authenticateAdmin(request)
    if (auth) {
      // 递增版本：Bearer 与信任 Cookie 里的旧 JWT 当场作废
      repo.bumpAdminTokenVersion(auth.admin.id)
      repo.recordAdminAction({
        adminId: auth.admin.id,
        action: 'logout',
        targetType: 'admin',
        targetId: auth.admin.id,
        detail: null,
        ip: request.ip
      })
      app.log.info(
        { event: 'relay.admin.action', action: 'logout', targetType: 'admin', adminIdHash: hashLogId(config.sessionSecret, 'admin', auth.admin.id), result: 'ok' },
        '管理员登出'
      )
    }
    reply.header('Set-Cookie', clearTrustCookie())
    return { ok: true }
  })

  app.get('/admin/api/me', async (request, reply) => {
    const auth = authenticateAdmin(request)
    if (!auth) return reply.code(401).send({ ok: false, error: '未登录或会话已过期' })
    return { ok: true, admin: { id: auth.admin.id, email: auth.admin.email } }
  })

  // ---- 修改自己的密码：校验旧密码，改完递增令牌版本并换发新令牌 ----
  app.post(
    '/admin/api/password',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const auth = authenticateAdmin(request)
      if (!auth) return reply.code(401).send({ ok: false, error: '未登录或会话已过期' })

      const body = (request.body ?? {}) as Record<string, unknown>
      const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : ''
      const newPassword = typeof body.newPassword === 'string' ? body.newPassword : ''
      if (newPassword.length < 12 || newPassword.length > 128) {
        return reply.code(400).send({ ok: false, error: '新密码至少 12 位' })
      }
      if (!(await verifyPassword(currentPassword, auth.admin.password_hash, auth.admin.password_salt))) {
        return reply.code(400).send({ ok: false, error: '当前密码不正确' })
      }

      const { hash, salt } = await hashPassword(newPassword)
      repo.updateAdminPassword(auth.admin.id, hash, salt)
      const updated = repo.getAdmin(auth.admin.id)
      if (!updated) return reply.code(401).send({ ok: false, error: '管理员不存在' })

      const identity = {
        sub: updated.id,
        email: updated.email,
        ver: updated.token_version ?? 0
      }
      const token = createAdminToken(identity, config.sessionSecret)
      const trusted = createAdminToken(identity, config.sessionSecret, ADMIN_TRUST_TTL_MS)
      repo.recordAdminAction({
        adminId: updated.id,
        action: 'change_admin_password',
        targetType: 'admin',
        targetId: updated.id,
        // 只记结果，不记任何密码字段
        detail: { tokenVersion: updated.token_version },
        ip: request.ip
      })
      app.log.info(
        {
          event: 'relay.admin.action',
          action: 'change_admin_password',
          targetType: 'admin',
          adminIdHash: hashLogId(config.sessionSecret, 'admin', updated.id),
          result: 'ok'
        },
        '管理员修改密码'
      )
      reply.header('Set-Cookie', trustCookie(trusted))
      return { ok: true, token }
    }
  )
}
