import { createHmac, timingSafeEqual } from 'node:crypto'

const TTL_MS = 30 * 60 * 1000
export const ADMIN_TRUST_COOKIE = 'gb_admin_trust'
export const ADMIN_TRUST_MAX_AGE_SECONDS = 180 * 24 * 60 * 60
export const ADMIN_TRUST_TTL_MS = ADMIN_TRUST_MAX_AGE_SECONDS * 1000
const HEADER = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')

export interface AdminTokenPayload {
  sub: string
  email: string
  /** 令牌版本：与 admins.token_version 一致，登出 / 改密后旧令牌立即失效 */
  ver?: number
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url')
}

function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url')
}

export function createAdminToken(payload: AdminTokenPayload, secret: string, ttlMs = TTL_MS): string {
  const now = Math.floor(Date.now() / 1000)
  const body = {
    ...payload,
    iat: now,
    exp: now + Math.floor(ttlMs / 1000)
  }
  const payloadPart = base64url(JSON.stringify(body))
  const signature = sign(`${HEADER}.${payloadPart}`, secret)
  return `${HEADER}.${payloadPart}.${signature}`
}

export function verifyAdminToken(
  token: string,
  secret: string
): (AdminTokenPayload & { exp: number; ver: number }) | null {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [headerPart, payloadPart, signaturePart] = parts
  const expected = sign(`${headerPart}.${payloadPart}`, secret)
  const a = Buffer.from(signaturePart)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null

  let decoded: Record<string, unknown>
  try {
    decoded = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'))
  } catch {
    return null
  }
  const exp = Number(decoded.exp)
  if (!Number.isFinite(exp) || exp * 1000 <= Date.now()) return null

  const sub = typeof decoded.sub === 'string' ? decoded.sub : ''
  const email = typeof decoded.email === 'string' ? decoded.email : ''
  if (!sub || !email) return null
  const version = Number(decoded.ver)
  return { sub, email, exp, ver: Number.isFinite(version) ? version : 0 }
}
