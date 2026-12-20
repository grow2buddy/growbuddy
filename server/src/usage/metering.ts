import { randomUUID } from 'node:crypto'
import type { UsageOutcome, UsageResource } from '../db/index.js'
import type { Repository } from '../db/repository.js'
import { SoeError, wavDurationSeconds } from '../soe/client.js'
import { VoiceError } from '../voice/tencent.js'

/**
 * 云资源计量：四个上游入口在成功 / 失败 / 超时 / 限流 / 未配置时都写一条记录。
 *
 * - `calls` 只数实际发出的上游请求（限流、未配置、客户端参数校验失败不计）；
 * - `seconds` 只给一句话 ASR，按音频秒数；`characters` 只给 TTS，按实际发出的字符；
 * - 流式 ASR 按会话：`calls` 每次会话固定 1；
 * - TTS 缓存命中单独记 `cacheHit`，`calls` / `characters` 都是 0，不计费；
 * - 计量写库失败只记日志，绝不阻断语音主流程；日志不带 familyId。
 */

export interface MeterLogger {
  warn(payload: unknown, message?: string): void
}

export interface UsageRecordInput {
  resource: UsageResource
  familyId: string
  deviceId?: string | null
  outcome: UsageOutcome
  calls?: number
  seconds?: number
  characters?: number
  cacheHit?: boolean
  durationMissing?: boolean
  errorCode?: string | null
}

export class UsageMeter {
  constructor(
    private readonly repo: Repository,
    private readonly logger?: MeterLogger,
    private readonly now: () => string = () => new Date().toISOString()
  ) {}

  record(input: UsageRecordInput): boolean {
    try {
      this.repo.addUsageEvent({
        id: `use_${randomUUID()}`,
        resource: input.resource,
        familyId: input.familyId,
        deviceId: input.deviceId ?? null,
        outcome: input.outcome,
        calls: input.calls ?? 0,
        seconds: input.seconds ?? 0,
        characters: input.characters ?? 0,
        cacheHit: input.cacheHit ?? false,
        durationMissing: input.durationMissing ?? false,
        errorCode: input.errorCode ?? null,
        at: this.now()
      })
      return true
    } catch (error) {
      // 计量是旁路：库写坏了也不能让孩子的语音失败
      this.logger?.warn({ err: error, resource: input.resource }, 'usage.record failed')
      return false
    }
  }
}

/**
 * 一句话 ASR 的计费秒数：
 * - 能从 WAV 算出时长时向上取整，最少 1 秒；
 * - 缺时长（拿不到 / 为 0）时 `seconds=0` 并把 durationMissing 置 1，调用次数仍按 1 次计；
 *   不按 1 秒估算，避免把未知时长伪造成真实用量。
 */
export function measureAsrAudio(audio: Buffer): { seconds: number; durationMissing: boolean } {
  const raw = wavDurationSeconds(audio)
  if (!Number.isFinite(raw) || raw <= 0) {
    return { seconds: 0, durationMissing: true }
  }
  return { seconds: Math.max(1, Math.ceil(raw)), durationMissing: false }
}

export interface ErrorClassification {
  outcome: UsageOutcome
  /** 是否已经向上游发出请求（决定 calls / seconds / characters 是否计入） */
  upstream: boolean
}

/**
 * SOE 错误分类。
 * 返回 null 表示参数校验失败（录音格式 / 诗文为空 / 超长），这类请求根本不会打到腾讯云，
 * 按要求不混入用量记录。
 */
export function classifySoeError(error: unknown): ErrorClassification | null {
  if (!(error instanceof SoeError)) {
    return { outcome: 'failure', upstream: true }
  }
  if (error.code === 'NotConfigured') return { outcome: 'not_configured', upstream: false }
  if (error.code === 'BadAudio' || error.code === 'RefTextEmpty' || error.code === 'TooLong') {
    return null
  }
  if (error.code === 'Timeout') return { outcome: 'timeout', upstream: true }
  if (error.code === 'RequestLimitExceeded') return { outcome: 'rate_limited', upstream: true }
  return { outcome: 'failure', upstream: true }
}

/**
 * 一句话 ASR / TTS 错误分类。
 * BadAudio / TooLong / BadText 都是调用方参数问题，不落用量记录。
 */
export function classifyVoiceError(error: unknown): ErrorClassification | null {
  if (!(error instanceof VoiceError)) {
    return { outcome: 'failure', upstream: true }
  }
  if (error.code === 'NotConfigured') return { outcome: 'not_configured', upstream: false }
  if (error.code === 'BadAudio' || error.code === 'TooLong' || error.code === 'BadText') {
    return null
  }
  if (error.code === 'Timeout') return { outcome: 'timeout', upstream: true }
  return { outcome: 'failure', upstream: true }
}

export interface StreamSessionContext {
  familyId: string
  deviceId?: string | null
}

export interface StreamSessionMeter {
  /** 上游给出 final：一次会话计 1 次 */
  success(): void
  /** 上游报错 / 连接提前断开：仍然是一次会话，计 1 次 */
  fail(errorCode?: string | null): void
}

/** 流式 ASR：一次会话无论中间多少分片、成功还是失败，都只记 1 次 */
export function createStreamSessionMeter(
  meter: UsageMeter,
  context: StreamSessionContext
): StreamSessionMeter {
  let settled = false
  const finish = (outcome: UsageOutcome, errorCode?: string | null): void => {
    if (settled) return
    settled = true
    meter.record({
      resource: 'asr_stream',
      familyId: context.familyId,
      deviceId: context.deviceId ?? null,
      outcome,
      calls: 1,
      errorCode: errorCode ?? null
    })
  }
  return {
    success: () => finish('success'),
    fail: (errorCode) => finish(errorCode === 'Timeout' ? 'timeout' : 'failure', errorCode)
  }
}
