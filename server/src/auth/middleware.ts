import type { FastifyRequest } from 'fastify'
import type { DeviceRow } from '../db/index.js'
import type { Repository } from '../db/repository.js'
import { hashToken } from './tokens.js'

export interface AuthedDevice {
  device: DeviceRow
  familyId: string
}

export function bearerToken(request: FastifyRequest): string {
  const header = request.headers.authorization
  if (typeof header !== 'string') return ''
  return header.replace(/^Bearer\s+/i, '').trim()
}

export function authenticate(
  repo: Repository,
  request: FastifyRequest,
  expectedKind?: 'desktop' | 'mobile'
): AuthedDevice | null {
  const token = bearerToken(request)
  if (!token) return null
  const device = repo.findDeviceByTokenHash(hashToken(token))
  if (!device || device.revoked) return null
  if (expectedKind && device.kind !== expectedKind) return null
  repo.touchDevice(device.id)
  return { device, familyId: device.family_id }
}
