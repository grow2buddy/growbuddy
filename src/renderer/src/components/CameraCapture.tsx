import { useCallback, useEffect, useRef, useState } from 'react'
import {
  analyzeVideoFrame,
  enhanceImage,
  type ImageMode,
  type ImageQuality,
  type Quad
} from '../lib/imaging'
import { mapQuadToCover, smoothQuad } from '../lib/imaging/analysis'
import { prepareImage, type PreparedImage } from '../lib/image'
import Modal from './Modal'

interface CameraCaptureProps {
  title?: string
  hint?: string
  /** 文档取景：实时框出纸张四边并提示拍摄质量 */
  guide?: 'document' | 'none'
  /** 拍照后立即执行的画质增强 */
  enhance?: ImageMode
  onCapture: (image: PreparedImage) => void | Promise<void>
  onClose: () => void
}

function describeError(error: unknown): string {
  const name = error instanceof Error ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return '摄像头权限被拒绝了，允许本应用使用摄像头后再试'
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return '没有找到可用的摄像头，请先连接摄像头'
    case 'NotReadableError':
    case 'TrackStartError':
      return '摄像头被其他程序占用了，先关掉视频会议等程序再试'
    case 'OverconstrainedError':
      return '这个摄像头暂时不可用，换一个摄像头试试'
    default:
      return error instanceof Error && error.message ? error.message : '摄像头打不开，请稍后再试'
  }
}

const QUALITY_LABELS: Record<string, string> = {
  dark: '光线偏暗',
  bright: '光线过亮',
  blurry: '画面有点模糊',
  far: '把纸张放近一点',
  'no-edge': '没检测到纸张边缘'
}

