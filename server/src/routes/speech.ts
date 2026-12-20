import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServerConfig, SpeechConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import type { SpeechRecordingRow } from '../db/index.js'
import { authenticate } from '../auth/middleware.js'
import {
  MAX_AUDIO_SECONDS,
  MAX_REF_TEXT_CHARS,
  SoeError,
  evaluateSpeech,
  wavDurationSeconds
} from '../soe/client.js'
import { openSecret } from '../soe/secret.js'
import { finalizeRecite, summarizeRecite } from '../soe/score.js'
import { createRecordingStore, newRecordingId, readRecordingStream } from '../recordings/store.js'
import { UsageMeter, classifySoeError } from '../usage/metering.js'

/** 单次请求体上限：90 秒 16k WAV ≈ 2.9MB，base64 后约 3.9MB */
const EVAL_BODY_LIMIT = 6 * 1024 * 1024
/** 免费额度有限，单设备每分钟最多评测 20 次，够一个孩子反复练 */
const DEVICE_WINDOW_MS = 60 * 1000
const DEVICE_MAX_PER_WINDOW = 20
/** 每个家庭最多留 200 条录音（一条 55 秒约 1.7MB，最坏 340MB） */
const RECORDINGS_PER_FAMILY = 200
/** 就算条数没超，家庭录音总量也不超过 400MB */
const RECORDINGS_MAX_BYTES = 400 * 1024 * 1024

interface SpeechRuntime extends SpeechConfig {
  source: 'settings' | 'env' | 'none'
  /** 是否把录音存下来供家长重听 */
  archive: boolean
}

/**
 * 后台配置（settings 表）优先于环境变量：
 * 家庭不想重启容器时，可以直接在管理后台填密钥。
 */
