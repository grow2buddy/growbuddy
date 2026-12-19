import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServerConfig } from '../config.js'
import type { DeviceRow } from '../db/index.js'
import type { Repository } from '../db/repository.js'
import type { OnlineInfo, RelayHub } from '../relay/hub.js'
import { createAdminAuth } from '../auth/admin.js'
import { resolveSpeechConfig } from './speech.js'
import { resolveVoiceConfig } from '../voice/config.js'
import { maskSecret, sealSecret } from '../soe/secret.js'
import {
  ALLOW_REGISTRATION_KEY,
  clearInviteCode,
  resolveRegistrationConfig,
  storeInviteCode
} from '../registration.js'
import { deviceList } from './auth.js'
import { listBackups, readBackupStatus, readLatestBackup } from '../backup/manifest.js'
import { hashLogId } from '../observability/hash-id.js'

/** 手机 / 平板没有长连接，最近一次同步在 5 分钟内即视为在线 */
const MOBILE_ONLINE_WINDOW_MS = 5 * 60 * 1000
/** 家庭踢线按家庭限频：1 次 / 分钟，避免管理员连点把客户端反复踢下线 */
const KICK_WINDOW_MS = 60 * 1000

interface AdminIdentity {
  id: string
  email: string
}

function adminOf(request: FastifyRequest): AdminIdentity {
  return (request as unknown as { __admin: AdminIdentity }).__admin
}

function deviceView(
  device: DeviceRow,
  live: OnlineInfo | undefined,
  now: number,
  primaryDesktopId: string | null
) {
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
    /** 是否家庭主电脑：吊销主电脑需要二次确认 */
    primary: Boolean(primaryDesktopId) && device.id === primaryDesktopId,
    appVersion: live?.appVersion ?? device.app_version ?? null,
    platform: live?.platform ?? device.platform ?? null,
    lastIp: live?.ip ?? device.last_ip ?? null,
    connectedAt: live?.connectedAt ?? null,
    lastPongAt: live?.lastPongAt ?? null,
    tokenHashPrefix: device.token_hash.slice(0, 8)
  }
}

/** 配对码只在生成时完整返回一次；后台详情最多保留后 4 位，避免被直接拿去配对 */
function maskPairingCode(code: string): string {
  if (code.length <= 4) return '••••'
  return `${'•'.repeat(code.length - 4)}${code.slice(-4)}`
}

function parseListQuery(request: FastifyRequest) {
  const query = (request.query ?? {}) as Record<string, unknown>
  const page = Number(query.page) || 1
  const pageSize = Number(query.pageSize) || 20
  const q = typeof query.q === 'string' ? query.q : ''
  return { page, pageSize, q }
}

function queryText(value: unknown, maxLength = 80): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

