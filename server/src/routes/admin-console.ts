import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServerConfig } from '../config.js'
import type { DeviceRow } from '../db/index.js'
import type { Repository } from '../db/repository.js'
import type { OnlineInfo, RelayHub } from '../relay/hub.js'
import { createAdminAuth } from '../auth/admin.js'
import { resolveSpeechConfig } from './speech.js'
import { maskSecret, sealSecret } from '../soe/secret.js'

/** 手机 / 平板没有长连接，最近一次同步在 5 分钟内即视为在线 */
const MOBILE_ONLINE_WINDOW_MS = 5 * 60 * 1000

interface AdminIdentity {
  id: string
  email: string
}

function adminOf(request: FastifyRequest): AdminIdentity {
  return (request as unknown as { __admin: AdminIdentity }).__admin
}

function deviceView(device: DeviceRow, live: OnlineInfo | undefined, now: number) {
  const lastSeen = device.last_seen_at ? Date.parse(device.last_seen_at) : NaN
  const recentlyActive =
    device.kind === 'mobile' && Number.isFinite(lastSeen) && now - lastSeen <= MOBILE_ONLINE_WINDOW_MS
  return {
    id: device.id,
    name: device.name,
    kind: device.kind,
    pairedAt: device.created_at,
    lastSeenAt: device.last_seen_at,
    revoked: Boolean(device.revoked),
    online: !device.revoked && (Boolean(live) || recentlyActive),
    appVersion: live?.appVersion ?? device.app_version ?? null,
    platform: live?.platform ?? device.platform ?? null,
    lastIp: live?.ip ?? device.last_ip ?? null,
    connectedAt: live?.connectedAt ?? null,
    lastPongAt: live?.lastPongAt ?? null,
    tokenHashPrefix: device.token_hash.slice(0, 8)
  }
}

function parseListQuery(request: FastifyRequest) {
  const query = (request.query ?? {}) as Record<string, unknown>
  const page = Number(query.page) || 1
  const pageSize = Number(query.pageSize) || 20
  const q = typeof query.q === 'string' ? query.q : ''
  return { page, pageSize, q }
}

function bodyOf(request: FastifyRequest): Record<string, unknown> {
  return (request.body ?? {}) as Record<string, unknown>
}

function normalizeName(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.trim().replace(/\s+/g, ' ').slice(0, 40)
}

function normalizeEmail(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 120
}

