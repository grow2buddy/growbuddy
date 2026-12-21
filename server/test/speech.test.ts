import { createHmac } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app.js'
import type { ServerConfig } from '../src/config.js'
import {
  MAX_AUDIO_SECONDS,
  SoeError,
  buildSoeUrl,
  evaluateSpeech,
  parseSoeResult,
  readWavInfo,
  soeCodeMessage,
  wavDurationSeconds,
  type SoeSocketLike
} from '../src/soe/client.js'

const cleanups: (() => Promise<void>)[] = []

function makeConfig(enabled = false): ServerConfig {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-speech-'))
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
      enabled,
      secretId: enabled ? 'AKIDtestSecretId' : '',
      secretKey: enabled ? 'testSecretKey' : '',
      appId: enabled ? '1300000001' : '',
      scoreCoeff: 1.4,
      passScore: 90,
      maxSeconds: 55
    }
  }
}

async function createApp(enabled = false) {
  const config = makeConfig(enabled)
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
      email: 'speech@example.com',
      password: 'password123',
      familyName: '背诵家庭',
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
    payload: { code, deviceName: '宝贝的平板' }
  })
  return (pair.json() as { token: string }).token
}

/** 造一段 16k / 16bit / 单声道 WAV（默认 1 秒静音，可指定数据字节数） */
function makeWav(dataBytes = 32_000): Buffer {
  const buffer = Buffer.alloc(44 + dataBytes)
  buffer.write('RIFF', 0, 'ascii')
  buffer.writeUInt32LE(36 + dataBytes, 4)
  buffer.write('WAVE', 8, 'ascii')
  buffer.write('fmt ', 12, 'ascii')
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(16_000, 24)
  buffer.writeUInt32LE(32_000, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36, 'ascii')
  buffer.writeUInt32LE(dataBytes, 40)
  return buffer
}

/** 实测新版返回的 result 是标准 JSON 对象，字级字段叫 MatchTag */
const RESULT_OBJECT = {
  SuggestedScore: 88.5,
  PronAccuracy: 90,
  PronFluency: 0.92,
  PronCompletion: 0.96,
  Words: [
    { Word: '床', PronAccuracy: 95, MatchTag: 0 },
    { Word: '前', PronAccuracy: 40, MatchTag: 2 }
  ]
}

/** 文档示例里出现过类 JS 对象字符串，兜底也要能解析 */
const RESULT_TEXT =
  '{SuggestedScore:88.5 PronAccuracy:90 PronFluency:0.92 PronCompletion:0.96 ' +
  'Words:[{Mbtm:100 Metm:200 PronAccuracy:95 PronFluency:0.98 Word:床 Tag:0},' +
  '{Mbtm:210 Metm:320 PronAccuracy:40 PronFluency:0.5 Word:前 Tag:2}]}'

interface FakeSocket {
  url: string
  sent: (string | Buffer)[]
  socket: SoeSocketLike
  emitter: EventEmitter
}

/** 假连接：握手成功 → 出一条结果 → final=1 */
function fakeConnect(options: {
  messages?: unknown[]
  failWith?: number
  timeoutMessage?: boolean
  onUrl?: (url: string) => void
} = {}) {
  const connections: FakeSocket[] = []
  const connect = (url: string): SoeSocketLike => {
    options.onUrl?.(url)
    const emitter = new EventEmitter()
    const sent: (string | Buffer)[] = []
    const socket: SoeSocketLike = {
      send(data) {
        sent.push(data)
      },
      close() {
        emitter.emit('close')
      },
      on(event: string, handler: (...args: never[]) => void) {
        emitter.on(event, handler as (...args: never[]) => void)
        return socket
      }
    }
    connections.push({ url, sent, socket, emitter })
    queueMicrotask(() => {
      if (options.timeoutMessage) return
      if (options.failWith !== undefined) {
        emitter.emit('message', JSON.stringify({ code: options.failWith, message: '失败' }))
        return
      }
      const messages = options.messages ?? [
        { code: 0, message: 'success', result: null, final: 0 },
        { code: 0, result: RESULT_OBJECT, final: 0 },
        { code: 0, final: 1 }
      ]
      for (const message of messages) {
        emitter.emit('message', JSON.stringify(message))
      }
    })
    return socket
  }
  return { connect, connections }
}

