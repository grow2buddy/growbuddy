import { useState } from 'react'
import type { EpicPack, EpicStage } from '@shared/epic'
import type { HardwareEvidenceMetric } from '@shared/hardware'
import type { Recording, WorkImage } from '@shared/types'
import { persistWorkImage, prepareImage, workImageSrc, type PreparedImage } from '../../lib/image'
import { requestRecording } from '../../lib/recorder'
import CameraCapture from '../CameraCapture'

interface HardwareEvidenceProps {
  pack: EpicPack
  stage: EpicStage
  noHardware: boolean
  images: WorkImage[]
  onImages: (images: WorkImage[]) => void
  note: string
  onNote: (note: string) => void
  metrics: HardwareEvidenceMetric[]
  onMetrics: (metrics: HardwareEvidenceMetric[]) => void
  recordings: Recording[]
  videoId: string
  onVideo: (id: string) => void
  disabled?: boolean
}

export function HardwareEvidence({
  pack,
  stage,
  noHardware,
  images,
  onImages,
  note,
  onNote,
  metrics,
  onMetrics,
  recordings,
  videoId,
  onVideo,
  disabled
}: HardwareEvidenceProps) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const required = stage.hardware?.evidence.photos ?? 1
  const videoRequired = Boolean(stage.hardware?.evidence.video)

  async function upload(input: File | PreparedImage) {
    setUploading(true)
    setError('')
    try {
      const prepared = input instanceof File ? await prepareImage(input) : input
      onImages([...images, await persistWorkImage(prepared)])
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '图片保存失败，请换一张再试')
    } finally {
      setUploading(false)
    }
  }

  function updateMetric(index: number, patch: Partial<HardwareEvidenceMetric>) {
    onMetrics(metrics.map((metric, position) => position === index ? { ...metric, ...patch } : metric))
  }

  return (
    <section className="hw-evidence" aria-label="作品证据">
      <header className="hw-section-head compact">
        <div><span className="hw-kicker">{noHardware ? '学习演示 / 图纸作品' : '真实装置证据'}</span><h3>{noHardware ? '提交图纸与讲解' : '记录成品、数值与讲解'}</h3></div>
        <span>照片 {images.length} / {required}{videoRequired ? ` · 视频 ${videoId ? 1 : 0} / 1` : ''}</span>
      </header>
      <p className="hw-evidence-rule">{noHardware ? '拍下手绘接线图、原理图或学习演示记录；不冒充实物成品和运行截图。' : '只拍桌面与作品，避开人脸、门牌和家庭隐私。代码不会在应用内自动烧录或运行。'}</p>
      {images.length ? <div className="hw-evidence-images">{images.map((image, index) => <figure key={`${image.path.slice(0, 80)}-${index}`}><img src={workImageSrc(image)} alt={noHardware ? `图纸证据 ${index + 1}` : `装置证据 ${index + 1}`} /><button type="button" className="btn ghost small" disabled={disabled || uploading} onClick={() => onImages(images.filter((_, position) => position !== index))}>移除</button></figure>)}</div> : <p className="empty-hint">还需要 {required} 张{noHardware ? '图纸/演示' : '作品'}照片。</p>}
      <div className="hw-evidence-actions">
        <label className="epic-upload">
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled || uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = '' }} data-testid="hardware-evidence-upload" />
          <span>{uploading ? '正在保存照片…' : `＋ 选择${noHardware ? '图纸' : '作品'}照片`}</span>
        </label>
        <button type="button" className="btn ghost" disabled={disabled || uploading} onClick={() => setCameraOpen(true)}>📷 摄像头拍照</button>
        <button type="button" className="btn ghost" disabled={disabled} onClick={() => requestRecording({ kind: 'epic', epicId: pack.id, stageId: stage.id, title: `${noHardware ? '图纸讲解' : '装置演示'} · ${stage.title}` })}>🎥 录制关联视频</button>
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}

      {recordings.length ? (
        <fieldset className="hw-video-picker" disabled={disabled}>
          <legend>选择本关录屏（已按史诗与关卡关联）</legend>
          {recordings.map((recording) => <label key={recording.id}><input type="radio" name={`hw-video-${stage.id}`} checked={videoId === recording.id} onChange={() => onVideo(recording.id)} /><span>{recording.title} · {Math.round(recording.durationSec)} 秒 · {new Date(recording.at).toLocaleString('zh-CN', { hour12: false })}</span></label>)}
        </fieldset>
      ) : <p className="form-hint">{videoRequired ? '本关需要一段关联视频；保存录屏后回到这里选择。' : '录屏保存后会出现在这里，可选择作为讲解证据。'}</p>}

      <div className="hw-metrics">
        <div className="hw-metrics-head"><strong>数值证据（可选）</strong><button type="button" className="btn ghost small" disabled={disabled} onClick={() => onMetrics([...metrics, { label: '', value: 0, unit: '' }])}>＋ 添加读数</button></div>
        {metrics.map((metric, index) => <div className="hw-metric-row" key={index}><input aria-label={`数值 ${index + 1} 名称`} disabled={disabled} value={metric.label} onChange={(event) => updateMetric(index, { label: event.target.value })} placeholder="如：距离 / 温度" /><input aria-label={`数值 ${index + 1} 读数`} disabled={disabled} type="number" value={metric.value} onChange={(event) => updateMetric(index, { value: Number(event.target.value) })} /><input aria-label={`数值 ${index + 1} 单位`} disabled={disabled} value={metric.unit ?? ''} onChange={(event) => updateMetric(index, { unit: event.target.value })} placeholder="单位" /><button type="button" className="icon-btn" disabled={disabled} onClick={() => onMetrics(metrics.filter((_, position) => position !== index))} aria-label={`删除数值 ${index + 1}`}>✕</button></div>)}
      </div>
      <label className="hw-note"><span>孩子的讲解说明</span><textarea disabled={disabled} rows={4} value={note} onChange={(event) => onNote(event.target.value)} placeholder={stage.hardware?.evidence.note ?? '我是怎样接线、排查和验证的？我改动了什么？'} data-testid="hardware-note" /></label>

      {cameraOpen ? <CameraCapture title={noHardware ? '拍下图纸作品' : '拍下装置证据'} hint="只拍桌面与作品，避开人脸、门牌和隐私信息" guide="document" enhance="artwork" onClose={() => setCameraOpen(false)} onCapture={async (image) => { setCameraOpen(false); await upload(image) }} /> : null}
    </section>
  )
}
