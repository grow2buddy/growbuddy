import type { FastifyInstance } from 'fastify'
import { randomUUID } from 'node:crypto'
import type { ServerConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import type { RelayHub } from '../relay/hub.js'
import { fakeVerify, hashPassword, verifyPassword } from '../auth/password.js'
import { createDeviceToken, hashToken } from '../auth/tokens.js'
import { readClientMeta } from '../auth/middleware.js'
import { resolveRegistrationConfig } from '../registration.js'

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function normalizeName(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const text = value.trim().replace(/\s+/g, ' ')
  return text ? text.slice(0, 40) : fallback
}

function normalizeDeviceId(value: unknown): string {
  if (typeof value !== 'string') return `dev_${randomUUID()}`
  const text = value.trim()
  return /^[a-zA-Z0-9_-]{6,64}$/.test(text) ? text : `dev_${randomUUID()}`
}

function uniqueDeviceId(repo: Repository, value: unknown, familyId: string): string {
  const candidate = normalizeDeviceId(value)
  const existing = repo.getDevice(candidate)
  if (!existing || existing.family_id === familyId) return candidate
  return normalizeDeviceId(undefined)
}

function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120
}

function validPassword(password: string): boolean {
  return password.length >= 8 && password.length <= 128
}

function deviceList(repo: Repository, familyId: string): unknown[] {
  return repo.listDevices(familyId).map((device) => ({
    id: device.id,
    name: device.name,
    kind: device.kind,
    pairedAt: device.created_at,
    lastSeenAt: device.last_seen_at,
    revoked: Boolean(device.revoked),
    tokenHash: device.token_hash
  }))
}

export function registerAuth(
  app: FastifyInstance,
  repo: Repository,
  config: ServerConfig,
  hub: RelayHub
): void {
  app.post(
    '/v1/auth/register',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>
      const email = normalizeEmail(body.email)
      const password = typeof body.password === 'string' ? body.password : ''
      const familyName = normalizeName(body.familyName, '我的家')
      const deviceName = normalizeName(body.deviceName, '家里的电脑')

      // 本版只有「开 / 关」两态：关掉后即使带正确邀请码也一律 403
      const registration = resolveRegistrationConfig(repo, config)
      if (!registration.registrationOpen) {
        return reply.code(403).send({ ok: false, error: '注册未开放，请联系管理员' })
      }
      if (!validEmail(email)) return reply.code(400).send({ ok: false, error: '邮箱格式不正确' })
      if (!validPassword(password)) {
        return reply.code(400).send({ ok: false, error: '密码至少 8 位' })
      }
      if (repo.findUserByEmail(email)) {
        return reply.code(409).send({ ok: false, error: '这个邮箱已经注册过了' })
      }

      const { hash, salt } = await hashPassword(password)
      const token = createDeviceToken()
      const requestedId = normalizeDeviceId(body.deviceId)
      const deviceId = repo.getDevice(requestedId) ? normalizeDeviceId(undefined) : requestedId
      const { family, device } = repo.createFamilyWithUser({
        familyName,
        email,
        passwordHash: hash,
        passwordSalt: salt,
        deviceId,
        deviceName,
        tokenHash: hashToken(token)
      })
      repo.updateDeviceInfo(device.id, readClientMeta(request))
      return {
        ok: true,
        token,
        familyId: family.id,
        familyName: family.name,
        email,
        deviceId: device.id,
        deviceName: device.name
      }
    }
  )

  app.post(
    '/v1/auth/login',
    { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>
      const email = normalizeEmail(body.email)
      const password = typeof body.password === 'string' ? body.password : ''
      const deviceName = normalizeName(body.deviceName, '家里的电脑')
      const takeover = body.takeover === true

      const user = repo.findUserByEmail(email)
      if (!user) {
        await fakeVerify(password)
        return reply.code(401).send({ ok: false, error: '邮箱或密码不正确' })
      }
      if (!(await verifyPassword(password, user.password_hash, user.password_salt))) {
        return reply.code(401).send({ ok: false, error: '邮箱或密码不正确' })
      }

      const family = repo.getFamily(user.family_id)
      if (!family) return reply.code(409).send({ ok: false, error: '家庭数据不存在' })

      const deviceId = uniqueDeviceId(repo, body.deviceId, family.id)
      if (family.primary_desktop_id && family.primary_desktop_id !== deviceId && !takeover) {
        return reply.code(409).send({
          ok: false,
          code: 'desktop_exists',
          error: '这个家庭已经有一台主电脑，确认接管后才能登录'
        })
      }

      const token = createDeviceToken()
      const device = repo.upsertDevice({
        id: deviceId,
        familyId: family.id,
        userId: user.id,
        kind: 'desktop',
        name: deviceName,
        tokenHash: hashToken(token)
      })
      if (takeover && family.primary_desktop_id && family.primary_desktop_id !== deviceId) {
        repo.revokeDevice(family.primary_desktop_id, family.id)
      }
      repo.setPrimaryDesktop(family.id, device.id)
      repo.updateDeviceInfo(device.id, readClientMeta(request))
      return {
        ok: true,
        token,
        familyId: family.id,
        familyName: family.name,
        email,
        deviceId: device.id,
        deviceName: device.name
      }
    }
  )

  app.post(
    '/v1/pair',
    { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (request, reply) => {
      const body = (request.body ?? {}) as Record<string, unknown>
      const code = typeof body.code === 'string' ? body.code.trim() : ''
      const deviceName = normalizeName(body.deviceName, '宝贝的手机')
      if (!/^\d{6}$/.test(code)) {
        hub.stats.notePairing(false)
        return reply.code(400).send({ ok: false, error: '配对码是 6 位数字' })
      }

      const row = repo.findPairingCode(code)
      if (!row) {
        hub.stats.notePairing(false)
        return reply.code(401).send({ ok: false, error: '配对码不正确或已过期' })
      }
      if (row.used || row.expires_at <= Date.now() || row.attempts >= 5) {
        hub.stats.notePairing(false)
        repo.incrementPairingAttempts(code)
        return reply.code(401).send({ ok: false, error: '配对码不正确或已过期' })
      }
      if (!repo.consumePairingCode(code)) {
        hub.stats.notePairing(false)
        return reply.code(401).send({ ok: false, error: '配对码已失效，请在电脑上刷新' })
      }

      const family = repo.getFamily(row.family_id)
      if (!family) {
        hub.stats.notePairing(false)
        return reply.code(409).send({ ok: false, error: '家庭数据不存在' })
      }
      const deviceId = uniqueDeviceId(repo, body.deviceId, family.id)
      const token = createDeviceToken()
      const device = repo.upsertDevice({
        id: deviceId,
        familyId: family.id,
        userId: null,
        kind: 'mobile',
        name: deviceName,
        tokenHash: hashToken(token)
      })
      hub.get(family.id)?.sendDevices(deviceList(repo, family.id))
      repo.updateDeviceInfo(device.id, readClientMeta(request))
      hub.stats.notePairing(true)
      return {
        ok: true,
        token,
        familyId: family.id,
        familyName: family.name,
        deviceId: device.id,
        deviceName: device.name
      }
    }
  )
}

export { deviceList }
