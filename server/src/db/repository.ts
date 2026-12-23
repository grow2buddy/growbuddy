import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import type {
  AdminActionRow,
  AdminRow,
  DiagnosticLogRow,
  DeviceRow,
  FamilyRow,
  SpeechRecordingRow,
  UsageAggregateRow,
  UsageEventRow,
  UsageOutcome,
  UsageResource,
  UserRow,
  VoiceTurnRow
} from './index.js'

export interface FamilySummary {
  id: string
  name: string
  ownerEmail: string | null
  deviceCount: number
  primaryDesktopId: string | null
  createdAt: string
}

export interface FamilyDetail {
  family: FamilyRow
  owner: { id: string; email: string; created_at: string } | null
  devices: DeviceRow[]
  activePairingCodes: { code: string; deviceKind: string; expiresAt: number; attempts: number }[]
}

/** 设备搜索结果：带上家庭名与主电脑标记，页面可直接跳转家庭详情 */
export interface DeviceSearchRow extends DeviceRow {
  family_name: string | null
  owner_email: string | null
  primary_desktop_id: string | null
}

export interface FamilyUsage {
  lastSyncedAt: string | null
  activeDevices: number
  recordings: { count: number; bytes: number }
  voiceTurns: { count: number }
}

/** 审计流水：带上管理员邮箱，页面不必再查一次 admins 表 */
export interface AdminActionView extends AdminActionRow {
  admin_email: string | null
}

export interface AdminActionQuery {
  page: number
  pageSize: number
  action?: string
  admin?: string
  targetType?: string
  targetId?: string
  /** ISO 时间下界（含） */
  from?: string
  /** ISO 时间上界（含） */
  to?: string
}

export interface CreateFamilyInput {
  familyName: string
  email: string
  passwordHash: string
  passwordSalt: string
  deviceId: string
  deviceName: string
  tokenHash: string
}

export class Repository {
  constructor(private readonly db: Database.Database) {}

  private now(): string {
    return new Date().toISOString()
  }

