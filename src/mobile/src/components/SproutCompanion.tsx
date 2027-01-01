import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DEFAULT_SPROUT_SETTINGS,
  canBubble,
  createInitialState,
  diffSproutState,
  emitSproutTelemetry,
  isQuiet,
  reduce,
  reportSproutInteract,
  reportSproutVoiceError,
  reportSproutVoiceTurn,
  sproutFailText,
  type ReduceContext,
  type SproutEvent,
  type SproutPage,
  type SproutState
} from '@shared/sprout'
import { buildBuddyDailySummary } from '@shared/buddy/summary'
import { SproutArt } from '@shared/sprout/SproutArt'
import type { SproutAction } from '@shared/types'
import { voiceTextHash } from '@shared/voice'
import { WavRecorder } from '@shared/voice/wavRecorder'
import { ReciteMeter } from '@shared/ui/ReciteMeter'
import { sproutVoiceGate, voicePlayer } from '@renderer/lib/voice'
import { markDailyBriefDone, readDailyBriefDate } from '@renderer/lib/buddy/dailyBrief'
import { syncEngine, useMobileStore } from '../lib/store'
import { activityAppliesToChild } from '@shared/activityScope'
import { todayKey } from '../lib/format'

/**
 * 手机端的小芽：在场、会动、能点，也能说话。
 *
 * 语音和电脑端走同一条链：手机录音 → 本机服务端 /v1/sprout/listen
 * → 家庭中转打到电脑 → 电脑用云端的耳朵听、用模型判意图
 * → 结果回到手机，气泡说文字、/v1/sprout/speak 拿 WAV 出声。
 * 打卡、兑换这类「办事」由手机自己按同一份规则落地，电脑在线时同步过去。
 *
 * 两个入口都能说话：点麦克风圆钮（点一下开始、再点结束），或长按小芽。
 */

const BUDGET_KEY = 'growbuddy-sprout-budget-mobile'
/** 第一次见到麦克风时提示一句，只提示一次 */
const HINT_KEY = 'growbuddy-sprout-voice-hint'
const LONG_PRESS_MS = 420
const MAX_RECORD_SECONDS = 15
const MIN_VOICE_MS = 1000

const SETTINGS_SIZE = 's' as const
const SETTINGS_OFFSET_Y = 0.78

type VoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking'

function loadBudget(now: number) {
  try {
    const raw = window.localStorage.getItem(BUDGET_KEY)
    if (!raw) return null
    return JSON.parse(raw) as { day: string; bubbles: number; introduced: SproutPage[] }
  } catch {
    return null
  }
}

function baseUrl(serverUrl: string): string {
  const text = serverUrl.trim().replace(/\/+$/, '')
  if (!text) return ''
  return /^https?:\/\//i.test(text) ? text : `https://${text}`
}

async function postJson<T>(url: string, token: string, body: unknown, timeoutMs: number): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      signal: controller.signal
    })
    const data = (await response.json().catch(() => ({}))) as T & { error?: string }
    if (!response.ok && !('ok' in data)) {
      throw new Error(data.error || `服务器返回 ${response.status}`)
    }
    return data
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw new Error('等太久了，没听清')
    throw error
  } finally {
    clearTimeout(timer)
  }
}

interface SproutCompanionProps {
  page: SproutPage
  /** 打开整屏弹层（背诗、确认框）时先躲起来 */
  hidden?: boolean
  onNavigate?: (page: SproutPage) => void
  /** 今天还剩几项，用于台词 */
  remaining?: number
}

