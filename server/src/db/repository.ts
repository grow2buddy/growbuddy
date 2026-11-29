import { randomUUID } from 'node:crypto'
import type Database from 'better-sqlite3'
import type { DeviceRow, FamilyRow, UserRow } from './index.js'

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

  cleanup(now = Date.now()): void {
    this.db.prepare('DELETE FROM pairing_codes WHERE expires_at < ?').run(now)
  }
}
