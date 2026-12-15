import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import { buildApp } from '../src/app.js'
import type { ServerConfig } from '../src/config.js'

const cleanups: (() => Promise<void>)[] = []

function makeConfig(): ServerConfig {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-relay-'))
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

async function startApp() {
  const config = makeConfig()
  const app = await buildApp(config)
  await app.listen({ port: 0, host: '127.0.0.1' })
  const address = app.server.address()
  const port = typeof address === 'object' && address ? address.port : 0
  cleanups.push(async () => {
    await app.close()
    rmSync(config.dataDir, { recursive: true, force: true })
  })
  return { app, port }
}

async function register(app: Awaited<ReturnType<typeof buildApp>>, email: string) {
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
  return response.json() as { token: string; deviceId: string; familyId: string }
}

async function pairMobile(app: Awaited<ReturnType<typeof buildApp>>, desktopToken: string) {
  const codeResponse = await app.inject({
    method: 'POST',
    url: '/v1/family/pairing-code',
    headers: { authorization: `Bearer ${desktopToken}` }
  })
  const code = (codeResponse.json() as { code: string }).code
  const pair = await app.inject({ method: 'POST', url: '/v1/pair', payload: { code } })
  return (pair.json() as { token: string }).token
}

function openDesktopSocket(port: number, token: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/desktop/ws`, {
      headers: { Authorization: `Bearer ${token}` }
    })
    const timer = setTimeout(() => reject(new Error('websocket open timeout')), 5000)
    ws.on('open', () => {
      clearTimeout(timer)
      resolve(ws)
    })
    ws.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
  })
}

afterEach(async () => {
  while (cleanups.length) {
    const cleanup = cleanups.pop()
    if (cleanup) await cleanup()
  }
})

describe('relay', () => {
  it('电脑在线时转发 manifest，并按 id 返回响应', async () => {
    const { app, port } = await startApp()
    const desktop = await register(app, 'relay@example.com')
    const ws = await openDesktopSocket(port, desktop.token)
    ws.on('message', (data) => {
      const text = data.toString()
      if (!text) return
      const message = JSON.parse(text) as { type?: string; id?: string; method?: string }
      if (message.type !== 'request' || !message.id) return
      if (message.method === 'manifest') {
        ws.send(
          JSON.stringify({
            type: 'response',
            id: message.id,
            status: 200,
            headers: { etag: '"m1"' },
            body: {
              ok: true,
              manifest: {
                rev: '1',
                generatedAt: new Date().toISOString(),
                parts: {
                  meta: '"m1"',
                  checkins: '"c1"',
                  ledger: '"l1"',
                  awards: '"a1"',
                  redemptions: '"r1"',
                  medalAdjustments: '"d1"'
                }
              }
            }
          })
        )
      }
    })
    const mobileToken = await pairMobile(app, desktop.token)

    const manifest = await app.inject({
      method: 'GET',
      url: '/v1/sync/manifest',
      headers: { authorization: `Bearer ${mobileToken}` }
    })
    expect(manifest.statusCode).toBe(200)
    const body = manifest.json() as { manifest: { parts: { meta: string } } }
    expect(body.manifest.parts.meta).toBe('"m1"')

    ws.close()
  })

  it('转发 ops 并返回逐条结果', async () => {
    const { app, port } = await startApp()
    const desktop = await register(app, 'relay-ops@example.com')
    const ws = await openDesktopSocket(port, desktop.token)
    ws.on('message', (data) => {
      const text = data.toString()
      if (!text) return
      const message = JSON.parse(text) as { type?: string; id?: string; method?: string }
      if (message.type !== 'request' || !message.id) return
      if (message.method === 'ops') {
        ws.send(
          JSON.stringify({
            type: 'response',
            id: message.id,
            status: 200,
            body: { ok: true, results: [{ id: 'op1', ok: true }] }
          })
        )
      }
    })
    const mobileToken = await pairMobile(app, desktop.token)

    const response = await app.inject({
      method: 'POST',
      url: '/v1/sync/ops',
      headers: { authorization: `Bearer ${mobileToken}` },
      payload: {
        ops: [
          {
            id: 'op1',
            kind: 'checkin.create',
            payload: {
              id: 'chk1',
              childId: 'c1',
              activityId: 'a1',
              date: '2026-11-28',
              at: '2026-11-28T10:00:00.000Z',
              by: 'child'
            }
          }
        ]
      }
    })
    expect(response.statusCode).toBe(200)
    expect((response.json() as { results: { ok: boolean }[] }).results[0].ok).toBe(true)

    ws.close()
  })

  it('错误令牌无法建立电脑连接', async () => {
    const { app, port } = await startApp()
    await expect(openDesktopSocket(port, 'invalid-token')).rejects.toBeTruthy()
  })
})