export default function SproutCompanion({ page, hidden, onNavigate, remaining }: SproutCompanionProps) {
  const mobile = useMobileStore()
  // 家长在电脑端设置的静音 / 免打扰 / 角色开关随 meta.settings.sprout 同步下来；
  // 手机端只覆盖尺寸与位置，不覆盖家长的声音偏好。
  const sproutSettings = useMemo(
    () => ({
      ...DEFAULT_SPROUT_SETTINGS,
      ...(mobile.parts?.meta.settings.sprout ?? {}),
      size: SETTINGS_SIZE,
      offsetY: SETTINGS_OFFSET_Y
    }),
    [mobile.parts?.meta.settings.sprout]
  )
  const settingsRef = useRef(sproutSettings)
  settingsRef.current = sproutSettings
  const [state, setState] = useState<SproutState>(() => {
    const now = Date.now()
    const initial = createInitialState(now, page, sproutSettings)
    const saved = loadBudget(now)
    if (!saved) return initial
    return {
      ...initial,
      budget: { ...initial.budget, ...saved, recentTurns: [] }
    }
  })
  const stateRef = useRef(state)
  const lastTap = useRef(0)

  const [voicePhase, setVoicePhase] = useState<VoicePhase>('idle')
  const [voiceHint, setVoiceHint] = useState('')
  const [elapsed, setElapsed] = useState(0)
  /** 说话时的实时音量，孩子能看出小芽到底听没听见 */
  const [meter, setMeter] = useState({ level: 0, peak: 0 })
  const recorderRef = useRef<WavRecorder | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  /** 说话看门狗：语音卡住时把气泡放回文字态（和电脑端 voiceTurn 同一做法） */
  const speakGuard = useRef(0)

  const config = mobile.config
  const childId = mobile.activeChildId

  const ctx = (): ReduceContext => ({
    now: Date.now(),
    settings: settingsRef.current,
    remaining,
    hiddenReason: hidden ? 'parent' : null
  })

  const dispatch = useCallback(
    (event: SproutEvent) => {
      const prev = stateRef.current
      const result = reduce(prev, event, ctx())
      stateRef.current = result.state
      setState(result.state)
      try {
        window.localStorage.setItem(
          BUDGET_KEY,
          JSON.stringify({
            day: result.state.budget.day,
            bubbles: result.state.budget.bubbles,
            introduced: result.state.budget.introduced
          })
        )
      } catch {
        // 存不下也不影响使用
      }
      // 出现 / 隐藏 / 冒了新气泡：与电脑端用同一份判定
      for (const item of diffSproutState(prev, result.state, {
        remainingBubbles: Math.max(0, DEFAULT_SPROUT_SETTINGS.dailyBubbles - result.state.budget.bubbles)
      })) {
        emitSproutTelemetry(item)
      }
    },
    [remaining, hidden]
  )

  useEffect(() => {
    dispatch({ type: 'enter', page })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  /**
   * 气泡出声：和电脑端同一份语音包、同一套闸门。
   * 没命中音频（比如「按左边的 🎤 就能跟我说话」这种动态提示）就只留文字。
   */
  const lastSpokenBubble = useRef('')
  useEffect(() => {
    const bubble = state.bubble
    if (!bubble) return
    const key = `${bubble.text}|${bubble.proactive}`
    if (lastSpokenBubble.current === key) return
    lastSpokenBubble.current = key
    if (voicePhase !== 'idle') return
    const priority = state.phase === 'celebrating' ? 2 : bubble.proactive ? 1 : 3
    void voicePlayer.speak(bubble.text, {
      role: 'sprout',
      id: voiceTextHash(bubble.text),
      priority,
      delayMs: priority === 3 ? 60 : 240,
      ...sproutVoiceGate(settingsRef.current, false)
    })
  }, [state.bubble, state.phase, voicePhase])

  useEffect(() => {
    if (voicePhase !== 'idle') voicePlayer.stop()
  }, [voicePhase])

  useEffect(() => {
    if (hidden) dispatch({ type: 'hide', reason: 'parent' })
    else dispatch({ type: 'show' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden])

  useEffect(() => {
    const timer = window.setInterval(() => {
      dispatch({ type: 'idle', ms: Date.now() - stateRef.current.lastActiveAt })
    }, 20_000)
    return () => window.clearInterval(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 离开页面时别把麦克风晾着
  useEffect(() => {
    return () => {
      recorderRef.current?.cancel()
      recorderRef.current = null
      audioRef.current?.pause()
      voicePlayer.stop()
      window.clearTimeout(speakGuard.current)
      speakGuard.current = 0
    }
  }, [])

  // 打开弹层（背诗、设置）时如果正在录音，先收掉
  useEffect(() => {
    if (!hidden) return
    if (recorderRef.current) {
      recorderRef.current.cancel()
      recorderRef.current = null
    }
    setVoicePhase('idle')
  }, [hidden])

  // 第一次见面说一句「按麦克风跟我说话」
  useEffect(() => {
    if (!config?.deviceToken) return
    let seen = '1'
    try {
      seen = window.localStorage.getItem(HINT_KEY) ?? ''
    } catch {
      // 忽略
    }
    if (seen) return
    const timer = window.setTimeout(() => {
      dispatch({ type: 'say', text: '按左边的 🎤 就能跟我说话。', face: 'happy', proactive: true })
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [config?.deviceToken, dispatch])

  const say = useCallback((text: string, face?: SproutState['face']) => {
    dispatch({ type: 'say', text, face })
  }, [dispatch])

  /** 出声：拿电脑合成的 WAV 播；拿不到就只留气泡文字 */
  const speak = useCallback(
    async (text: string) => {
      const text2 = text.trim().slice(0, 120)
      if (!text2 || !config?.deviceToken) return
      const url = baseUrl(config.serverUrl)
      if (!url) return
      try {
        setVoicePhase('speaking')
        // 语音一旦卡住（服务端慢、audio.play() 不 resolve、系统音频通道被别的 App 占了），
        // 气泡会一直停在「我在说…」，孩子就再也看不到文字。和电脑端同一套兜底：4 秒拉回 idle。
        window.clearTimeout(speakGuard.current)
        speakGuard.current = window.setTimeout(() => {
          speakGuard.current = 0
          setVoicePhase((now) => (now === 'speaking' ? 'idle' : now))
        }, 4000)
        const result = await postJson<{ ok: boolean; wavBase64?: string }>(
          `${url}/v1/sprout/speak`,
          config.deviceToken,
          { text: text2, childId },
          20_000
        )
        if (!result.ok || !result.wavBase64) return
        const audio = new Audio(`data:audio/wav;base64,${result.wavBase64}`)
        audioRef.current?.pause()
        audioRef.current = audio
        await audio.play()
      } catch {
        // 声音出不来不影响文字
      } finally {
        window.clearTimeout(speakGuard.current)
        speakGuard.current = 0
        setVoicePhase((now) => (now === 'speaking' ? 'idle' : now))
      }
    },
    [config?.deviceToken, config?.serverUrl, childId]
  )

  /**
   * 每天第一次见到小芽：先简短播报一句打卡小结。
   *
   * 气泡只放短句（窄屏也就一两行），完整那句走语音。
   * 静音、免打扰、当日配额用尽都不播，也不记「今天播过」，换个时段进来还能补。
   */
  const briefedDate = useRef('')
  const briefScheduled = useRef('')
  const briefTimer = useRef(0)
  const briefSpeakTimer = useRef(0)
  useEffect(() => {
    const parts = mobile.parts
    if (!parts || !childId || hidden) return
    const date = todayKey()
    if (briefedDate.current === date || briefScheduled.current === date) return
    if (readDailyBriefDate('sprout', childId) === date) {
      briefedDate.current = date
      return
    }
    const now = Date.now()
    if (isQuiet(settingsRef.current, now)) return
    if (!canBubble(settingsRef.current, stateRef.current.budget)) return
    const summary = buildBuddyDailySummary({
      childId,
      today: date,
      childName: parts.meta.children.find((item) => item.id === childId)?.name,
      activities: parts.meta.activities,
      checkins: parts.checkins,
      holidays: parts.meta.settings.display?.holidays ?? []
    })
    briefScheduled.current = date
    let fired = false
    // 进页面时小芽还要先说问候，晚一点再插播，别抢话
    briefTimer.current = window.setTimeout(() => {
      fired = true
      briefScheduled.current = ''
      briefedDate.current = date
      dispatch({ type: 'say', text: summary.brief, face: 'happy', proactive: true })
      markDailyBriefDone('sprout', childId, date)
      briefSpeakTimer.current = window.setTimeout(() => {
        if (settingsRef.current.muted) return
        if (settingsRef.current.voiceRoles?.sprout === false) return
        void speak(summary.speech)
      }, 900)
    }, 2400)
    return () => {
      window.clearTimeout(briefTimer.current)
      // 还没播就被打断（切走了、数据刷新了）：放回未播状态，下次进来再补
      if (!fired) briefScheduled.current = ''
    }
  }, [childId, dispatch, hidden, mobile.parts, speak])

  useEffect(
    () => () => {
      window.clearTimeout(briefTimer.current)
      window.clearTimeout(briefSpeakTimer.current)
    },
    []
  )

  /** 动作：手机端只做打卡与兑换，其余（计时、背诗）请回电脑 */
  const runAction = useCallback(
    async (action: SproutAction): Promise<string> => {
      const parts = mobile.parts
      if (!parts) return '还没同步到数据，等会儿再说。'
      if (action.type === 'checkin') {
        const wanted = action.activity.trim()
        const activities = parts.meta.activities.filter(
          (item) => !item.archived && activityAppliesToChild(item, mobile.activeChildId)
        )
        const hit =
          activities.find((item) => item.name === wanted) ??
          activities.find((item) => item.name.includes(wanted) || wanted.includes(item.name))
        if (!hit) return `没找到「${wanted}」，点「今天」看看清单吧。`
        await syncEngine.toggleCheckin(hit.id)
        return `「${hit.name}」打卡好了。`
      }
      if (action.type === 'redeem') {
        const wanted = action.reward.trim()
        const reward =
          parts.meta.rewards.find((item) => item.name === wanted) ??
          parts.meta.rewards.find((item) => item.name.includes(wanted) || wanted.includes(item.name))
        if (!reward) return '货架上没有这个，去「奖励」里看看？'
        const result = await syncEngine.redeemReward({ rewardId: reward.id })
        return result.ok ? `「${reward.name}」兑换好了。` : result.error || '这次没换成。'
      }
      if (action.type === 'timer') return '计时器要在电脑上开，或者点我菜单里的「计时」。'
      return '这个我办不了，去对应页面看看吧。'
    },
    [mobile.parts]
  )

  const turnStarted = useRef(0)

  const startVoice = useCallback(async () => {
    if (voicePhase !== 'idle') return
    if (!config?.deviceToken) {
      say('先和电脑配对吧，配好了我才能听见你说话。')
      return
    }
    const recorder = new WavRecorder({
      maxSeconds: MAX_RECORD_SECONDS,
      onTick: (ms) => setElapsed(ms),
      onLevel: (level, peak) => setMeter({ level, peak }),
      onLimit: () => void finishRef.current?.()
    })
    try {
      await recorder.start()
    } catch (error) {
      setVoiceHint(error instanceof Error ? error.message : '打不开麦克风')
      setVoicePhase('idle')
      setMeter({ level: 0, peak: 0 })
      reportSproutVoiceError('MicBlocked', 'listen')
      return
    }
    turnStarted.current = Date.now()
    recorderRef.current = recorder
    try {
      window.localStorage.setItem(HINT_KEY, '1')
    } catch {
      // 忽略
    }
    setElapsed(0)
    setVoiceHint('')
    setVoicePhase('listening')
  }, [config?.deviceToken, voicePhase, say])

  /** 手机端一轮语音的埋点：只报类型、成败、长度，正文不上报 */
  const reportTurn = useCallback(
    (ok: boolean, kind: string, code: string | undefined, length: number, action?: string) => {
      const started = turnStarted.current
      turnStarted.current = 0
      reportSproutVoiceTurn({
        ok,
        kind,
        action,
        code,
        ms: started ? Date.now() - started : 0,
        transcriptLength: length
      })
    },
    []
  )

  const finishVoice = useCallback(async () => {
    const recorder = recorderRef.current
    if (!recorder) return
    recorderRef.current = null
    setMeter({ level: 0, peak: 0 })
    let recording
    try {
      recording = await recorder.stop()
    } catch {
      setVoicePhase('idle')
      return
    }
    if (recording.durationMs < MIN_VOICE_MS || recording.silent) {
      setVoicePhase('idle')
      say('没听见声音，靠近一点再说一次。')
      reportSproutVoiceError('TooShort', 'listen')
      reportTurn(false, 'error', 'TooShort', 0)
      return
    }
    setVoicePhase('thinking')
    const url = baseUrl(config?.serverUrl ?? '')
    try {
      const result = await postJson<{
        ok: boolean
        transcript?: string
        kind?: 'answer' | 'action' | 'blocked' | 'error'
        say?: string
        action?: SproutAction
        emotion?: 'happy' | 'calm' | 'thinking'
        code?: string
        error?: string
      }>(`${url}/v1/sprout/listen`, config?.deviceToken ?? '', { audio: recording.base64, childId }, 40_000)

      if (!result.ok) {
        // 失败话术与电脑端用同一张表（desktop_offline / Limited / NotConfigured …）
        const message = result.code ? sproutFailText(result.code) : result.error || sproutFailText()
        setVoicePhase('idle')
        say(message)
        reportSproutVoiceError(result.code || 'Unknown', 'listen')
        reportTurn(false, 'error', result.code || 'Unknown', 0)
        return
      }

      const heardLength = (result.transcript ?? '').length
      const line = result.say || '嗯，我在听着。'
      const face = result.emotion === 'happy' ? 'happy' : result.kind === 'blocked' ? 'calm' : 'listen'
      if (result.kind === 'action' && result.action) {
        const done = await runAction(result.action)
        say(done, 'happy')
        setVoicePhase('idle')
        void speak(done)
        reportTurn(true, 'action', undefined, heardLength, result.action.type)
        return
      }
      say(line, face)
      setVoicePhase('idle')
      void speak(line)
      reportTurn(true, result.kind ?? 'answer', undefined, heardLength)
    } catch (error) {
      setVoicePhase('idle')
      say(error instanceof Error ? error.message : '网络不太好，等会儿再说。')
      reportSproutVoiceError('Network', 'think')
      reportTurn(false, 'error', 'Network', 0)
    }
  }, [config?.deviceToken, config?.serverUrl, childId, say, runAction, speak, reportTurn])

  // onLimit 里要调到最新的 finishVoice，用 ref 兜住
  const finishRef = useRef<(() => void) | null>(null)
  finishRef.current = () => void finishVoice()

  const onTap = () => {
    if (voicePhase === 'listening') {
      void finishVoice()
      return
    }
    if (voicePhase !== 'idle') return
    const now = Date.now()
    if (now - lastTap.current < 300) {
      lastTap.current = 0
      onNavigate?.('badges')
      return
    }
    lastTap.current = now
    reportSproutInteract('tap', page)
    dispatch({ type: 'tap' })
  }

  const longPress = useRef(0)
  const onPressStart = () => {
    window.clearTimeout(longPress.current)
    longPress.current = window.setTimeout(() => {
      reportSproutInteract('long-press', page)
      void startVoice()
    }, LONG_PRESS_MS)
  }
  const onPressEnd = () => {
    window.clearTimeout(longPress.current)
    if (recorderRef.current) void finishVoice()
  }

  if (state.phase === 'hidden') return null

  const lyric =
    voicePhase === 'listening'
      ? `松手就好 · ${Math.max(0, Math.round(elapsed / 1000))}s`
      : voicePhase === 'thinking'
        ? '我在想…'
        : voicePhase === 'speaking'
          ? '我在说…'
          : ''

  const bubbleText = voiceHint || (voicePhase === 'idle' ? state.bubble?.text : '')

  return (
    <div className={`sprout sprout--${state.phase === 'sleeping' ? 'sleep' : 'awake'}`}>
      {(lyric || bubbleText) && (
        <div
          className={`sprout-bubble sprout-bubble--${state.bubble?.tone ?? 'idle'} ${
            voicePhase !== 'idle' ? 'sprout-bubble--voice' : ''
          }`}
        >
          {lyric || bubbleText}
        </div>
      )}

      <button
        type="button"
        className={`sprout-body ${voicePhase === 'listening' ? 'is-listening' : ''}`}
        aria-label={voicePhase === 'listening' ? '说完' : '小芽'}
        onClick={onTap}
        onPointerDown={onPressStart}
        onPointerUp={onPressEnd}
        onPointerLeave={onPressEnd}
        onContextMenu={(event) => event.preventDefault()}
      >
        <SproutArt
          face={voicePhase === 'listening' ? 'listen' : voicePhase === 'thinking' ? 'think' : state.face}
          pose={voicePhase === 'speaking' ? 'speak' : voicePhase === 'listening' ? 'lean' : state.pose}
          baseUrl="./sprout/base.png"
        />
      </button>

      <button
        type="button"
        className={`sprout-mic ${voicePhase === 'listening' ? 'is-on' : ''}`}
        aria-label={voicePhase === 'listening' ? '说完了' : '和小芽说话'}
        disabled={voicePhase === 'thinking' || voicePhase === 'speaking'}
        onClick={() => {
          reportSproutInteract('voice', page)
          if (voicePhase === 'listening') void finishVoice()
          else void startVoice()
        }}
      >
        {voicePhase === 'listening' ? '✓' : '🎤'}
      </button>

      {voicePhase === 'listening' ? (
        <ReciteMeter level={meter.level} peak={meter.peak} compact className="sprout-meter" />
      ) : null}
    </div>
  )
}