  createFamilyWithUser(input: CreateFamilyInput): { family: FamilyRow; user: UserRow; device: DeviceRow } {
    const familyId = `fam_${randomUUID()}`
    const userId = `usr_${randomUUID()}`
    const now = this.now()
    const tx = this.db.transaction(() => {
      this.db
        .prepare('INSERT INTO families (id, name, created_at, primary_desktop_id) VALUES (?, ?, ?, ?)')
        .run(familyId, input.familyName, now, input.deviceId)
      this.db
        .prepare(
          'INSERT INTO users (id, family_id, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(userId, familyId, input.email, input.passwordHash, input.passwordSalt, now)
      this.db
        .prepare(
          'INSERT INTO devices (id, family_id, user_id, kind, name, token_hash, created_at, last_seen_at, revoked) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)'
        )
        .run(input.deviceId, familyId, userId, 'desktop', input.deviceName, input.tokenHash, now, now)
    })
    tx()
    return {
      family: this.getFamily(familyId)!,
      user: this.findUserByEmail(input.email)!,
      device: this.getDevice(input.deviceId)!
    }
  }

  findUserByEmail(email: string): UserRow | null {
    const row = this.db.prepare('SELECT * FROM users WHERE email = ?').get(email) as UserRow | undefined
    return row ?? null
  }

  getFamily(id: string): FamilyRow | null {
    const row = this.db.prepare('SELECT * FROM families WHERE id = ?').get(id) as FamilyRow | undefined
    return row ?? null
  }

  getUser(id: string): UserRow | null {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined
    return row ?? null
  }

  getDevice(id: string): DeviceRow | null {
    const row = this.db.prepare('SELECT * FROM devices WHERE id = ?').get(id) as DeviceRow | undefined
    return row ?? null
  }

  findDeviceByTokenHash(tokenHash: string): DeviceRow | null {
    const row = this.db
      .prepare('SELECT * FROM devices WHERE token_hash = ?')
      .get(tokenHash) as DeviceRow | undefined
    return row ?? null
  }

  listDevices(familyId: string): DeviceRow[] {
    return this.db
      .prepare('SELECT * FROM devices WHERE family_id = ? ORDER BY created_at ASC')
      .all(familyId) as DeviceRow[]
  }

  upsertDevice(input: {
    id: string
    familyId: string
    userId: string | null
    kind: 'desktop' | 'mobile'
    name: string
    tokenHash: string
  }): DeviceRow {
    const now = this.now()
    this.db
      .prepare(
        `INSERT INTO devices (id, family_id, user_id, kind, name, token_hash, created_at, last_seen_at, revoked)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           token_hash = excluded.token_hash,
           last_seen_at = excluded.last_seen_at,
           revoked = 0`
      )
      .run(input.id, input.familyId, input.userId, input.kind, input.name, input.tokenHash, now, now)
    return this.getDevice(input.id)!
  }

  setPrimaryDesktop(familyId: string, deviceId: string): void {
    this.db.prepare('UPDATE families SET primary_desktop_id = ? WHERE id = ?').run(deviceId, familyId)
  }

  /** 吊销主电脑后清掉主电脑标记，避免后台继续展示错误状态 */
  clearPrimaryDesktop(familyId: string, deviceId: string): void {
    this.db
      .prepare(
        'UPDATE families SET primary_desktop_id = NULL WHERE id = ? AND primary_desktop_id = ?'
      )
      .run(familyId, deviceId)
  }

  /** 后台编辑：家庭名称 */
  updateFamilyName(familyId: string, name: string): void {
    this.db.prepare('UPDATE families SET name = ? WHERE id = ?').run(name, familyId)
  }

  /** 后台编辑：家庭主账号邮箱（调用方需自行检查唯一性） */
  updateUserEmail(userId: string, email: string): void {
    this.db.prepare('UPDATE users SET email = ? WHERE id = ?').run(email, userId)
  }

  /** 后台编辑：设备显示名称 */
  updateDeviceName(deviceId: string, name: string): void {
    this.db.prepare('UPDATE devices SET name = ? WHERE id = ?').run(name, deviceId)
  }

  /** 记录客户端上报的版本 / 平台 / IP，值未变化时不写库 */
  updateDeviceInfo(
    deviceId: string,
    info: { appVersion?: string | null; platform?: string | null; ip?: string | null }
  ): void {
    const device = this.getDevice(deviceId)
    if (!device) return
    const appVersion = info.appVersion === undefined ? device.app_version : info.appVersion
    const platform = info.platform === undefined ? device.platform : info.platform
    const lastIp = info.ip === undefined ? device.last_ip : info.ip
    if (
      appVersion === device.app_version &&
      platform === device.platform &&
      lastIp === device.last_ip
    ) {
      return
    }
    this.db
      .prepare('UPDATE devices SET app_version = ?, platform = ?, last_ip = ? WHERE id = ?')
      .run(appVersion, platform, lastIp, deviceId)
  }

  revokeDevice(deviceId: string, familyId: string): void {
    this.db
      .prepare('UPDATE devices SET revoked = 1 WHERE id = ? AND family_id = ?')
      .run(deviceId, familyId)
  }

  touchDevice(deviceId: string, at = this.now()): void {
    this.db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(at, deviceId)
  }

  createPairingCode(input: {
    code: string
    familyId: string
    deviceKind: 'mobile'
    expiresAt: number
  }): void {
    this.db
      .prepare('DELETE FROM pairing_codes WHERE family_id = ? OR expires_at < ?')
      .run(input.familyId, Date.now())
    this.db
      .prepare(
        'INSERT INTO pairing_codes (code, family_id, device_kind, expires_at, used, attempts) VALUES (?, ?, ?, ?, 0, 0)'
      )
      .run(input.code, input.familyId, input.deviceKind, input.expiresAt)
  }

  findPairingCode(code: string): {
    code: string
    family_id: string
    device_kind: string
    expires_at: number
    used: number
    attempts: number
  } | null {
    const row = this.db
      .prepare('SELECT * FROM pairing_codes WHERE code = ?')
      .get(code) as
      | {
          code: string
          family_id: string
          device_kind: string
          expires_at: number
          used: number
          attempts: number
        }
      | undefined
    return row ?? null
  }

  consumePairingCode(code: string): boolean {
    const result = this.db
      .prepare(
        'UPDATE pairing_codes SET used = 1 WHERE code = ? AND used = 0 AND attempts < 5 AND expires_at > ?'
      )
      .run(code, Date.now())
    return result.changes > 0
  }

  incrementPairingAttempts(code: string): void {
    this.db.prepare('UPDATE pairing_codes SET attempts = attempts + 1 WHERE code = ?').run(code)
  }

  // ---- 管理员 ----

  findAdminByEmail(email: string): AdminRow | null {
    const row = this.db.prepare('SELECT * FROM admins WHERE email = ?').get(email) as AdminRow | undefined
    return row ?? null
  }

  getAdmin(id: string): AdminRow | null {
    const row = this.db.prepare('SELECT * FROM admins WHERE id = ?').get(id) as AdminRow | undefined
    return row ?? null
  }

  createAdmin(input: { email: string; passwordHash: string; passwordSalt: string }): AdminRow {
    const id = `adm_${randomUUID()}`
    const now = this.now()
    this.db
      .prepare(
        'INSERT INTO admins (id, email, password_hash, password_salt, disabled, created_at, last_login_at, token_version) VALUES (?, ?, ?, ?, 0, ?, NULL, 0)'
      )
      .run(id, input.email, input.passwordHash, input.passwordSalt, now)
    return this.getAdmin(id)!
  }

  touchAdminLogin(id: string, at = this.now()): void {
    this.db.prepare('UPDATE admins SET last_login_at = ? WHERE id = ?').run(at, id)
  }

  setAdminDisabled(id: string, disabled: boolean): void {
    this.db.prepare('UPDATE admins SET disabled = ? WHERE id = ?').run(disabled ? 1 : 0, id)
  }

  /** 登出：递增令牌版本，旧 JWT / 信任 Cookie 立即失效 */
  bumpAdminTokenVersion(id: string): void {
    this.db.prepare('UPDATE admins SET token_version = token_version + 1 WHERE id = ?').run(id)
  }

  /** 改密与递增令牌版本放在同一条语句里，避免中间状态 */
  updateAdminPassword(id: string, passwordHash: string, passwordSalt: string): void {
    this.db
      .prepare(
        'UPDATE admins SET password_hash = ?, password_salt = ?, token_version = token_version + 1 WHERE id = ?'
      )
      .run(passwordHash, passwordSalt, id)
  }

  // ---- 运行时配置 ----

  getSetting(key: string, fallback: string): string {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    return row ? row.value : fallback
  }

  /** 区分「没配过」与「配置为空」：注册开关 / 邀请码需要 settings 优先、环境变量兜底 */
  getSettingOrNull(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined
    return row ? row.value : null
  }

  setSetting(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, value, this.now())
  }

