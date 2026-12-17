import { afterEach, describe, expect, it, vi } from 'vitest'
import WebSocket from 'ws'
import { createVoiceBrain } from './brain.js'
import { DEFAULT_SETTINGS } from '../../renderer/src/lib/seed'
import {
  AUDIO_RATE,
  MAX_AUDIO_FRAME_SAMPLES,
  ProtocolError,
  parseClientMessage
} from './protocol.js'
import { buildWav, pcmOfWav, readWavInfo, resamplePcm, rmsOf, slicePcm } from './audio.js'
import { TtsCache } from './ttsCache.js'
import { TurnError, runTurn, type TurnDeps } from './pipeline.js'
import { SpeechError } from '../../shared/speech/provider'
import { startVoiceServer, type VoiceServerHandle } from './server.js'
import { VoiceBridge } from './index.js'
import { buildVoicePrompt, createVoiceReplier } from './chat.js'
import type { AiChatRequest, AppData } from '../../shared/types'

const cleanups: (() => Promise<void> | void)[] = []

afterEach(async () => {
  while (cleanups.length) {
    const cleanup = cleanups.pop()
    if (cleanup) await cleanup()
  }
})

/** 造一段 16k 单声道 PCM；amplitude=0 是全静音 */
function pcm(ms: number, amplitude = 1200, rate = AUDIO_RATE): Buffer {
  const samples = Math.round((rate * ms) / 1000)
  const buffer = Buffer.alloc(samples * 2)
  for (let i = 0; i < samples; i++) {
    // 220Hz 正弦，够让 rms 超过静音阈值，也不至于削波
    buffer.writeInt16LE(Math.round(amplitude * Math.sin((2 * Math.PI * 220 * i) / rate)), i * 2)
  }
  return buffer
}

function deps(overrides: Partial<TurnDeps> = {}): TurnDeps {
  return {
    transcribe: async () => '我今天读完英语了',
    reply: async () => ({ text: '太棒了，给你记一颗星', emotion: 'happy' }),
    synthesize: async (text) => buildWav(pcm(Math.max(100, text.length * 10)), AUDIO_RATE),
    ...overrides
  }
}

describe('协议', () => {
  it('解析 hello / listen / abort / ping', () => {
    expect(parseClientMessage('{"type":"hello","version":1,"deviceId":"A669F4"}')).toEqual({
      type: 'hello',
      version: 1,
      deviceId: 'A669F4',
      deviceCode: undefined,
      fw: undefined,
      caps: []
    })
    expect(parseClientMessage('{"type":"listen","state":"start"}')).toEqual({ type: 'listen', state: 'start' })
    expect(parseClientMessage('{"type":"abort"}')).toEqual({ type: 'abort' })
    expect(parseClientMessage('{"type":"ping","ts":5}')).toEqual({ type: 'ping', ts: 5 })
  })

  it('非法报文给出具体错误码', () => {
    const codeOf = (raw: string): string => {
      try {
        parseClientMessage(raw)
        return 'no-throw'
      } catch (error) {
        return error instanceof ProtocolError ? error.code : 'other-error'
      }
    }
    expect(() => parseClientMessage('not json')).toThrowError(ProtocolError)
    expect(codeOf('not json')).toBe('BadJson')
    expect(codeOf('{"type":"listen","state":"pause"}')).toBe('BadListen')
    expect(codeOf('{"type":"hello","version":1}')).toBe('BadHello')
    expect(codeOf('{"type":"hello","version":1,"deviceId":"bad id!"}')).toBe('BadHello')
    expect(codeOf('{"type":"unknown"}')).toBe('UnknownType')
  })

  it('终端请求播报（speak）必须带文本', () => {
    expect(parseClientMessage('{"type":"speak","text":"该写作业了"}')).toEqual({
      type: 'speak',
      text: '该写作业了'
    })
    expect(() => parseClientMessage('{"type":"speak"}')).toThrowError(ProtocolError)
  })
})

