import type { FastifyRequest } from 'fastify'
import type { AdminRow } from '../db/index.js'
import type { Repository } from '../db/repository.js'
import { verifyAdminToken } from './admin-token.js'

export interface AuthedAdmin {
  admin: AdminRow
}

export function createAdminAuth(repo: Repository, secret: string) {
  return function authenticateAdmin(request: FastifyRequest): AuthedAdmin | null {
    const header = request.headers.authorization
    if (typeof header !== 'string') return null
    const token = header.replace(/^Bearer\s+/i, '').trim()
    if (!token) return null
    const payload = verifyAdminToken(token, secret)
    if (!payload) return null
    const admin = repo.getAdmin(payload.sub)
    if (!admin || admin.disabled) return null
    return { admin }
  }
}
