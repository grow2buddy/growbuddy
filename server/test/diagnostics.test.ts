import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app.js'
import type { ServerConfig } from '../src/config.js'

const cleanups: (() => Promise<void>)[] = []

function makeConfig(): ServerConfig {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-diag-'))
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

async function pairMobile(app: Awaited<ReturnType<typeof createApp>>): Promise<string> {
  const register = await app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    payload: {
      email: 'diag@example.com',
      password: 'password123',
      familyName: '测试家庭',
      deviceName: '测试电脑',
      deviceId: `dev_${Math.random().toString(36).slice(2, 10)}`
    }
  })
  const desktopToken = (register.json() as { token: string }).token
  const codeResponse = await app.inject({
    method: 'POST',
    url: '/v1/family/pairing-code',
    headers: { authorization: `Bearer ${desktopToken}` }
  })
  const code = (codeResponse.json() as { code: string }).code
  const pair = await app.inject({
    method: 'POST',
    url: '/v1/pair',
    payload: { code, deviceName: '宝贝的手机' }
  })
  return (pair.json() as { token: string }).token
}

describe('diagnostics 日志上报', () => {
  it('未携带设备令牌返回 401', async () => {
    const app = await createApp()
    const response = await app.inject({
      method: 'POST',
      url: '/v1/diagnostics/logs',
      payload: { entries: [{ level: 'info', topic: 'app', message: '测试' }] }
    })
    expect(response.statusCode).toBe(401)
  })

  it('已配对手机可批量上报诊断日志', async () => {
    const app = await createApp()
    const mobileToken = await pairMobile(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/diagnostics/logs',
      headers: { authorization: `Bearer ${mobileToken}`, 'content-type': 'application/json' },
      payload: {
        context: { channel: 'cloud', pending: 1, desktopOnline: false },
        entries: [
          { level: 'warn', topic: 'sync', message: '电脑未连接，记录保留在本机' },
          { level: 'error', topic: 'redeem', message: '兑换请求未同步', extra: { pending: 1 } }
        ]
      }
    })
    expect(response.statusCode).toBe(200)
    const body = (response.json() as { ok: boolean; count: number })
    expect(body.ok).toBe(true)
    expect(body.count).toBe(2)
  })

  it('空日志批次返回 400', async () => {
    const app = await createApp()
    const mobileToken = await pairMobile(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/diagnostics/logs',
      headers: { authorization: `Bearer ${mobileToken}`, 'content-type': 'application/json' },
      payload: { entries: [] }
    })
    expect(response.statusCode).toBe(400)
  })

  it('后台读取日志需要管理员会话', async () => {
    const app = await createApp()
    const response = await app.inject({ method: 'GET', url: '/admin/api/diagnostics/logs' })
    expect(response.statusCode).toBe(401)
  })
})