export default function CameraCapture({
  title = '用摄像头拍照',
  hint,
  guide = 'none',
  enhance,
  onCapture,
  onClose
}: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const generationRef = useRef(0)
  const quadRef = useRef<Quad | null>(null)
  const missingRef = useRef(0)
  const videoSizeKeyRef = useRef('')
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [deviceId, setDeviceId] = useState('')
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [videoSize, setVideoSize] = useState({ width: 0, height: 0 })
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 })
  const [guideQuad, setGuideQuad] = useState<Quad | null>(null)
  const [quality, setQuality] = useState<ImageQuality | null>(null)
  const [guideBroken, setGuideBroken] = useState(false)

  const stopStream = useCallback(() => {
    generationRef.current += 1
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop()
      streamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
    quadRef.current = null
    missingRef.current = 0
    videoSizeKeyRef.current = ''
    setGuideQuad(null)
    setQuality(null)
    setVideoSize({ width: 0, height: 0 })
  }, [])

  const start = useCallback(
    async (targetId?: string) => {
      stopStream()
      const generation = generationRef.current
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error')
        setError('当前环境无法调用摄像头，请改用选择本地图片')
        return
      }
      setStatus('loading')
      setError('')
      setGuideBroken(false)
      const base: MediaTrackConstraints = {
        width: { ideal: 1920 },
        height: { ideal: 1080 }
      }
      try {
        let stream: MediaStream
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: targetId
              ? { ...base, deviceId: { exact: targetId } }
              : { ...base, facingMode: 'environment' },
            audio: false
          })
        } catch (err) {
          // 选定的摄像头已经拔掉时回退到默认摄像头，避免整块区域不可用
          if (
            targetId &&
            err instanceof Error &&
            (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')
          ) {
            stream = await navigator.mediaDevices.getUserMedia({ video: base, audio: false })
          } else {
            throw err
          }
        }
        // 组件已关闭或已切换到别的摄像头时，及时释放这次拿到的画面
        if (generation !== generationRef.current) {
          for (const track of stream.getTracks()) track.stop()
          return
        }
        streamRef.current = stream
        const video = videoRef.current
        if (video) {
          video.srcObject = stream
          await video.play().catch(() => undefined)
          if (video.videoWidth && video.videoHeight) {
            setVideoSize({ width: video.videoWidth, height: video.videoHeight })
          }
        }
        const all = await navigator.mediaDevices.enumerateDevices()
        setDevices(all.filter((item) => item.kind === 'videoinput'))
        const activeId = stream.getVideoTracks()[0]?.getSettings().deviceId ?? ''
        if (activeId) setDeviceId(activeId)
        setStatus('ready')
      } catch (err) {
        if (generation !== generationRef.current) return
        stopStream()
        setStatus('error')
        setError(describeError(err))
      }
    },
    [stopStream]
  )

  useEffect(() => {
    void start()
    return stopStream
  }, [start, stopStream])

  useEffect(() => {
    const node = stageRef.current
    if (!node || status !== 'ready') return
    const update = () => setStageSize({ width: node.clientWidth, height: node.clientHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [status])

  useEffect(() => {
    if (guide !== 'document' || status !== 'ready' || guideBroken) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let running = false

    const tick = async () => {
      if (cancelled) return
      const video = videoRef.current
      if (!video || !video.videoWidth || !video.videoHeight) {
        timer = setTimeout(tick, 300)
        return
      }
      const key = `${video.videoWidth}x${video.videoHeight}`
      if (videoSizeKeyRef.current !== key) {
        videoSizeKeyRef.current = key
        setVideoSize({ width: video.videoWidth, height: video.videoHeight })
      }
      if (!running) {
        running = true
        try {
          const width = 320
          const height = Math.max(1, Math.round((width * video.videoHeight) / video.videoWidth))
          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const context = canvas.getContext('2d', { willReadFrequently: true })
          if (!context) throw new Error('无法读取摄像头画面')
          context.drawImage(video, 0, 0, width, height)
          const frame = context.getImageData(0, 0, width, height)
          const analysis = await analyzeVideoFrame(frame)
          if (cancelled) return
          setQuality(analysis.quality)
          if (analysis.quad) {
            missingRef.current = 0
            const smoothed = smoothQuad(quadRef.current, analysis.quad)
            quadRef.current = smoothed
            setGuideQuad(smoothed)
          } else {
            missingRef.current += 1
            if (missingRef.current >= 2) {
              quadRef.current = null
              setGuideQuad(null)
            }
          }
        } catch {
          if (!cancelled) setGuideBroken(true)
          return
        } finally {
          running = false
        }
      }
      timer = setTimeout(tick, 300)
    }

    void tick()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [guide, status, guideBroken])

  const capture = async () => {
    const video = videoRef.current
    if (!video || status !== 'ready' || !video.videoWidth) return
    setBusy(true)
    setError('')
    try {
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const context = canvas.getContext('2d')
      if (!context) throw new Error('当前环境无法处理图片')
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92)
      )
      if (!blob) throw new Error('拍照失败，请再试一次')
      let prepared = await prepareImage(blob)
      if (enhance) prepared = await enhanceImage(prepared, enhance)
      stopStream()
      await onCapture(prepared)
    } catch (err) {
      setError(err instanceof Error ? err.message : '拍照失败，请再试一次')
    } finally {
      setBusy(false)
    }
  }

  const guidePoints =
    guideQuad && videoSize.width && videoSize.height && stageSize.width && stageSize.height
      ? mapQuadToCover(
          guideQuad,
          videoSize.width,
          videoSize.height,
          stageSize.width,
          stageSize.height
        )
          .map((point) => `${(point.x * 100).toFixed(2)},${(point.y * 100).toFixed(2)}`)
          .join(' ')
      : ''

  const guideHints = quality
    ? quality.level === 'good'
      ? guideQuad
        ? ['边缘清晰，可以拍了']
        : []
      : quality.issues.slice(0, 2).map((issue) => QUALITY_LABELS[issue] ?? issue)
    : []

  return (
    <Modal
      title={title}
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void capture()}
            disabled={busy || status !== 'ready'}
          >
            {busy ? '处理中…' : '📸 拍下这张'}
          </button>
        </>
      }
    >
      <div className="camera-capture">
        <div ref={stageRef} className={`camera-stage ${status === 'ready' ? 'is-ready' : ''}`}>
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            onLoadedMetadata={(event) => {
              const target = event.currentTarget
              if (target.videoWidth && target.videoHeight) {
                setVideoSize({ width: target.videoWidth, height: target.videoHeight })
              }
            }}
          />
          {guidePoints && !guideBroken && (
            <svg className="camera-guide" viewBox="0 0 100 100" preserveAspectRatio="none">
              <polygon points={guidePoints} />
            </svg>
          )}
          {status !== 'ready' && (
            <div className="camera-stage-state">
              <span>{status === 'loading' ? '⏳' : '📷'}</span>
              <strong>{status === 'loading' ? '正在打开摄像头…' : error || '摄像头不可用'}</strong>
              {status === 'error' && (
                <button
                  type="button"
                  className="btn btn-ghost small"
                  onClick={() => void start(deviceId || undefined)}
                >
                  再试一次
                </button>
              )}
            </div>
          )}
        </div>

        <div className="camera-capture-bar">
          {devices.length > 1 ? (
            <label className="camera-device-select">
              摄像头
              <select
                value={deviceId}
                disabled={busy}
                onChange={(event) => {
                  const next = event.target.value
                  setDeviceId(next)
                  void start(next)
                }}
              >
                {devices.map((device, index) => (
                  <option key={device.deviceId || index} value={device.deviceId}>
                    {device.label || `摄像头 ${index + 1}`}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="camera-capture-name">{devices[0]?.label || '默认摄像头'}</span>
          )}
          <span className="camera-capture-note">
            {hint || '把作品或作业放正、光线亮一点，拍清楚再保存'}
          </span>
        </div>

        {guide === 'document' && !guideBroken && guideHints.length > 0 && (
          <div className="camera-quality-row">
            {guideHints.map((item) => (
              <span key={item} className={`camera-quality-chip ${quality?.level ?? 'warn'}`}>
                {item}
              </span>
            ))}
          </div>
        )}

        {status === 'ready' && error && <p className="form-error">{error}</p>}
        <p className="form-hint">照片只保存在这台电脑上，不会上传网络。</p>
      </div>
    </Modal>
  )
}
