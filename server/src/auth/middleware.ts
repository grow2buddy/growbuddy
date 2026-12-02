import type { FastifyRequest } from 'fastify'
import type { DeviceRow } from '../db/index.js'
import type { Repository } from '../db/repository.js'
import { hashToken } from './tokens.js'

export interface AuthedDevice {
  device: DeviceRow
  familyId: string
}

export interface ClientMeta {
  appVersion: string | null
  platform: string | null
  ip: string | null
}

function headerText(request: FastifyRequest, name: string): string | null {
  const value = request.headers[name]
  const text = Array.isArray(value) ? value[0] : value
  if (typeof text !== 'string') return null
  const trimmed = text.trim().slice(0, 40)
  return trimmed || null
}

/** 客户端版本 / 平台约定走请求头上报，桌面 WebSocket 则走 query 参数 */
export function readClientMeta(request: FastifyRequest): ClientMeta {
  return {
    appVersion: headerText(request, 'x-client-version'),
    platform: headerText(request, 'x-client-platform'),
    ip: request.ip || null
  }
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
  const meta = readClientMeta(request)
  if (meta.appVersion || meta.platform) repo.updateDeviceInfo(device.id, meta)
  return { device, familyId: device.family_id }
}
