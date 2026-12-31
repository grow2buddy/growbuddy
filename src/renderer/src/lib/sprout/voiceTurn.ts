import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppData, SproutAction, SproutSettings } from '@shared/types'
import { applyVoiceAction } from '@shared/ai/business'
import type { SproutEvent, SproutVoicePhase } from '@shared/sprout'
import {
  reportSproutVoiceError,
  reportSproutVoiceTurn,
  sproutFailText
} from '@shared/sprout'
import { WavRecorder, type WavRecording } from '@shared/voice/wavRecorder'
import type { useApp } from '../../store'

type AppApi = ReturnType<typeof useApp>

/**
 * 孩子端小芽的「听 / 办 / 说」。
 *
 * 分工与主进程一致：
 * - 听：录音交给主进程（云端 Key 在那边），拿回 transcript + 要念的话 + 可能的动作；
 * - 办：动作在渲染层用 store actions 执行，和手点界面完全同一条路；
 * - 说：把要念的话交回主进程合成，这里只负责播放。
 */

const MAX_SECONDS = 15
const MIN_MS = 400

/** 一轮语音的待上报数据：合成耗时要等播报那一步才知道，所以先存着 */
interface PendingTurn {
  ok: boolean
  kind: string
  action?: string
  code?: string
  transcriptLength: number
  timings?: { asr?: number; intent?: number; total?: number }
}

export interface UseSproutVoiceOptions {
  app: AppApi
  settings: SproutSettings
  childId: string | null
  childName?: string
  dispatch: (event: SproutEvent) => void
  onNavigate?: (page: 'home' | 'study' | 'timers' | 'goals' | 'ledger' | 'rewards') => void
}

export interface UseSproutVoiceResult {
  phase: SproutVoicePhase
  elapsedMs: number
  error: string
  /** 最近一轮听见的话，用于面板显示 */
  transcript: string
  /** 云端耳朵是否可用 */
  supported: boolean
  start: () => void
  stop: () => void
  cancel: () => void
  speak: (text: string) => void
  stopSpeak: () => void
}

