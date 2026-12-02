import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServerConfig } from '../config.js'
import type { DeviceRow } from '../db/index.js'
import type { Repository } from '../db/repository.js'
import type { RelayHub } from '../relay/hub.js'
import { createAdminAuth } from '../auth/admin.js'

function deviceView(device: DeviceRow) {
  return {
    id: device.id,
    name: device.name,
    kind: device.kind,
    pairedAt: device.created_at,
    lastSeenAt: device.last_seen_at,
    revoked: Boolean(device.revoked),
    tokenHashPrefix: device.token_hash.slice(0, 8)
  }
}

function parseListQuery(request: FastifyRequest) {
  const query = (request.query ?? {}) as Record<string, unknown>
  const page = Number(query.page) || 1
  const pageSize = Number(query.pageSize) || 20
  const q = typeof query.q === 'string' ? query.q : ''
  return { page, pageSize, q }
}

export function registerAdminConsole(
  app: FastifyInstance,
  repo: Repository,
  hub: RelayHub,
  config: ServerConfig
): void {
  const authenticateAdmin = createAdminAuth(repo, config.sessionSecret)

  const guard = async (request: FastifyRequest, reply: FastifyReply) => {
    const auth = authenticateAdmin(request)
    if (!auth) {
      return reply.code(401).send({ ok: false, error: '未登录或会话已过期' })
    }
    ;(request as unknown as { __admin?: { id: string; email: string } }).__admin = {
      id: auth.admin.id,
      email: auth.admin.email
    }
  }

  app.get('/admin/api/overview', { preHandler: [guard] }, async () => {
    const stats = repo.countOverview()
    const onlineFamilies = new Set(hub.listOnline().map((entry) => entry.familyId))
    const registrationOpen =
      repo.getSetting('allow_registration', config.allowRegistration ? '1' : '0') === '1'
    return {
      ok: true,
      stats: {
        ...stats,
        onlineFamilies: onlineFamilies.size,
        registrationOpen
      }
    }
  })

  app.get('/admin/api/families', { preHandler: [guard] }, async (request) => {
    const { page, pageSize, q } = parseListQuery(request)
    const { total, items } = repo.listFamilies({ page, pageSize, q })
    const online = new Set(hub.listOnline().map((entry) => entry.familyId))
    return {
      ok: true,
      total,
      page,
      pageSize,
      items: items.map((family) => ({ ...family, online: online.has(family.id) }))
    }
  })

  app.get('/admin/api/families/:id', { preHandler: [guard] }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const detail = repo.getFamilyDetail(id)
    if (!detail) return reply.code(404).send({ ok: false, error: '家庭不存在' })
    return {
      ok: true,
      family: {
        id: detail.family.id,
        name: detail.family.name,
        createdAt: detail.family.created_at,
        primaryDesktopId: detail.family.primary_desktop_id,
        online: hub.has(detail.family.id),
        owner: detail.owner
          ? { id: detail.owner.id, email: detail.owner.email, createdAt: detail.owner.created_at }
          : null,
        devices: detail.devices.map(deviceView),
        activePairingCodes: detail.activePairingCodes
      }
    }
  })
}
