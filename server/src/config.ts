import { resolve } from 'node:path'

export interface ServerConfig {
  port: number
  host: string
  dataDir: string
  dbPath: string
  sessionSecret: string
  allowRegistration: boolean
  registrationInviteCode: string
  allowedOrigins: string[]
  adminUiDir: string
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback
  return /^(1|true|yes|on)$/i.test(value)
}

export function loadConfig(): ServerConfig {
  const dataDir = resolve(process.env.DATA_DIR || './data')
  const secret = process.env.SESSION_SECRET || ''
  if (!secret || secret.length < 16) {
    throw new Error('SESSION_SECRET 必须设置，且至少 16 个字符')
  }
  return {
    port: Number(process.env.PORT) || 8787,
    host: process.env.HOST || '0.0.0.0',
    dataDir,
    dbPath: resolve(dataDir, 'growup-accounts.db'),
    sessionSecret: secret,
    allowRegistration: parseBoolean(process.env.ALLOW_REGISTRATION, false),
    registrationInviteCode: process.env.REGISTRATION_INVITE_CODE || '',
    allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    adminUiDir: resolve(process.env.ADMIN_UI_DIR || process.cwd(), 'admin-ui')
  }
}
