import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

/**
 * 后台保存的语音评测密钥做一层对称加密：
 * 即使账号库（SQLite）被拷走，也拿不到腾讯云 SecretKey。
 * 旧值或环境变量里的明文没有 `enc:v1:` 前缀，直接原样返回。
 */
const PREFIX = 'enc:v1:'

function deriveKey(sessionSecret: string): Buffer {
  return createHash('sha256').update(`growbuddy:speech:${sessionSecret}`).digest()
}

export function sealSecret(value: string, sessionSecret: string): string {
  if (!value) return ''
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', deriveKey(sessionSecret), iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${PREFIX}${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`
}

export function openSecret(value: string, sessionSecret: string): string {
  if (!value) return ''
  if (!value.startsWith(PREFIX)) return value
  const [ivText, tagText, dataText] = value.slice(PREFIX.length).split('.')
  if (!ivText || !tagText || !dataText) return ''
  try {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      deriveKey(sessionSecret),
      Buffer.from(ivText, 'base64url')
    )
    decipher.setAuthTag(Buffer.from(tagText, 'base64url'))
    return Buffer.concat([
      decipher.update(Buffer.from(dataText, 'base64url')),
      decipher.final()
    ]).toString('utf8')
  } catch {
    // 换了 SESSION_SECRET 后旧密文解不开：当作未配置，管理员重新填一次即可
    return ''
  }
}

/** 后台只展示尾号，方便确认「填的是哪一把密钥」 */
export function maskSecret(value: string): string {
  if (!value) return ''
  if (value.length <= 8) return '••••'
  return `${value.slice(0, 4)}••••${value.slice(-4)}`
}
