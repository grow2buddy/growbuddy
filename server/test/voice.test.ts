import { createHmac } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app.js'
import type { ServerConfig } from '../src/config.js'
import { hmacSha1UrlSignature, tc3Authorization } from '../src/tencent/sign.js'
import {
  VoiceError,
  concatWav,
  recognizeSentence,
  splitSentences,
  synthesizeSpeech,
  type FetchLike
} from '../src/voice/tencent.js'

/**
 * 语音对话（小芽）服务端：签名、切句、WAV 拼接、路由权限与降级提示。
 * 全部不联网：腾讯云调用走注入的假 fetch。
 */

const cleanups: (() => Promise<void>)[] = []

function makeConfig(configured = false): ServerConfig {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-voice-'))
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
      passScore: 90,
      maxSeconds: 55
    },
    voice: {
      enabled: configured,
      secretId: configured ? 'AKIDvoiceTestSecretId' : '',
      secretKey: configured ? 'voiceTestSecretKey' : '',
      appId: configured ? '1300000001' : '',
      asrEngine: '16k_zh',
      asrMaxSeconds: 55,
      ttsVoiceType: 502007,
      ttsSampleRate: 16000,
      ttsSpeed: -0.2,
      ttsVolume: 0,
      ratePerMinute: 20,
      moderation: false
    }
  }
}

async function createApp(configured = false) {
  const config = makeConfig(configured)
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
  const email = `${Math.random().toString(36).slice(2, 10)}@example.com`
  const register = await app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    payload: {
      email,
      password: 'password123',
      familyName: '语音家庭',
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
    payload: { code, deviceName: '书桌终端' }
  })
  return (pair.json() as { token: string }).token
}

