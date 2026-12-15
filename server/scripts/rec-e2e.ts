import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildApp } from '../src/app.js'
import type { ServerConfig } from '../src/config.js'

/**
 * 端到端验证：真实录音 → 真实腾讯云 SOE 评分 → 录音落盘 → 家长列表与回放。
 * 只在有 SOE 密钥的环境下跑：npx tsx scripts/rec-e2e.ts
 */

function loadEnv(): void {
  const path = join(process.cwd(), '.env')
  if (!existsSync(path)) return
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
    if (!match) continue
    if (process.env[match[1]] === undefined) process.env[match[1]] = match[2]
  }
}

function readWav(path: string): string {
  return readFileSync(path).toString('base64')
}

async function main(): Promise<void> {
  loadEnv()
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-e2e-'))
  const config: ServerConfig = {
    port: 0,
    host: '127.0.0.1',
    dataDir,
    dbPath: join(dataDir, 'e2e.db'),
    sessionSecret: 'e2e-secret-e2e-secret-e2e-secret',
    allowRegistration: true,
    registrationInviteCode: '',
    allowedOrigins: [],
    adminUiDir: join(process.cwd(), 'admin-ui'),
    speech: {
      enabled: true,
      secretId: (process.env.SOE_SECRET_ID || '').trim(),
      secretKey: (process.env.SOE_SECRET_KEY || '').trim(),
      appId: (process.env.SOE_APP_ID || '').trim(),
      scoreCoeff: Number(process.env.SOE_SCORE_COEFF || 1.4),
      passScore: Number(process.env.SOE_PASS_SCORE || 90),
      maxSeconds: Number(process.env.SOE_MAX_SECONDS || 55)
    }
  }
  if (!config.speech.secretId || !config.speech.secretKey || !config.speech.appId) {
    throw new Error('缺少 SOE 密钥，无法做真实评测')
  }
  console.log('数据目录', dataDir)

  const app = await buildApp(config)
  try {
    const register = await app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: {
        email: `e2e_${Date.now()}@example.com`,
        password: 'password123',
        familyName: '端到端家庭',
        deviceName: '家里电脑',
        deviceId: `dev_e2e_${Date.now()}`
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
      payload: { code, deviceName: '宝贝的平板' }
    })
    const mobileToken = (pair.json() as { token: string }).token

    const status = await app.inject({
      method: 'GET',
      url: '/v1/speech/status',
      headers: { authorization: `Bearer ${mobileToken}` }
    })
    console.log('status', status.json())

    const cases = [
      { file: 'scripts/demo-audio/poem-correct.wav', title: '静夜思', poemId: 'jingyesi' },
      { file: 'scripts/demo-audio/poem-wrong.wav', title: '静夜思', poemId: 'jingyesi' }
    ]
    for (const item of cases) {
      const audio = readWav(join(process.cwd(), '..', item.file))
      const evalResponse = await app.inject({
        method: 'POST',
        url: '/v1/speech/poem-eval',
        headers: { authorization: `Bearer ${mobileToken}`, 'content-type': 'application/json' },
        payload: {
          refText: '床前明月光疑是地上霜举头望明月低头思故乡',
          audio,
          title: item.title,
          poemId: item.poemId
        }
      })
      const body = evalResponse.json() as {
        ok: boolean
        score?: number
        pass?: boolean
        missCount?: number
        recordingId?: string | null
        error?: string
      }
      console.log(item.file, '→', {
        score: body.score,
        pass: body.pass,
        missCount: body.missCount,
        recordingId: body.recordingId,
        error: body.error
      })
    }

    const dir = join(dataDir, 'recordings')
    const families = existsSync(dir) ? readdirSync(dir) : []
    for (const family of families) {
      const files = readdirSync(join(dir, family))
      console.log(`磁盘 ${family}: ${files.length} 个文件`, files.map((name) => `${name}(${statSync(join(dir, family, name)).size}B)`))
    }

    const list = await app.inject({
      method: 'GET',
      url: '/v1/speech/recordings',
      headers: { authorization: `Bearer ${mobileToken}` }
    })
    const listed = list.json() as {
      ok: boolean
      archive: boolean
      items: { id: string; title: string; score: number; durationMs: number; deviceName: string }[]
    }
    console.log('列表', listed.archive, listed.items)

    const first = listed.items[0]
    if (first) {
      const audioResponse = await app.inject({
        method: 'GET',
        url: `/v1/speech/recordings/${first.id}/audio`,
        headers: { authorization: `Bearer ${mobileToken}` }
      })
      console.log('回放', {
        status: audioResponse.statusCode,
        type: audioResponse.headers['content-type'],
        bytes: audioResponse.rawPayload.length,
        riff: audioResponse.rawPayload.subarray(0, 4).toString('ascii')
      })
      const ranged = await app.inject({
        method: 'GET',
        url: `/v1/speech/recordings/${first.id}/audio`,
        headers: { authorization: `Bearer ${mobileToken}`, range: 'bytes=0-99' }
      })
      console.log('区间', ranged.statusCode, ranged.headers['content-range'], ranged.rawPayload.length)
    }
  } finally {
    await app.close()
    rmSync(dataDir, { recursive: true, force: true })
  }
}

void main().catch((error) => {
  console.error(error)
  process.exit(1)
})
