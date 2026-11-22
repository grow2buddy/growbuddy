import type { Recording, RecordingKind } from './types'

/** 单段录屏最长 60 分钟，到点自动停止保存 */
export const RECORDING_MAX_SECONDS = 60 * 60
/** 单个视频文件上限 1.5GB */
export const RECORDING_MAX_BYTES = 1.5 * 1024 * 1024 * 1024
/** 标题长度上限 */
export const RECORDING_TITLE_LIMIT = 30

const KINDS: RecordingKind[] = ['work', 'checkin', 'epic', 'free']

const KIND_LABELS: Record<RecordingKind, string> = {
  work: '作品录制',
  checkin: '打卡录制',
  epic: '闯关录制',
  free: '自由录制'
}

export function recordingKindLabel(kind: RecordingKind): string {
  return KIND_LABELS[kind] ?? KIND_LABELS.free
}

/** 秒数格式化为 mm:ss 或 h:mm:ss */
export function formatRecordingDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(Number(totalSec) || 0))
  const hours = Math.floor(sec / 3600)
  const minutes = Math.floor((sec % 3600) / 60)
  const seconds = sec % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}

/** 只允许 recordings 目录下的普通文件名，拒绝路径穿越 */
export function isSafeRecordingName(name: string): boolean {
  return Boolean(name) && !name.includes('..') && !name.includes('/') && !name.includes('\\')
}

/** 清洗持久化的录屏记录；无法修复的脏数据直接丢弃 */
export function normalizeRecording(input: unknown): Recording | null {
  if (!input || typeof input !== 'object') return null
  const raw = input as Partial<Recording>
  if (typeof raw.id !== 'string' || !raw.id) return null
  if (typeof raw.childId !== 'string' || !raw.childId) return null
  if (typeof raw.path !== 'string' || !isSafeRecordingName(raw.path)) return null
  if (typeof raw.title !== 'string' || !raw.title.trim()) return null

  const kind = KINDS.includes(raw.kind as RecordingKind) ? (raw.kind as RecordingKind) : 'free'
  const date =
    typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
      ? raw.date
      : new Date().toISOString().slice(0, 10)
  const at = typeof raw.at === 'string' && raw.at ? raw.at : new Date().toISOString()
  const durationSec = Math.max(
    0,
    Math.min(RECORDING_MAX_SECONDS, Math.round(Number(raw.durationSec) || 0))
  )
  const size = Math.max(0, Math.round(Number(raw.size) || 0))

  return {
    id: raw.id,
    childId: raw.childId,
    kind,
    activityId: typeof raw.activityId === 'string' ? raw.activityId : undefined,
    epicId: typeof raw.epicId === 'string' ? raw.epicId : undefined,
    stageId: typeof raw.stageId === 'string' ? raw.stageId : undefined,
    title: raw.title.trim().slice(0, RECORDING_TITLE_LIMIT),
    path: raw.path,
    thumb:
      typeof raw.thumb === 'string' && isSafeRecordingName(raw.thumb) ? raw.thumb : undefined,
    durationSec,
    size,
    mime: raw.mime === 'video/mp4' ? 'video/mp4' : 'video/webm',
    date,
    at,
    by: raw.by === 'parent' ? 'parent' : 'child',
    shared: Boolean(raw.shared),
    sharedAt: typeof raw.sharedAt === 'string' ? raw.sharedAt : undefined
  }
}
