import type { FastifyInstance } from 'fastify'
import type { Repository } from '../db/repository.js'
import type { RelayHub } from '../relay/hub.js'
import { authenticate, type AuthedDevice } from '../auth/middleware.js'
import { deviceList } from './auth.js'

function queryText(request: { query: unknown }, name: string): string | null {
  const query = (request.query ?? {}) as Record<string, unknown>
  const value = query[name]
  if (typeof value !== 'string') return null
  const text = value.trim().slice(0, 40)
  return text || null
}

export function registerDesktop(app: FastifyInstance, repo: Repository, hub: RelayHub): void {
  app.get(
    '/v1/desktop/ws',
    {
      websocket: true,
      preValidation: async (request, reply) => {
        const auth = authenticate(repo, request, 'desktop')
        if (!auth) {
          return reply.code(401).send({ ok: false, error: '电脑端未登录' })
        }
        ;(request as unknown as { __auth?: AuthedDevice }).__auth = auth
      }
    },
    (socket, request) => {
      const auth = (request as unknown as { __auth?: AuthedDevice }).__auth
      if (!auth) {
        socket.close(4401, 'unauthorized')
        return
      }
      const info = {
        appVersion: queryText(request, 'version'),
        platform: queryText(request, 'platform'),
        ip: request.ip || null
      }
      const connection = hub.attach(auth.familyId, auth.device.id, socket, info)
      repo.setPrimaryDesktop(auth.familyId, auth.device.id)
      repo.updateDeviceInfo(auth.device.id, info)
      connection.sendDevices(deviceList(repo, auth.familyId))
      try {
        socket.send(
          JSON.stringify({
            type: 'hello',
            familyId: auth.familyId,
            deviceId: auth.device.id,
            serverTime: new Date().toISOString()
          })
        )
      } catch {
        // socket may be closed
      }
    }
  )
}
