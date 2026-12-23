import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'

export interface DeviceRow {
  id: string
  family_id: string
  user_id: string | null
  kind: 'desktop' | 'mobile'
  name: string
  token_hash: string
  created_at: string
  last_seen_at: string | null
  revoked: number
  /** 客户端上报的版本号（桌面端 / 手机端），老库为 NULL */
  app_version: string | null
  /** 客户端平台标识：windows / macos / android / ios / web */
  platform: string | null
  /** 最近一次请求或连接来源 IP */
  last_ip: string | null
}

export interface UserRow {
  id: string
  family_id: string
  email: string
  password_hash: string
  password_salt: string
  created_at: string
}

export interface FamilyRow {
  id: string
  name: string
  created_at: string
  primary_desktop_id: string | null
}

export interface SpeechRecordingRow {
  id: string
  family_id: string
  device_id: string
  device_name: string | null
  ref_text: string
  title: string | null
  poem_id: string | null
  /** 谁背的：手机端切孩子后，家长回听要按孩子分开 */
  child_id: string | null
  child_name: string | null
  score: number | null
  pass: number
  pass_score: number | null
  duration_ms: number | null
  size: number
  created_at: string
}

/** 小芽对话记录（M4）：孩子说了什么、小芽回了什么，家长端可见 */
export interface VoiceTurnRow {
  id: string
  family_id: string
  device_id: string
  child_id: string | null
  child_name: string | null
  transcript: string
  reply: string
  emotion: string | null
  /** 从收到音频到 TTS 发完的总耗时 */
  latency_ms: number | null
  /** 这一轮播报的音频时长 */
  audio_ms: number | null
  created_at: string
}

export interface AdminRow {
  id: string
  email: string
  password_hash: string
  password_salt: string
  disabled: number
  created_at: string
  last_login_at: string | null
  /** 令牌版本：登出 / 改密时递增，旧 JWT 立即失效 */
  token_version: number
}

export interface AdminActionRow {
  id: string
  admin_id: string
  action: string
  target_type: string
  target_id: string | null
  detail: string | null
  ip: string | null
  created_at: string
}

/** 云资源用量：四个上游入口（SOE 评测 / 一句话 ASR / 流式 ASR / TTS） */
export type UsageResource = 'soe' | 'asr' | 'asr_stream' | 'tts'
/** 一次调用的结果分类；参数校验失败不入库 */
export type UsageOutcome = 'success' | 'failure' | 'timeout' | 'rate_limited' | 'not_configured'

/** 原始调用记录：只存计数与错误码，不存音频、文本、提示词或令牌 */
export interface UsageEventRow {
  id: string
  day: string
  resource: UsageResource
  family_id: string
  device_id: string | null
  outcome: UsageOutcome
  /** 实际发出的上游请求数：校验失败 / 限流 / 未配置为 0 */
  calls: number
  /** 一句话 ASR 的音频秒数；其他资源为 0 */
  seconds: number
  /** TTS 实际发到上游的字符数；其他资源为 0 */
  characters: number
  /** TTS 缓存命中单独计数，不计费 */
  cache_hit: number
  /** 一句话 ASR 拿不到音频时长：seconds 记 0，这里置 1 并累加次数 */
  duration_missing: number
  error_code: string | null
  created_at: string
}

/** 按天 / 资源 / 家庭 / 结果聚合的用量表，后台查询只读这张表 */
export interface UsageDailyRow {
  day: string
  resource: UsageResource
  family_id: string
  outcome: UsageOutcome
  event_count: number
  calls: number
  seconds: number
  characters: number
  cache_hits: number
  duration_missing: number
}

/** 聚合查询行：联表带出家庭名，页面只展示家庭名 */
export interface UsageAggregateRow {
  resource: UsageResource
  family_id: string
  family_name: string | null
  outcome: UsageOutcome
  event_count: number
  calls: number
  seconds: number
  characters: number
  cache_hits: number
  duration_missing: number
}