describe('新版 SOE 签名', () => {
  const params = {
    eval_mode: '2',
    expired: '1760003600',
    nonce: '123456',
    rec_mode: '1',
    ref_text: '床前明月光',
    score_coeff: '1.4',
    secretid: 'AKIDtest',
    server_engine_type: '16k_zh',
    timestamp: '1760000000',
    voice_format: '1',
    voice_id: 'voice-1'
  }

  it('按字典序拼签名原文并用 HmacSHA1 出签名', () => {
    const signed = buildSoeUrl({ appId: '1300000001', secretKey: 'secretKey', params })
    const keys = Object.keys(params).sort()
    const expectedSignStr =
      'soe.cloud.tencent.com/soe/api/1300000001?' +
      keys.map((key) => `${key}=${params[key as keyof typeof params]}`).join('&')
    expect(signed.signStr).toBe(expectedSignStr)
    const expected = createHmac('sha1', 'secretKey').update(expectedSignStr, 'utf8').digest('base64')
    expect(signed.signature).toBe(expected)
  })

  it('地址里带 AppID、编码后的参数与 signature', () => {
    const signed = buildSoeUrl({ appId: '1300000001', secretKey: 'secretKey', params })
    expect(signed.url.startsWith('wss://soe.cloud.tencent.com/soe/api/1300000001?')).toBe(true)
    expect(signed.url).toContain('ref_text=%E5%BA%8A%E5%89%8D%E6%98%8E%E6%9C%88%E5%85%89')
    expect(signed.url.endsWith(`&signature=${encodeURIComponent(signed.signature)}`)).toBe(true)
    expect(signed.url).not.toContain('signature==')
  })

  it('换密钥或换 AppID 签名就变', () => {
    const base = buildSoeUrl({ appId: '1300000001', secretKey: 'a', params })
    expect(buildSoeUrl({ appId: '1300000001', secretKey: 'b', params }).signature).not.toBe(base.signature)
    expect(buildSoeUrl({ appId: '1399999999', secretKey: 'a', params }).signature).not.toBe(base.signature)
  })
})

describe('评测结果解析', () => {
  it('解析实测的对象形态（MatchTag）', () => {
    const result = parseSoeResult(RESULT_OBJECT, 'session-obj')
    expect(result.score).toBe(88.5)
    expect(result.accuracy).toBe(90)
    expect(result.fluency).toBe(0.92)
    expect(result.completion).toBe(0.96)
    expect(result.words).toEqual([
      { word: '床', accuracy: 95, matchTag: 0 },
      { word: '前', accuracy: 40, matchTag: 2 }
    ])
  })

  it('兼容文档里的类 JS 对象字符串（Tag）', () => {
    const result = parseSoeResult(RESULT_TEXT, 'session-1')
    expect(result.score).toBe(88.5)
    expect(result.accuracy).toBe(90)
    expect(result.words).toEqual([
      { word: '床', accuracy: 95, matchTag: 0 },
      { word: '前', accuracy: 40, matchTag: 2 }
    ])
  })

  it('没开口导致负分时收敛为 0，不出现负分', () => {
    const result = parseSoeResult(
      { SuggestedScore: -0.36, PronAccuracy: -1, PronFluency: -1, PronCompletion: 0.2, Words: [] },
      's'
    )
    expect(result.score).toBe(0)
    expect(result.accuracy).toBe(0)
    expect(result.completion).toBe(0.2)
  })

  it('引擎明确给 0 或负分时保持 0，只有缺字段才退回准确度', () => {
    expect(
      parseSoeResult(
        { SuggestedScore: 0, PronAccuracy: 95, PronFluency: 1, PronCompletion: 1, Words: [] },
        'zero'
      ).score
    ).toBe(0)
    expect(
      parseSoeResult(
        { SuggestedScore: -1, PronAccuracy: 95, PronFluency: 1, PronCompletion: 1, Words: [] },
        'negative'
      ).score
    ).toBe(0)
    expect(parseSoeResult({ PronAccuracy: 95, Words: [] }, 'missing').score).toBe(95)
  })

  it('缺字段时不抛错', () => {
    expect(parseSoeResult({}, 's').words).toEqual([])
    expect(parseSoeResult('{}', 's').score).toBe(0)
    expect(parseSoeResult(null, 's').score).toBe(0)
  })

  it('增读的「*」占位项不进 words，不会显示成读错 0 分', () => {
    const result = parseSoeResult(
      {
        SuggestedScore: 95,
        PronAccuracy: 96,
        PronFluency: 0.97,
        PronCompletion: 0.95,
        Words: [
          { Word: '径', PronAccuracy: 89, MatchTag: 0 },
          { Word: '*', PronAccuracy: 0, MatchTag: 1 },
          { Word: '寒', PronAccuracy: -1, MatchTag: 3 }
        ]
      },
      's'
    )
    expect(result.words).toEqual([
      { word: '径', accuracy: 89, matchTag: 0 },
      { word: '寒', accuracy: -1, matchTag: 3 }
    ])
  })
})

