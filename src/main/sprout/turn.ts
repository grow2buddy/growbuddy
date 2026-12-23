import type {
  AiChatMessage,
  AppData,
  SproutAction,
  SproutChatResult,
  SproutListenResult,
  SproutSpeakResult,
  SproutStatusResult,
  SproutTranscribeResult
} from '../../shared/types'
import { applyVoiceAction, correctTranscript, describeSituation } from '../../shared/ai/business'
import { createChildMode } from '../../shared/ai/voice/childMode'
import { INTENT_RULES, parseVoiceIntent } from '../../shared/ai/voice/intent'
import {
  CAPABILITY_REPLY,
  answerTime,
  isCapabilityAsk,
  isExitCommand,
  matchQuickQuery,
  matchTimeAsk,
  namedChildId
} from '../../shared/ai/voice/local'
import { PERSONA } from '../../shared/ai/voice/persona'
import { hasQuestionBody, PRACTICE_REPAIR, wantsPractice } from '../../shared/ai/practice'
import { hasUsableAiProvider, requestAiChat } from '../ai'
import { AUDIO_RATE, MAX_UTTERANCE_MS, MIN_UTTERANCE_MS } from '../voicebridge/protocol'
import { durationMsOf, rmsOf, wavToPcmAt } from '../voicebridge/audio'
import { boundChildId } from '../voicebridge/brain'

/**
 * 孩子端小芽的语音编排（只有「听」和「判」）。
 *
 * 与硬件终端的分工：
 * - 终端一轮跑完（识别 → 回应 → 合成 → 下发），因为它没有界面；
 * - 孩子端拆成两段：「听」由主进程做（云端 Key 在这边），
 *   「办」交给渲染层（走界面同一份 store actions 与 business 规则，
 *   打卡还能自然触发庆祝动画与勋章结算），「说」再由主进程合成。
 *
 * 这样渲染层不需要每轮把整份 AppData 拉回去覆盖，也不会出现
 * 「语音说打卡成功、界面还是没打」的错位。
 */

/** 孩子端与终端分开计数：一天 40 轮，比终端的 120 轮更严 */
const sproutChildMode = createChildMode({ limits: { turnsPerDay: 40 } })
/** 静音判定：与终端同一阈值 */
const SILENCE_RMS = 60
/** 播报上限，与终端一致（约 30 秒） */
const MAX_REPLY_CHARS = 120

/** 只依赖语音桥这三件事：主进程注入，单测不用背 electron */
export interface SproutBridgeLike {
  stats(): { source: 'cloud' | 'local-only' }
  terminalBusy(): { deviceId: string; state: string } | null
  transcribeFor(deviceId: string, pcm: Buffer): Promise<string>
  synthesizeFor(deviceId: string, text: string): Promise<Buffer>
}

export interface SproutTurnOptions {
  getData: () => AppData | null
  /** 唯一合成入口：统一 TTS 路由，不允许再直连系统语音 */
  tts: (input: { text: string; sampleRate: number }) => Promise<{ wav: Buffer; provider: string }>
  /** 语音桥实例（main 注入 currentVoiceBridge） */
  getBridge?: () => SproutBridgeLike | null
  log?: (event: string, data?: Record<string, unknown>) => void
}

