/**
 * 结构化日志里的标识脱敏：家庭 / 设备 / 管理员 ID 只写稳定哈希前缀。
 *
 * 使用 SESSION_SECRET 做 HMAC 盐，重启后仍可关联同一对象，
 * 但日志 / webhook / APM 中不出现原始 ID。哈希长度 12 位十六进制，足够区分且不可逆。
 */
import { createHmac } from 'node:crypto'

export function hashLogId(secret: string, kind: 'family' | 'device' | 'admin' | 'user', id: string): string {
  return createHmac('sha256', secret || 'growbuddy-log').update(`${kind}:${id}`).digest('hex').slice(0, 12)
}