describe('录音模式评测流程', () => {
  it('握手后整段发送音频并等 final', async () => {
    const { connect, connections } = fakeConnect()
    const result = await evaluateSpeech(
      { secretId: 'AKIDtest', secretKey: 'secret', appId: '1300000001', scoreCoeff: 1.4 },
      { refText: '床前明月光， 疑是地上霜。', audio: makeWav(32_000) },
      { connect }
    )
    expect(result.score).toBe(88.5)
    expect(connections).toHaveLength(1)
    expect(connections[0].sent).toHaveLength(2)
    expect(Buffer.isBuffer(connections[0].sent[0])).toBe(true)
    expect(connections[0].sent[1]).toBe(JSON.stringify({ type: 'end' }))
  })

  it('地址参数：段落模式、中文引擎、录音模式、去空格的诗文', async () => {
    let seen = ''
    const { connect } = fakeConnect({ onUrl: (url) => (seen = url) })
    await evaluateSpeech(
      { secretId: 'AKIDtest', secretKey: 'secret', appId: '1300000001', scoreCoeff: 1.4 },
      { refText: '床前明月光， 疑是地上霜。', audio: makeWav(32_000) }
    , { connect })
    const query = decodeURIComponent(seen.split('?')[1] ?? '')
    expect(query).toContain('eval_mode=2')
    expect(query).toContain('server_engine_type=16k_zh')
    expect(query).toContain('rec_mode=1')
    expect(query).toContain('voice_format=1')
    expect(query).toContain('score_coeff=1.4')
    expect(query).toContain('ref_text=床前明月光，疑是地上霜。')
    expect(query).toMatch(/signature=.+/)
  })

  it('缺 AppID 时直接报配置错误，不发请求', async () => {
    const { connect, connections } = fakeConnect()
    await expect(
      evaluateSpeech(
        { secretId: 'AKIDtest', secretKey: 'secret', appId: '' },
        { refText: '静夜思', audio: makeWav(1000) },
        { connect }
      )
    ).rejects.toMatchObject({ code: 'NotConfigured' })
    expect(connections).toHaveLength(0)
  })

  it('采样率不是 16k 时报 BadAudio', async () => {
    const audio = makeWav(1000)
    audio.writeUInt32LE(44_100, 24)
    await expect(
      evaluateSpeech(
        { secretId: 'a', secretKey: 'b', appId: '1300000001' },
        { refText: '静夜思', audio }
      )
    ).rejects.toMatchObject({ code: 'BadAudio' })
  })

  it(`超过 ${MAX_AUDIO_SECONDS} 秒报 TooLong`, async () => {
    const audio = makeWav(Math.ceil((MAX_AUDIO_SECONDS + 5) * 32_000))
    await expect(
      evaluateSpeech(
        { secretId: 'a', secretKey: 'b', appId: '1300000001' },
        { refText: '静夜思', audio }
      )
    ).rejects.toMatchObject({ code: 'TooLong' })
  })

  it('资源包耗尽这类错误码转成人话', async () => {
    const { connect } = fakeConnect({ failWith: 4004 })
    await expect(
      evaluateSpeech(
        { secretId: 'a', secretKey: 'b', appId: '1300000001' },
        { refText: '静夜思', audio: makeWav(32_000) },
        { connect }
      )
    ).rejects.toMatchObject({ code: '4004', retryable: false })
    expect(soeCodeMessage(4004)).toContain('资源包')
    expect(soeCodeMessage(4003)).toContain('开通')
    expect(soeCodeMessage(5002)).toContain('忙')
  })

  it('等不到结果会超时且可重试', async () => {
    const { connect } = fakeConnect({ timeoutMessage: true })
    await expect(
      evaluateSpeech(
        { secretId: 'a', secretKey: 'b', appId: '1300000001' },
        { refText: '静夜思', audio: makeWav(32_000) },
        { connect, timeoutMs: 30 }
      )
    ).rejects.toMatchObject({ code: 'Timeout', retryable: true })
  })

  it('只有 final 没有 result 时算失败', async () => {
    const { connect } = fakeConnect({ messages: [{ code: 0 }, { code: 0, final: 1 }] })
    await expect(
      evaluateSpeech(
        { secretId: 'a', secretKey: 'b', appId: '1300000001' },
        { refText: '静夜思', audio: makeWav(32_000) },
        { connect }
      )
    ).rejects.toMatchObject({ code: 'EvaluateFailed' })
  })

  it('解析 WAV 头与时长', () => {
    const audio = makeWav(48_000)
    expect(readWavInfo(audio)).toEqual({ sampleRate: 16_000, channels: 1, bits: 16 })
    expect(wavDurationSeconds(audio)).toBeCloseTo(1.5, 5)
    expect(readWavInfo(Buffer.from('not a wav'))).toBeNull()
  })
})