  // ---- 概览与家庭查询 ----

  countOverview(): { families: number; users: number; devices: number; activePairingCodes: number } {
    const scalar = (sql: string, ...params: unknown[]): number =>
      (this.db.prepare(sql).get(...params) as { n: number }).n
    return {
      families: scalar('SELECT COUNT(*) AS n FROM families'),
      users: scalar('SELECT COUNT(*) AS n FROM users'),
      devices: scalar('SELECT COUNT(*) AS n FROM devices WHERE revoked = 0'),
      activePairingCodes: scalar(
        'SELECT COUNT(*) AS n FROM pairing_codes WHERE used = 0 AND expires_at > ?',
        Date.now()
      )
    }
  }

  listFamilies(query: { page: number; pageSize: number; q: string }): { total: number; items: FamilySummary[] } {
    const page = Math.max(1, Math.floor(query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize) || 20))
    const like = `%${query.q.trim().toLowerCase()}%`
    const hasQuery = query.q.trim().length > 0

    const where = hasQuery
      ? `WHERE LOWER(f.name) LIKE LOWER(?)
         OR EXISTS (SELECT 1 FROM users u WHERE u.family_id = f.id AND LOWER(u.email) LIKE LOWER(?))`
      : ''
    const params = hasQuery ? [like, like] : []

