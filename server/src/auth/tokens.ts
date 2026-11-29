import { createHash, randomBytes } from 'node:crypto'

export function createDeviceToken(): string {
  return randomBytes(32).toString('hex')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function createPairingCode(): string {
  return String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0')
}