export function resolveSpeechConfig(repo: Repository, config: ServerConfig): SpeechRuntime {
  const env = config.speech
  const storedId = repo.getSetting('speech.secret_id', '')
  const storedKey = repo.getSetting('speech.secret_key', '')
  const storedAppId = repo.getSetting('speech.app_id', '')

  const secretId = (openSecret(storedId, config.sessionSecret) || env.secretId).trim()
  const secretKey = (openSecret(storedKey, config.sessionSecret) || env.secretKey).trim()
  const appId = (storedAppId || env.appId || '').trim()

  const enabledText = repo.getSetting('speech.enabled', '').trim()
  const enabled = enabledText ? /^(1|true|yes|on)$/i.test(enabledText) : env.enabled

  // 默认存档：家长要能回听孩子怎么背的；关掉后评分照常，只是不留录音
  const archiveText = repo.getSetting('speech.archive', '').trim()
  const archive = archiveText ? /^(1|true|yes|on)$/i.test(archiveText) : true

  const coeff = Number(repo.getSetting('speech.score_coeff', '')) || env.scoreCoeff
  const passText = repo.getSetting('speech.pass_score', '').trim()
  const passScore = passText === '' ? env.passScore : Math.min(100, Math.max(0, Number(passText) || 0))
  const maxText = repo.getSetting('speech.max_seconds', '').trim()
  const maxSeconds = maxText === '' ? env.maxSeconds : Number(maxText) || env.maxSeconds

  const source: SpeechRuntime['source'] = storedId || storedKey ? 'settings' : env.secretId || env.secretKey ? 'env' : 'none'

  return {
    // 新版接口 SecretId / SecretKey / AppID 缺一不可
    enabled: enabled && Boolean(secretId && secretKey && appId),
    secretId,
    secretKey,
    appId,
    scoreCoeff: Math.min(4, Math.max(1, coeff)),
    passScore,
    maxSeconds: Math.min(MAX_AUDIO_SECONDS, Math.max(5, maxSeconds)),
    source,
    archive
  }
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

function friendlySoeMessage(error: SoeError): string {
  if (error.code === 'NotConfigured') return '服务端还没有配置语音评测密钥（SecretId / SecretKey / AppID），请让家长在后台填写'
  if (error.code === 'TooLong') return error.message
  if (error.code === 'BadAudio' || error.code === 'RefTextEmpty') return error.message
  if (error.code === 'Timeout' || error.code === 'NetworkError') return '语音评测没连上，检查一下网络再试'
  // 4003 / 4004 / 4007 等数字错误码在客户端里已经有对应文案
  return error.message || '这次录音没有评测成功，请再背一次'
}

export interface SpeechRouteOptions {
  /** 单测注入假的评测实现，避免真的连腾讯云 */
  evaluate?: typeof evaluateSpeech
}

export function registerSpeech(
  app: FastifyInstance,
  repo: Repository,
  config: ServerConfig,
  options: SpeechRouteOptions = {}
): void {
  /** 设备级窗口计数，避免一次误触把免费额度刷光 */
  const windows = new Map<string, { startedAt: number; count: number }>()
  const recordings = createRecordingStore(config.dataDir)
  const meter = new UsageMeter(repo, app.log)
  const evaluate = options.evaluate ?? evaluateSpeech

  /** 存档后按条数 / 总体积裁剪，老的先走，文件删干净再删库 */
  function trimRecordings(familyId: string): void {
    const drop = new Set(repo.speechRecordingsBeyond(familyId, RECORDINGS_PER_FAMILY))
    let bytes = repo.speechRecordingBytes(familyId)
    if (bytes > RECORDINGS_MAX_BYTES) {
      // 从最老的开始删，直到降到上限以内
      const oldest = repo.listSpeechRecordings(familyId, { limit: 200 }).slice().reverse()
      for (const row of oldest) {
        if (bytes <= RECORDINGS_MAX_BYTES) break
        drop.add(row.id)
        bytes -= row.size
      }
    }
    for (const id of drop) {
      recordings.remove(familyId, id)
      repo.deleteSpeechRecording(familyId, id)
    }
  }

  function allow(deviceId: string): boolean {
    const now = Date.now()
    const entry = windows.get(deviceId)
    if (!entry || now - entry.startedAt > DEVICE_WINDOW_MS) {
      windows.set(deviceId, { startedAt: now, count: 1 })
      return true
    }
    if (entry.count >= DEVICE_MAX_PER_WINDOW) return false
    entry.count += 1
    return true
  }

  app.get('/v1/speech/status', async (request, reply) => {
    const auth = authenticate(repo, request)
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const speech = resolveSpeechConfig(repo, config)
    return {
      ok: true,
      provider: 'tencent-soe',
      enabled: speech.enabled,
      passScore: speech.passScore,
      maxSeconds: speech.maxSeconds,
      scoreCoeff: speech.scoreCoeff,
      archive: speech.archive,
      configured: Boolean(speech.secretId && speech.secretKey && speech.appId)
    }
  })

  app.post(
    '/v1/speech/poem-eval',
    { bodyLimit: EVAL_BODY_LIMIT },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const auth = authenticate(repo, request)
      if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })

      const speech = resolveSpeechConfig(repo, config)
      if (!speech.enabled) {
        meter.record({
          resource: 'soe',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'not_configured'
        })
        return reply.code(503).send({
          ok: false,
          code: 'speech_not_configured',
          error: '服务端还没有配置语音评测密钥（SecretId / SecretKey / AppID），请让家长在后台填写'
        })
      }
      if (!allow(auth.device.id)) {
        meter.record({
          resource: 'soe',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'rate_limited'
        })
        return reply.code(429).send({ ok: false, code: 'too_many', error: '背得太快啦，等一分钟再测一次' })
      }

      const body = bodyOf(request)
      const refText = typeof body.refText === 'string' ? body.refText.trim() : ''
      if (!refText) return reply.code(400).send({ ok: false, error: '缺少要评测的诗文' })
      if (refText.length > MAX_REF_TEXT_CHARS) {
        return reply
          .code(400)
          .send({ ok: false, error: `一次最多评测 ${MAX_REF_TEXT_CHARS} 个字，长诗可以分段背` })
      }
      const audio = decodeAudio(body.audio)
      if (!audio) return reply.code(400).send({ ok: false, error: '录音数据不完整，请重新录一次' })
      if (audio.length > speech.maxSeconds * 32000 + 44 + 1024) {
        return reply
          .code(413)
          .send({ ok: false, error: `录音超过 ${speech.maxSeconds} 秒，背到一半可以停下来再继续` })
      }
      if (wavDurationSeconds(audio) < 0.6) {
        return reply.code(400).send({ ok: false, error: '录音太短了，从头完整背一遍再交' })
      }

      const evalMode = body.evalMode === 1 ? 1 : 2
      const requestedPass = Number(body.passScore)
      const passScore =
        Number.isFinite(requestedPass) && requestedPass >= 0 && requestedPass <= 100
          ? requestedPass
          : speech.passScore

      try {
        const result = await evaluate(
          {
            secretId: speech.secretId,
            secretKey: speech.secretKey,
            appId: speech.appId,
            scoreCoeff: speech.scoreCoeff
          },
          {
            refText,
            audio,
            evalMode,
            sessionId: typeof body.sessionId === 'string' ? body.sessionId.slice(0, 80) : undefined
          },
          { timeoutMs: 25_000 }
        )
        meter.record({
          resource: 'soe',
          familyId: auth.familyId,
          deviceId: auth.device.id,
          outcome: 'success',
          calls: 1,
          quantity: 1
        })

        // 打分收口：展示分不高于字级均分；引擎没评出的字单独计数（不计入均分、
        // 不算读错），读错超量或没评出的字太多才压到过关线下。
        const summary = summarizeRecite(result.words)
        const verdict = finalizeRecite({
          suggestedScore: result.score,
          accuracy: result.accuracy,
          completion: result.completion,
          summary,
          passScore
        })
        app.log.info(
          {
            deviceId: auth.device.id,
            familyId: auth.familyId,
            score: verdict.score,
            suggestedScore: Math.round(result.score * 10) / 10,
            charAverage: Math.round((summary?.average ?? 0) * 10) / 10,
            mistakes: verdict.mistakes,
            unclear: verdict.unclear,
            weak: verdict.weak,
            chars: summary?.count ?? 0,
            scored: summary?.scored ?? 0,
            completion: result.completion,
            fluency: result.fluency,
            pass: verdict.pass,
            reason: verdict.reason,
            sessionId: result.sessionId
          },
          'speech.poem-eval'
        )
        // 录音存档：家长之后能重听孩子这一遍是怎么背的。
        // 存档失败不影响这次评分，只是少一条录音。
        let recordingId: string | null = null
        if (speech.archive) {
          const id = newRecordingId()
          try {
            const title = typeof body.title === 'string' ? body.title.trim().slice(0, 60) : ''
            const poemId = typeof body.poemId === 'string' ? body.poemId.trim().slice(0, 60) : ''
            // 谁背的：手机端切孩子后背诵进度和录音都按孩子分开，家长回听才对得上人
            const childId = typeof body.childId === 'string' ? body.childId.trim().slice(0, 60) : ''
            const childName =
              typeof body.childName === 'string' ? body.childName.trim().slice(0, 30) : ''
            const file = recordings.save(auth.familyId, id, audio)
            repo.addSpeechRecording({
              id,
              familyId: auth.familyId,
              deviceId: auth.device.id,
              deviceName: auth.device.name,
              refText,
              title: title || null,
              poemId: poemId || null,
              childId: childId || null,
              childName: childName || null,
              score: verdict.score,
              pass: verdict.pass,
              durationMs: Math.round(wavDurationSeconds(audio) * 1000),
              size: file.size
            })
            trimRecordings(auth.familyId)
            recordingId = id
          } catch (error) {
            app.log.warn({ err: error, familyId: auth.familyId }, 'speech.archive failed')
          }
        }

        return {
          ok: true,
          provider: 'tencent-soe',
          score: verdict.score,
          suggestedScore: Math.round(result.score * 10) / 10,
          accuracy: verdict.accuracy,
          fluency: Math.round(result.fluency * 1000) / 1000,
          completion: Math.round(result.completion * 1000) / 1000,
          pass: verdict.pass,
          passScore,
          /** 真的读错的字数 */
          missCount: verdict.mistakes,
          /** 引擎没评出来的字数（不算错，但要提示再念清楚） */
          unclearCount: verdict.unclear,
          /** 音准偏差的字数 */
          weakCount: verdict.weak,
          /** 不过关的原因：pass / mistakes / unclear / completion / score / empty */
          reason: verdict.reason,
          sessionId: result.sessionId,
          requestId: result.requestId,
          recordingId,
          words: result.words
        }
      } catch (error) {
        const classification = classifySoeError(error)
        // 参数校验失败（录音格式 / 诗文为空 / 超长）不打上游，不混入用量
        if (classification) {
          meter.record({
            resource: 'soe',
            familyId: auth.familyId,
            deviceId: auth.device.id,
            outcome: classification.outcome,
            calls: classification.upstream ? 1 : 0,
            quantity: classification.upstream ? 1 : 0,
            errorCode: error instanceof SoeError ? error.code : 'Unknown'
          })
        }
        if (error instanceof SoeError) {
          app.log.warn(
            { code: error.code, message: error.message, deviceId: auth.device.id },
            'speech.poem-eval failed'
          )
          return reply.code(502).send({
            ok: false,
            code: error.code,
            error: friendlySoeMessage(error),
            retryable: error.retryable
          })
        }
        app.log.error(error, 'speech.poem-eval error')
        return reply.code(500).send({ ok: false, error: '语音评测暂时不可用，请稍后再试' })
      }
    }
  )

  /** 家长 / 孩子回听列表：只给同家庭，按时间倒序；给 childId 就只出这个孩子的 */
  app.get('/v1/speech/recordings', async (request, reply) => {
    const auth = authenticate(repo, request)
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const query = (request.query ?? {}) as Record<string, unknown>
    const limit = Number(query.limit)
    const items = repo
      .listSpeechRecordings(auth.familyId, {
        limit: Number.isFinite(limit) && limit > 0 ? limit : 30,
        deviceId: typeof query.deviceId === 'string' ? query.deviceId : undefined,
        poemId: typeof query.poemId === 'string' ? query.poemId : undefined,
        childId: typeof query.childId === 'string' && query.childId ? query.childId : undefined
      })
      .map(toRecordingView)
    return { ok: true, archive: resolveSpeechConfig(repo, config).archive, items }
  })

  /** 取回录音本体：<audio> 直接播，支持 Range 拖动进度 */
  app.get('/v1/speech/recordings/:id/audio', async (request, reply) => {
    const auth = authenticate(repo, request)
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const { id } = request.params as { id?: string }
    const row = id ? repo.getSpeechRecording(auth.familyId, id) : null
    if (!row) return reply.code(404).send({ ok: false, error: '这条录音已经不在了' })
    const file = recordings.locate(auth.familyId, row.id)
    if (!file) return reply.code(410).send({ ok: false, error: '录音文件已被清理' })

    reply.hijack()
    const origin = typeof request.headers.origin === 'string' ? request.headers.origin : ''
    const headers: Record<string, string | number> = {
      'Content-Type': 'audio/wav',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=86400',
      'Access-Control-Allow-Origin': origin || '*',
      'Access-Control-Expose-Headers': 'content-length, content-range',
      Vary: 'Origin',
      'Cross-Origin-Resource-Policy': 'cross-origin'
    }
    const range = String(request.headers.range ?? '')
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim())
    if (match) {
      const size = file.size
      const start = match[1] ? Number(match[1]) : 0
      const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
      if (!Number.isFinite(start) || start > end || start >= size) {
        reply.raw.writeHead(416, { ...headers, 'Content-Range': `bytes */${size}` })
        reply.raw.end()
        return
      }
      reply.raw.writeHead(206, {
        ...headers,
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Content-Length': end - start + 1
      })
      const part = readRecordingStream(file, { start, end })
      part.on('error', () => reply.raw.destroy())
      part.pipe(reply.raw)
      return
    }
    headers['Content-Length'] = file.size
    reply.raw.writeHead(200, headers)
    const stream = readRecordingStream(file)
    stream.pipe(reply.raw)
    stream.on('error', () => reply.raw.destroy())
  })

  /** 家长想清掉某一条（比如孩子乱录的） */
  app.delete('/v1/speech/recordings/:id', async (request, reply) => {
    const auth = authenticate(repo, request)
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const { id } = request.params as { id?: string }
    if (!id) return reply.code(400).send({ ok: false, error: '缺少录音编号' })
    const row = repo.getSpeechRecording(auth.familyId, id)
    if (!row) return reply.code(404).send({ ok: false, error: '这条录音已经不在了' })
    recordings.remove(auth.familyId, id)
    repo.deleteSpeechRecording(auth.familyId, id)
    return { ok: true }
  })
}

function toRecordingView(row: SpeechRecordingRow) {
  return {
    id: row.id,
    deviceId: row.device_id,
    deviceName: row.device_name,
    title: row.title,
    poemId: row.poem_id,
    childId: row.child_id,
    childName: row.child_name,
    refText: row.ref_text,
    score: row.score,
    pass: Boolean(row.pass),
    durationMs: row.duration_ms,
    size: row.size,
    createdAt: row.created_at
  }
}
