import { EventEmitter } from 'node:events'
import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { buildAsrStreamUrl, buildHotwordList, createAsrStreamRelay, parseHotwordsQuery } from '../src/voice/asrStream.js'

/** 极简假 socket：只需要 on/send/close/readyState 就能喂满 relay 的用法 */
class FakeSocket extends EventEmitter {
  readyState = 1
  readonly sent: (Buffer | string)[] = []
  closed = false

  send(data: Buffer | string): void {
    this.sent.push(data)
  }

  close(): void {
    this.closed = true
    this.readyState = 3
    this.emit('close')
  }

  /* 模拟腾讯云回包 */
  reply(payload: unknown): void {
    this.emit('message', Buffer.from(JSON.stringify(payload), 'utf8'))
  }
}

const creds = { appId: '1300000000', secretId: 'AKIDtest', secretKey: 'SECRETtest' }

function parseUrl(url: string) {
  const parsed = new URL(url)
  const params = new Map(parsed.searchParams.entries())
  return { parsed, params }
}

describe('腾讯云实时识别 V2 签名', () => {
  it('参数按字典序排、签名能被同一份 secret 复算出来', () => {
    const url = buildAsrStreamUrl({ ...creds, timestamp: 1700000000, nonce: 123456 })
    const { parsed, params } = parseUrl(url)

    expect(parsed.protocol).toBe('wss:')
    expect(parsed.hostname).toBe('asr.cloud.tencent.com')
    expect(parsed.pathname).toBe('/asr/v2/1300000000')
    expect(params.get('engine_model_type')).toBe('16k_zh')
    expect(params.get('voice_format')).toBe('1')
    expect(params.get('needvad')).toBe('1')
    // expired 必须是「过期时刻」，腾讯云按绝对时间戳校验，传 60 会直接报签名过期
    expect(params.get('expired')).toBe('1700000060')
    expect(Number(params.get('expired'))).toBeGreaterThan(Number(params.get('timestamp')))

    // 复算：去掉 signature 的那段原文再做一次 HmacSHA1
    const signPath = url.slice('wss://'.length).split('&signature=')[0]!
    const expected = createHmac('sha1', creds.secretKey).update(signPath).digest('base64')
    expect(params.get('signature')).toBe(expected)

    const order = [...params.keys()].filter((key) => key !== 'signature')
    expect(order).toEqual([...order].sort())
  })

  it('缺少 AppID 或密钥直接报 NotConfigured，不带病拼 URL', () => {
    expect(() => buildAsrStreamUrl({ ...creds, appId: '' })).toThrowError(/AppID/)
    expect(() => buildAsrStreamUrl({ ...creds, secretKey: '' })).toThrowError(/SecretId/)
  })

  it('额外参数（热词、静音时长）能带上且不破坏签名', () => {
    const url = buildAsrStreamUrl({
      ...creds,
      timestamp: 1700000000,
      nonce: 42,
      extra: { vad_silence_time: 800, filter_dirty: 1 }
    })
    expect(url).toContain('vad_silence_time=800')
    expect(url).toContain('filter_dirty=1')
    const { params } = parseUrl(url)
    const signPath = url.slice('wss://'.length).split('&signature=')[0]!
    expect(params.get('signature')).toBe(createHmac('sha1', creds.secretKey).update(signPath).digest('base64'))
  })
})

describe('临时热词表', () => {
  it('拼成「词|权重」，重词去重，去掉会拆坏表的空格和分隔符', () => {
    const list = buildHotwordList(['亲子阅读', ' 勋章 ', '勋章', '口,算', '倒计时'], 10)
    expect(list).toBe('亲子阅读|10,勋章|10,口算|10,倒计时|10')
  })

  it('单个热词截到 10 个汉字，权重夹在 1–11，最多 128 个', () => {
    const long = buildHotwordList(['一二三四五六七八九十一二'], 99)
    expect(long).toBe('一二三四五六七八九十|11')

    const many = buildHotwordList(Array.from({ length: 200 }, (_, i) => `词${i}`))
    expect(many.split(',')).toHaveLength(128)
  })

  it('热词带进建连 URL 且不破坏签名', () => {
    const url = buildAsrStreamUrl({
      ...creds,
      timestamp: 1700000000,
      nonce: 7,
      hotwords: ['亲子阅读', '勋章']
    })
    const { params } = parseUrl(url)
    expect(params.get('hotword_list')).toBe('亲子阅读|10,勋章|10')
    const signPath = url.slice('wss://'.length).split('&signature=')[0]!
    expect(params.get('signature')).toBe(createHmac('sha1', creds.secretKey).update(signPath).digest('base64'))
  })

  it('没有热词就不带这个参数', () => {
    const url = buildAsrStreamUrl({ ...creds, timestamp: 1700000000, nonce: 7, hotwords: [] })
    expect(url).not.toContain('hotword_list')
  })
})

