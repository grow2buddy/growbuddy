import type { FastifyRequest } from 'fastify'
import type { AdminRow } from '../db/index.js'
import type { Repository } from '../db/repository.js'
import { ADMIN_TRUST_COOKIE, verifyAdminToken } from './admin-token.js'

export interface AuthedAdmin {
  admin: AdminRow
}

export function createAdminAuth(repo: Repository, secret: string) {
  return function authenticateAdmin(request: FastifyRequest): AuthedAdmin | null {
    const authorization = request.headers.authorization
    const bearer =
      typeof authorization === 'string' ? authorization.replace(/^Bearer\s+/i, '').trim() : ''

    let trusted = ''
    const cookieHeader = request.headers.cookie
    if (typeof cookieHeader === 'string') {
      for (const item of cookieHeader.split(';')) {
        const [name, ...value] = item.trim().split('=')
        if (name === ADMIN_TRUST_COOKIE) {
          trusted = value.join('=').trim()
          break
        }
      }
    }

    for (const token of [bearer, trusted]) {
      if (!token) continue
      const payload = verifyAdminToken(token, secret)
      if (!payload) continue
      const admin = repo.getAdmin(payload.sub)
      if (!admin || admin.disabled) continue
      // 登出 / 改密后 token_version 递增，旧 JWT 与信任 Cookie 立即失效
      if ((admin.token_version ?? 0) !== payload.ver) continue
      return { admin }
    }
    return null
  }
}