/** 审计时间筛选：支持 ISO 时间与 YYYY-MM-DD（结束日期按当天 23:59:59 处理） */
function parseTimeBound(value: unknown, endOfDay: boolean): string | null {
  if (value === undefined || value === '') return ''
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const time = Date.parse(`${text}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`)
    return Number.isFinite(time) ? new Date(time).toISOString() : null
  }
  const time = Date.parse(text)
  return Number.isFinite(time) ? new Date(time).toISOString() : null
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
    // 结构化事件：只带动作与对象哈希，不带原始 ID、detail 前后值或任何业务内容
    const targetKind =
      targetType === 'family' || targetType === 'device' || targetType === 'admin' ? targetType : 'user'
    app.log.info(
      {
        event: 'relay.admin.action',
        action,
        targetType,
        targetIdHash: targetId ? hashLogId(config.sessionSecret, targetKind, targetId) : null,
        adminIdHash: hashLogId(config.sessionSecret, 'admin', admin.id),
        result: 'ok'
      },
      '管理后台操作'
    )
  }

  app.get('/admin/api/overview', { preHandler: [guard] }, async () => {
    const stats = repo.countOverview()
    const online = hub.listOnline()
    const onlineFamilies = new Set(online.map((entry) => entry.familyId))
    const registrationOpen = resolveRegistrationConfig(repo, config).registrationOpen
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

  // ---- 设备搜索：ID / 名称 / 令牌前缀 / IP / 家庭 ID，强制每页 ≤50 ----
  app.get('/admin/api/devices', { preHandler: [guard] }, async (request) => {
    const { page, pageSize, q } = parseListQuery(request)
    const cappedSize = Math.min(50, Math.max(1, pageSize))
    const keyword = q.trim().slice(0, 64)
    const { total, items } = repo.searchDevices({ page, pageSize: cappedSize, q: keyword })
    const onlineByDevice = hub.onlineByDevice()
    const now = Date.now()
    return {
      ok: true,
      total,
      page,
      pageSize: cappedSize,
      maxPageSize: 50,
      q: keyword,
      items: items.map((device) => {
        const primaryDesktopId = device.primary_desktop_id
        return {
          ...deviceView(device, onlineByDevice.get(device.id), now, primaryDesktopId),
          familyId: device.family_id,
          familyName: device.family_name,
          ownerEmail: device.owner_email
        }
      })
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
          deviceView(device, onlineByDevice.get(device.id), now, detail.family.primary_desktop_id)
        ),
        activePairingCodes: detail.activePairingCodes.map((item) => ({
          ...item,
          code: maskPairingCode(item.code)
        }))
      }
    }
  })

  // ---- 家庭用量：只给计数，不返录音文件名与对话正文 ----
  app.get('/admin/api/families/:id/usage', { preHandler: [guard] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const family = repo.getFamily(id)
    if (!family) return reply.code(404).send({ ok: false, error: '家庭不存在' })
    const usage = repo.getFamilyUsage(id)
    const onlineDevices = hub.listOnline().filter((entry) => entry.familyId === id).length
    return {
      ok: true,
      usage: {
        familyId: id,
        lastSyncedAt: usage.lastSyncedAt,
        activeDevices: usage.activeDevices,
        onlineDevices,
        recordings: usage.recordings,
        voiceTurns: usage.voiceTurns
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

  // ---- 家庭踢线：只断当前 WS，客户端会按现有重连逻辑回来 ----
  const lastKickAt = new Map<string, number>()

  app.post('/admin/api/families/:id/kick', { preHandler: [guard] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const family = repo.getFamily(id)
    if (!family) return reply.code(404).send({ ok: false, error: '家庭不存在' })

    const now = Date.now()
    const last = lastKickAt.get(id)
    if (last !== undefined && now - last < KICK_WINDOW_MS) {
      const retryAfterSeconds = Math.ceil((KICK_WINDOW_MS - (now - last)) / 1000)
      reply.header('Retry-After', String(retryAfterSeconds))
      return reply.code(429).send({
        ok: false,
        error: `该家庭刚踢过线，请 ${retryAfterSeconds} 秒后再试`,
        retryAfterSeconds
      })
    }
    lastKickAt.set(id, now)

    const kicked = hub.closeFamily(id)
    audit(request, 'kick_family', 'family', id, {
      familyName: family.name,
      kicked,
      note: '仅断开当前连接，客户端会自动重连'
    })
    return { ok: true, kicked }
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

  // ---- 吊销设备：单台操作，主电脑必须二次确认；同步断开该设备已建立的 WS ----
  app.post('/admin/api/devices/:id/revoke', { preHandler: [guard] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const device = repo.getDevice(id)
    if (!device) return reply.code(404).send({ ok: false, error: '设备不存在' })
    const family = repo.getFamily(device.family_id)
    if (!family) return reply.code(404).send({ ok: false, error: '家庭不存在' })

    if (device.revoked) {
      return { ok: true, revoked: true, alreadyRevoked: true, disconnected: false, primary: false }
    }

    const isPrimary = family.primary_desktop_id === device.id
    const body = bodyOf(request)
    if (isPrimary) {
      const confirmName = typeof body.confirmFamilyName === 'string' ? body.confirmFamilyName.trim() : ''
      const confirmed = body.confirmPrimary === true || (Boolean(confirmName) && confirmName === family.name)
      if (!confirmed) {
        return reply.code(400).send({
          ok: false,
          code: 'primary_confirmation_required',
          error: '这是家庭主电脑，请输入家庭名称或勾选确认后再吊销'
        })
      }
    }

    repo.revokeDevice(device.id, family.id)
    if (isPrimary) repo.clearPrimaryDesktop(family.id, device.id)
    const disconnected = hub.closeDevice(device.id)
    // 被吊销的是手机 / 平板时，电脑端还连着：顺手刷新它的设备列表
    hub.get(family.id)?.sendDevices(deviceList(repo, family.id))
    audit(request, 'revoke_device', 'device', device.id, {
      familyId: family.id,
      deviceName: device.name,
      kind: device.kind,
      primary: isPrimary,
      disconnected
    })
    return { ok: true, revoked: true, alreadyRevoked: false, disconnected, primary: isPrimary }
  })

  // ---- 注册开关 / 邀请码：settings 优先，环境变量兜底 ----
  const registrationView = () => {
    const registration = resolveRegistrationConfig(repo, config)
    return {
      registrationOpen: registration.registrationOpen,
      source: registration.source,
      inviteConfigured: registration.inviteConfigured,
      inviteSource: registration.inviteSource,
      /** 只告诉页面「配没配」，不下发明文，也不给可被直接使用的掩码 */
      inviteMasked: registration.inviteConfigured ? '••••' : '',
      envFallback: {
        allowRegistration: config.allowRegistration,
        inviteConfigured: Boolean(config.registrationInviteCode)
      }
    }
  }

  app.get('/admin/api/config', { preHandler: [guard] }, async () => {
    return { ok: true, config: registrationView() }
  })

  app.patch('/admin/api/config', { preHandler: [guard] }, async (request, reply) => {
    const body = bodyOf(request)
    if (body.inviteCode !== undefined && body.clearInviteCode === true) {
      return reply.code(400).send({ ok: false, error: '「设置邀请码」与「清除邀请码」只能选一个' })
    }

    const changed: string[] = []
    if (typeof body.registrationOpen === 'boolean') {
      repo.setSetting(ALLOW_REGISTRATION_KEY, body.registrationOpen ? '1' : '0')
      changed.push('registrationOpen')
    }

    if (body.clearInviteCode === true) {
      clearInviteCode(repo)
      changed.push('clearInviteCode')
    } else if (body.inviteCode !== undefined) {
      const code = typeof body.inviteCode === 'string' ? body.inviteCode.trim() : ''
      if (code && !/^[A-Za-z0-9_-]{4,64}$/.test(code)) {
        return reply.code(400).send({ ok: false, error: '邀请码需为 4–64 位字母、数字、下划线或短横线' })
      }
      if (code) {
        storeInviteCode(repo, config, code)
        changed.push('inviteCode')
      } else {
        clearInviteCode(repo)
        changed.push('clearInviteCode')
      }
    }

    if (!changed.length) return reply.code(400).send({ ok: false, error: '没有要更新的配置' })
    // 审计只记改了哪些字段，邀请码明文绝不进 detail
    audit(request, 'update_config', 'config', 'registration', { changed })
    return { ok: true, config: registrationView(), changed }
  })

  // ---- 审计流水：按动作 / 管理员 / 时间过滤，分页 ----
  app.get('/admin/api/actions', { preHandler: [guard] }, async (request, reply) => {
    const { page, pageSize } = parseListQuery(request)
    const query = (request.query ?? {}) as Record<string, unknown>
    const from = parseTimeBound(query.from, false)
    const to = parseTimeBound(query.to, true)
    if (from === null || to === null) {
      return reply.code(400).send({ ok: false, error: '时间格式不正确，请用 YYYY-MM-DD 或 ISO 时间' })
    }
    const { total, items } = repo.listAdminActions({
      page,
      pageSize,
      action: queryText(query.action),
      admin: queryText(query.admin, 120),
      targetType: queryText(query.targetType, 40),
      targetId: queryText(query.targetId, 120),
      from: from || undefined,
      to: to || undefined
    })
    return {
      ok: true,
      total,
      page,
      pageSize,
      items,
      actionNames: repo.listAdminActionNames()
    }
  })

  // ---- 备份：只读展示最近备份 / 最近一次执行状态，路径只给目录名 ----
  app.get('/admin/api/backups', { preHandler: [guard] }, async () => {
    return {
      ok: true,
      /** 相对 DATA_DIR 的目录名，不暴露服务器绝对路径 */
      backupsDir: 'backups',
      latest: readLatestBackup(config.dataDir),
      status: readBackupStatus(config.dataDir),
      items: listBackups(config.dataDir),
      /** 后台不提供下载 / 恢复入口 */
      restore: 'cli'
    }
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

  // ---- 语音对话（小芽）：腾讯云 ASR / TTS，与 SOE 同账号，可各自停用 ----
  const voiceView = () => {
    const voice = resolveVoiceConfig(repo, config)
    return {
      enabled: voice.enabled,
      configured: Boolean(voice.secretId && voice.secretKey && voice.appId),
      /** settings=后台单独配的密钥；speech-settings=复用语音评测那套；env=环境变量 */
      source: voice.source,
      secretIdMasked: maskSecret(voice.secretId),
      hasSecretKey: Boolean(voice.secretKey),
      appId: voice.appId,
      asrEngine: voice.asrEngine,
      asrMaxSeconds: voice.asrMaxSeconds,
      ttsVoiceType: voice.ttsVoiceType,
      ttsSampleRate: voice.ttsSampleRate,
      ttsSpeed: voice.ttsSpeed,
      ttsVolume: voice.ttsVolume,
      cache: voice.cache,
      ratePerMinute: voice.ratePerMinute,
      moderation: voice.moderation,
      envFallback: {
        configured: Boolean(
          (config.voice?.secretId || config.speech.secretId) &&
            (config.voice?.secretKey || config.speech.secretKey)
        ),
        enabled: config.voice?.enabled ?? config.speech.enabled
      }
    }
  }

  app.get('/admin/api/voice', { preHandler: [guard] }, async () => {
    return { ok: true, config: voiceView() }
  })

  app.patch('/admin/api/voice', { preHandler: [guard] }, async (request, reply) => {
    const body = bodyOf(request)
    const changed: string[] = []

    const secretId = typeof body.secretId === 'string' ? body.secretId.trim().slice(0, 128) : ''
    const secretKey = typeof body.secretKey === 'string' ? body.secretKey.trim().slice(0, 128) : ''
    if (body.clearKeys === true) {
      // 只清 voice.*，绝不动 speech.*：两个功能各自独立轮换密钥
      repo.setSetting('voice.secret_id', '')
      repo.setSetting('voice.secret_key', '')
      repo.setSetting('voice.app_id', '')
      changed.push('clearKeys')
    } else {
      if (secretId) {
        repo.setSetting('voice.secret_id', sealSecret(secretId, config.sessionSecret))
        changed.push('secretId')
      }
      if (secretKey) {
        repo.setSetting('voice.secret_key', sealSecret(secretKey, config.sessionSecret))
        changed.push('secretKey')
      }
      if (body.appId !== undefined) {
        const appId = typeof body.appId === 'string' ? body.appId.trim().slice(0, 64) : ''
        repo.setSetting('voice.app_id', appId)
        changed.push('appId')
      }
    }

    if (typeof body.enabled === 'boolean') {
      repo.setSetting('voice.enabled', body.enabled ? '1' : '0')
      changed.push('enabled')
    }
    if (typeof body.cache === 'boolean') {
      repo.setSetting('voice.tts_cache', body.cache ? '1' : '0')
      changed.push('cache')
    }
    if (typeof body.moderation === 'boolean') {
      repo.setSetting('voice.moderation', body.moderation ? '1' : '0')
      changed.push('moderation')
    }
    if (typeof body.asrEngine === 'string') {
      const engine = body.asrEngine.trim().slice(0, 40)
      if (!/^[0-9a-z_.]+$/i.test(engine)) {
        return reply.code(400).send({ ok: false, error: 'ASR 引擎名不合法' })
      }
      repo.setSetting('voice.asr_engine', engine)
      changed.push('asrEngine')
    }
    if (body.asrMaxSeconds !== undefined) {
      const seconds = Number(body.asrMaxSeconds)
      if (!Number.isFinite(seconds) || seconds < 5 || seconds > 60) {
        return reply.code(400).send({ ok: false, error: '一句话识别上限需要在 5–60 秒之间' })
      }
      repo.setSetting('voice.asr_max_seconds', String(Math.round(seconds)))
      changed.push('asrMaxSeconds')
    }
    if (body.ttsVoiceType !== undefined) {
      const voiceType = Number(body.ttsVoiceType)
      if (!Number.isInteger(voiceType) || voiceType <= 0) {
        return reply.code(400).send({ ok: false, error: '音色编号不对' })
      }
      repo.setSetting('voice.tts_voice_type', String(voiceType))
      changed.push('ttsVoiceType')
    }
    if (body.ttsSampleRate !== undefined) {
      const rate = Number(body.ttsSampleRate)
      if (rate !== 16000 && rate !== 24000) {
        return reply.code(400).send({ ok: false, error: '采样率只能是 16000 或 24000' })
      }
      repo.setSetting('voice.tts_sample_rate', String(rate))
      changed.push('ttsSampleRate')
    }
    if (body.ttsSpeed !== undefined) {
      const speed = Number(body.ttsSpeed)
      if (!Number.isFinite(speed) || speed < -2 || speed > 2) {
        return reply.code(400).send({ ok: false, error: '语速需要在 -2 到 2 之间' })
      }
      repo.setSetting('voice.tts_speed', String(Math.round(speed * 10) / 10))
      changed.push('ttsSpeed')
    }
    if (body.ttsVolume !== undefined) {
      const volume = Number(body.ttsVolume)
      if (!Number.isFinite(volume) || volume < -10 || volume > 10) {
        return reply.code(400).send({ ok: false, error: '音量需要在 -10 到 10 之间' })
      }
      repo.setSetting('voice.tts_volume', String(Math.round(volume)))
      changed.push('ttsVolume')
    }
    if (body.ratePerMinute !== undefined) {
      const limit = Number(body.ratePerMinute)
      if (!Number.isFinite(limit) || limit < 1 || limit > 120) {
        return reply.code(400).send({ ok: false, error: '每分钟限流需要在 1–120 次之间' })
      }
      repo.setSetting('voice.rate_per_minute', String(Math.round(limit)))
      changed.push('ratePerMinute')
    }

    if (!changed.length) return reply.code(400).send({ ok: false, error: '没有要更新的配置' })
    // 审计只记字段名，不记密钥明文
    audit(request, 'update_voice_config', 'setting', 'voice', { changed })
    return { ok: true, config: voiceView(), changed }
  })
}