export interface DiagnosticLogRow {
  id: string
  family_id: string
  device_id: string | null
  device_name: string | null
  app_version: string | null
  platform: string | null
  level: string
  topic: string | null
  message: string
  extra: string | null
  created_at: string
  /** 后台列表联表带出，便于按家庭名核对 */
  family_name?: string | null
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  primary_desktop_id TEXT
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  user_id TEXT,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  last_seen_at TEXT,
  revoked INTEGER NOT NULL DEFAULT 0,
  app_version TEXT,
  platform TEXT,
  last_ip TEXT
);
CREATE TABLE IF NOT EXISTS pairing_codes (
  code TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  device_kind TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_devices_token ON devices(token_hash);
CREATE INDEX IF NOT EXISTS idx_devices_family ON devices(family_id);
CREATE INDEX IF NOT EXISTS idx_pairing_family ON pairing_codes(family_id);
CREATE TABLE IF NOT EXISTS admins (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  disabled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_login_at TEXT,
  token_version INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS admin_actions (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  detail TEXT,
  ip TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_actions_time ON admin_actions(created_at);
CREATE INDEX IF NOT EXISTS idx_admin_actions_admin_time ON admin_actions(admin_id, created_at);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS diagnostic_logs (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  device_id TEXT,
  device_name TEXT,
  app_version TEXT,
  platform TEXT,
  level TEXT NOT NULL,
  topic TEXT,
  message TEXT NOT NULL,
  extra TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_diag_family ON diagnostic_logs(family_id, created_at);
CREATE TABLE IF NOT EXISTS speech_recordings (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  device_name TEXT,
  ref_text TEXT NOT NULL,
  title TEXT,
  poem_id TEXT,
  child_id TEXT,
  child_name TEXT,
  score REAL,
  pass INTEGER NOT NULL DEFAULT 0,
  pass_score REAL,
  duration_ms INTEGER,
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rec_family ON speech_recordings(family_id, created_at);
CREATE INDEX IF NOT EXISTS idx_rec_device ON speech_recordings(device_id, created_at);
CREATE TABLE IF NOT EXISTS voice_turns (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL,
  device_id TEXT NOT NULL,
  child_id TEXT,
  child_name TEXT,
  transcript TEXT NOT NULL,
  reply TEXT NOT NULL,
  emotion TEXT,
  latency_ms INTEGER,
  audio_ms INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_turn_family ON voice_turns(family_id, created_at);
CREATE INDEX IF NOT EXISTS idx_turn_device ON voice_turns(device_id, created_at);
-- v1.20 管理后台阶段二：家庭 / 设备搜索与诊断过滤
CREATE INDEX IF NOT EXISTS idx_families_created ON families(created_at);
CREATE INDEX IF NOT EXISTS idx_users_family ON users(family_id, created_at);
CREATE INDEX IF NOT EXISTS idx_devices_created ON devices(created_at);
CREATE INDEX IF NOT EXISTS idx_diag_level_time ON diagnostic_logs(level, created_at);
CREATE INDEX IF NOT EXISTS idx_diag_device_time ON diagnostic_logs(device_id, created_at);
-- v1.21 云资源用量：原始记录 + 按天聚合；老库启动时自动建表
CREATE TABLE IF NOT EXISTS usage_events (
  id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  resource TEXT NOT NULL,
  family_id TEXT NOT NULL,
  device_id TEXT,
  outcome TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  seconds INTEGER NOT NULL DEFAULT 0,
  characters INTEGER NOT NULL DEFAULT 0,
  cache_hit INTEGER NOT NULL DEFAULT 0,
  duration_missing INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_usage_events_day ON usage_events(day);
CREATE INDEX IF NOT EXISTS idx_usage_events_family_day ON usage_events(family_id, day);
CREATE INDEX IF NOT EXISTS idx_usage_events_resource_day ON usage_events(resource, day);
CREATE TABLE IF NOT EXISTS usage_daily (
  day TEXT NOT NULL,
  resource TEXT NOT NULL,
  family_id TEXT NOT NULL,
  outcome TEXT NOT NULL,
  event_count INTEGER NOT NULL DEFAULT 0,
  calls INTEGER NOT NULL DEFAULT 0,
  seconds INTEGER NOT NULL DEFAULT 0,
  characters INTEGER NOT NULL DEFAULT 0,
  cache_hits INTEGER NOT NULL DEFAULT 0,
  duration_missing INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, resource, family_id, outcome)
);
CREATE INDEX IF NOT EXISTS idx_usage_daily_family_day ON usage_daily(family_id, day);
CREATE INDEX IF NOT EXISTS idx_usage_daily_resource_day ON usage_daily(resource, day);
`

/** 老库补列：CREATE TABLE IF NOT EXISTS 不会给已存在的表加字段，这里按 PRAGMA 幂等补齐 */
function ensureColumns(
  db: Database.Database,
  table: string,
  columns: Record<string, string>
): void {
  const existing = new Set(
    (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((row) => row.name)
  )
  for (const [name, type] of Object.entries(columns)) {
    if (existing.has(name)) continue
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`)
  }
}

export function openDatabase(path: string): Database.Database {
  mkdirSync(dirname(path), { recursive: true })
  const db = new Database(path)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.exec(SCHEMA)
  ensureColumns(db, 'devices', {
    app_version: 'TEXT',
    platform: 'TEXT',
    last_ip: 'TEXT'
  })
  // 老库里的录音没有孩子维度，补列后老记录保持 NULL（家长端显示成「家人」）
  ensureColumns(db, 'speech_recordings', {
    child_id: 'TEXT',
    child_name: 'TEXT',
    pass_score: 'REAL'
  })
  // v1.20：管理员令牌版本，老库补列后默认 0，旧令牌继续有效直到首次登出 / 改密
  ensureColumns(db, 'admins', {
    token_version: 'INTEGER NOT NULL DEFAULT 0'
  })
  // v1.21：用量按 calls / seconds / characters 分列；早期试用库只有 quantity，这里幂等补列
  ensureColumns(db, 'usage_events', {
    seconds: 'INTEGER NOT NULL DEFAULT 0',
    characters: 'INTEGER NOT NULL DEFAULT 0',
    duration_missing: 'INTEGER NOT NULL DEFAULT 0'
  })
  ensureColumns(db, 'usage_daily', {
    seconds: 'INTEGER NOT NULL DEFAULT 0',
    characters: 'INTEGER NOT NULL DEFAULT 0',
    duration_missing: 'INTEGER NOT NULL DEFAULT 0'
  })
  db.exec('CREATE INDEX IF NOT EXISTS idx_rec_child ON speech_recordings(child_id, created_at)')
  db.exec(
    'CREATE INDEX IF NOT EXISTS idx_admin_actions_admin_time ON admin_actions(admin_id, created_at)'
  )
  // last_ip 是老库补列后才有的，索引必须放在 ALTER TABLE 之后
  db.exec('CREATE INDEX IF NOT EXISTS idx_devices_last_ip ON devices(last_ip)')
  return db
}