export function useSproutVoice(options: UseSproutVoiceOptions): UseSproutVoiceResult {
  const { app, settings, childId, dispatch, onNavigate } = options
  const [phase, setPhase] = useState<SproutVoicePhase>('idle')
  const [elapsedMs, setElapsedMs] = useState(0)
  const [error, setError] = useState('')
  const [transcript, setTranscript] = useState('')
  const [supported, setSupported] = useState(false)

  const recorderRef = useRef<WavRecorder | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const urlRef = useRef<string>('')
  /** 播报看门狗：合成或解码卡住时别让「我在说…」一直盖住文字气泡 */
  const speakGuardRef = useRef<number>(0)
  const mountedRef = useRef(true)
  const phaseRef = useRef<SproutVoicePhase>('idle')
  phaseRef.current = phase
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const appRef = useRef(app)
  appRef.current = app

  /** 本轮从按下开始计时，用于埋点里的总耗时 */
  const turnStartedRef = useRef(0)
  /** 待上报的一轮；等播报那一步拿到合成耗时再一次性发出 */
  const pendingRef = useRef<PendingTurn | null>(null)

  /**
   * 发一轮语音的埋点。只报类型、成败、长度和分段耗时，
   * 听见的原话与小芽的回答都不上报（可能有孩子姓名）。
   */
  const flushTurn = useCallback((ttsMs?: number) => {
    const pending = pendingRef.current
    if (!pending) return
    pendingRef.current = null
    const started = turnStartedRef.current
    turnStartedRef.current = 0
    reportSproutVoiceTurn({
      ok: pending.ok,
      kind: pending.kind,
      action: pending.action,
      code: pending.code,
      ms: started ? Date.now() - started : 0,
      transcriptLength: pending.transcriptLength,
      asrMs: pending.timings?.asr,
      modelMs: pending.timings?.intent,
      ttsMs
    })
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      // 播报没走完就被卸载：把这一轮的埋点补发掉，别丢
      flushTurn()
      recorderRef.current?.cancel()
      recorderRef.current = null
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
      urlRef.current = ''
    }
  }, [flushTurn])

  // 云端耳朵是否可用：不支持时按钮显示为「只能点」
  useEffect(() => {
    let alive = true
    const api = window.babyAPI
    if (!api?.sproutStatus) {
      setSupported(false)
      return
    }
    void api
      .sproutStatus()
      .then((status) => {
        if (alive) setSupported(Boolean(status?.cloudReady))
      })
      .catch(() => {
        if (alive) setSupported(false)
      })
    return () => {
      alive = false
    }
  }, [])

  const clearSpeakGuard = useCallback(() => {
    if (speakGuardRef.current) {
      window.clearTimeout(speakGuardRef.current)
      speakGuardRef.current = 0
    }
  }, [])

  const stopSpeak = useCallback(() => {
    clearSpeakGuard()
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current)
      urlRef.current = ''
    }
    setPhase((current) => (current === 'speaking' ? 'idle' : current))
  }, [clearSpeakGuard])

  /** 说：合成 + 播放。静音时只更新表情，不出声。 */
  const speak = useCallback(
    (text: string) => {
      const line = (text ?? '').trim()
      if (!line) return
      const api = window.babyAPI
      const muted = settingsRef.current.muted
      if (muted || !api?.sproutSpeak) {
        setPhase((current) => (current === 'listening' ? current : 'idle'))
        // 静音或没有合成通道：不出声，也不等 tts 耗时
        flushTurn(0)
        return
      }
      stopSpeak()
      setPhase('speaking')
      // 合成要真调云端，网络差的时候可能几十秒不回来；超过 4s 就先把文字气泡放回来，
      // 别让孩子一直看着「我在说…」却不知道它说了什么。合成晚到仍会补播。
      clearSpeakGuard()
      speakGuardRef.current = window.setTimeout(() => {
        speakGuardRef.current = 0
        if (!mountedRef.current) return
        setPhase((current) => (current === 'speaking' ? 'idle' : current))
      }, 4_000)
      void api
        .sproutSpeak({ text: line.slice(0, 120), childId })
        .then((result) => {
          if (!mountedRef.current) return
          // 合成回来了：这一轮的埋点到此补全 tts 耗时
          flushTurn(result?.ttsMs)
          if (!result?.ok || !result.wavBase64) {
            clearSpeakGuard()
            setPhase('idle')
            return
          }
          const binary = atob(result.wavBase64)
          const bytes = new Uint8Array(binary.length)
          for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
          const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }))
          urlRef.current = url
          const audio = new Audio(url)
          audio.volume = Math.min(1, Math.max(0, settingsRef.current.voiceVolume ?? 0.9))
          audio.onended = () => {
            if (!mountedRef.current) return
            clearSpeakGuard()
            if (urlRef.current === url) {
              URL.revokeObjectURL(url)
              urlRef.current = ''
            }
            audioRef.current = null
            setPhase((current) => (current === 'speaking' ? 'idle' : current))
          }
          audio.onerror = () => {
            clearSpeakGuard()
            audioRef.current = null
            setPhase('idle')
          }
          audioRef.current = audio
          void audio.play().catch(() => {
            // 浏览器拦自动播放：退回文字气泡，不报错
            clearSpeakGuard()
            setPhase('idle')
          })
        })
        .catch(() => {
          clearSpeakGuard()
          flushTurn(0)
          if (mountedRef.current) setPhase('idle')
        })
    },
    [childId, clearSpeakGuard, flushTurn, stopSpeak]
  )

  /** 把语音要求的动作落到界面上，返回要念的反馈 */
  const runAction = useCallback(
    (action: SproutAction): string => {
      const store = appRef.current
      const data: AppData | null = store.data
      if (!data) return '数据还在加载，等一下再说。'
      const now = new Date()

      switch (action.type) {
        case 'checkin': {
          const wanted = (action as { activity: string }).activity.trim()
          const activities = data.activities ?? []
          const hit =
            activities.find((item) => item.name === wanted) ??
            activities.find((item) => wanted.includes(item.name) || item.name.includes(wanted))
          if (!hit) return `我没找到「${wanted}」这一项，去首页看看名字对不对？`
          store.actions.checkin(hit.id, undefined, 'child')
          return `好，${hit.name} 打上卡了。`
        }
        case 'query': {
          const kind = (action as { kind: 'today' | 'medals' | 'rewards' | 'timers' }).kind
          const childIdForQuery = store.activeChild?.id ?? childId ?? null
          if (!childIdForQuery) return '先选一下是谁，我才能查。'
          const result = applyVoiceAction(data, { type: 'query', kind }, { childId: childIdForQuery, now })
          return result.reply
        }
        case 'redeem': {
          const wanted = (action as { reward: string }).reward.trim()
          const rewards = data.rewards ?? []
          const hit =
            rewards.find((item) => item.name === wanted) ??
            rewards.find((item) => wanted.includes(item.name) || item.name.includes(wanted))
          if (!hit) return `奖励库里没有「${wanted}」，去奖励页挑一个吧。`
          if (typeof hit.stock === 'number' && hit.stock <= 0) return `「${hit.name}」已经兑完了。`
          const id = store.actions.redeem({
            reward: hit.name,
            cost: hit.cost,
            type: hit.type,
            device: hit.device,
            minutes: hit.minutes,
            playMode: hit.playMode,
            plays: hit.plays,
            gameId: hit.gameId,
            startNow: hit.type === 'screen' || hit.type === 'game' ? true : undefined,
            rewardId: hit.id
          })
          if (!id) return '勋章还不够，先把今天的任务做完吧。'
          return `兑好啦：${hit.name}。`
        }
        case 'timer': {
          const { minutes, title } = action as { minutes: number; title?: string }
          const safe = Math.min(180, Math.max(1, Math.round(minutes || 0)))
          const ok = store.actions.addTimer({
            title: title?.trim() || '小芽计时',
            emoji: '⏳',
            minutes: safe,
            childId: childId ?? store.activeChild?.id ?? null,
            source: 'manual',
            createdBy: 'child'
          })
          return ok ? `好，${safe} 分钟的计时开起来了。` : '计时开不起来，去计时页看看。'
        }
        case 'recite': {
          const title = (action as { title: string }).title.trim()
          onNavigate?.('study')
          store.actions.showToast(`去「学习」里背《${title}》吧`)
          return `好，我们翻到《${title}》。`
        }
        default:
          return '嗯，我在。'
      }
    },
    [childId, onNavigate]
  )

  /** 失败就地收尾：话术 + 状态 + 两条埋点（错误码 + 这一轮的结果） */
  const failTurn = useCallback(
    (code: string, stage: 'listen' | 'think' | 'speak', transcriptLength = 0) => {
      setPhase('idle')
      setError(sproutFailText(code))
      dispatch({ type: 'voiceError', code })
      reportSproutVoiceError(code, stage)
      pendingRef.current = { ok: false, kind: 'error', code, transcriptLength }
      flushTurn()
    },
    [dispatch, flushTurn]
  )

  const silence = useCallback(
    (text: string) => {
      setError(text)
      dispatch({ type: 'voiceError', code: 'NoSpeech' })
      reportSproutVoiceError('NoSpeech', 'listen')
      pendingRef.current = { ok: false, kind: 'error', code: 'NoSpeech', transcriptLength: 0 }
      flushTurn()
    },
    [dispatch, flushTurn]
  )

  const start = useCallback(() => {
    if (recorderRef.current) return
    // 播报 / 思考中不开麦：麦克风会拾到自己的声音，变成自问自答
    if (phaseRef.current === 'speaking' || phaseRef.current === 'thinking') return
    setError('')
    setTranscript('')
    turnStartedRef.current = Date.now()
    const recorder = new WavRecorder({
      maxSeconds: MAX_SECONDS,
      onTick: (ms) => {
        if (mountedRef.current) setElapsedMs(ms)
      },
      onLimit: () => {
        // 到时长上限自动收
        void finishRef.current?.()
      }
    })
    recorderRef.current = recorder
    setPhase('listening')
    setElapsedMs(0)
    dispatch({ type: 'voiceStart' })
    recorder.start().catch((caught: unknown) => {
      recorderRef.current = null
      setPhase('idle')
      silence(
        caught instanceof Error && caught.message
          ? '打不开麦克风，检查一下系统有没有允许录音。'
          : '麦克风没打开，先点我说说话？'
      )
    })
  }, [dispatch, silence])

  const finishRef = useRef<(() => Promise<void>) | null>(null)

  const finish = useCallback(async () => {
    const recorder = recorderRef.current
    if (!recorder) return
    recorderRef.current = null
    let recording: WavRecording | null = null
    try {
      recording = await recorder.stop()
    } catch {
      recording = null
    }
    setElapsedMs(0)
    if (!recording || recording.durationMs < MIN_MS || recording.silent) {
      failTurn('TooShort', 'listen')
      return
    }
    setPhase('thinking')
    dispatch({ type: 'voiceThinking' })
    const api = window.babyAPI
    if (!api?.sproutListen) {
      failTurn('NotConfigured', 'listen')
      return
    }
    // 埋点只记识别文本的长度，不记原文
    let heardLength = 0
    try {
      const result = await api.sproutListen({
        wavBase64: recording.base64,
        childId: childId ?? null
      })
      if (!mountedRef.current) return
      if (result?.transcript) setTranscript(result.transcript)
      heardLength = (result?.transcript ?? '').length

      if (!result?.ok) {
        const code = result?.code ?? ''
        failTurn(code || 'NoSpeech', 'listen', heardLength)
        return
      }
      if (result.kind === 'blocked') {
        setPhase('idle')
        pendingRef.current = {
          ok: true,
          kind: 'blocked',
          transcriptLength: heardLength,
          timings: result.timings
        }
        dispatch({
          type: 'voiceReply',
          text: result.say || '这个我们换个话题吧。',
          emotion: 'calm'
        })
        return
      }
      if (result.action) {
        // 办事：动作在渲染层执行（和手点界面同一条路），要念的话由状态机统一下发
        const reply = result.say || runAction(result.action)
        setError('')
        pendingRef.current = {
          ok: true,
          kind: 'action',
          action: result.action.type,
          transcriptLength: heardLength,
          timings: result.timings
        }
        dispatch({ type: 'voiceReply', text: reply, emotion: 'happy' })
        return
      }
      setError('')
      pendingRef.current = {
        ok: true,
        kind: result.kind ?? 'answer',
        transcriptLength: heardLength,
        timings: result.timings
      }
      dispatch({
        type: 'voiceReply',
        text: result.say || '嗯，我在。',
        emotion: result.emotion === 'happy' ? 'happy' : 'calm'
      })
    } catch {
      if (!mountedRef.current) return
      failTurn('AsrFailed', 'think', heardLength)
    }
  }, [childId, dispatch, failTurn, runAction])

  finishRef.current = finish

  const stop = useCallback(() => {
    void finishRef.current?.()
  }, [])

  const cancel = useCallback(() => {
    recorderRef.current?.cancel()
    recorderRef.current = null
    setPhase('idle')
    setElapsedMs(0)
    dispatch({ type: 'voiceStop' })
  }, [dispatch])

  return { phase, elapsedMs, error, transcript, supported, start, stop, cancel, speak, stopSpeak }
}
