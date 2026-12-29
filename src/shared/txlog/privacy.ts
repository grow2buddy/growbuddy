/**
 * 事务日志隐私白名单。
 *
 * 明文：业务 ID、数值/布尔/枚举/日期/金额/计数/状态，以及白名单名称字段；
 * 备注类自由文本只对钱包账目（ledger.note）放行；其余自由文本不记录。
 * 永不落明文：音频、识别/合成文本、录音与图片路径、令牌/密码/密钥、手机号/邮箱。
 *
 * 本模块是纯函数，主进程与测试共用；所有值在写入前都要过 sanitizeRecord。
 */

/** 名称类字段白名单：按集合名列出，允许中文明文 */
const NAME_FIELDS: Record<string, string[]> = {
  children: ['name'],
  activities: ['name', 'category'],
  goals: ['name', 'category', 'unit'],
  rewards: ['name', 'category'],
  rules: ['name'],
  habitRules: ['title'],
  growthMetrics: ['label', 'unit'],
  redemptions: ['reward'],
  ledgerAllowances: ['period'],
  wallets: ['name', 'emoji', 'color'],
  transfers: ['status', 'by']
}

/** 备注类字段：钱包账目与转账备注放行（仅本地；导出需家长 PIN） */
const NOTE_FIELDS: Record<string, string[]> = {
  ledger: ['note'],
  transfers: ['note']
}

const SENSITIVE_FIELD =
  /(^|_)(token|password|passwd|secret|key|apikey|api_key|authorization|cookie|signature|credential|pin|pincode|phone|mobile|email|mail|avatar|audio|wav|mp3|m4a|voice|voiceprint|transcript|asr|tts|text|path|file|filepath|image|images|photo|thumb|thumbnail|dataurl|url)$/i

/** 形如 UUID、ISO 日期、枚举、数字字符串的安全标量；中文/空白等自由文本不在此列 */
const SAFE_SCALAR = /^[A-Za-z0-9_\-:.+/]{0,80}$/

const REDACTED = '[redacted]'

export function isSensitiveField(key: string): boolean {
  const normalized = key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()
  if (SENSITIVE_FIELD.test(normalized)) return true
  return normalized === 'pin' || normalized.endsWith('_pin')
}

function isNameField(entity: string, key: string): boolean {
  if (key === 'name') return true
  return (NAME_FIELDS[entity] ?? []).includes(key)
}

function isNoteField(entity: string, key: string): boolean {
  return (NOTE_FIELDS[entity] ?? []).includes(key)
}

/** 标量是否允许明文：数字/布尔天然允许，字符串要求安全形态 */
function safeScalar(value: unknown): boolean {
  if (value === null) return true
  if (typeof value === 'number' || typeof value === 'boolean') return true
  if (typeof value !== 'string') return false
  if (!value) return true
  return SAFE_SCALAR.test(value)
}

export interface SanitizeResult {
  value: unknown
  /** 该字段是否被允许写入日志 */
  included: boolean
  /** 该字段是否属于永久敏感字段（只留字段名与 [redacted]） */
  redacted: boolean
}

function sanitizeValue(entity: string, key: string, value: unknown): SanitizeResult {
  if (isSensitiveField(key)) {
    return { value: REDACTED, included: true, redacted: true }
  }
  if (value === null || value === undefined) {
    return { value: null, included: true, redacted: false }
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return { value, included: true, redacted: false }
  }
  if (typeof value === 'string') {
    if (isNameField(entity, key) || isNoteField(entity, key)) {
      return { value, included: true, redacted: false }
    }
    if (safeScalar(value)) return { value, included: true, redacted: false }
    // 自由文本：不记录内容，也不进入 changed
    return { value: null, included: false, redacted: false }
  }
  if (Array.isArray(value)) {
    const items: unknown[] = []
    let included = false
    for (const item of value) {
      if (typeof item === 'string' && !safeScalar(item) && !isNameField(entity, key)) {
        continue
      }
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const nested = sanitizeRecord(entity, item as Record<string, unknown>)
        if (Object.keys(nested).length > 0) {
          items.push(nested)
          included = true
        }
        continue
      }
      const one = sanitizeValue(entity, key, item)
      if (one.included) {
        items.push(one.value)
        included = true
      }
    }
    return { value: included ? items : null, included, redacted: false }
  }
  if (typeof value === 'object') {
    const nested = sanitizeRecord(entity, value as Record<string, unknown>)
    return { value: nested, included: Object.keys(nested).length > 0, redacted: false }
  }
  return { value: null, included: false, redacted: false }
}

/** 按白名单裁剪一条实体记录；不会返回任何自由文本原文 */
export function sanitizeRecord(
  entity: string,
  record: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!record || typeof record !== 'object') return {}
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(record).sort()) {
    const result = sanitizeValue(entity, key, record[key])
    if (result.included) out[key] = result.value
  }
  return out
}

/** 顶层字段变更列表；敏感字段写成 field:[redacted]，自由文本直接不出现 */
export function changedFields(
  entity: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>
): string[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])
  const out: string[] = []
  for (const key of [...keys].sort()) {
    const left = canonicalValue(before?.[key])
    const right = canonicalValue(after?.[key])
    if (left === right) continue
    const result = sanitizeValue(entity, key, after?.[key] ?? before?.[key])
    if (result.redacted) out.push(`${key}:${REDACTED}`)
    else if (result.included) out.push(key)
  }
  return out
}

/** 字段值归一化比较：空字段（键不存在）与显式 null 视为同一个值，不算变更 */
function canonicalValue(value: unknown): string {
  if (value === undefined || value === null) return 'null'
  try {
    return JSON.stringify(sortDeep(value))
  } catch {
    return String(value)
  }
}

function sortDeep(value: unknown): unknown {
  if (value === undefined) return null
  if (Array.isArray(value)) return value.map((item) => sortDeep(item))
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(record).sort()) out[key] = sortDeep(record[key])
    return out
  }
  return value
}

/** 实体的业务主键：优先 id，其次 childId，图鉴行用 childId::speciesId */
export function entityIdOf(entity: string, record: Record<string, unknown>): string | null {
  const id = record?.id
  if (typeof id === 'string' && id) return id
  if (entity === 'petDex') {
    const childId = typeof record.childId === 'string' ? record.childId : ''
    const speciesId = typeof record.speciesId === 'string' ? record.speciesId : ''
    if (childId && speciesId) return `${childId}::${speciesId}`
  }
  const childId = record?.childId
  if (typeof childId === 'string' && childId) return childId
  return null
}

/** 字段级白名单说明，报告与测试共用 */
export const TXLOG_PRIVACY_TABLE = {
  plaintext: [
    '业务 ID（childId/habitId/walletId/activityId 等原始值）',
    '数值/布尔/枚举/日期/金额/计数/状态',
    '名称白名单：children.name、activities.name/category、goals.name/category/unit、rewards.name/category、rules.name、habitRules.title、growthMetrics.label/unit、redemptions.reward、ledgerAllowances.period'
  ],
  notePlaintext: ['ledger.note（钱包收支备注）', 'transfers.note（转账备注，仅本地日志；导出需家长 PIN）'],
  neverPlaintext: [
    '音频与录音内容、ASR/TTS 文本',
    '录音/图片/文件路径与 dataURL',
    '令牌、密码、PIN、密钥',
    '手机号、邮箱'
  ],
  omittedFreeText: ['checkins.note', 'rewards/devices 等其他自由文本', 'assistantTasks.title/description']
} as const
