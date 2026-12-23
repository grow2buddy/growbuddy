/**
 * 规范化 JSON：键按字典序、UTF-8、无空白、显式 null、整数不加小数点、
 * 字符串不做 Unicode 归一化。业务条目哈希输入同样使用字典序（除 hash 外 10 字段），
 * 缺失字段显式补 null。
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

/** 顶层哈希输入：除 hash 外 10 字段，键字典序，缺失字段显式 null */
export function canonicalHashPayload(fields: Record<string, unknown>): string {
  const order = [
    'after',
    'before',
    'chainId',
    'changed',
    'entity',
    'entityId',
    'op',
    'prevHash',
    'seq',
    'ts'
  ] as const
  const out: Record<string, unknown> = {}
  for (const key of order) out[key] = fields[key] ?? null
  return canonicalJson(out)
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
