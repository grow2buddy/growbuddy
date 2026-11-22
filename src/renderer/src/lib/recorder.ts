import { useCallback, useEffect, useRef, useState } from 'react'
import { RECORDING_MAX_BYTES, RECORDING_MAX_SECONDS } from '@shared/recordings'
import type { RecordingKind, SavedRecording } from '@shared/types'
import { nowISO, todayKey } from './date'

export interface RecorderPreset {
  kind: RecordingKind
  title: string
  activityId?: string
  epicId?: string
  stageId?: string
}

export type RecorderPhase = 'idle' | 'starting' | 'recording' | 'paused' | 'saving'

export interface SavedRecordingResult {
  id: string
  childId: string
  preset: RecorderPreset
  file: SavedRecording
  durationSec: number
  date: string
  at: string
}

/** 生成默认标题：作品录制 · 11-22 */
export function defaultRecordingTitle(prefix = '录制'): string {
  return `${prefix} · ${todayKey().slice(5).replace('-', '/')}`
}

const PRESET_LISTENERS = new Set<(preset: RecorderPreset) => void>()

/** 任意页面请求打开录屏弹窗（作品打卡、史诗关卡、浮条共用） */
export function requestRecording(preset: Partial<RecorderPreset> = {}): void {
  const full: RecorderPreset = {
    kind: preset.kind ?? 'free',
    title: preset.title?.trim() || defaultRecordingTitle(),
    activityId: preset.activityId,
    epicId: preset.epicId,
    stageId: preset.stageId
  }
  for (const listener of PRESET_LISTENERS) listener(full)
}

export function subscribeRecordingRequests(listener: (preset: RecorderPreset) => void): () => void {
  PRESET_LISTENERS.add(listener)
  return () => PRESET_LISTENERS.delete(listener)
}

/** 选择一个 MediaRecorder 支持的编码；优先 VP8，VP9 在部分显卡上录不出数据 */
export function pickRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  const candidates = ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm']
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime
    } catch {
      // 某些平台 isTypeSupported 会抛错，继续尝试下一个
    }
  }
  return ''
}

function describeError(error: unknown): string {
  const name = (error as { name?: string } | null)?.name
  if (name === 'NotAllowedError') return '你取消了录屏授权，或系统不允许录屏'
  if (name === 'NotFoundError') return '没有找到可录制的屏幕或窗口'
  if (name === 'NotReadableError') return '录屏源被占用，请换一个窗口再试'
  if (name === 'AbortError') return '录屏已取消'
  const message = (error as { message?: string } | null)?.message
  return message || '录屏失败，请稍后重试'
}

async function requestDisplayStream(sourceId: string): Promise<MediaStream> {
  try {
    return await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30, max: 30 } },
      audio: false
    })
  } catch (error) {
    // 旧版 Electron 回退：用 chromeMediaSource 约束直接采集指定源
    const constraints = {
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: sourceId
        }
      }
    } as unknown as MediaStreamConstraints
    return await navigator.mediaDevices.getUserMedia(constraints)
  }
}

/** 从录制结果里截一帧做封面，失败时返回 undefined */
export async function captureRecordingThumb(blob: Blob): Promise<string | undefined> {
  const url = URL.createObjectURL(blob)
  const video = document.createElement('video')
  video.src = url
  video.muted = true
  video.playsInline = true
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve()
      video.onerror = () => reject(new Error('视频加载失败'))
    })
    if (!video.videoWidth || !video.videoHeight) return undefined
    const target = Number.isFinite(video.duration) && video.duration > 1 ? Math.min(1, video.duration / 2) : 0
    if (target > 0) {
      video.currentTime = target
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve()
        window.setTimeout(resolve, 500)
      })
    }
    const width = 480
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = Math.max(1, Math.round((width * video.videoHeight) / video.videoWidth))
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.72)
  } catch {
    return undefined
  } finally {
    URL.revokeObjectURL(url)
  }
}

export interface ScreenRecorder {
  phase: RecorderPhase
  elapsedSec: number
  error: string | null
  activePreset: RecorderPreset | null
  start: (input: {
    sourceId: string
    preset: RecorderPreset
    childId: string
  }) => Promise<boolean>
  pause: () => void
  resume: () => void
  stop: () => void
  cancel: () => void
  clearError: () => void
}

