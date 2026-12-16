import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app.js'
import type { ServerConfig } from '../src/config.js'

/**
 * 小芽对话记录：孩子说了什么、小芽回了什么，家长端要看得到。
 * 定三条底线：只存文本不存音频、跨家庭互相看不见、家长能一键清空。
 */

const cleanups: (() => Promise<void>)[] = []

afterEach(async () => {
  while (cleanups.length) {
    const cleanup = cleanups.pop()
    if (cleanup) await cleanup()
  }
})

async function makeApp() {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-turns-'))
  cleanups.push(async () => rmSync(dataDir, { recursive: true, force: true }))
  const config: ServerConfig = {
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
      passScore: 90,
      maxSeconds: 55
    }
  }
  const app = await buildApp(config)
  cleanups.push(async () => {
    await app.close()
  })
  return app
}

async function pairFamily(app: Awaited<ReturnType<typeof buildApp>>, email: string) {
  const register = await app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    payload: {
      email,
      password: 'password123',
      familyName: '对话家庭',
      deviceName: '测试电脑',
      deviceId: `dev_${Math.random().toString(36).slice(2, 10)}`
    }
  })
  const desktop = register.json() as { token: string }
  const codeResponse = await app.inject({
    method: 'POST',
    url: '/v1/family/pairing-code',
    headers: { authorization: `Bearer ${desktop.token}` }
  })
  const code = (codeResponse.json() as { code: string }).code
  const pair = await app.inject({ method: 'POST', url: '/v1/pair', payload: { code, deviceName: '终端' } })
  return { token: (pair.json() as { token: string }).token }
}

describe('小芽对话记录', () => {
  it('上报一轮后家长端能按时间倒序看到', async () => {
    const app = await makeApp()
    const { token } = await pairFamily(app, 'turns1@example.com')
    const headers = { authorization: `Bearer ${token}` }

    const posted = await app.inject({
      method: 'POST',
      url: '/v1/voice/turns',
      headers,
      payload: { transcript: '小芽你好', reply: '你好呀，今天想做什么？', emotion: 'happy', latencyMs: 2100, audioMs: 1800 }
    })
    expect(posted.statusCode).toBe(200)
    expect((posted.json() as { ok: boolean }).ok).toBe(true)

    await app.inject({
      method: 'POST',
      url: '/v1/voice/turns',
      headers,
      payload: { transcript: '我想听故事', reply: '好啊，我给你讲一个。' }
    })

    const listed = await app.inject({ method: 'GET', url: '/v1/voice/turns?limit=10', headers })
    const body = listed.json() as { turns: { transcript: string; reply: string }[] }
    expect(body.turns).toHaveLength(2)
    // 倒序：最后说的一句在最前面
    expect(body.turns[0]!.transcript).toBe('我想听故事')
    expect(body.turns[1]!.transcript).toBe('小芽你好')
  })

  it('没有设备令牌一律 401', async () => {
    const app = await makeApp()
    const post = await app.inject({
      method: 'POST',
      url: '/v1/voice/turns',
      payload: { transcript: 'x', reply: 'y' }
    })
    expect(post.statusCode).toBe(401)
    const list = await app.inject({ method: 'GET', url: '/v1/voice/turns' })
    expect(list.statusCode).toBe(401)
  })

  it('空内容被拒，超长文本被截断（不因为一句长话把库写爆）', async () => {
    const app = await makeApp()
    const { token } = await pairFamily(app, 'turns2@example.com')
    const headers = { authorization: `Bearer ${token}` }

    const empty = await app.inject({ method: 'POST', url: '/v1/voice/turns', headers, payload: {} })
    expect(empty.statusCode).toBe(400)

    const long = await app.inject({
      method: 'POST',
      url: '/v1/voice/turns',
      headers,
      payload: { transcript: 'a'.repeat(2000), reply: 'b'.repeat(3000) }
    })
    expect(long.statusCode).toBe(200)
    const listed = await app.inject({ method: 'GET', url: '/v1/voice/turns?limit=1', headers })
    const turn = (listed.json() as { turns: { transcript: string; reply: string }[] }).turns[0]!
    expect(turn.transcript.length).toBe(500)
    expect(turn.reply.length).toBe(800)
  })

  it('别的家庭看不到，清空只清自己家', async () => {
    const app = await makeApp()
    const a = await pairFamily(app, 'turnsA@example.com')
    const b = await pairFamily(app, 'turnsB@example.com')

    await app.inject({
      method: 'POST',
      url: '/v1/voice/turns',
      headers: { authorization: `Bearer ${a.token}` },
      payload: { transcript: '甲家的话', reply: '甲家的回答' }
    })

    const fromB = await app.inject({
      method: 'GET',
      url: '/v1/voice/turns',
      headers: { authorization: `Bearer ${b.token}` }
    })
    expect((fromB.json() as { turns: unknown[] }).turns).toHaveLength(0)

    const cleared = await app.inject({
      method: 'DELETE',
      url: '/v1/voice/turns',
      headers: { authorization: `Bearer ${a.token}` }
    })
    expect((cleared.json() as { removed: number }).removed).toBe(1)

    const fromA = await app.inject({
      method: 'GET',
      url: '/v1/voice/turns',
      headers: { authorization: `Bearer ${a.token}` }
    })
    expect((fromA.json() as { turns: unknown[] }).turns).toHaveLength(0)
  })
})


