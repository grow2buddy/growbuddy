/**
 * 一键注册：为本机生成一个可直接注册的家庭账号。
 *
 * 服务端仍按「邮箱 + 密码」建号，这里用一眼能认出的内部域名，
 * 不冒充真实邮箱；密码只在注册成功时展示一次，需家长自行保存。
 */
export const QUICK_EMAIL_DOMAIN = 'growbuddy.local'

const LOWER = 'abcdefghjkmnpqrstuvwxyz'
const UPPER = 'ABCDEFGHJKMNPQRSTUVWXYZ'
const DIGITS = '23456789'
const ALL = LOWER + UPPER + DIGITS

function defaultRng(): number {
  const source = globalThis.crypto
  if (source?.getRandomValues) {
    const buffer = new Uint32Array(1)
    source.getRandomValues(buffer)
    return buffer[0] / 0x1_0000_0000
  }
  return Math.random()
}

function pick(rng: () => number, chars: string): string {
  const index = Math.min(chars.length - 1, Math.max(0, Math.floor(rng() * chars.length)))
  return chars.charAt(index)
}

function randomString(rng: () => number, chars: string, length: number): string {
  let text = ''
  for (let i = 0; i < length; i += 1) text += pick(rng, chars)
  return text
}

/** Fisher–Yates，保证必含的大小写与数字不会固定在开头 */
function shuffle(items: string[], rng: () => number): string[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.min(i, Math.max(0, Math.floor(rng() * (i + 1))))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

export interface QuickFamilyAccount {
  email: string
  password: string
}

/** 生成 8 位家庭编号与 14 位强密码，至少各含一位大写、小写和数字 */
export function generateQuickFamilyAccount(
  rng: () => number = defaultRng
): QuickFamilyAccount {
  const code = randomString(rng, LOWER + DIGITS, 8)
  const required = [pick(rng, DIGITS), pick(rng, UPPER), pick(rng, LOWER)]
  const rest = randomString(rng, ALL, 11)
  const password = shuffle([...required, ...rest], rng).join('')
  return {
    email: `family-${code}@${QUICK_EMAIL_DOMAIN}`,
    password
  }
}
