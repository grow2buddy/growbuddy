import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServerConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import { authenticate } from '../auth/middleware.js'
import { resolveVoiceConfig, type VoiceRuntime } from '../voice/config.js'
import {
  ASR_STREAM_CHUNK_BYTES,
  createAsrStreamRelay,
  parseHotwordsQuery,
  type AsrStreamRelayOptions
} from '../voice/asrStream.js'
import { UsageMeter, classifyVoiceError, createStreamSessionMeter, measureAsrAudio } from '../usage/metering.js'
import {
  MAX_TTS_CHARS,
  VoiceError,
  concatWav,
  recognizeSentence,
  splitSentences,
  synthesizeSpeech,
  type FetchLike
} from '../voice/tencent.js'

/**
 * 语音对话代理：终端/电脑端只见 /v1/voice/*，腾讯云密钥与签名全在服务端。
 *
 * 边界（方案 6.1）：这里只做「云端语音能力代理 + 密钥托管 + 配额 + 审计」，
 * 不做对话编排、不存对话音频 —— 编排在电脑端 voicebridge，音频入内存即走。
 * 唯一的例外是 /v1/voice/turns：只存「孩子说了什么 / 小芽回了什么」两行文本，供家长端回看。
 */

/** 16k 55 秒 WAV ≈ 1.8MB，base64 后约 2.4MB；留到 6MB 与评测路由一致 */
const VOICE_BODY_LIMIT = 6 * 1024 * 1024
/** 每设备每窗口请求上限的兜底值；后台 voice.rate_per_minute 可覆盖 */
const DEFAULT_RATE_PER_MINUTE = 20
const WINDOW_MS = 60 * 1000
/** 同一条文本 10 秒内重复请求直接复用，防误触连点 */
const REPEAT_WINDOW_MS = 10 * 1000
/** 固定话术缓存上限：200 条 / 50MB */
const CACHE_ENTRIES = 200
const CACHE_BYTES = 50 * 1024 * 1024

interface AsrBody {
  audio?: string
  engine?: string
  hotwords?: unknown
}

interface TtsBody {
  text?: string
  voiceType?: number
  sampleRate?: number
  speed?: number
}

function decodeAudio(value: unknown): Buffer | null {
  if (typeof value !== 'string' || !value) return null
  const base64 = value.replace(/^data:[^;]+;base64,/, '').trim()
  if (!base64) return null
  try {
    const buffer = Buffer.from(base64, 'base64')
    return buffer.length ? buffer : null
  } catch {
    return null
  }
}

function bodyOf(request: FastifyRequest): Record<string, unknown> {
  return (request.body ?? {}) as Record<string, unknown>
}

function friendly(error: unknown): { code: string; message: string; retryable: boolean } {
  if (error instanceof VoiceError) {
    return { code: error.code, message: error.message, retryable: error.retryable }
  }
  return { code: 'Unknown', message: '语音服务出错了，请再试一次', retryable: true }
}

/** 固定话术缓存：按 text+音色+语速+采样率 哈希落盘，命中直接回文件 */
export function createTtsCache(dir: string) {
  const root = join(dir, 'voice-cache')
  try {
    mkdirSync(root, { recursive: true })
  } catch {
    // 目录建不起来就退化成实时合成，不让缓存把主流程拖死
  }

  function keyOf(parts: string): string {
    return createHash('sha256').update(parts).digest('hex').slice(0, 32)
  }

  function trim(): void {
    try {
      const files = readdirSync(root)
        .filter((name) => name.endsWith('.wav'))
        .map((name) => {
          const path = join(root, name)
          const info = statSync(path)
          return { path, mtime: info.mtimeMs, size: info.size }
        })
        .sort((a, b) => b.mtime - a.mtime)
      let total = 0
      files.forEach((file, index) => {
        total += file.size
        if (index >= CACHE_ENTRIES || total > CACHE_BYTES) {
          try {
            unlinkSync(file.path)
          } catch {
            // 删不掉就留着，下次再清
          }
        }
      })
    } catch {
      // 统计失败不影响合成
    }
  }

  return {
    path(parts: string): string {
      return join(root, `${keyOf(parts)}.wav`)
    },
    read(parts: string): Buffer | null {
      try {
        const path = this.path(parts)
        const data = readFileSync(path)
        return data.length > 44 ? data : null
      } catch {
        return null
      }
    },
    write(parts: string, wav: Buffer): void {
      try {
        writeFileSync(this.path(parts), wav)
        trim()
      } catch {
        // 写不进去就不缓存
      }
    },
    size(): number {
      try {
        return readdirSync(root).filter((name) => name.endsWith('.wav')).length
      } catch {
        return 0
      }
    }
  }
}