function trimReply(text: string, max = MAX_REPLY_CHARS): string {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max - 1)}…`
}

/** 模型上下文最多带的历史轮次（user/assistant 各算一条） */
const MAX_HISTORY_TURNS = 8

/**
 * 归一化手机端回传的对话历史：只保留合法角色与非空文本，取最近若干条。
 * 历史里可能带错误气泡 / 挂起兑换标记，这里只取纯文本进上下文。
 */
export function normalizeHistory(history: unknown): AiChatMessage[] {
  if (!Array.isArray(history)) return []
  return history
    .filter((item): item is { role: 'user' | 'assistant'; content: unknown } => {
      if (typeof item !== 'object' || item === null) return false
      const role = (item as { role?: unknown }).role
      return role === 'user' || role === 'assistant'
    })
    .map((item) => ({
      role: item.role,
      content: String(item.content ?? '').slice(0, 500)
    }))
    .filter((item) => item.content.trim())
    .slice(-MAX_HISTORY_TURNS)
}

/** 识别 → 判断要做什么。业务动作不在这里执行。 */
export function createSproutTurn(options: SproutTurnOptions) {
  function childIdOf(explicit?: string | null): string | null {
    const data = options.getData()
    if (!data) return null
    const children = data.children ?? []
    if (explicit && children.some((child) => child.id === explicit)) return explicit
    if (data.activeChildId && children.some((child) => child.id === data.activeChildId)) {
      return data.activeChildId
    }
    return boundChildId(data)
  }

  /**
   * 录音 → PCM 的公共前置校验：语音桥可用、没被终端占麦、时长合理、不是静音。
   * 小芽对话与学习录入的语音转写共用这一段，保证两边判定一致。
   */
  function preparePcm(
    wavBase64: string
  ):
    | { ok: true; pcm: Buffer; bridge: SproutBridgeLike }
    | { ok: false; code: 'NotConfigured' | 'TerminalBusy' | 'TooShort' | 'NoSpeech' } {
    const bridge = options.getBridge?.() ?? null
    if (!bridge || bridge.stats().source !== 'cloud') return { ok: false, code: 'NotConfigured' }
    // 屋里那盏灯正在听/说：先让它说完，两只芽不抢麦
    if (bridge.terminalBusy()) return { ok: false, code: 'TerminalBusy' }
    if (!wavBase64) return { ok: false, code: 'TooShort' }

    let wav: Buffer
    try {
      wav = Buffer.from(wavBase64, 'base64')
    } catch {
      return { ok: false, code: 'TooShort' }
    }

    let pcm: Buffer
    try {
      pcm = wavToPcmAt(wav, AUDIO_RATE)
    } catch {
      return { ok: false, code: 'TooShort' }
    }

    const durationMs = durationMsOf(pcm, AUDIO_RATE)
    if (durationMs < MIN_UTTERANCE_MS) return { ok: false, code: 'TooShort' }
    if (durationMs > MAX_UTTERANCE_MS + 2_000) {
      // 录音器自己会截断，这里只防异常超长
      pcm = pcm.subarray(0, Math.floor((MAX_UTTERANCE_MS / 1000) * AUDIO_RATE) * 2)
    }
    if (rmsOf(pcm) < SILENCE_RMS) return { ok: false, code: 'NoSpeech' }
    return { ok: true, pcm, bridge }
  }

  /**
   * 文本 / 语音共用的回应内核：拿到一句话（heard）后走
   * 儿童模式 → 系统指令 → 本地问答 → 模型意图裁决。业务动作不在此执行，
   * 由手机端按同一份规则落地；redeem 由手机端挂起待确认。
   */
  async function respondToHeard(
    heard: string,
    explicitChildId: string | null | undefined,
    marks: { intent?: number },
    history?: AiChatMessage[]
  ): Promise<SproutChatResult> {
    // 1. 儿童模式：高危硬拦 + 用量闸门
    const verdict = sproutChildMode.check(heard)
    if (verdict.action !== 'ok') {
      options.log?.('sprout.child-mode', { action: verdict.action, reason: verdict.reason })
      return { ok: true, reply: verdict.reply, kind: 'blocked', emotion: 'calm' }
    }

    // 2. 系统指令
    if (isExitCommand(heard)) {
      return { ok: true, reply: '好，我先安静一会儿。想说话再按我。', kind: 'answer', emotion: 'calm' }
    }

    // 3. 时间 / 能力：不依赖孩子身份，也不进模型
    const timeAsk = matchTimeAsk(heard)
    if (timeAsk) {
      return { ok: true, reply: answerTime(timeAsk, new Date()), kind: 'answer', emotion: 'calm' }
    }
    if (isCapabilityAsk(heard)) {
      return { ok: true, reply: CAPABILITY_REPLY, kind: 'answer', emotion: 'calm' }
    }

    // 4. 数据查询：数字只由系统算，不交给模型
    const data = options.getData()
    const childId = childIdOf(explicitChildId)
    const quickKind = matchQuickQuery(heard)
    if (quickKind && data && childId) {
      const named = namedChildId(data, heard, childId)
      const subject = named ?? childId
      const quick = applyVoiceAction(
        data,
        { type: 'query', kind: quickKind },
        { childId: subject, now: new Date() }
      )
      const filtered = sproutChildMode.filterReply(quick.reply) ?? quick.reply
      options.log?.('sprout.local', { kind: quickKind, childId: subject })
      return {
        ok: true,
        reply: filtered,
        kind: 'answer',
        emotion: quick.emotion === 'happy' ? 'happy' : 'calm'
      }
    }

    // 5. 需要模型：判意图（严格 JSON），动作交给手机端
    if (!hasUsableAiProvider()) {
      options.log?.('sprout.no-model', { transcript: heard.slice(0, 20) })
      return {
        ok: true,
        reply: '这个我还不太会。不过我能帮你打卡、看今天还剩几项、查勋章。',
        kind: 'answer',
        emotion: 'calm'
      }
    }

    const situation =
      data && childId
        ? describeSituation(data, childId, new Date())
        : `今天：${new Date().toISOString().slice(0, 10)}`
    const system = [PERSONA, INTENT_RULES, '现状：', situation].join('\n')

    /* 出练习题要装得下「题干 + 问题 + 答案」，普通闲聊仍按短句走 */
    const practice = wantsPractice(heard)
    const intentStarted = Date.now()
    const historyMessages = history ?? []
    const ask = (extra?: string) =>
      requestAiChat(
        {
          messages: [
            { role: 'system', content: extra ? `${system}\n补充要求：${extra}` : system },
            ...historyMessages,
            { role: 'user', content: heard.slice(0, 500) }
          ],
          temperature: 0.4,
          maxTokens: practice ? 460 : 220
        },
        { timeoutMs: 12_000, maxRetries: 1 }
      )
    let result = await ask().catch((error: unknown) => ({
      ok: false as const,
      error: error instanceof Error ? error.message : '模型调用失败'
    }))
    /* 只回「好嘞，来一道五年级的应用题」却没给题目：补问一次，别让孩子干等 */
    if (practice && result.ok && 'text' in result && result.text && !hasQuestionBody(result.text)) {
      const retry = await ask(PRACTICE_REPAIR).catch(() => null)
      if (retry?.ok && 'text' in retry && retry.text && hasQuestionBody(retry.text)) result = retry
    }
    marks.intent = Date.now() - intentStarted

    if (!result.ok || !('text' in result) || !result.text?.trim()) {
      options.log?.('sprout.model-failed', {
        error: 'error' in result ? result.error : 'empty'
      })
      return {
        ok: true,
        reply: '我刚才没想明白。再说一次，或者点我一下也行。',
        kind: 'answer',
        emotion: 'calm'
      }
    }

    const intent = parseVoiceIntent(result.text)
    if (!intent) {
      return { ok: true, reply: '嗯，我在听着。', kind: 'answer', emotion: 'calm' }
    }

    const say = trimReply(
      sproutChildMode.filterReply(intent.say) ?? intent.say,
      practice ? 320 : MAX_REPLY_CHARS
    )
    if (intent.action) {
      options.log?.('sprout.action', { type: intent.action.type, transcript: heard.slice(0, 20) })
      return {
        ok: true,
        reply: say,
        action: intent.action as SproutAction,
        kind: 'action',
        emotion: 'calm'
      }
    }
    return { ok: true, reply: say, kind: 'answer', emotion: 'calm' }
  }

  /** 文本一轮：手机端 AI 伙伴首页直接把文字打过来，不再走 ASR */
  async function chat(input: {
    text: string
    childId?: string | null
    history?: unknown
  }): Promise<SproutChatResult> {
    const heard = correctTranscript(input?.text ?? '').trim()
    if (!heard) return { ok: false, reply: '', code: 'Empty', error: '没有要聊的话' }
    const marks: { intent?: number } = {}
    return respondToHeard(heard, input.childId, marks, normalizeHistory(input.history))
  }

  async function listenInner(
    input: {
      wavBase64: string
      childId?: string | null
    },
    marks: { asr?: number; intent?: number }
  ): Promise<SproutListenResult> {
    const prepared = preparePcm(input?.wavBase64 ?? '')
    if (!prepared.ok) return { ok: false, kind: 'error', code: prepared.code }
    const { pcm, bridge } = prepared

    let transcript = ''
    const asrStarted = Date.now()
    try {
      transcript = await bridge.transcribeFor('desktop', pcm)
    } catch (error) {
      options.log?.('sprout.asr-failed', {
        error: error instanceof Error ? error.message : String(error)
      })
      return { ok: false, kind: 'error', code: 'AsrFailed', timings: { asr: Date.now() - asrStarted } }
    }
    marks.asr = Date.now() - asrStarted

    const heard = correctTranscript(transcript)
    if (!heard.trim()) return { ok: false, kind: 'error', code: 'NoSpeech' }

    const chat = await respondToHeard(heard, input.childId, marks)
    return {
      ok: chat.ok,
      transcript: heard,
      kind: chat.kind,
      say: chat.reply,
      action: chat.action,
      emotion: chat.emotion ?? 'calm',
      code: chat.code
    }
  }

  /** 对外的一轮「听」：把分段耗时与总耗时一起带回去（只用于埋点） */
  async function listen(input: {
    wavBase64: string
    childId?: string | null
  }): Promise<SproutListenResult> {
    const started = Date.now()
    const marks: { asr?: number; intent?: number } = {}
    const result = await listenInner(input, marks)
    return {
      ...result,
      timings: { ...result.timings, ...marks, total: Date.now() - started }
    }
  }

  async function speak(input: { text: string; childId?: string | null }): Promise<SproutSpeakResult> {
    const text = trimReply(input?.text ?? '')
    if (!text) return { ok: false, code: 'Empty' }

    const bridge = options.getBridge?.() ?? null
    // 终端正在说话就别开第二路：两头出声孩子会听不清
    if (bridge?.terminalBusy()) return { ok: false, code: 'TerminalBusy' }

    const ttsStarted = Date.now()
    if (bridge && bridge.stats().source === 'cloud') {
      try {
        const wav = await bridge.synthesizeFor('desktop', text)
        return {
          ok: true,
          wavBase64: wav.toString('base64'),
          source: 'cloud',
          ttsMs: Date.now() - ttsStarted
        }
      } catch (error) {
        options.log?.('sprout.tts-cloud-failed', {
          error: error instanceof Error ? error.message : String(error)
        })
      }
    }

    // 全链都失败就报失败，不再直连系统语音绕过用户配置的 chain
    try {
      const result = await options.tts({ text, sampleRate: 24_000 })
      return {
        ok: true,
        wavBase64: result.wav.toString('base64'),
        source: result.provider === 'cloud' ? 'cloud' : 'local',
        ttsMs: Date.now() - ttsStarted
      }
    } catch (error) {
      options.log?.('sprout.tts-failed', {
        error: error instanceof Error ? error.message : String(error)
      })
      return { ok: false, code: 'SynthFailed', ttsMs: Date.now() - ttsStarted }
    }
  }

  function status(): SproutStatusResult {
    const bridge = options.getBridge?.() ?? null
    const snapshot = sproutChildMode.snapshot()
    return {
      cloudReady: Boolean(bridge && bridge.stats().source === 'cloud'),
      modelReady: hasUsableAiProvider(),
      turnsToday: snapshot.turnsToday ?? 0,
      turnsPerDay: sproutChildMode.limits.turnsPerDay,
      cooldownMs: Math.max(0, (snapshot.cooldownUntil ?? 0) - Date.now())
    }
  }

  /**
   * 只做转写：给小芽之外的功能（例如学习板块的语音录入）用。
   * 不判意图、不进模型、不占小芽每日轮次，说错最多是一句废话，不会触发任何动作。
   */
  async function transcribe(input: { wavBase64: string }): Promise<SproutTranscribeResult> {
    const prepared = preparePcm(input?.wavBase64 ?? '')
    if (!prepared.ok) return { ok: false, code: prepared.code }
    const started = Date.now()
    try {
      const transcript = await prepared.bridge.transcribeFor('desktop', prepared.pcm)
      const heard = correctTranscript(transcript).trim()
      if (!heard) return { ok: false, code: 'NoSpeech', ms: Date.now() - started }
      options.log?.('sprout.transcribe', { length: heard.length })
      return { ok: true, transcript: heard, ms: Date.now() - started }
    } catch (error) {
      options.log?.('sprout.transcribe-failed', {
        error: error instanceof Error ? error.message : String(error)
      })
      return { ok: false, code: 'AsrFailed', ms: Date.now() - started }
    }
  }

  return { listen, speak, transcribe, status, chat }
}