    const total = (
      this.db.prepare(`SELECT COUNT(*) AS n FROM families f ${where}`).get(...params) as { n: number }
    ).n

    const rows = this.db
      .prepare(
        `SELECT f.id, f.name, f.created_at, f.primary_desktop_id,
                (SELECT u.email FROM users u WHERE u.family_id = f.id ORDER BY u.created_at ASC LIMIT 1) AS owner_email,
                (SELECT COUNT(*) FROM devices d WHERE d.family_id = f.id AND d.revoked = 0) AS device_count
         FROM families f ${where}
         ORDER BY f.created_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, (page - 1) * pageSize) as (FamilyRow & {
      owner_email: string | null
      device_count: number
    })[]

    return {
      total,
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        ownerEmail: row.owner_email,
        deviceCount: row.device_count,
        primaryDesktopId: row.primary_desktop_id,
        createdAt: row.created_at
      }))
    }
  }

  /**
   * 设备搜索：设备 ID / 名称 / 令牌前缀 / 来源 IP / 家庭 ID。
   * 关键词最长 64 字符，强制分页且每页不超过 50 条。
   */
  searchDevices(query: { page: number; pageSize: number; q: string }): {
    total: number
    items: DeviceSearchRow[]
  } {
    const page = Math.max(1, Math.floor(query.page) || 1)
    const pageSize = Math.min(50, Math.max(1, Math.floor(query.pageSize) || 20))
    const keyword = query.q.trim().slice(0, 64)
    const escaped = keyword.replace(/[\\%_]/g, '\\$&')
    const like = `%${escaped}%`
    const prefix = `${escaped}%`
    const hasQuery = keyword.length > 0

    const where = hasQuery
      ? `WHERE d.id LIKE ? ESCAPE '\\'
           OR LOWER(d.name) LIKE LOWER(?) ESCAPE '\\'
           OR d.token_hash LIKE ? ESCAPE '\\'
           OR COALESCE(d.last_ip, '') LIKE ? ESCAPE '\\'
           OR d.family_id LIKE ? ESCAPE '\\'`
      : ''
    const params = hasQuery ? [like, like, prefix, like, like] : []

    const total = (
      this.db.prepare(`SELECT COUNT(*) AS n FROM devices d ${where}`).get(...params) as { n: number }
    ).n

    const items = this.db
      .prepare(
        `SELECT d.*, f.name AS family_name, f.primary_desktop_id AS primary_desktop_id,
                (SELECT u.email FROM users u WHERE u.family_id = d.family_id ORDER BY u.created_at ASC LIMIT 1) AS owner_email
         FROM devices d LEFT JOIN families f ON f.id = d.family_id
         ${where}
         ORDER BY d.created_at DESC, d.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, (page - 1) * pageSize) as DeviceSearchRow[]