describe('音频工具', () => {
  it('WAV 打包与解析对称', () => {
    const source = pcm(200)
    const wav = buildWav(source, AUDIO_RATE)
    const info = readWavInfo(wav)
    expect(info).toMatchObject({ sampleRate: 16_000, channels: 1, bits: 16, dataLength: source.length })
    expect(pcmOfWav(wav).pcm.equals(source)).toBe(true)
  })

  it('24k 重采样到 16k：长度按 2/3 收缩', () => {
    const source = pcm(300, 1200, 24_000)
    const out = resamplePcm(source, 24_000, 16_000)
    expect(out.length / 2).toBe(4800)
    expect(rmsOf(out)).toBeGreaterThan(300)
  })

  it('分帧不超过 200ms', () => {
    const frames = slicePcm(pcm(450), MAX_AUDIO_FRAME_SAMPLES)
    expect(frames.length).toBe(3)
    expect(frames[1]!.length).toBe(MAX_AUDIO_FRAME_SAMPLES * 2)
    expect(frames[2]!.length).toBeLessThanOrEqual(MAX_AUDIO_FRAME_SAMPLES * 2)
  })
})

describe('话术缓存', () => {
  it('超过上限按 LRU 淘汰，命中会刷新顺序', () => {
    const cache = new TtsCache({ maxEntries: 2 })
    cache.set('a', Buffer.alloc(10, 1))
    cache.set('b', Buffer.alloc(10, 2))
    expect(cache.get('a')).not.toBeNull()
    cache.set('c', Buffer.alloc(10, 3))
    // b 最久未用，被淘汰
    expect(cache.get('b')).toBeNull()
    expect(cache.get('a')).not.toBeNull()
    expect(cache.stats()).toMatchObject({ entries: 2, hits: 2, misses: 1 })
  })

  it('按字节上限淘汰', () => {
    const cache = new TtsCache({ maxEntries: 100, maxBytes: 25 })
    cache.set('a', Buffer.alloc(10))
    cache.set('b', Buffer.alloc(10))
    cache.set('c', Buffer.alloc(10))
    expect(cache.stats().bytes).toBeLessThanOrEqual(25)
  })
})

describe('一轮对话', () => {
  it('太短的录音直接拒绝', async () => {
    await expect(runTurn(pcm(100), deps())).rejects.toMatchObject({ code: 'TooShort' })
  })

  it('静音检测拦住空录音，不花钱送识别', async () => {
    let called = false
    const d = deps({
      transcribe: async () => {
        called = true
        return 'x'
      }
    })
    await expect(runTurn(pcm(1200, 0), d)).rejects.toMatchObject({ code: 'NoSpeech' })
    expect(called).toBe(false)
  })

  it('识别结果只有标点时不进模型', async () => {
    let replied = false
    const d = deps({
      transcribe: async () => '。。。',
      reply: async () => {
        replied = true
        return { text: 'x' }
      }
    })
    await expect(runTurn(pcm(1200), d)).rejects.toMatchObject({ code: 'NoSpeech' })
    expect(replied).toBe(false)
  })

  it('正常一轮：输出 16k PCM', async () => {
    const result = await runTurn(pcm(1200), deps())
    expect(result.transcript).toBe('我今天读完英语了')
    expect(result.emotion).toBe('happy')
    expect(result.pcm.length).toBeGreaterThan(0)
    expect(rmsOf(result.pcm)).toBeGreaterThan(100)
  })

  it('回应文本超长按 120 字裁掉', async () => {
    const long = '好'.repeat(400)
    const result = await runTurn(pcm(1200), deps({ reply: async () => ({ text: long }) }))
    expect(result.reply.length).toBe(120)
  })

  it('空回应报 EmptyReply', async () => {
    await expect(runTurn(pcm(1200), deps({ reply: async () => ({ text: '  ' }) }))).rejects.toMatchObject({
      code: 'EmptyReply'
    })
  })
})