describe('语音评测接口', () => {
  it('未配对设备不能查询状态', async () => {
    const app = await createApp()
    const response = await app.inject({ method: 'GET', url: '/v1/speech/status' })
    expect(response.statusCode).toBe(401)
  })

  it('服务端没配密钥时状态为未启用', async () => {
    const app = await createApp()
    const token = await pairMobile(app)
    const response = await app.inject({
      method: 'GET',
      url: '/v1/speech/status',
      headers: { authorization: `Bearer ${token}` }
    })
    expect(response.statusCode).toBe(200)
    const body = response.json() as { enabled: boolean; configured: boolean; passScore: number }
    expect(body.enabled).toBe(false)
    expect(body.configured).toBe(false)
    expect(body.passScore).toBe(90)
  })

  it('没配密钥时评测返回 503 并说明原因', async () => {
    const app = await createApp()
    const token = await pairMobile(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/speech/poem-eval',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      payload: { refText: '床前明月光疑是地上霜', audio: makeWav(32_000).toString('base64') }
    })
    expect(response.statusCode).toBe(503)
    expect((response.json() as { code: string }).code).toBe('speech_not_configured')
  })

  it('已配置时坏音频不会打到腾讯云，直接返回 502 BadAudio', async () => {
    const app = await createApp(true)
    const token = await pairMobile(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/speech/poem-eval',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      payload: { refText: '床前明月光疑是地上霜', audio: Buffer.alloc(64_000, 0x41).toString('base64') }
    })
    expect(response.statusCode).toBe(502)
    const body = response.json() as { code: string; ok: boolean }
    expect(body.ok).toBe(false)
    expect(body.code).toBe('BadAudio')
  })

  it('原文超过 120 字返回 400', async () => {
    const app = await createApp(true)
    const token = await pairMobile(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/speech/poem-eval',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      payload: { refText: '诗'.repeat(121), audio: makeWav(32_000).toString('base64') }
    })
    expect(response.statusCode).toBe(400)
  })
})
