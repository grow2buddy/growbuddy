import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback)
const KEY_LEN = 64

export interface PasswordHash {
  hash: string
  salt: string
}

export async function hashPassword(password: string): Promise<PasswordHash> {
  const salt = randomBytes(16).toString('hex')
  const derived = (await scrypt(password, salt, KEY_LEN)) as Buffer
  return { hash: derived.toString('hex'), salt }
}

export async function verifyPassword(
  password: string,
  hash: string,
  salt: string
): Promise<boolean> {
  try {
    const expected = Buffer.from(hash, 'hex')
    const derived = (await scrypt(password, salt, expected.length || KEY_LEN)) as Buffer
    return expected.length === derived.length && timingSafeEqual(expected, derived)
  } catch {
    return false
  }
}

/** 用户不存在时也执行一次哈希，避免通过响应时间枚举账号 */
export async function fakeVerify(password: string): Promise<void> {
  await scrypt(password, 'fake-salt-for-timing', KEY_LEN)
}
