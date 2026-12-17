import type { SproutPage, SproutState } from './types'

/**
 * 小芽的埋点。
 *
 * 两条硬规矩，照着方案第 13 章：
 * 1. **只报枚举和数字，不报内容**。气泡里可能出现孩子名字、听见的原话也可能带隐私，
 *    所以台词文本、识别文本一律不上报，只报长度、场景、动作类型。
 * 2. **内核不依赖监控 SDK**。这里只留一个 sink，由各端启动时塞进去（桌面和手机都接到
 *    腾讯云 RUM）；sink 为空时（离线预览、单测、RUM 未初始化）静默丢弃，不影响功能。
 */

export type SproutTelemetryName =
  | 'sprout_shown'
  | 'sprout_hidden'
  | 'sprout_interact'
  | 'sprout_bubble'
  | 'sprout_voice_turn'
  | 'sprout_voice_error'
  /** 预合成语音：played / miss / blocked / error，ext2=角色，ext3=原因或变体 */
  | 'sprout_voice_line'

/** 上报条目：字段名对齐腾讯云 RUM 自定义事件的 ext1–ext3 */
export interface SproutTelemetryEvent {
  name: SproutTelemetryName
  ext1?: string
  ext2?: string
  ext3?: string
}

export type SproutTelemetrySink = (event: SproutTelemetryEvent) => void

let sink: SproutTelemetrySink | null = null

/** 各端启动时装一次；传 null 可关掉（测试用） */
export function setSproutTelemetrySink(next: SproutTelemetrySink | null): void {
  sink = next
}

function clip(text: string | number | undefined, max = 60): string | undefined {
  if (text === undefined || text === null) return undefined
  return String(text).slice(0, max)
}

/** 发一条；sink 内部抛错也咽掉，监控不能反向影响角色 */
export function emitSproutTelemetry(event: SproutTelemetryEvent): void {
  if (!sink) return
  try {
    sink(event)
  } catch {
    // 上报通道异常不影响使用
  }
}

export interface SproutDiffStats {
  /** 今天还能主动说几条（settings.dailyBubbles 减已用） */
  remainingBubbles?: number
}

function sameBubble(a: SproutState['bubble'], b: SproutState['bubble']): boolean {
  if (!a || !b) return a === b
  return a.text === b.text && a.tone === b.tone && a.proactive === b.proactive
}

/**
 * 比较状态机前后两帧，得出"出现 / 隐藏 / 冒了新气泡"三条事件。
 *
 * 纯函数，桌面和手机共用：两端都是在 dispatch 之后调一次，
 * 就不会出现"桌面报了手机没报"或者同一个事件报两遍。
 */
export function diffSproutState(
  prev: SproutState,
  next: SproutState,
  stats: SproutDiffStats = {}
): SproutTelemetryEvent[] {
  const events: SproutTelemetryEvent[] = []

  if (prev.phase !== 'hidden' && next.phase === 'hidden') {
    events.push({
      name: 'sprout_hidden',
      ext1: next.hiddenReason ?? 'unknown',
      ext2: next.page
    })
  } else if (prev.phase === 'hidden' && next.phase !== 'hidden') {
    events.push({ name: 'sprout_shown', ext1: next.page })
  }

  if (next.bubble && !sameBubble(prev.bubble, next.bubble)) {
    events.push({
      name: 'sprout_bubble',
      ext1: next.page,
      ext2: next.bubble.proactive ? '1' : '0',
      ext3: clip(stats.remainingBubbles)
    })
  }

  return events
}

/** 互动类型，和方案 6 章的 L0/L1 清单一一对应 */
export type SproutInteractKind =
  | 'tap'
  | 'double-tap'
  | 'triple-tap'
  | 'long-press'
  | 'care'
  | 'drag'
  | 'menu'
  | 'keyboard'
  | 'voice'

/** 点一下、拖一下、开菜单、按住说话 —— 只记类型和所在页，不记坐标 */
export function reportSproutInteract(kind: SproutInteractKind, page: SproutPage): void {
  emitSproutTelemetry({ name: 'sprout_interact', ext1: kind, ext2: page })
}

export interface SproutVoiceTurnReport {
  ok: boolean
  /** answer / action / blocked / error */
  kind: string
  /** 动作类型：checkin / query / redeem / timer / recite */
  action?: string
  /** 从按下到这一轮结束的总耗时 */
  ms: number
  /** 识别文本长度（不报原文） */
  transcriptLength: number
  /** 分段耗时：识别 / 模型 / 合成，由主进程回传，缺就留空 */
  asrMs?: number
  modelMs?: number
  ttsMs?: number
  /** 失败原因码 */
  code?: string
}

/**
 * 一轮语音结束。字段压成三段：
 * ext1 = 类型或 类型:动作，ext2 = 成功与否(+失败码)，ext3 = `k=v,k=v` 的数值明细。
 */
export function reportSproutVoiceTurn(report: SproutVoiceTurnReport): void {
  const parts: string[] = [`ms=${Math.round(report.ms)}`, `len=${report.transcriptLength}`]
  if (typeof report.asrMs === 'number') parts.push(`asr=${Math.round(report.asrMs)}`)
  if (typeof report.modelMs === 'number') parts.push(`model=${Math.round(report.modelMs)}`)
  if (typeof report.ttsMs === 'number') parts.push(`tts=${Math.round(report.ttsMs)}`)

  emitSproutTelemetry({
    name: 'sprout_voice_turn',
    ext1: report.action ? `${report.kind}:${report.action}` : report.kind,
    ext2: report.ok ? '1' : `0:${report.code ?? ''}`,
    ext3: parts.join(',')
  })
}

/** 语音失败单独记一条，方便在控制台按 code 聚合（失败矩阵的七个码） */
export function reportSproutVoiceError(code: string, stage: 'listen' | 'think' | 'speak'): void {
  emitSproutTelemetry({
    name: 'sprout_voice_error',
    ext1: clip(code, 32),
    ext2: stage
  })
}