/** 16k / 16bit / 单声道 WAV；dataBytes 决定时长（32000 = 1 秒） */
function makeWav(dataBytes = 32_000, sampleRate = 16_000, channels = 1): Buffer {
  const buffer = Buffer.alloc(44 + dataBytes)
  buffer.write('RIFF', 0, 'ascii')
  buffer.writeUInt32LE(36 + dataBytes, 4)
  buffer.write('WAVE', 8, 'ascii')
  buffer.write('fmt ', 12, 'ascii')
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(channels, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(sampleRate * channels * 2, 28)
  buffer.writeUInt16LE(channels * 2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36, 'ascii')
  buffer.writeUInt32LE(dataBytes, 40)
  return buffer
}

function fakeFetch(handler: (payload: Record<string, unknown>, action: string) => unknown): {
  impl: FetchLike
  calls: { action: string; version: string; payload: Record<string, unknown> }[]
} {
  const calls: { action: string; version: string; payload: Record<string, unknown> }[] = []
  const impl: FetchLike = async (_url, init) => {
    const action = init.headers['X-TC-Action'] ?? ''
    const version = init.headers['X-TC-Version'] ?? ''
    const payload = JSON.parse(init.body) as Record<string, unknown>
    calls.push({ action, version, payload })
    const body = handler(payload, action)
    return { ok: true, status: 200, text: async () => JSON.stringify(body) }
  }
  return { impl, calls }
}

describe('腾讯云签名', () => {
  it('TC3 授权头格式固定，且同输入同签名', () => {
    const params = {
      secretId: 'AKIDtest',
      secretKey: 'secret',
      service: 'asr',
      host: 'asr.tencentcloudapi.com',
      action: 'SentenceRecognition',
      version: '2019-06-14',
      payload: '{"a":1}',
      timestamp: 1_700_000_000
    }
    const header = tc3Authorization(params)
    expect(header).toMatch(
      /^TC3-HMAC-SHA256 Credential=AKIDtest\/2023-11-14\/asr\/tc3_request, SignedHeaders=content-type;host;x-tc-action, Signature=[0-9a-f]{64}$/
    )
    expect(tc3Authorization(params)).toBe(header)
    expect(tc3Authorization({ ...params, payload: '{"a":2}' })).not.toBe(header)
  })

  it('HmacSHA1 签名做 URL 编码', () => {
    const raw = 'asr.cloud.tencent.com/asr/v2/1300000001?engine_model_type=16k_zh'
    const signature = hmacSha1UrlSignature('secret', raw)
    const expected = encodeURIComponent(createHmac('sha1', 'secret').update(raw).digest('base64'))
    expect(signature).toBe(expected)
    // `+`、`=`、`/` 都必须编码，否则服务端验签失败
    expect(signature).not.toMatch(/[+/=]/)
  })
})

describe('一句话识别', () => {
  const credentials = { secretId: 'AKID', secretKey: 'secret', appId: '1300000001' }

  it('正常识别返回文本与耗时', async () => {
    const { impl, calls } = fakeFetch(() => ({
      Response: { Result: '我读完书了', AudioDuration: 1200, RequestId: 'req-1' }
    }))
    const result = await recognizeSentence({ credentials, audio: makeWav(), fetchImpl: impl })
    expect(result.text).toBe('我读完书了')
    expect(result.requestId).toBe('req-1')
    expect(calls[0]?.action).toBe('SentenceRecognition')
    expect(calls[0]?.payload.EngSerViceType).toBe('16k_zh')
    expect(calls[0]?.payload.VoiceFormat).toBe('wav')
    expect(calls[0]?.payload.FilterModal).toBe(1)
  })

  it('热词按「词|权重」拼给腾讯云', async () => {
    const { impl, calls } = fakeFetch(() => ({ Response: { Result: '安安打卡' } }))
    await recognizeSentence({
      credentials,
      audio: makeWav(),
      hotwords: ['安安', '跳绳', ''],
      hotwordWeight: 10,
      fetchImpl: impl
    })
    expect(calls[0]?.payload.HotwordList).toBe('安安|10,跳绳|10')
  })

  it('非 16k 单声道直接拒绝，不打腾讯云', async () => {
    const { impl, calls } = fakeFetch(() => ({ Response: { Result: 'x' } }))
    await expect(
      recognizeSentence({ credentials, audio: makeWav(32_000, 24_000), fetchImpl: impl })
    ).rejects.toMatchObject({ code: 'BadAudio' })
    expect(calls).toHaveLength(0)
  })

  it('超时长的录音直接拒绝', async () => {
    const { impl } = fakeFetch(() => ({ Response: { Result: 'x' } }))
    // 70 秒
    await expect(
      recognizeSentence({ credentials, audio: makeWav(70 * 32_000), maxSeconds: 55, fetchImpl: impl })
    ).rejects.toMatchObject({ code: 'TooLong' })
  })

  it('未配置密钥时给中文提示', async () => {
    await expect(
      recognizeSentence({ credentials: { secretId: '', secretKey: '', appId: '' }, audio: makeWav() })
    ).rejects.toBeInstanceOf(VoiceError)
  })

  it('欠费 / 未开通错误码翻成中文', async () => {
    const { impl } = fakeFetch(() => ({
      Response: { Error: { Code: 'FailedOperation.InsufficientBalance', Message: 'balance' } }
    }))
    await expect(recognizeSentence({ credentials, audio: makeWav(), fetchImpl: impl })).rejects.toMatchObject({
      code: 'FailedOperation.InsufficientBalance',
      message: expect.stringContaining('欠费')
    })
  })
})

describe('语音合成', () => {
  const credentials = { secretId: 'AKID', secretKey: 'secret', appId: '1300000001' }

  it('长句按标点切分，每段不超过上限', () => {
    const text = '今天已经读完英语了。还有跳绳没打卡！要不要现在去跳？'
    const parts = splitSentences(text, 12)
    expect(parts.length).toBeGreaterThan(1)
    expect(parts.every((part) => part.length <= 12)).toBe(true)
    expect(parts.join('')).toContain('跳绳')
  })

  it('合成返回 WAV，采样率与音色按参数下发', async () => {
    const wav = makeWav(3200)
    const { impl, calls } = fakeFetch(() => ({ Response: { Audio: wav.toString('base64'), RequestId: 'tts-1' } }))
    const result = await synthesizeSpeech({
      credentials,
      text: '打卡成功',
      voiceType: 502007,
      sampleRate: 16000,
      fetchImpl: impl
    })
    expect(result.wav.subarray(0, 4).toString('ascii')).toBe('RIFF')
    expect(calls[0]?.payload.VoiceType).toBe(502007)
    expect(calls[0]?.payload.SampleRate).toBe(16000)
    expect(calls[0]?.payload.Codec).toBe('wav')
  })

  it('TTS 走 tts 服务 2019-08-23 版本（2017-12-29 线上会报 InvalidAction）', async () => {
    const wav = makeWav(3200)
    const { impl, calls } = fakeFetch(() => ({ Response: { Audio: wav.toString('base64'), RequestId: 'tts-2' } }))
    await synthesizeSpeech({ credentials, text: '我想听个故事', fetchImpl: impl })
    expect(calls[0]?.action).toBe('TextToVoice')
    expect(calls[0]?.version).toBe('2019-08-23')
  })

  it('没有音频字段时报 Upstream', async () => {
    const { impl } = fakeFetch(() => ({ Response: {} }))
    await expect(synthesizeSpeech({ credentials, text: '你好', fetchImpl: impl })).rejects.toMatchObject({
      code: 'Upstream'
    })
  })

  it('多段 WAV 拼成一段，头部长度正确', () => {
    const merged = concatWav([makeWav(3200), makeWav(1600)])
    expect(merged.readUInt32LE(4)).toBe(merged.length - 8)
    expect(merged.readUInt32LE(40)).toBe(4800)
  })
})

describe('语音对话路由', () => {
  it('未配对设备访问返回 401', async () => {
    const app = await createApp(true)
    const status = await app.inject({ method: 'GET', url: '/v1/voice/status' })
    expect(status.statusCode).toBe(401)
  })

  it('状态接口回显配置来源与参数', async () => {
    const app = await createApp(true)
    const token = await pairMobile(app)
    const response = await app.inject({
      method: 'GET',
      url: '/v1/voice/status',
      headers: { authorization: `Bearer ${token}` }
    })
    const body = response.json() as {
      ok: boolean
      enabled: boolean
      source: string
      ttsVoiceType: number
      asrEngine: string
    }
    expect(body.ok).toBe(true)
    expect(body.enabled).toBe(true)
    expect(body.source).toBe('env')
    expect(body.ttsVoiceType).toBe(502007)
    expect(body.asrEngine).toBe('16k_zh')
  })

  it('未配置时返回 503 与中文提示', async () => {
    const app = await createApp(false)
    const token = await pairMobile(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/voice/asr',
      headers: { authorization: `Bearer ${token}` },
      payload: { audio: makeWav().toString('base64') }
    })
    expect(response.statusCode).toBe(503)
    expect((response.json() as { code: string }).code).toBe('NotConfigured')
  })

  it('没带录音返回 400', async () => {
    const app = await createApp(true)
    const token = await pairMobile(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/voice/asr',
      headers: { authorization: `Bearer ${token}` },
      payload: {}
    })
    expect(response.statusCode).toBe(400)
  })

  it('TTS 缺文本返回 400', async () => {
    const app = await createApp(true)
    const token = await pairMobile(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/voice/tts',
      headers: { authorization: `Bearer ${token}` },
      payload: { text: '   ' }
    })
    expect(response.statusCode).toBe(400)
  })
})