describe('会话状态机', () => {
  function fakeSocket() {
    const texts: Record<string, unknown>[] = []
    const binaries: Buffer[] = []
    return {
      texts,
      binaries,
      socket: {
        send: (text: string) => texts.push(JSON.parse(text) as Record<string, unknown>),
        sendBinary: (data: Buffer) => binaries.push(data),
        close: () => undefined
      }
    }
  }

  async function sessionWith(d: TurnDeps, options: { maxUtteranceMs?: number } = {}) {
    const { VoiceSession } = await import('./session.js')
    const capture = fakeSocket()
    const session = new VoiceSession({
      sessionId: 's1',
      deviceId: 'A669F4',
      socket: capture.socket,
      deps: d,
      maxUtteranceMs: options.maxUtteranceMs
    })
    return { session, capture }
  }

  const waitFor = async (predicate: () => boolean, timeoutMs = 2000) => {
    const started = Date.now()
    while (!predicate()) {
      if (Date.now() - started > timeoutMs) throw new Error('等待超时')
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
  }

  it('hello 后下发 ready，listen stop 走完一整轮', async () => {
    const { session, capture } = await sessionWith(deps())
    expect(capture.texts[0]).toMatchObject({ type: 'ready', audio: { rate: 16_000 } })

    session.handleMessage({ type: 'listen', state: 'start' })
    session.handleBinary(pcm(200))
    session.handleBinary(pcm(200))
    session.handleBinary(pcm(200))
    session.handleMessage({ type: 'listen', state: 'stop' })

    await waitFor(() => capture.texts.some((item) => item.type === 'tts' && item.state === 'stop'))
    const types = capture.texts.map((item) => item.type)
    expect(types).toEqual(['ready', 'state', 'state', 'state', 'stt', 'reply', 'state', 'tts', 'tts', 'state'])
    expect(capture.binaries.length).toBeGreaterThan(0)
    expect(session.currentState).toBe('idle')
  })

  it('播放中 abort 立刻停手，剩余音频不再下发', async () => {
    const { session, capture } = await sessionWith(deps({ synthesize: async () => buildWav(pcm(3000), AUDIO_RATE) }))
    session.handleMessage({ type: 'listen', state: 'start' })
    session.handleBinary(pcm(200))
    session.handleBinary(pcm(200))
    session.handleMessage({ type: 'listen', state: 'stop' })
    await waitFor(() => capture.binaries.length > 0)
    session.abort()
    const atAbort = capture.binaries.length
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(capture.binaries.length).toBe(atAbort)
    expect(session.currentState).toBe('idle')
  })

  it('终端请电脑端播报（speak）→ notify 起止 + 音频', async () => {
    const { session, capture } = await sessionWith(deps({ synthesize: async () => buildWav(pcm(240), AUDIO_RATE) }))
    session.handleMessage({ type: 'speak', text: '该写作业了' })

    await waitFor(() => capture.texts.some((item) => item.type === 'notify' && item.state === 'stop'))
    const start = capture.texts.find((item) => item.type === 'notify' && item.state === 'start')
    expect(start).toMatchObject({ type: 'notify', state: 'start', text: '该写作业了' })
    expect(capture.binaries.length).toBeGreaterThan(0)
    expect(session.currentState).toBe('idle')
  })

  it('对话进行中来的提醒优先：掐掉这一轮再播', async () => {
    const gate: { release: () => void } = { release: () => undefined }
    const opened = new Promise<void>((resolve) => {
      gate.release = resolve
    })
    const { session, capture } = await sessionWith(
      deps({
        reply: async () => {
          await opened
          return { text: '好的' }
        },
        synthesize: async () => buildWav(pcm(100), AUDIO_RATE)
      })
    )
    session.handleMessage({ type: 'listen', state: 'start' })
    session.handleBinary(pcm(200))
    session.handleBinary(pcm(200))
    session.handleMessage({ type: 'listen', state: 'stop' })
    await waitFor(() => session.currentState === 'thinking')

    session.handleMessage({ type: 'speak', text: '该写作业了' })
    await waitFor(() => capture.texts.some((item) => item.type === 'notify' && item.state === 'stop'))
    gate.release()
    await new Promise((resolve) => setTimeout(resolve, 40))
    // 被打断那一轮不能再下发 reply / tts，否则终端会先播说话再播提醒
    expect(capture.texts.some((item) => item.type === 'reply')).toBe(false)
    expect(capture.texts.some((item) => item.type === 'tts')).toBe(false)
  })

  it('上行超 15 秒自动截断并提示', async () => {
    const { session, capture } = await sessionWith(deps())
    session.handleMessage({ type: 'listen', state: 'start' })
    for (let i = 0; i < 90; i++) session.handleBinary(pcm(200))
    await waitFor(() => capture.texts.some((item) => item.code === 'TooLong'))
    expect(capture.texts.some((item) => item.code === 'TooLong')).toBe(true)
  })

  it('处理中再次按下回 Busy，不并发两轮', async () => {
    const gate: { release: () => void } = { release: () => undefined }
    const opened = new Promise<void>((resolve) => {
      gate.release = resolve
    })
    const { session, capture } = await sessionWith(
      deps({
        reply: async () => {
          await opened
          return { text: '好的' }
        }
      })
    )
    session.handleMessage({ type: 'listen', state: 'start' })
    session.handleBinary(pcm(200))
    session.handleBinary(pcm(200))
    session.handleMessage({ type: 'listen', state: 'stop' })
    await waitFor(() => session.currentState === 'thinking')
    session.handleMessage({ type: 'listen', state: 'start' })
    expect(capture.texts.some((item) => item.code === 'Busy')).toBe(true)
    gate.release()
    await waitFor(() => session.currentState === 'idle')
  })

  describe('真机场景走完整会话', () => {
    const NOW = '2026-12-16T19:30:00+08:00'
    const scene = () =>
      ({
        children: [{ id: 'c1', name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-12-01T00:00:00.000Z' }],
        activities: [
          { id: 'a1', name: '户外运动', emoji: '🏃', category: 'sport', type: 'behavior', weeklyGoal: 5 }
        ],
        goals: [],
        checkins: [],
        ledger: [],
        rules: [],
        awards: [],
        rewards: [],
        redemptions: [],
        timers: [],
        timerPresets: [],
        medalAdjustments: [],
        settings: { ...DEFAULT_SETTINGS, checkin: { enabled: false, weekdayStart: '18:00' } },
        activeChildId: 'c1',
        memories: [],
        assistantTasks: [],
        taskRuns: [],
        insights: []
      }) as unknown as AppData

    const permissive = {
      check: () => ({ action: 'ok', reply: '' }),
      filterReply: (text: string) => text
    } as never

    async function speakWithBrain(
      transcript: string,
      speaker: { status: 'match' | 'unsure' | 'none'; childId: string | null; score: number }
    ) {
      const chatSpy = vi.fn(async () => ({ ok: true, text: '{"say":"我在"}' }))
      const brain = createVoiceBrain({
        getData: scene,
        chat: chatSpy,
        now: () => new Date(NOW),
        childMode: permissive
      })
      const { session, capture } = await sessionWith(
        deps({
          transcribe: async () => transcript,
          reply: (text, guess) => brain.reply('A669F4', text, guess),
          identify: async () => speaker as never,
          synthesize: async () => buildWav(pcm(200), AUDIO_RATE)
        })
      )
      session.handleMessage({ type: 'listen', state: 'start' })
      session.handleBinary(pcm(200))
      session.handleBinary(pcm(200))
      session.handleMessage({ type: 'listen', state: 'stop' })
      await waitFor(() => capture.texts.some((item) => item.type === 'tts' && item.state === 'stop'))
      return { capture, chatSpy }
    }

    it('「退出」：只回一句告别，不发「你是小满吗」', async () => {
      const { capture, chatSpy } = await speakWithBrain('退出。', { status: 'unsure', childId: 'c1', score: 0.6 })
      const reply = capture.texts.find((item) => item.type === 'reply')
      expect(String(reply?.text)).toContain('安静')
      expect(capture.texts.some((item) => String(item.text ?? '').includes('你是'))).toBe(false)
      expect(chatSpy).not.toHaveBeenCalled()
    })

    it('问今天有哪些打卡：回话来自本地，项目名正确', async () => {
      const { capture, chatSpy } = await speakWithBrain('今天有哪些打卡？', {
        status: 'match',
        childId: 'c1',
        score: 0.82
      })
      const reply = capture.texts.find((item) => item.type === 'reply')
      expect(String(reply?.text)).toContain('户外运动')
      expect(chatSpy).not.toHaveBeenCalled()
    })
  })
})

describe('WS 服务', () => {
  async function startServer(
    overrides: {
      authorize?: (hello: { deviceId: string }, remote: string, token: string) => boolean
      deps?: TurnDeps
      log?: (event: string, data?: Record<string, unknown>) => void
    } = {}
  ) {
    const handle: VoiceServerHandle = await startVoiceServer({
      port: 0,
      host: '127.0.0.1',
      authorize: (hello, remote, token) => overrides.authorize?.(hello, remote, token) ?? true,
      depsFor: () => overrides.deps ?? deps(),
      log: overrides.log
    })
    cleanups.push(() => handle.close())
    return handle
  }

  function connect(port: number, query = '') {
    const socket = new WebSocket(`ws://127.0.0.1:${port}${query}`)
    const texts: Record<string, unknown>[] = []
    const binaries: Buffer[] = []
    socket.on('message', (data, isBinary) => {
      if (isBinary) binaries.push(Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer))
      else texts.push(JSON.parse(data.toString()) as Record<string, unknown>)
    })
    cleanups.push(
      () =>
        new Promise<void>((resolve) => {
          if (socket.readyState === 1) {
            socket.once('close', () => resolve())
            socket.close()
          } else resolve()
        })
    )
    return { socket, texts, binaries }
  }

  const waitFor = async (predicate: () => boolean, timeoutMs = 3000) => {
    const started = Date.now()
    while (!predicate()) {
      if (Date.now() - started > timeoutMs) throw new Error('等待超时')
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
  }

  it('终端一连接就留一条 server.connect，哪怕它连 hello 都没发', async () => {
    const events: Array<{ event: string; data?: Record<string, unknown> }> = []
    const handle = await startServer({ log: (event, data) => events.push({ event, data }) })
    const client = connect(handle.port, '?token=t')
    await new Promise<void>((resolve) => client.socket.once('open', () => resolve()))
    await waitFor(() => events.some((item) => item.event === 'server.connect'))
    const connectLog = events.find((item) => item.event === 'server.connect')
    expect(connectLog?.data).toMatchObject({ remote: '127.0.0.1' })
    // 没发 hello：5 秒超时前不该有 session，日志里只有这一条 connect
    expect(events.some((item) => item.event === 'server.session')).toBe(false)
  })

  it('hello 握手 → 整轮对话', async () => {
    const handle = await startServer()
    const client = connect(handle.port)
    await new Promise<void>((resolve) => client.socket.once('open', () => resolve()))
    client.socket.send(JSON.stringify({ type: 'hello', version: 1, deviceId: 'A669F4', fw: '2.4.0' }))
    await waitFor(() => client.texts.some((item) => item.type === 'ready'))

    client.socket.send(JSON.stringify({ type: 'listen', state: 'start' }))
    client.socket.send(pcm(200), { binary: true })
    client.socket.send(pcm(200), { binary: true })
    client.socket.send(JSON.stringify({ type: 'listen', state: 'stop' }))
    await waitFor(() => client.texts.some((item) => item.type === 'tts' && item.state === 'stop'))
    expect(client.texts.some((item) => item.type === 'stt')).toBe(true)
    expect(client.binaries.length).toBeGreaterThan(0)
  })

  it('未授权设备握手被拒', async () => {
    const handle = await startServer({ authorize: () => false })
    const client = connect(handle.port)
    await new Promise<void>((resolve) => client.socket.once('open', () => resolve()))
    client.socket.send(JSON.stringify({ type: 'hello', version: 1, deviceId: 'BAD' }))
    await waitFor(() => client.texts.some((item) => item.code === 'Unauthorized'))
    expect(client.texts[0]).toMatchObject({ type: 'error', code: 'Unauthorized' })
  })

  it('没有 hello 就送音频会被打回', async () => {
    const handle = await startServer()
    const client = connect(handle.port)
    await new Promise<void>((resolve) => client.socket.once('open', () => resolve()))
    client.socket.send(pcm(100), { binary: true })
    await waitFor(() => client.texts.some((item) => item.code === 'NoHandshake'))
    expect(client.texts[0]).toMatchObject({ code: 'NoHandshake' })
  })

  it('设备令牌从 WS 地址的 ?token= 透传给鉴权', async () => {
    let seen = ''
    const handle = await startServer({
      authorize: (_hello, _remote, token) => {
        seen = token
        return token === 'good-token'
      }
    })
    const client = connect(handle.port, '?token=good-token')
    await new Promise<void>((resolve) => client.socket.once('open', () => resolve()))
    client.socket.send(JSON.stringify({ type: 'hello', version: 1, deviceId: 'A669F4' }))
    await waitFor(() => client.texts.some((item) => item.type === 'ready'))
    expect(seen).toBe('good-token')

    const bad = connect(handle.port, '?token=bad')
    await new Promise<void>((resolve) => bad.socket.once('open', () => resolve()))
    bad.socket.send(JSON.stringify({ type: 'hello', version: 1, deviceId: 'A669F4' }))
    await waitFor(() => bad.texts.some((item) => item.code === 'Unauthorized'))
  })
})

describe('回应生成', () => {
  const data = {
    children: [{ id: 'c1', name: '哥哥', grade: 5 }],
    activities: [{ id: 'a1', name: '读英语' }],
    checkins: [{ childId: 'c1', activityId: 'a1', date: '2026-12-15' }]
  } as unknown as AppData

  it('提示词带上孩子、日期与今天已完成的打卡', () => {
    const prompt = buildVoicePrompt(data, '2026-12-15')
    expect(prompt).toContain('哥哥')
    expect(prompt).toContain('2026-12-15')
    expect(prompt).toContain('读英语')
    expect(buildVoicePrompt(null, '2026-12-15')).toContain('还没有打卡记录')
  })

  it('模型失败时抛出，交给会话层转成中文错误', async () => {
    const reply = createVoiceReplier({
      getData: () => data,
      chat: async () => ({ ok: false, error: '额度用完' })
    })
    await expect(reply('A669F4', '你好')).rejects.toThrow('额度用完')
  })

  it('正常回应去掉控制字符并限制长度', async () => {
    const seen: { input?: AiChatRequest } = {}
    const reply = createVoiceReplier({
      getData: () => data,
      now: () => new Date('2026-12-15T09:00:00+08:00'),
      chat: async (input) => {
        seen.input = input
        return { ok: true, text: ' 太棒了\u0007，继续加油 ' }
      }
    })
    const result = await reply('A669F4', '我今天读完英语了')
    expect(result.text).toBe('太棒了 ，继续加油')
    expect(seen.input?.messages[0]?.content).toContain('2026-12-15')
  })
})

describe('装配层', () => {
  it('云端可用时走云端并写缓存', async () => {
    let synthCalls = 0
    const bridge = new VoiceBridge({
      port: 0,
      cloud: {
        status: async () => ({
          enabled: true,
          configured: true,
          source: 'env',
          asrEngine: '16k_zh',
          ttsVoiceType: 502007,
          ttsSampleRate: 16000
        }),
        transcribe: async () => '打卡',
        synthesize: async () => {
          synthCalls += 1
          return buildWav(pcm(300), AUDIO_RATE)
        },
        openTranscriptStream: () => null,
      uploadVoiceTurn: async () => true,
      listVoiceTurns: async () => [],
      clearVoiceTurns: async () => 0,
      evaluatePoem: async () => ({ score: 0, pass: false, passScore: 60, missCount: 0, unclearCount: 0, weakCount: 0, reason: '' })
      },
      reply: async () => ({ text: '好的' })
    })
    const depsFor = (bridge as unknown as { depsFor(id: string): TurnDeps }).depsFor.bind(bridge)
    const d = depsFor('A669F4')
    await d.synthesize('打卡成功')
    await d.synthesize('打卡成功')
    expect(synthCalls).toBe(1)
    expect(bridge.stats().tts.hits).toBe(1)
  })

  it('云端合成失败回退本地 SAPI', async () => {
    const bridge = new VoiceBridge({
      port: 0,
      cloud: {
        status: async () => ({
          enabled: true,
          configured: true,
          source: 'env',
          asrEngine: '16k_zh',
          ttsVoiceType: 502007,
          ttsSampleRate: 16000
        }),
        transcribe: async () => '',
        synthesize: async () => {
          throw new CloudVoiceErrorStub()
        },
        openTranscriptStream: () => null,
      uploadVoiceTurn: async () => true,
      listVoiceTurns: async () => [],
      clearVoiceTurns: async () => 0,
      evaluatePoem: async () => ({ score: 0, pass: false, passScore: 60, missCount: 0, unclearCount: 0, weakCount: 0, reason: '' })
      },
      reply: async () => ({ text: 'x' }),
      localTts: async () => buildWav(resamplePcm(pcm(300, 1200, 24_000), 24_000, 16_000), AUDIO_RATE)
    })
    const d = (bridge as unknown as { depsFor(id: string): TurnDeps }).depsFor('A669F4')
    const wav = await d.synthesize('打卡成功')
    expect(readWavInfo(wav)?.sampleRate).toBe(16_000)
  })

  it('按孩子音色合成：音色传下去，缓存也分开', async () => {
    const voices: Array<number | undefined> = []
    const bridge = new VoiceBridge({
      port: 0,
      cloud: {
        status: async () => ({
          enabled: true,
          configured: true,
          source: 'env',
          asrEngine: '16k_zh',
          ttsVoiceType: 502007,
          ttsSampleRate: 16000
        }),
        transcribe: async () => '',
        synthesize: async (_text: string, extra?: { voiceType?: number }) => {
          voices.push(extra?.voiceType)
          return buildWav(pcm(300), AUDIO_RATE)
        },
        openTranscriptStream: () => null,
        uploadVoiceTurn: async () => true,
        listVoiceTurns: async () => [],
        clearVoiceTurns: async () => 0,
        evaluatePoem: async () => ({ score: 0, pass: false, passScore: 60, missCount: 0, unclearCount: 0, weakCount: 0, reason: '' })
      },
      reply: async () => ({ text: '好的' }),
      voiceType: () => 101016
    })
    const d = (bridge as unknown as { depsFor(id: string): TurnDeps }).depsFor('A669F4')
    await d.synthesize('打卡成功')
    await d.synthesize('打卡成功')
    // 第二次命中缓存，只该合成一次，但音色必须真的传到了云端
    expect(voices).toEqual([101016])
  })

  it('没配音色时不下发 voiceType，交给服务端默认', async () => {
    const voices: Array<number | undefined> = []
    const bridge = new VoiceBridge({
      port: 0,
      cloud: {
        status: async () => ({
          enabled: true,
          configured: true,
          source: 'env',
          asrEngine: '16k_zh',
          ttsVoiceType: 502007,
          ttsSampleRate: 16000
        }),
        transcribe: async () => '',
        synthesize: async (_text: string, extra?: { voiceType?: number }) => {
          voices.push(extra?.voiceType)
          return buildWav(pcm(300), AUDIO_RATE)
        },
        openTranscriptStream: () => null,
        uploadVoiceTurn: async () => true,
        listVoiceTurns: async () => [],
        clearVoiceTurns: async () => 0,
        evaluatePoem: async () => ({ score: 0, pass: false, passScore: 60, missCount: 0, unclearCount: 0, weakCount: 0, reason: '' })
      },
      reply: async () => ({ text: '好的' })
    })
    const d = (bridge as unknown as { depsFor(id: string): TurnDeps }).depsFor('A669F4')
    await d.synthesize('你好')
    expect(voices).toEqual([undefined])
  })

  it('注入统一 TTS 后由 speech.tts 独占合成，不再走桥内云端/本地分支', async () => {
    const calls: Array<{ text: string; sampleRate: number; voiceType?: number }> = []
    const bridge = new VoiceBridge({
      port: 0,
      reply: async () => ({ text: '好的' }),
      voiceType: () => 101016,
      tts: async (input) => {
        calls.push(input)
        return { pcm: pcm(320), sampleRate: input.sampleRate, provider: 'sherpa', modelId: 'demo' }
      }
    })
    const d = (bridge as unknown as { depsFor(id: string): TurnDeps }).depsFor('A669F4')
    const wav = await d.synthesize('打卡成功')
    await d.synthesize('打卡成功')
    expect(calls).toHaveLength(2)
    expect(calls[0]).toMatchObject({ text: '打卡成功', sampleRate: AUDIO_RATE, voiceType: 101016 })
    expect(readWavInfo(wav)?.sampleRate).toBe(AUDIO_RATE)
  })

  it('统一 TTS 全链失败时把统一错误码交给会话层', async () => {
    const bridge = new VoiceBridge({
      port: 0,
      reply: async () => ({ text: '好的' }),
      tts: async () => {
        throw new SpeechError('NotConfigured', '没有可用的语音合成')
      }
    })
    const d = (bridge as unknown as { depsFor(id: string): TurnDeps }).depsFor('A669F4')
    await expect(d.synthesize('你好')).rejects.toMatchObject({
      code: 'NotConfigured',
      message: '没有可用的语音合成'
    })
  })

  it('缓存命中时按原始采样率包 WAV，不再写死 16k', async () => {
    const bridge = new VoiceBridge({
      port: 0,
      reply: async () => ({ text: '好的' }),
      localTts: async () => buildWav(pcm(300, 1200, 24_000), 24_000)
    })
    const d = (bridge as unknown as { depsFor(id: string): TurnDeps }).depsFor('A669F4')
    await d.synthesize('打卡成功')
    const cached = await d.synthesize('打卡成功')
    expect(readWavInfo(cached)?.sampleRate).toBe(24_000)
  })

  it('没有云端也没有本地兜底时给中文错误', async () => {    const bridge = new VoiceBridge({ port: 0, reply: async () => ({ text: 'x' }) })
    const d = (bridge as unknown as { depsFor(id: string): TurnDeps }).depsFor('A669F4')
    await expect(d.transcribe(pcm(200))).rejects.toMatchObject({ code: 'NotConfigured' })
    await expect(d.synthesize('你好')).rejects.toMatchObject({ code: 'NotConfigured' })
  })
})

class CloudVoiceErrorStub extends Error {
  readonly code = 'Upstream'
  readonly retryable = true
}