    return { total, items }
  }

  /** 家庭用量只给计数：最近同步、活跃设备、录音条数 / 字节、小芽对话轮数 */
  getFamilyUsage(familyId: string): FamilyUsage {
    const last = this.db
      .prepare('SELECT MAX(last_seen_at) AS at FROM devices WHERE family_id = ?')
      .get(familyId) as { at: string | null }
    const activeDevices = (
      this.db
        .prepare('SELECT COUNT(*) AS n FROM devices WHERE family_id = ? AND revoked = 0')
        .get(familyId) as { n: number }
    ).n
    const recordings = this.db
      .prepare(
        'SELECT COUNT(*) AS count, COALESCE(SUM(size), 0) AS bytes FROM speech_recordings WHERE family_id = ?'
      )
      .get(familyId) as { count: number; bytes: number }
    const voiceTurns = (
      this.db.prepare('SELECT COUNT(*) AS n FROM voice_turns WHERE family_id = ?').get(familyId) as {
        n: number
      }
    ).n
    return {
      lastSyncedAt: last.at ?? null,
      activeDevices,
      recordings: { count: Number(recordings.count), bytes: Number(recordings.bytes) },
      voiceTurns: { count: Number(voiceTurns) }
    }
  }

  getFamilyDetail(familyId: string): FamilyDetail | null {
    const family = this.getFamily(familyId)
    if (!family) return null
    const owner = this.db
      .prepare('SELECT id, email, created_at FROM users WHERE family_id = ? ORDER BY created_at ASC LIMIT 1')
      .get(familyId) as { id: string; email: string; created_at: string } | undefined
    const devices = this.listDevices(familyId)
    const codes = this.db
      .prepare(
        'SELECT code, device_kind, expires_at, attempts FROM pairing_codes WHERE family_id = ? AND used = 0 AND expires_at > ? ORDER BY expires_at ASC'
      )
      .all(familyId, Date.now()) as { code: string; device_kind: string; expires_at: number; attempts: number }[]
    return {
      family,
      owner: owner ?? null,
      devices,
      activePairingCodes: codes.map((code) => ({
        code: code.code,
        deviceKind: code.device_kind,
        expiresAt: code.expires_at,
        attempts: code.attempts
      }))
    }
  }

  // ---- 审计 ----

  recordAdminAction(input: {
    adminId: string
    action: string
    targetType: string
    targetId?: string | null
    detail?: unknown
    ip?: string | null
  }): void {
    this.db
      .prepare(
        'INSERT INTO admin_actions (id, admin_id, action, target_type, target_id, detail, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        `act_${randomUUID()}`,
        input.adminId,
        input.action,
        input.targetType,
        input.targetId ?? null,
        input.detail ? JSON.stringify(input.detail) : null,
        input.ip ?? null,
        this.now()
      )
  }

  listAdminActions(query: AdminActionQuery): {
    total: number
    items: AdminActionView[]
  } {
    const page = Math.max(1, Math.floor(query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize) || 20))
    const where: string[] = []
    const params: unknown[] = []

    if (query.action) {
      where.push('a.action = ?')
      params.push(query.action)
    }
    if (query.admin) {
      where.push("(a.admin_id = ? OR LOWER(COALESCE(ad.email, '')) LIKE LOWER(?))")
      params.push(query.admin, `%${query.admin}%`)
    }
    if (query.targetType) {
      where.push('a.target_type = ?')
      params.push(query.targetType)
    }
    if (query.targetId) {
      where.push('a.target_id = ?')
      params.push(query.targetId)
    }
    if (query.from) {
      where.push('a.created_at >= ?')
      params.push(query.from)
    }
    if (query.to) {
      where.push('a.created_at <= ?')
      params.push(query.to)
    }

    const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const total = (
      this.db
        .prepare(
          `SELECT COUNT(*) AS n FROM admin_actions a LEFT JOIN admins ad ON ad.id = a.admin_id ${clause}`
        )
        .get(...params) as { n: number }
    ).n
    const items = this.db
      .prepare(
        `SELECT a.*, ad.email AS admin_email
         FROM admin_actions a LEFT JOIN admins ad ON ad.id = a.admin_id
         ${clause}
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, (page - 1) * pageSize) as AdminActionView[]
    return { total, items }
  }

  /** 审计页的「动作」筛选项，避免前端硬编码一份和代码不同步的列表 */
  listAdminActionNames(): string[] {
    const rows = this.db
      .prepare('SELECT DISTINCT action FROM admin_actions ORDER BY action ASC')
      .all() as { action: string }[]
    return rows.map((row) => row.action)
  }

  cleanup(now = Date.now()): void {
    this.db.prepare('DELETE FROM pairing_codes WHERE expires_at < ?').run(now)
  }

  // ---- 云资源用量（v1.21）----

  /**
   * 写一条调用记录，并在同一条事务里累加到按天聚合表。
   * 只记计数、结果与错误码；音频、文本、提示词、令牌一律不进库。
   */
  addUsageEvent(input: {
    id: string
    resource: UsageResource
    familyId: string
    deviceId?: string | null
    outcome: UsageOutcome
    calls: number
    seconds?: number
    characters?: number
    cacheHit?: boolean
    durationMissing?: boolean
    errorCode?: string | null
    at?: string
  }): UsageEventRow {
    const createdAt = input.at ?? this.now()
    const day = createdAt.slice(0, 10)
    const calls = Math.max(0, Math.floor(input.calls))
    const seconds = Math.max(0, Math.floor(input.seconds ?? 0))
    const characters = Math.max(0, Math.floor(input.characters ?? 0))
    const cacheHit = input.cacheHit ? 1 : 0
    const durationMissing = input.durationMissing ? 1 : 0

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO usage_events
             (id, day, resource, family_id, device_id, outcome, calls, seconds, characters, cache_hit, duration_missing, error_code, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.id,
          day,
          input.resource,
          input.familyId,
          input.deviceId ?? null,
          input.outcome,
          calls,
          seconds,
          characters,
          cacheHit,
          durationMissing,
          input.errorCode ?? null,
          createdAt
        )
      this.db
        .prepare(
          `INSERT INTO usage_daily
             (day, resource, family_id, outcome, event_count, calls, seconds, characters, cache_hits, duration_missing)
           VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
           ON CONFLICT(day, resource, family_id, outcome) DO UPDATE SET
             event_count = event_count + 1,
             calls = calls + excluded.calls,
             seconds = seconds + excluded.seconds,
             characters = characters + excluded.characters,
             cache_hits = cache_hits + excluded.cache_hits,
             duration_missing = duration_missing + excluded.duration_missing`
        )
        .run(
          day,
          input.resource,
          input.familyId,
          input.outcome,
          calls,
          seconds,
          characters,
          cacheHit,
          durationMissing
        )
    })
    tx()

    return {
      id: input.id,
      day,
      resource: input.resource,
      family_id: input.familyId,
      device_id: input.deviceId ?? null,
      outcome: input.outcome,
      calls,
      seconds,
      characters,
      cache_hit: cacheHit,
      duration_missing: durationMissing,
      error_code: input.errorCode ?? null,
      created_at: createdAt
    }
  }

  /** 后台云资源页 / CSV：按资源、家庭、结果聚合，日期为 YYYY-MM-DD（含端点） */
  aggregateUsage(query: {
    from: string
    to: string
    resource?: UsageResource
    familyId?: string
  }): UsageAggregateRow[] {
    const where = ['d.day >= ?', 'd.day <= ?']
    const params: unknown[] = [query.from, query.to]
    if (query.resource) {
      where.push('d.resource = ?')
      params.push(query.resource)
    }
    if (query.familyId) {
      where.push('d.family_id = ?')
      params.push(query.familyId)
    }
    return this.db
      .prepare(
        `SELECT d.resource AS resource,
                d.family_id AS family_id,
                f.name AS family_name,
                d.outcome AS outcome,
                SUM(d.event_count) AS event_count,
                SUM(d.calls) AS calls,
                SUM(d.seconds) AS seconds,
                SUM(d.characters) AS characters,
                SUM(d.cache_hits) AS cache_hits,
                SUM(d.duration_missing) AS duration_missing
         FROM usage_daily d
         LEFT JOIN families f ON f.id = d.family_id
         WHERE ${where.join(' AND ')}
         GROUP BY d.resource, d.family_id, d.outcome, f.name
         ORDER BY d.resource ASC, calls DESC, d.family_id ASC`
      )
      .all(...params) as UsageAggregateRow[]
  }

  /** 云资源筛选用的家庭引用：只取 id / name，不返回主账号信息 */
  listFamilyRefs(): { id: string; name: string }[] {
    return this.db
      .prepare('SELECT id, name FROM families ORDER BY created_at DESC')
      .all() as { id: string; name: string }[]
  }

  /** 原始事件与按天聚合都按 180 天裁剪，口径一致 */
  cleanupUsageEvents(olderThanDays = 180): void {
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10)
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM usage_events WHERE day < ?').run(cutoff)
      this.db.prepare('DELETE FROM usage_daily WHERE day < ?').run(cutoff)
    })
    tx()
  }

  // ---- 诊断日志 ----

  addDiagnosticLog(input: {
    familyId: string
    deviceId?: string | null
    deviceName?: string | null
    appVersion?: string | null
    platform?: string | null
    level: 'info' | 'warn' | 'error'
    topic?: string | null
    message: string
    extra?: string | null
  }): void {
    this.db
      .prepare(
        `INSERT INTO diagnostic_logs
           (id, family_id, device_id, device_name, app_version, platform, level, topic, message, extra, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        `diag_${randomUUID()}`,
        input.familyId,
        input.deviceId ?? null,
        input.deviceName ?? null,
        input.appVersion ?? null,
        input.platform ?? null,
        input.level,
        input.topic ?? null,
        input.message,
        input.extra ?? null,
        this.now()
      )
  }

  listDiagnosticLogs(query: {
    familyId?: string
    level?: string
    topic?: string
    deviceId?: string
    q?: string
    page: number
    pageSize: number
  }): { total: number; items: DiagnosticLogRow[] } {
    const page = Math.max(1, Math.floor(query.page) || 1)
    const pageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize) || 20))
    const where: string[] = []
    const params: unknown[] = []
    if (query.familyId) {
      where.push('l.family_id = ?')
      params.push(query.familyId)
    }
    if (query.level) {
      where.push('l.level = ?')
      params.push(query.level)
    }
    if (query.topic) {
      where.push('l.topic = ?')
      params.push(query.topic)
    }
    if (query.deviceId) {
      where.push('l.device_id = ?')
      params.push(query.deviceId)
    }
    const keyword = (query.q ?? '').trim().slice(0, 60)
    if (keyword) {
      const escaped = keyword.replace(/[\\%_]/g, '\\$&')
      const like = `%${escaped}%`
      where.push(
        `(LOWER(l.message) LIKE LOWER(?) ESCAPE '\\'
          OR LOWER(COALESCE(l.device_name, '')) LIKE LOWER(?) ESCAPE '\\'
          OR LOWER(COALESCE(l.topic, '')) LIKE LOWER(?) ESCAPE '\\')`
      )
      params.push(like, like, like)
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : ''
    const total = (
      this.db
        .prepare(`SELECT COUNT(*) AS n FROM diagnostic_logs l ${clause}`)
        .get(...params) as { n: number }
    ).n
    const items = this.db
      .prepare(
        `SELECT l.*, f.name AS family_name
         FROM diagnostic_logs l LEFT JOIN families f ON f.id = l.family_id
         ${clause}
         ORDER BY l.created_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, (page - 1) * pageSize) as DiagnosticLogRow[]
    return { total, items }
  }

  /** 清理超过保留期的诊断日志，避免表无限增长 */
  cleanupDiagnosticLogs(olderThanDays = 14): void {
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000).toISOString()
    this.db.prepare('DELETE FROM diagnostic_logs WHERE created_at < ?').run(cutoff)
  }

  // ---- 背诵录音存档 ----

  addSpeechRecording(input: {
    id: string
    familyId: string
    deviceId: string
    deviceName?: string | null
    refText: string
    title?: string | null
    poemId?: string | null
    childId?: string | null
    childName?: string | null
    score?: number | null
    pass?: boolean
    passScore?: number | null
    durationMs?: number | null
    size: number
  }): SpeechRecordingRow {
    this.db
      .prepare(
        `INSERT INTO speech_recordings
           (id, family_id, device_id, device_name, ref_text, title, poem_id, child_id, child_name, score, pass, pass_score, duration_ms, size, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.id,
        input.familyId,
        input.deviceId,
        input.deviceName ?? null,
        input.refText,
        input.title ?? null,
        input.poemId ?? null,
        input.childId ?? null,
        input.childName ?? null,
        input.score ?? null,
        input.pass ? 1 : 0,
        input.passScore ?? null,
        input.durationMs ?? null,
        input.size,
        this.now()
      )
    return this.getSpeechRecording(input.familyId, input.id) as SpeechRecordingRow
  }

  getSpeechRecording(familyId: string, id: string): SpeechRecordingRow | null {
    const row = this.db
      .prepare('SELECT * FROM speech_recordings WHERE family_id = ? AND id = ?')
      .get(familyId, id) as SpeechRecordingRow | undefined
    return row ?? null
  }

  listSpeechRecordings(
    familyId: string,
    query: { limit?: number; deviceId?: string; poemId?: string; childId?: string } = {}
  ): SpeechRecordingRow[] {
    const limit = Math.min(200, Math.max(1, Math.floor(query.limit ?? 30)))
    const where = ['family_id = ?']
    const params: unknown[] = [familyId]
    if (query.deviceId) {
      where.push('device_id = ?')
      params.push(query.deviceId)
    }
    if (query.poemId) {
      where.push('poem_id = ?')
      params.push(query.poemId)
    }
    if (query.childId) {
      // 只出这个孩子的：以前没标孩子的老录音不认领，也不冒充成别人的
      where.push('child_id = ?')
      params.push(query.childId)
    }
    return this.db
      .prepare(
        `SELECT * FROM speech_recordings WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ?`
      )
      .all(...params, limit) as SpeechRecordingRow[]
  }

  deleteSpeechRecording(familyId: string, id: string): boolean {
    const info = this.db
      .prepare('DELETE FROM speech_recordings WHERE family_id = ? AND id = ?')
      .run(familyId, id)
    return info.changes > 0
  }

  /** 超出保留条数的老录音：先返回要删的编号，文件删完再删库 */
  speechRecordingsBeyond(familyId: string, keep = 200): string[] {
    const rows = this.db
      .prepare(
        `SELECT id FROM speech_recordings WHERE family_id = ? ORDER BY created_at DESC LIMIT -1 OFFSET ?`
      )
      .all(familyId, Math.max(0, keep)) as { id: string }[]
    return rows.map((row) => row.id)
  }

  /** 家庭里的录音占了多少字节 */
  speechRecordingBytes(familyId: string): number {
    const row = this.db
      .prepare('SELECT COALESCE(SUM(size), 0) AS n FROM speech_recordings WHERE family_id = ?')
      .get(familyId) as { n: number }
    return Number(row?.n ?? 0)
  }

  // ---- 小芽对话记录（M4）----

  addVoiceTurn(input: {
    id: string
    familyId: string
    deviceId: string
    childId?: string | null
    childName?: string | null
    transcript: string
    reply: string
    emotion?: string | null
    latencyMs?: number | null
    audioMs?: number | null
  }): VoiceTurnRow {
    this.db
      .prepare(
        `INSERT INTO voice_turns
           (id, family_id, device_id, child_id, child_name, transcript, reply, emotion, latency_ms, audio_ms, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.id,
        input.familyId,
        input.deviceId,
        input.childId ?? null,
        input.childName ?? null,
        input.transcript,
        input.reply,
        input.emotion ?? null,
        input.latencyMs ?? null,
        input.audioMs ?? null,
        this.now()
      )
    return this.db
      .prepare('SELECT * FROM voice_turns WHERE id = ?')
      .get(input.id) as VoiceTurnRow
  }

  listVoiceTurns(
    familyId: string,
    query: { limit?: number; deviceId?: string } = {}
  ): VoiceTurnRow[] {
    const limit = Math.min(200, Math.max(1, Math.floor(query.limit ?? 30)))
    const where = ['family_id = ?']
    const params: unknown[] = [familyId]
    if (query.deviceId) {
      where.push('device_id = ?')
      params.push(query.deviceId)
    }
    return this.db
      .prepare(`SELECT * FROM voice_turns WHERE ${where.join(' AND ')} ORDER BY created_at DESC LIMIT ?`)
      .all(...params, limit) as VoiceTurnRow[]
  }

  /** 家长清空：只删本家庭的 */
  clearVoiceTurns(familyId: string): number {
    const info = this.db.prepare('DELETE FROM voice_turns WHERE family_id = ?').run(familyId)
    return info.changes
  }

  /** 每个家庭留最近的 keep 条，别让对话记录把库撑大 */
  pruneVoiceTurns(familyId: string, keep = 2000): void {
    this.db
      .prepare(
        `DELETE FROM voice_turns WHERE family_id = ? AND id NOT IN (
           SELECT id FROM voice_turns WHERE family_id = ? ORDER BY created_at DESC LIMIT ?
         )`
      )
      .run(familyId, familyId, Math.max(0, keep))
  }
}

