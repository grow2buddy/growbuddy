import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app.js'
import type { ServerConfig } from '../src/config.js'

const cleanups: (() => Promise<void>)[] = []

function makeConfig(): ServerConfig {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-server-'))
  return {
    port: 0,
    host: '127.0.0.1',
    dataDir,
    dbPath: join(dataDir, 'test.db'),
    sessionSecret: 'test-secret-test-secret-test-secret',
    allowRegistration: true,
    registrationInviteCode: '',
    allowedOrigins: [],
    speech: {
      enabled: false,
      secretId: '',
      secretKey: '',
      appId: '',
      scoreCoeff: 1.4,
      passScore: 60,
      maxSeconds: 90
    }
  }
}

async function createApp() {
  const config = makeConfig()
  const app = await buildApp(config)
  cleanups.push(async () => {
    await app.close()
    rmSync(config.dataDir, { recursive: true, force: true })
  })
  return app
}

afterEach(async () => {
  while (cleanups.length) {
    const cleanup = cleanups.pop()
    if (cleanup) await cleanup()
  }
})

async function register(app: Awaited<ReturnType<typeof createApp>>, email: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    payload: {
      email,
      password: 'password123',
      familyName: '测试家庭',
      deviceName: '测试电脑',
      deviceId: `dev_${Math.random().toString(36).slice(2, 10)}`
    }
  })
  expect(response.statusCode).toBe(200)
  return response.json() as {
    token: string
    familyId: string
    deviceId: string
  }
}

describe('auth and pairing', () => {
  it('注册、登录、生成配对码、手机配对、设备列表', async () => {
    const app = await createApp()
    const desktop = await register(app, 'a@example.com')

    const login = await app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: {
        email: 'a@example.com',
        password: 'password123',
        deviceName: '测试电脑',
        deviceId: desktop.deviceId
      }
    })
    expect(login.statusCode).toBe(200)
    const desktopToken = (login.json() as { token: string }).token

    const codeResponse = await app.inject({
      method: 'POST',
      url: '/v1/family/pairing-code',
      headers: { authorization: `Bearer ${desktopToken}` }
    })
    expect(codeResponse.statusCode).toBe(200)
    const code = (codeResponse.json() as { code: string }).code
    expect(code).toMatch(/^\d{6}$/)

    const pair = await app.inject({
      method: 'POST',
      url: '/v1/pair',
      payload: { code, deviceName: '宝贝的手机' }
    })
    expect(pair.statusCode).toBe(200)
    const mobile = pair.json() as { token: string; familyId: string }
    expect(mobile.familyId).toBe(desktop.familyId)

    const devices = await app.inject({
      method: 'GET',
      url: '/v1/family/devices',
      headers: { authorization: `Bearer ${desktopToken}` }
    })
    expect(devices.statusCode).toBe(200)
    const list = (devices.json() as { devices: { kind: string; tokenHash: string }[] }).devices
    expect(list.map((item) => item.kind)).toEqual(expect.arrayContaining(['desktop', 'mobile']))
    expect(list.every((item) => item.tokenHash.length === 64)).toBe(true)

    const status = await app.inject({
      method: 'GET',
      url: '/v1/desktop/status',
      headers: { authorization: `Bearer ${mobile.token}` }
    })
    expect(status.statusCode).toBe(200)
    expect((status.json() as { online: boolean }).online).toBe(false)
  })

  it('配对码只能使用一次', async () => {
    const app = await createApp()
    const desktop = await register(app, 'b@example.com')
    const codeResponse = await app.inject({
      method: 'POST',
      url: '/v1/family/pairing-code',
      headers: { authorization: `Bearer ${desktop.token}` }
    })
    const code = (codeResponse.json() as { code: string }).code
    const first = await app.inject({ method: 'POST', url: '/v1/pair', payload: { code } })
    expect(first.statusCode).toBe(200)
    const second = await app.inject({ method: 'POST', url: '/v1/pair', payload: { code } })
    expect(second.statusCode).toBe(401)
  })

  it('跨家庭不能撤销别人的设备', async () => {
    const app = await createApp()
    const familyA = await register(app, 'c@example.com')
    const familyB = await register(app, 'd@example.com')

    const devicesA = await app.inject({
      method: 'GET',
      url: '/v1/family/devices',
      headers: { authorization: `Bearer ${familyA.token}` }
    })
    const deviceA = (devicesA.json() as { devices: { id: string }[] }).devices[0]

    const response = await app.inject({
      method: 'DELETE',
      url: `/v1/family/devices/${deviceA.id}`,
      headers: { authorization: `Bearer ${familyB.token}` }
    })
    expect(response.statusCode).toBe(200)

    const stillThere = await app.inject({
      method: 'GET',
      url: '/v1/family/devices',
      headers: { authorization: `Bearer ${familyA.token}` }
    })
    const list = (stillThere.json() as { devices: { id: string; revoked: boolean }[] }).devices
    expect(list.find((item) => item.id === deviceA.id)?.revoked).toBe(false)
  })

  it('电脑离线时同步接口返回 503', async () => {
    const app = await createApp()
    const desktop = await register(app, 'e@example.com')
    const codeResponse = await app.inject({
      method: 'POST',
      url: '/v1/family/pairing-code',
      headers: { authorization: `Bearer ${desktop.token}` }
    })
    const code = (codeResponse.json() as { code: string }).code
    const pair = await app.inject({ method: 'POST', url: '/v1/pair', payload: { code } })
    const mobileToken = (pair.json() as { token: string }).token

    const manifest = await app.inject({
      method: 'GET',
      url: '/v1/sync/manifest',
      headers: { authorization: `Bearer ${mobileToken}` }
    })
    expect(manifest.statusCode).toBe(503)
    expect((manifest.json() as { code: string }).code).toBe('desktop_offline')
  })
})