export function registerAdminConsole(
  app: FastifyInstance,
  repo: Repository,
  hub: RelayHub,
  config: ServerConfig
): void {
  const authenticateAdmin = createAdminAuth(repo, config.sessionSecret)

  const guard = async (request: FastifyRequest, reply: FastifyReply) => {
    const auth = authenticateAdmin(request)
    if (!auth) {
      return reply.code(401).send({ ok: false, error: '未登录或会话已过期' })
    }
    ;(request as unknown as { __admin?: AdminIdentity }).__admin = {
      id: auth.admin.id,
      email: auth.admin.email
    }
  }

  const audit = (
    request: FastifyRequest,
    action: string,
    targetType: string,
    targetId: string,
    detail: unknown
  ): void => {
    const admin = adminOf(request)
    repo.recordAdminAction({
      adminId: admin.id,
      action,
      targetType,
      targetId,
      detail: detail === undefined ? null : detail,
      ip: request.ip
    })
  }

  app.get('/admin/api/overview', { preHandler: [guard] }, async () => {
    const stats = repo.countOverview()
    const online = hub.listOnline()
    const onlineFamilies = new Set(online.map((entry) => entry.familyId))
    const registrationOpen =
      repo.getSetting('allow_registration', config.allowRegistration ? '1' : '0') === '1'
    return {
      ok: true,
      stats: {
        ...stats,
        onlineFamilies: onlineFamilies.size,
        onlineDevices: online.length,
        registrationOpen
      }
    }
  })

  app.get('/admin/api/families', { preHandler: [guard] }, async (request) => {
    const { page, pageSize, q } = parseListQuery(request)
    const { total, items } = repo.listFamilies({ page, pageSize, q })
    const online = new Set(hub.listOnline().map((entry) => entry.familyId))
    return {
      ok: true,
      total,
      page,
      pageSize,
      items: items.map((family) => ({ ...family, online: online.has(family.id) }))
    }
  })

  app.get('/admin/api/families/:id', { preHandler: [guard] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const detail = repo.getFamilyDetail(id)
    if (!detail) return reply.code(404).send({ ok: false, error: '家庭不存在' })
    const onlineByDevice = hub.onlineByDevice()
    const now = Date.now()
    return {
      ok: true,
      family: {
        id: detail.family.id,
        name: detail.family.name,
        createdAt: detail.family.created_at,
        primaryDesktopId: detail.family.primary_desktop_id,
        online: hub.has(detail.family.id),
        owner: detail.owner
          ? { id: detail.owner.id, email: detail.owner.email, createdAt: detail.owner.created_at }
          : null,
        devices: detail.devices.map((device) =>
          deviceView(device, onlineByDevice.get(device.id), now)
        ),
        activePairingCodes: detail.activePairingCodes
      }
    }
  })

  // ---- 编辑家庭名称 ----
  app.patch('/admin/api/families/:id', { preHandler: [guard] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const family = repo.getFamily(id)
    if (!family) return reply.code(404).send({ ok: false, error: '家庭不存在' })

    const name = normalizeName(bodyOf(request).name)
    if (!name) return reply.code(400).send({ ok: false, error: '家庭名称不能为空，最多 40 个字符' })
    if (name === family.name) return { ok: true, name }

    repo.updateFamilyName(id, name)
    audit(request, 'update_family_name', 'family', id, { before: family.name, after: name })
    return { ok: true, name }
  })

  // ---- 编辑家庭主账号邮箱 ----
  app.patch('/admin/api/users/:id', { preHandler: [guard] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const user = repo.getUser(id)
    if (!user) return reply.code(404).send({ ok: false, error: '账号不存在' })

    const email = normalizeEmail(bodyOf(request).email)
    if (!validEmail(email)) return reply.code(400).send({ ok: false, error: '邮箱格式不正确' })
    if (email === user.email) return { ok: true, email }

    const existing = repo.findUserByEmail(email)
    if (existing && existing.id !== id) {
      return reply.code(409).send({ ok: false, error: '这个邮箱已经被其他账号使用' })
    }

    repo.updateUserEmail(id, email)
    audit(request, 'update_user_email', 'user', id, { before: user.email, after: email })
    return { ok: true, email }
  })

  // ---- 编辑设备名称 ----
  app.patch('/admin/api/devices/:id', { preHandler: [guard] }, async (request, reply) => {    const { id } = request.params as { id: string }
    const device = repo.getDevice(id)
    if (!device) return reply.code(404).send({ ok: false, error: '设备不存在' })

    const name = normalizeName(bodyOf(request).name)
    if (!name) return reply.code(400).send({ ok: false, error: '设备名称不能为空，最多 40 个字符' })
    if (name === device.name) return { ok: true, name }

    repo.updateDeviceName(id, name)
    audit(request, 'update_device_name', 'device', id, {
      familyId: device.family_id,
      before: device.name,
      after: name
    })
    return { ok: true, name }
  })

  // ---- 语音评测（腾讯云智聆 SOE）：密钥只在服务端保存，后台可随时替换 ----
  const speechView = () => {
    const speech = resolveSpeechConfig(repo, config)
    return {
      enabled: speech.enabled,
      configured: Boolean(speech.secretId && speech.secretKey),
      source: speech.source,
      secretIdMasked: maskSecret(speech.secretId),
      hasSecretKey: Boolean(speech.secretKey),
      appId: speech.appId,
      scoreCoeff: speech.scoreCoeff,
      passScore: speech.passScore,
      maxSeconds: speech.maxSeconds,
      /** 孩子的录音是否存档，家长能不能回听 */
      archive: speech.archive,
      envFallback: {
        configured: Boolean(config.speech.secretId && config.speech.secretKey),
        enabled: config.speech.enabled
      }
    }
  }

  app.get('/admin/api/speech', { preHandler: [guard] }, async () => {
    return { ok: true, config: speechView() }
  })

  app.patch('/admin/api/speech', { preHandler: [guard] }, async (request, reply) => {
    const body = bodyOf(request)
    const changed: string[] = []

    const secretId = typeof body.secretId === 'string' ? body.secretId.trim().slice(0, 128) : ''
    const secretKey = typeof body.secretKey === 'string' ? body.secretKey.trim().slice(0, 128) : ''
    if (body.clearKeys === true) {
      repo.setSetting('speech.secret_id', '')
      repo.setSetting('speech.secret_key', '')
      changed.push('clearKeys')
    } else {
      if (secretId) {
        repo.setSetting('speech.secret_id', sealSecret(secretId, config.sessionSecret))
        changed.push('secretId')
      }
      if (secretKey) {
        repo.setSetting('speech.secret_key', sealSecret(secretKey, config.sessionSecret))
        changed.push('secretKey')
      }
    }

    if (body.appId !== undefined) {
      const appId = typeof body.appId === 'string' ? body.appId.trim().slice(0, 64) : ''
      repo.setSetting('speech.app_id', appId)
      changed.push('appId')
    }
    if (typeof body.enabled === 'boolean') {
      repo.setSetting('speech.enabled', body.enabled ? '1' : '0')
      changed.push('enabled')
    }
    if (typeof body.archive === 'boolean') {
      repo.setSetting('speech.archive', body.archive ? '1' : '0')
      changed.push('archive')
    }
    if (body.scoreCoeff !== undefined) {
      const coeff = Number(body.scoreCoeff)
      if (!Number.isFinite(coeff) || coeff < 1 || coeff > 4) {
        return reply.code(400).send({ ok: false, error: '苛刻指数需要在 1.0–4.0 之间' })
      }
      repo.setSetting('speech.score_coeff', String(Math.round(coeff * 10) / 10))
      changed.push('scoreCoeff')
    }
    if (body.passScore !== undefined) {
      const pass = Number(body.passScore)
      if (!Number.isFinite(pass) || pass < 0 || pass > 100) {
        return reply.code(400).send({ ok: false, error: '过关分数线需要在 0–100 之间' })
      }
      repo.setSetting('speech.pass_score', String(Math.round(pass)))
      changed.push('passScore')
    }
    if (body.maxSeconds !== undefined) {
      const seconds = Number(body.maxSeconds)
      if (!Number.isFinite(seconds) || seconds < 5 || seconds > 120) {
        return reply.code(400).send({ ok: false, error: '录音上限需要在 5–120 秒之间' })
      }
      repo.setSetting('speech.max_seconds', String(Math.round(seconds)))
      changed.push('maxSeconds')
    }

    if (!changed.length) return reply.code(400).send({ ok: false, error: '没有要更新的配置' })
    audit(request, 'update_speech_config', 'setting', 'speech', { changed })
    return { ok: true, config: speechView(), changed }
  })
}