export interface VoiceRouteOptions {
  /** 单测注入假 fetch，默认走内置 fetch */
  fetchImpl?: FetchLike
  /** 单测注入假的上游实时识别连接，避免真的连腾讯云 */
  asrStreamSocketFactory?: AsrStreamRelayOptions['socketFactory']
}

export function registerVoice(
  app: FastifyInstance,
  repo: Repository,
  config: ServerConfig,
  options: VoiceRouteOptions = {}
): void {
  /** 设备级窗口计数：默认 20 次/分钟，异常循环刷不掉额度 */
  const windows = new Map<string, { startedAt: number; count: number }>()
  /** 10 秒内同文本去重 */
  const recent = new Map<string, { at: number; wav: Buffer }>()
  const cache = createTtsCache(config.dataDir)
  const meter = new UsageMeter(repo, app.log)

  function allow(deviceId: string, runtime: VoiceRuntime): boolean {
    const now = Date.now()
    const limit = runtime.ratePerMinute || DEFAULT_RATE_PER_MINUTE
    const entry = windows.get(deviceId)
    if (!entry || now - entry.startedAt > WINDOW_MS) {
      windows.set(deviceId, { startedAt: now, count: 1 })
      return true
    }
    if (entry.count >= limit) return false
    entry.count += 1
    return true
  }

  function tooFast(reply: FastifyReply) {
    return reply.code(429).send({ ok: false, code: 'RateLimited', error: '说得太快啦，歇一会儿再试' })
  }

  app.get('/v1/voice/status', async (request, reply) => {
    const auth = authenticate(repo, request)
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const runtime = resolveVoiceConfig(repo, config)
    return {
      ok: true,
      provider: 'tencent',
      enabled: runtime.enabled,
      configured: Boolean(runtime.secretId && runtime.secretKey && runtime.appId),
      source: runtime.source,
      asrEngine: runtime.asrEngine,
      asrMaxSeconds: runtime.asrMaxSeconds,
      ttsVoiceType: runtime.ttsVoiceType,
      ttsSampleRate: runtime.ttsSampleRate,
      ttsSpeed: runtime.ttsSpeed,
      ratePerMinute: runtime.ratePerMinute,
      cache: runtime.cache,
      moderation: runtime.moderation,
      cacheEntries: cache.size()
    }
  })

  /* M4：小芽对话记录。孩子说了什么、小芽怎么回的，家长端要能看到（也是儿童安全的一部分）。
   * 只存文本、不存音频；由电脑端每轮结束后上报，默认开、家长可在终端面板关掉。 */
  app.post(
    '/v1/voice/turns',
    { bodyLimit: 16 * 1024 },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const auth = authenticate(repo, request)
      if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
      const body = bodyOf(request) as {
        transcript?: unknown
        reply?: unknown
        emotion?: unknown
        childId?: unknown
        childName?: unknown
        latencyMs?: unknown
        audioMs?: unknown
      }
      const transcript = typeof body.transcript === 'string' ? body.transcript.trim().slice(0, 500) : ''
      const answer = typeof body.reply === 'string' ? body.reply.trim().slice(0, 800) : ''
      if (!transcript && !answer) return reply.code(400).send({ ok: false, code: 'EmptyTurn', error: '这一轮没有内容' })

      const turn = repo.addVoiceTurn({
        id: randomUUID(),
        familyId: auth.familyId,
        deviceId: auth.device.id,
        childId: typeof body.childId === 'string' ? body.childId.slice(0, 64) : null,
        childName: typeof body.childName === 'string' ? body.childName.slice(0, 32) : null,
        transcript,
        reply: answer,
        emotion: typeof body.emotion === 'string' ? body.emotion.slice(0, 16) : null,
        latencyMs: Number.isFinite(Number(body.latencyMs)) ? Number(body.latencyMs) : null,
        audioMs: Number.isFinite(Number(body.audioMs)) ? Number(body.audioMs) : null
      })
      repo.pruneVoiceTurns(auth.familyId)
      return { ok: true, id: turn.id, at: turn.created_at }
    }
  )

  app.get('/v1/voice/turns', async (request: FastifyRequest, reply: FastifyReply) => {
    const auth = authenticate(repo, request)
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const query = (request.query ?? {}) as Record<string, unknown>
    const limit = Number(query.limit)
    const deviceId = typeof query.deviceId === 'string' ? query.deviceId : undefined
    const turns = repo.listVoiceTurns(auth.familyId, {
      limit: Number.isFinite(limit) ? limit : 30,
      deviceId
    })
    return {
      ok: true,
      turns: turns.map((row) => ({
        id: row.id,
        deviceId: row.device_id,
        childName: row.child_name,
        transcript: row.transcript,
        reply: row.reply,
        emotion: row.emotion,
        latencyMs: row.latency_ms,
        audioMs: row.audio_ms,
        at: row.created_at
      }))
    }
  })

  app.delete('/v1/voice/turns', async (request: FastifyRequest, reply: FastifyReply) => {
    const auth = authenticate(repo, request)
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    return { ok: true, removed: repo.clearVoiceTurns(auth.familyId) }
  })

  app.post(
    '/v1/voice/asr',
    { bodyLimit: VOICE_BODY_LIMIT },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const auth = authenticate(repo, request)
      if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
      const runtime = resolveVoiceConfig(repo, config)
      if (!runtime.enabled) {
        meter.record({
          resource: 'asr',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'not_configured'
        })
        return reply.code(503).send({
          ok: false,
          code: 'NotConfigured',
          error: '服务端语音对话还没配好（或在后台关掉了）'
        })
      }
      if (!allow(auth.device.id, runtime)) {
        meter.record({
          resource: 'asr',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'rate_limited',
          calls: 1
        })
        return tooFast(reply)
      }

      const body = bodyOf(request) as AsrBody
      const audio = decodeAudio(body.audio)
      if (!audio) return reply.code(400).send({ ok: false, code: 'BadAudio', error: '没有收到录音数据' })
      const hotwords = Array.isArray(body.hotwords)
        ? body.hotwords.filter((item): item is string => typeof item === 'string').slice(0, 128)
        : []
      /** 按秒计费：失败 / 超时也按这段音频的实际秒数记；缺时长记 0 秒并标记 duration_missing，不伪造秒数 */
      const audioMeter = measureAsrAudio(audio)

      const startedAt = Date.now()
      try {
        const result = await recognizeSentence({
          credentials: runtime,
          audio,
          engine: body.engine || runtime.asrEngine,
          maxSeconds: runtime.asrMaxSeconds,
          hotwords,
          fetchImpl: options.fetchImpl
        })
        meter.record({
          resource: 'asr',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'success',
          calls: 1,
          seconds: audioMeter.seconds,
          durationMissing: audioMeter.durationMissing
        })
        request.log.info(
          { device: auth.device.id, ms: Date.now() - startedAt, requestId: result.requestId, chars: result.text.length },
          'voice asr'
        )
        return {
          ok: true,
          text: result.text,
          durationMs: result.durationMs,
          requestId: result.requestId,
          ms: Date.now() - startedAt
        }
      } catch (error) {
        const classification = classifyVoiceError(error)
        // 缺时长不再当参数错误丢弃：按实际尝试的 1 次调用记录，秒数记 0 并标 duration_missing
        if (classification || audioMeter.durationMissing) {
          meter.record({
            resource: 'asr',
            familyId: auth.familyId,
            deviceId: auth.device.id,
            outcome: classification?.outcome ?? 'failure',
            calls: classification ? (classification.upstream ? 1 : 0) : 1,
            seconds: classification?.upstream ? audioMeter.seconds : 0,
            durationMissing: audioMeter.durationMissing,
            errorCode: error instanceof Error ? (error as { code?: string }).code ?? 'Unknown' : 'Unknown'
          })
        }
        const info = friendly(error)
        request.log.warn({ device: auth.device.id, code: info.code }, 'voice asr failed')
        const clientError = info.code === 'TooLong' || info.code === 'BadAudio'
        // 缺时长用 422 而不是 5xx：已经记录 1 次调用、0 秒与 duration_missing，
        // 明确 retryable=false，避免客户端把这段没有时长的录音再重试一遍。
        return reply.code(audioMeter.durationMissing ? 422 : clientError ? 400 : 502).send({
          ok: false,
          code: info.code,
          error: audioMeter.durationMissing ? '这段录音没有可用时长，已按 0 秒记录' : info.message,
          retryable: audioMeter.durationMissing ? false : info.retryable,
          duration_missing: audioMeter.durationMissing || undefined
        })
      }
    }
  )

  /* M4：实时识别代理。电脑端把 PTT 期间的音频按 40ms 分片直接灌进来，
   * 中间结果回 partial（终端拿来显示「聆听中」），final 收尾。
   * 上游异常只回一条 error，电脑端照旧回退到 /v1/voice/asr 的一句话识别。 */
  app.get(
    '/v1/voice/asr/stream',
    {
      websocket: true,
      preValidation: async (request, reply) => {
        const auth = authenticate(repo, request)
        if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
        ;(request as unknown as { __voiceAuth?: typeof auth }).__voiceAuth = auth
      }
    },
    (socket, request) => {
      const auth = (
        request as unknown as { __voiceAuth?: { device: { id: string }; familyId: string } }
      ).__voiceAuth
      if (!auth) {
        socket.close(4401, 'unauthorized')
        return
      }
      const send = (payload: Record<string, unknown>) => {
        try {
          socket.send(JSON.stringify(payload))
        } catch {
          // 对端已经走了
        }
      }
      const runtime = resolveVoiceConfig(repo, config)
      if (!runtime.enabled || !runtime.secretId || !runtime.secretKey || !runtime.appId) {
        meter.record({
          resource: 'asr_stream',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'not_configured'
        })
        send({ type: 'error', code: 'NotConfigured', message: '服务端语音对话还没配好' })
        socket.close()
        return
      }
      if (!allow(auth.device.id, runtime)) {
        meter.record({
          resource: 'asr_stream',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'rate_limited',
          calls: 1
        })
        send({ type: 'error', code: 'RateLimited', message: '说得太快啦，歇一会儿再试' })
        socket.close()
        return
      }

      /* 电脑端可以把打卡项目名、孩子名这类词带上来提高识别率；
       * 这里只做拆分和截断，真正的格式清洗在 buildHotwordList 里。 */
      const hotwords = parseHotwordsQuery((request.query as { hotwords?: string } | undefined)?.hotwords)

      /** 一次会话只计 1 次：无论中间多少分片、成功还是失败 */
      const session = createStreamSessionMeter(meter, {
        familyId: auth.familyId,
        deviceId: auth.device.id
      })
      let relay: ReturnType<typeof createAsrStreamRelay>
      try {
        relay = createAsrStreamRelay({
          credentials: { secretId: runtime.secretId, secretKey: runtime.secretKey, appId: runtime.appId },
          engineType: runtime.asrEngine,
          hotwords,
          onPartial: (text, index) => send({ type: 'partial', text, index }),
          onFinal: (text) => {
            session.success()
            send({ type: 'final', text })
            socket.close()
          },
          onError: (error) => {
            session.fail(error.code)
            send({ type: 'error', code: error.code, message: error.message })
          },
          socketFactory: options.asrStreamSocketFactory
        })
      } catch (error) {
        meter.record({
          resource: 'asr_stream',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'not_configured',
          errorCode: error instanceof Error ? (error as { code?: string }).code ?? 'Unknown' : 'Unknown'
        })
        send({ type: 'error', code: 'NotConfigured', message: '服务端语音对话还没配好' })
        socket.close()
        return
      }
      send({ type: 'ready', rate: 16000, chunkBytes: ASR_STREAM_CHUNK_BYTES, engine: runtime.asrEngine })

      socket.on('message', (raw: Buffer | ArrayBuffer | Buffer[], isBinary?: boolean) => {
        const chunk = Buffer.isBuffer(raw) ? raw : Array.isArray(raw) ? Buffer.concat(raw) : Buffer.from(raw)
        /* 电脑端松手时发一条文本 {"type":"end"}：让上游正常收尾、把 final 吐出来再关 */
        if (isBinary === false) {
          const text = chunk.toString('utf8')
          if (text.includes('"end"')) relay.finish()
          return
        }
        relay.send(chunk)
      })
      socket.on('close', () => relay.close())
    }
  )

  app.post(
    '/v1/voice/tts',
    { bodyLimit: VOICE_BODY_LIMIT },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const auth = authenticate(repo, request)
      if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
      const runtime = resolveVoiceConfig(repo, config)
      if (!runtime.enabled) {
        meter.record({
          resource: 'tts',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'not_configured'
        })
        return reply.code(503).send({
          ok: false,
          code: 'NotConfigured',
          error: '服务端语音对话还没配好（或在后台关掉了）'
        })
      }
      if (!allow(auth.device.id, runtime)) {
        meter.record({
          resource: 'tts',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'rate_limited',
          calls: 1
        })
        return tooFast(reply)
      }

      const body = bodyOf(request) as TtsBody
      const text = typeof body.text === 'string' ? body.text.trim() : ''
      if (!text) return reply.code(400).send({ ok: false, code: 'BadText', error: '没有要合成的文字' })

      const voiceType = Number(body.voiceType) || runtime.ttsVoiceType
      const sampleRate = Number(body.sampleRate) || runtime.ttsSampleRate
      const speed = Number.isFinite(Number(body.speed)) ? Number(body.speed) : runtime.ttsSpeed
      const cacheKey = `${text.slice(0, MAX_TTS_CHARS)}|${voiceType}|${sampleRate}|${speed}|${runtime.ttsVolume}`

      /** 缓存命中单独计数，不产生上游请求、不计费 */
      const recordCacheHit = () =>
        meter.record({
          resource: 'tts',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'success',
          cacheHit: true
        })

      const startedAt = Date.now()
      if (runtime.cache) {
        const hit = cache.read(cacheKey)
        if (hit) {
          recordCacheHit()
          return {
            ok: true,
            audio: hit.toString('base64'),
            cached: true,
            requestId: null,
            ms: Date.now() - startedAt
          }
        }
        const repeat = recent.get(cacheKey)
        if (repeat && Date.now() - repeat.at < REPEAT_WINDOW_MS) {
          recordCacheHit()
          return {
            ok: true,
            audio: repeat.wav.toString('base64'),
            cached: true,
            requestId: null,
            ms: Date.now() - startedAt
          }
        }
      }

      const sentences = splitSentences(text)
      /** TTS 按字符计费：只累计真正发到上游的句子 */
      let sentCalls = 0
      let sentChars = 0
      try {
        const parts: Buffer[] = []
        let requestId = ''
        for (const sentence of sentences) {
          sentCalls += 1
          sentChars += sentence.length
          const result = await synthesizeSpeech({
            credentials: runtime,
            text: sentence,
            voiceType,
            sampleRate,
            speed,
            volume: runtime.ttsVolume,
            fetchImpl: options.fetchImpl
          })
          parts.push(result.wav)
          requestId = result.requestId || requestId
        }
        const wav = concatWav(parts)
        meter.record({
          resource: 'tts',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'success',
          calls: sentCalls,
          characters: sentChars
        })
        if (runtime.cache) {
          cache.write(cacheKey, wav)
          recent.set(cacheKey, { at: Date.now(), wav })
          if (recent.size > 50) {
            const first = recent.keys().next().value
            if (first) recent.delete(first)
          }
        }
        request.log.info(
          { device: auth.device.id, ms: Date.now() - startedAt, chars: text.length, requestId },
          'voice tts'
        )
        return {
          ok: true,
          audio: wav.toString('base64'),
          cached: false,
          requestId,
          ms: Date.now() - startedAt
        }
      } catch (error) {
        const classification = classifyVoiceError(error)
        if (classification) {
          meter.record({
            resource: 'tts',
            familyId: auth.familyId,
            deviceId: auth.device.id,
            outcome: classification.outcome,
            calls: classification.upstream ? sentCalls : 0,
            characters: classification.upstream ? sentChars : 0,
            errorCode: error instanceof Error ? (error as { code?: string }).code ?? 'Unknown' : 'Unknown'
          })
        }
        const info = friendly(error)
        request.log.warn({ device: auth.device.id, code: info.code }, 'voice tts failed')
        // 云端合成失败：电脑端会回退本地 SAPI，这里只把错误讲清楚
        return reply.code(info.code === 'BadText' ? 400 : 502).send({
          ok: false,
          code: info.code,
          error: info.message,
          retryable: info.retryable
        })
      }
    }
  )
}