/** 屏幕/窗口录制状态机：MediaRecorder 分片录制，停止后交给主进程落盘 */
export function useScreenRecorder(input: {
  onSaved?: (result: SavedRecordingResult) => void
} = {}): ScreenRecorder {
  const [phase, setPhase] = useState<RecorderPhase>('idle')
  const [elapsedSec, setElapsedSec] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [activePreset, setActivePreset] = useState<RecorderPreset | null>(null)

  const phaseRef = useRef<RecorderPhase>('idle')
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const blobResolveRef = useRef<((blob: Blob) => void) | null>(null)
  const timerRef = useRef<number | null>(null)
  const accumulatedMsRef = useRef(0)
  const segmentStartedAtRef = useRef(0)
  const presetRef = useRef<RecorderPreset | null>(null)
  const childIdRef = useRef<string>('')
  const onSavedRef = useRef(input.onSaved)
  onSavedRef.current = input.onSaved

  const setPhaseSafe = useCallback((next: RecorderPhase) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const currentElapsedMs = useCallback(() => {
    const base = accumulatedMsRef.current
    return phaseRef.current === 'recording' ? base + (Date.now() - segmentStartedAtRef.current) : base
  }, [])

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    recorderRef.current = null
    chunksRef.current = []
  }, [])

  const finish = useCallback(
    async (save: boolean) => {
      const recorder = recorderRef.current
      if (!recorder || recorder.state === 'inactive') return
      clearTimer()
      const durationSec = Math.max(1, Math.round(currentElapsedMs() / 1000))
      const blobPromise = new Promise<Blob>((resolve) => {
        blobResolveRef.current = resolve
      })
      if (save) setPhaseSafe('saving')
      try {
        recorder.stop()
      } catch {
        // 已经停止
      }
      const blob = await blobPromise
      releaseStream()
      blobResolveRef.current = null
      if (!save) {
        setPhaseSafe('idle')
        setElapsedSec(0)
        setActivePreset(null)
        accumulatedMsRef.current = 0
        return
      }
      try {
        if (blob.size === 0) throw new Error('没有录到画面，请重新录制')
        if (blob.size > RECORDING_MAX_BYTES) throw new Error('视频超过 1.5GB，请缩短录制时间')
        const preset = presetRef.current
        const childId = childIdRef.current
        if (!preset || !childId) throw new Error('录制信息丢失，请重新开始')
        const thumb = await captureRecordingThumb(blob)
        const id = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
        const data = await blob.arrayBuffer()
        const saved = await window.babyAPI?.saveRecording({
          id,
          mime: (blob.type || 'video/webm').split(';')[0],
          durationSec,
          data,
          thumb
        })
        if (!saved) throw new Error('视频保存失败，请检查磁盘空间')
        onSavedRef.current?.({
          id,
          childId,
          preset,
          file: saved,
          durationSec,
          date: todayKey(),
          at: nowISO()
        })
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : '视频保存失败')
      } finally {
        setPhaseSafe('idle')
        setElapsedSec(0)
        setActivePreset(null)
        accumulatedMsRef.current = 0
        segmentStartedAtRef.current = 0
      }
    },
    [clearTimer, currentElapsedMs, releaseStream, setPhaseSafe]
  )

  const finishRef = useRef(finish)
  finishRef.current = finish

  const start = useCallback(
    async (options: { sourceId: string; preset: RecorderPreset; childId: string }) => {
      if (phaseRef.current !== 'idle') return false
      setError(null)
      setPhaseSafe('starting')
      try {
        const ok = await window.babyAPI?.recorderSelectSource(options.sourceId)
        if (!ok) throw new Error('没有找到可用的录屏窗口，请重新选择')
        const stream = await requestDisplayStream(options.sourceId)
        const mime = pickRecorderMime()
        const recorder = new MediaRecorder(stream, {
          ...(mime ? { mimeType: mime } : {}),
          videoBitsPerSecond: 4_000_000
        })
        streamRef.current = stream
        recorderRef.current = recorder
        chunksRef.current = []
        presetRef.current = options.preset
        childIdRef.current = options.childId
        accumulatedMsRef.current = 0
        segmentStartedAtRef.current = Date.now()

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) chunksRef.current.push(event.data)
        }
        recorder.onstop = () => {
          const type = recorder.mimeType || mime || 'video/webm'
          blobResolveRef.current?.(new Blob(chunksRef.current, { type }))
        }
        stream.getVideoTracks()[0]?.addEventListener('ended', () => {
          if (phaseRef.current === 'recording' || phaseRef.current === 'paused') {
            void finishRef.current(true)
          }
        })
        recorder.start(1000)
        setActivePreset(options.preset)
        setPhaseSafe('recording')
        setElapsedSec(0)
        timerRef.current = window.setInterval(() => {
          const elapsed = currentElapsedMs()
          setElapsedSec(Math.floor(elapsed / 1000))
          if (elapsed >= RECORDING_MAX_SECONDS * 1000) {
            setError('已到 60 分钟上限，自动停止并保存')
            void finishRef.current(true)
          }
        }, 1000)
        return true
      } catch (err) {
        setError(describeError(err))
        setPhaseSafe('idle')
        releaseStream()
        return false
      }
    },
    [currentElapsedMs, releaseStream, setPhaseSafe]
  )

  const pause = useCallback(() => {
    const recorder = recorderRef.current
    if (!recorder || recorder.state !== 'recording') return
    accumulatedMsRef.current += Date.now() - segmentStartedAtRef.current
    recorder.pause()
    setPhaseSafe('paused')
  }, [setPhaseSafe])

  const resume = useCallback(() => {
    const recorder = recorderRef.current
    if (!recorder || recorder.state !== 'paused') return
    segmentStartedAtRef.current = Date.now()
    recorder.resume()
    setPhaseSafe('recording')
  }, [setPhaseSafe])

  const stop = useCallback(() => {
    void finish(true)
  }, [finish])

  const cancel = useCallback(() => {
    void finish(false)
  }, [finish])

  const clearError = useCallback(() => setError(null), [])

  useEffect(
    () => () => {
      clearTimer()
      const recorder = recorderRef.current
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop()
        } catch {
          // 忽略卸载时的停止异常
        }
      }
      streamRef.current?.getTracks().forEach((track) => track.stop())
    },
    [clearTimer]
  )

  return { phase, elapsedSec, error, activePreset, start, pause, resume, stop, cancel, clearError }
}

/** 录屏文件的可播放地址 */
export function recordingSrc(recording: { path: string }): string {
  return `app-media://recordings/${encodeURIComponent(recording.path)}`
}
