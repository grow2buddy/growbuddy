import type { FastifyInstance } from 'fastify'
import type { Repository } from '../db/repository.js'
import type { RelayHub } from '../relay/hub.js'
import { authenticate } from '../auth/middleware.js'
import { createPairingCode } from '../auth/tokens.js'
import { deviceList } from './auth.js'

const CODE_TTL_MS = 5 * 60 * 1000

export function registerFamily(app: FastifyInstance, repo: Repository, hub: RelayHub): void {
  app.post('/v1/family/pairing-code', async (request, reply) => {
    const auth = authenticate(repo, request, 'desktop')
    if (!auth) return reply.code(401).send({ ok: false, error: '电脑端未登录' })
    let code = ''
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = createPairingCode()
      if (!repo.findPairingCode(candidate)) {
        code = candidate
        break
      }
    }
    if (!code) return reply.code(500).send({ ok: false, error: '生成配对码失败，请重试' })
    const expiresAt = Date.now() + CODE_TTL_MS
    repo.createPairingCode({
      code,
      familyId: auth.familyId,
      deviceKind: 'mobile',
      expiresAt
    })
    return { ok: true, code, expiresAt: new Date(expiresAt).toISOString() }
  })

  /** 家庭概况：手机 / 平板端用来刷新家庭名称等服务端可能被修改的信息 */
  app.get('/v1/family/info', async (request, reply) => {
    const auth = authenticate(repo, request)
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const family = repo.getFamily(auth.familyId)
    if (!family) return reply.code(404).send({ ok: false, error: '家庭数据不存在' })
    return {
      ok: true,
      familyId: family.id,
      familyName: family.name,
      deviceName: auth.device.name
    }
  })

  app.get('/v1/family/devices', async (request, reply) => {
    const auth = authenticate(repo, request, 'desktop')
    if (!auth) return reply.code(401).send({ ok: false, error: '电脑端未登录' })
    return { ok: true, devices: deviceList(repo, auth.familyId) }
  })

  app.delete('/v1/family/devices/:id', async (request, reply) => {
    const auth = authenticate(repo, request, 'desktop')
    if (!auth) return reply.code(401).send({ ok: false, error: '电脑端未登录' })
    const { id } = request.params as { id?: string }
    if (!id) return reply.code(400).send({ ok: false, error: '缺少设备编号' })
    if (id === auth.device.id) {
      return reply.code(400).send({ ok: false, error: '不能撤销当前正在使用的电脑' })
    }
    repo.revokeDevice(id, auth.familyId)
    hub.get(auth.familyId)?.sendDevices(deviceList(repo, auth.familyId))
    return { ok: true }
  })
}