describe('热词查询参数', () => {
  it('逗号拆分、去空白、丢空项，最多 64 个', () => {
    expect(parseHotwordsQuery(' 亲子阅读 , ,勋章,')).toEqual(['亲子阅读', '勋章'])
    expect(parseHotwordsQuery(undefined)).toEqual([])
    expect(parseHotwordsQuery(['a'])).toEqual([])
    expect(parseHotwordsQuery(Array.from({ length: 100 }, (_, i) => `词${i}`).join(','))).toHaveLength(64)
  })
})

describe('实时识别代理', () => {
  it('中间结果回 partial，final 回 final 并收尾', () => {
    const socket = new FakeSocket()
    const partials: string[] = []
    const finals: string[] = []
    const relay = createAsrStreamRelay({
      credentials: creds,
      socketFactory: () => socket as never,
      onPartial: (text) => partials.push(text),
      onFinal: (text) => finals.push(text)
    })

    socket.reply({ code: 0, final: 0, result: { voice_text_str: '我今天', index: 0 } })
    socket.reply({ code: 0, final: 0, result: { voice_text_str: '我今天读完英语了', index: 1 } })
    socket.reply({ code: 0, final: 1, result: { voice_text_str: '我今天读完英语了。', index: 2 } })

    expect(partials).toEqual(['我今天', '我今天读完英语了'])
    expect(finals).toEqual(['我今天读完英语了。'])
    // 拿到 final 之后不再往上游发音频
    relay.send(Buffer.alloc(1280))
    expect(socket.sent).toHaveLength(0)
    expect(relay.url).toContain('wss://asr.cloud.tencent.com/asr/v2/')
  })

  it('上游报错转成 VoiceError 回调，且不再重复报', () => {
    const socket = new FakeSocket()
    const errors: string[] = []
    createAsrStreamRelay({
      credentials: creds,
      socketFactory: () => socket as never,
      onError: (error) => errors.push(error.code)
    })
    socket.reply({ code: 4002, message: '鉴权失败' })
    socket.reply({ code: 4003, message: '还有一条错误' })
    expect(errors).toEqual(['AsrStreamFailed'])
  })

  it('代理把热词带进上游 URL', () => {
    const socket = new FakeSocket()
    const relay = createAsrStreamRelay({
      credentials: creds,
      hotwords: ['亲子阅读', '勋章'],
      socketFactory: () => socket as never
    })
    expect(new URL(relay.url).searchParams.get('hotword_list')).toBe('亲子阅读|10,勋章|10')
  })

  it('音频按二进制原样转发', () => {
    const socket = new FakeSocket()
    const relay = createAsrStreamRelay({ credentials: creds, socketFactory: () => socket as never })
    const chunk = Buffer.alloc(1280, 7)
    relay.send(chunk)
    relay.finish()
    expect(socket.sent[0]).toBe(chunk)
    expect(typeof socket.sent[1]).toBe('string')
    expect(JSON.parse(String(socket.sent[1]))).toEqual({ type: 'end' })
    relay.close()
    expect(socket.closed).toBe(true)
  })

  it('上游只给中间结果不给 final 时，用最后一句收尾（别让孩子白说一遍）', async () => {
    const socket = new FakeSocket()
    const finals: string[] = []
    const errors: string[] = []
    const relay = createAsrStreamRelay({
      credentials: creds,
      socketFactory: () => socket as never,
      finalFallbackMs: 20,
      onFinal: (text) => finals.push(text),
      onError: (error) => errors.push(error.code)
    })
    socket.reply({ code: 0, final: 0, result: { voice_text_str: '我想听个小故事。', index: 0 } })
    relay.finish()
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(finals).toEqual(['我想听个小故事。'])
    expect(errors).toEqual([])
  })

  it('断开时已有文字就当结果交出，一句都没听清才报错', () => {
    const socket = new FakeSocket()
    const finals: string[] = []
    const errors: string[] = []
    createAsrStreamRelay({
      credentials: creds,
      socketFactory: () => socket as never,
      onFinal: (text) => finals.push(text),
      onError: (error) => errors.push(error.code)
    })
    socket.reply({ code: 0, final: 0, result: { voice_text_str: '我读完了', index: 0 } })
    socket.close()
    expect(finals).toEqual(['我读完了'])
    expect(errors).toEqual([])

    const empty = new FakeSocket()
    const second: string[] = []
    createAsrStreamRelay({
      credentials: creds,
      socketFactory: () => empty as never,
      onError: (error) => second.push(error.code)
    })
    empty.close()
    expect(second).toEqual(['AsrStreamFailed'])
  })
})

