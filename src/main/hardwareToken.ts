import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * 设备令牌的哈希与比对，电脑端只有这一份实现。
 *
 * 为什么要单独抽出来：硬件桥（HTTP /api/*）和语音桥（WS hello）各校验一次令牌，
 * 以前是两份复制粘贴的代码。复制出来的东西会漂移——今天刚踩过的坑就是
 * 「设备号带不带前缀」只在一处做了兼容，另一处把整台终端静默丢掉了。
 * 现在两边都从这里拿，测试里的「虚拟终端」也用同一份，测出来的才算数。
 */

export function hashToken(token: string): Buffer {
  return createHash('sha256').update(token).digest()
}

/** 定长时间比较：令牌错也要花一样的时间，免得被逐位试出来 */
export function tokenMatches(token: string, expectedHex: string): boolean {
  if (!token) return false
  if (!/^[a-f0-9]{64}$/i.test(expectedHex)) return false
  const actual = hashToken(token)
  const expected = Buffer.from(expectedHex, 'hex')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/**
 * 终端上报的设备号：老固件是裸码 A669F4，新固件是整串 gb-A669F4。
 * 两种都归一成设备表里的 id（gb-A669F4），任何按设备号查表的地方都该先过这一道。
 */
export function normalizeDeviceId(raw: string, prefix = 'gb-'): string {
  const value = raw.trim()
  if (!value) return ''
  return value.startsWith(prefix) ? value : `${prefix}${value}`
}
