/**
 * 学习录入用的语音转写：录一段 → 主进程只做识别 → 文本回填到输入框。
 *
 * 不做意图判断、不占小芽的每日轮次，说错了最多是多一行文字，
 * 不会像小芽对话那样触发打卡或计时。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { WavRecorder, type WavRecording } from '@shared/voice/wavRecorder'

/** 录入一句话不需要太长，20 秒足够说清一条作业 */
const MAX_SECONDS = 20
/** 少于这个时长基本是误触 */
const MIN_MS = 600

export const DICTATION_ERROR_TEXT: Record<string, string> = {
  NotConfigured: '语音识别还没就绪：需要登录云端语音，或稍后再试',
  TerminalBusy: '小智终端正在说话，等它说完再录',
  TooShort: '说得太短了，按住多说一会儿',
  NoSpeech: '没听到声音，靠近麦克风再说一次',
  AsrFailed: '这次没识别出来，再说一次试试'
}

export interface DictationState {
  recording: boolean
  /** 录音中已录秒数 */
  seconds: number
  /** 最近一次的错误提示，重新开录时清空 */
  error: string
  available: boolean
  toggle: () => void
  stop: () => void
}

export function dictationErrorText(code: string | undefined): string {
  if (!code) return '语音识别失败，再试一次'
  return DICTATION_ERROR_TEXT[code] ?? '语音识别失败，再试一次'
}

export function useDictation(options: {
  onText: (text: string) => void
  /** 每次识别成功后把文本追加到哪里由调用方决定 */
  maxSeconds?: number
}): DictationState {
  const { onText } = options
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState('')
  const recorderRef = useRef<WavRecorder | null>(null)
  const mountedRef = useRef(true)
  const onTextRef = useRef(onText)
  onTextRef.current = onText

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      recorderRef.current?.cancel()
      recorderRef.current = null
    }
  }, [])

  const finish = useCallback(async () => {
    const recorder = recorderRef.current
    if (!recorder) return
    recorderRef.current = null
    setRecording(false)
    setSeconds(0)

    let captured: WavRecording | null = null
    try {
      captured = await recorder.stop()
    } catch {
      captured = null
    }
    if (!mountedRef.current) return
    if (!captured || captured.silent || captured.durationMs < MIN_MS) {
      setError(dictationErrorText('TooShort'))
      return
    }
    const api = window.babyAPI
    if (!api?.sproutTranscribe) {
      setError(dictationErrorText('NotConfigured'))
      return
    }
    try {
      const result = await api.sproutTranscribe({ wavBase64: captured.base64 })
      if (!mountedRef.current) return
      if (!result?.ok || !result.transcript) {
        setError(dictationErrorText(result?.code))
        return
      }
      setError('')
      onTextRef.current(result.transcript)
    } catch {
      if (mountedRef.current) setError(dictationErrorText('AsrFailed'))
    }
  }, [])

  const finishRef = useRef(finish)
  finishRef.current = finish

  const stop = useCallback(() => {
    void finishRef.current()
  }, [])

  const toggle = useCallback(() => {
    if (recorderRef.current) {
      void finishRef.current()
      return
    }
    setError('')
    setSeconds(0)
    const recorder = new WavRecorder({
      maxSeconds: options.maxSeconds ?? MAX_SECONDS,
      onTick: (ms) => {
        if (mountedRef.current) setSeconds(Math.round(ms / 100) / 10)
      },
      onLimit: () => {
        void finishRef.current()
      }
    })
    recorderRef.current = recorder
    setRecording(true)
    recorder.start().catch(() => {
      recorderRef.current = null
      if (!mountedRef.current) return
      setRecording(false)
      setSeconds(0)
      setError('打不开麦克风，检查一下系统有没有允许录音')
    })
  }, [options.maxSeconds])

  return {
    recording,
    seconds,
    error,
    available: typeof window !== 'undefined' && Boolean(window.babyAPI?.sproutTranscribe),
    toggle,
    stop
  }
}
