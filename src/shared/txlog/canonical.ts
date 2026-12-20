/**
 * 规范化 JSON：键按字典序、UTF-8、无空白、显式 null、整数不加小数点、
 * 字符串不做 Unicode 归一化。顶层哈希输入额外按固定字段顺序拼接，
 * 避免“字典序”与“固定字段顺序”互相冲突。
 */

export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue }

function normalize(value: unknown): JsonValue {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') {
    // NaN / Infinity 不是合法 JSON，统一落成 null
    return Number.isFinite(value) ? value : null
  }
  if (Array.isArray(value)) return value.map((item) => normalize(item))
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    const out: Record<string, JsonValue> = {}
    for (const key of Object.keys(record).sort()) {
      if (record[key] === undefined) continue
      out[key] = normalize(record[key])
    }
    return out
  }
  // 函数、Symbol、BigInt 等不做记录
  return null
}

/** 递归排序键的紧凑 JSON；用于 before/after/gap/manifest 等嵌套内容 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalize(value))
}

/** 顶层哈希输入：严格按约定字段顺序，缺失字段显式 null */
export function canonicalHashPayload(fields: Record<string, unknown>): string {
  const order = [
    'seq',
    'ts',
    'chainId',
    'op',
    'entity',
    'entityId',
    'before',
    'after',
    'changed',
    'prevHash'
  ] as const
  const parts: string[] = []
  for (const key of order) {
    const raw = fields[key]
    const value =
      key === 'before' || key === 'after' || key === 'changed'
        ? canonicalJson(raw)
        : canonicalJson(raw)
    parts.push(`"${key}":${value}`)
  }
  return `{${parts.join(',')}}`
}

/** manifest / gaps 使用字典序规范化，字段较少，便于单独验链 */
export function canonicalRecordPayload(fields: Record<string, unknown>): string {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(fields).sort()) out[key] = fields[key]
  return canonicalJson(out)
}

/** 把任意值安全转成记录里能存的 JSON（undefined 落 null） */
export function toJsonValue(value: unknown): JsonValue {
  return normalize(value)
}
