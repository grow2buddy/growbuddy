import type { FastifyInstance, FastifyReply } from 'fastify'
import type { Repository } from '../db/repository.js'
import type { RelayHub, RelayResult } from '../relay/hub.js'
import { DesktopOfflineError } from '../relay/hub.js'
import { authenticate } from '../auth/middleware.js'

/** 15 秒 16k 单声道 WAV ≈ 480KB，base64 后约 640KB；给到 2MB 余量 */
const BODY_LIMIT = 2 * 1024 * 1024
/** 有人在小芽面前说话，一台电脑一分钟最多 12 轮，够用也不会把额度刷光 */
const WINDOW_MS = 60 * 1000
const MAX_PER_WINDOW = 12

function sendRelay(reply: FastifyReply, result: RelayResult): FastifyReply {
  if (result.status === 304) return reply.code(304).send()
  if (result.status >= 400) {
    return reply.code(result.status).send({
      ok: false,
      error: result.message || result.code || '电脑端处理失败',
      code: result.code
    })
  }
  return reply.code(result.status).send(result.body ?? { ok: true })
}

/**
 * 孩子端小芽的语音回合（手机端用）。
 *
 * 云端 ASR / TTS 的密钥只在电脑上，手机没有；所以这里只做「转发」：
 * 手机录好的 WAV → 本服务 → 电脑（中转）→ 识别 + 判意图 → 回到手机播放。
 * 业务动作（打卡、兑换、计时）不在这里执行，由手机界面按同一份规则办。
 */
export function registerSprout(app: FastifyInstance, repo: Repository, hub: RelayHub): void {
  const windows = new Map<string, { startedAt: number; count: number }>()

  function allow(deviceId: string): boolean {
    const now = Date.now()
    const entry = windows.get(deviceId)
    if (!entry || now - entry.startedAt > WINDOW_MS) {
      windows.set(deviceId, { startedAt: now, count: 1 })
      return true
    }
    if (entry.count >= MAX_PER_WINDOW) return false
    entry.count += 1
    return true
  }

  app.get('/v1/sprout/status', async (request, reply) => {
    const auth = authenticate(repo, request, 'mobile')
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const connection = hub.get(auth.familyId)
    if (!connection) {
      // 电脑不在线不算错误：手机端据此把麦克风按钮置灰，点按互动照常
      return { ok: true, cloudReady: false, modelReady: false, turnsToday: 0, turnsPerDay: 0, cooldownMs: 0 }
    }
    try {
      const result = await connection.request('sprout-status', {}, 6_000)
      return sendRelay(reply, result)
    } catch (error) {
      if (error instanceof DesktopOfflineError) {
        return { ok: true, cloudReady: false, modelReady: false, turnsToday: 0, turnsPerDay: 0, cooldownMs: 0 }
      }
      throw error
    }
  })

  app.post(
    '/v1/sprout/listen',
    { bodyLimit: BODY_LIMIT },
    async (request, reply) => {
      const auth = authenticate(repo, request, 'mobile')
      if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
      const body = (request.body ?? {}) as Record<string, unknown>
      const audio = typeof body.audio === 'string' ? body.audio.replace(/^data:[^;]+;base64,/, '').trim() : ''
      if (!audio) return reply.code(400).send({ ok: false, code: 'bad_request', error: '录音数据不完整' })
      if (!allow(auth.device.id)) {
        return reply
          .code(429)
          .send({ ok: false, code: 'Limited', error: '说得有点快，等一分钟再聊' })
      }
      const connection = hub.get(auth.familyId)
      if (!connection) {
        return reply
          .code(503)
          .send({ ok: false, code: 'desktop_offline', error: '电脑没有连上，先用点按和我玩吧' })
      }
      try {
        const result = await connection.request(
          'sprout-listen',
          {
            payload: {
              wavBase64: audio,
              childId: typeof body.childId === 'string' ? body.childId : null
            }
          },
          30_000
        )
        return sendRelay(reply, result)
      } catch (error) {
        if (error instanceof DesktopOfflineError) {
          return reply
            .code(503)
            .send({ ok: false, code: 'desktop_offline', error: '电脑没有连上，先用点按和我玩吧' })
        }
        throw error
      }
    }
  )

  app.post('/v1/sprout/chat', async (request, reply) => {
    const auth = authenticate(repo, request, 'mobile')
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const body = (request.body ?? {}) as Record<string, unknown>
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : ''
    if (!text) return reply.code(400).send({ ok: false, code: 'bad_request', error: '没有要聊的话' })
    if (!allow(auth.device.id)) {
      return reply
        .code(429)
        .send({ ok: false, code: 'Limited', error: '说得有点快，等一分钟再聊' })
    }
    const connection = hub.get(auth.familyId)
    if (!connection) {
      return reply
        .code(503)
        .send({ ok: false, code: 'desktop_offline', error: '电脑没有连上，先用点按和我玩吧' })
    }
    try {
      const result = await connection.request(
        'sprout-chat',
        {
          payload: {
            text,
            childId: typeof body.childId === 'string' ? body.childId : null,
            history: Array.isArray(body.history) ? body.history.slice(-8) : []
          }
        },
        30_000
      )
      return sendRelay(reply, result)
    } catch (error) {
      if (error instanceof DesktopOfflineError) {
        return reply
          .code(503)
          .send({ ok: false, code: 'desktop_offline', error: '电脑没有连上，先用点按和我玩吧' })
      }
      throw error
    }
  })

  app.post(
    '/v1/sprout/transcribe',
    { bodyLimit: BODY_LIMIT },
    async (request, reply) => {
      const auth = authenticate(repo, request, 'mobile')
      if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
      const body = (request.body ?? {}) as Record<string, unknown>
      const audio = typeof body.audio === 'string' ? body.audio.replace(/^data:[^;]+;base64,/, '').trim() : ''
      if (!audio) return reply.code(400).send({ ok: false, code: 'bad_request', error: '录音数据不完整' })
      const connection = hub.get(auth.familyId)
      if (!connection) {
        return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑没有连上' })
      }
      try {
        const result = await connection.request(
          'sprout-transcribe',
          { payload: { wavBase64: audio, childId: typeof body.childId === 'string' ? body.childId : null } },
          30_000
        )
        return sendRelay(reply, result)
      } catch (error) {
        if (error instanceof DesktopOfflineError) {
          return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑没有连上' })
        }
        throw error
      }
    }
  )

  app.post('/v1/sprout/speak', async (request, reply) => {
    const auth = authenticate(repo, request, 'mobile')
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const body = (request.body ?? {}) as Record<string, unknown>
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 120) : ''
    if (!text) return reply.code(400).send({ ok: false, code: 'bad_request', error: '没有要念的话' })
    const connection = hub.get(auth.familyId)
    if (!connection) {
      return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑没有连上' })
    }
    try {
      const result = await connection.request(
        'sprout-speak',
        { payload: { text, childId: typeof body.childId === 'string' ? body.childId : null } },
        20_000
      )
      return sendRelay(reply, result)
    } catch (error) {
      if (error instanceof DesktopOfflineError) {
        return reply.code(503).send({ ok: false, code: 'desktop_offline', error: '电脑没有连上' })
      }
      throw error
    }
  })
}
