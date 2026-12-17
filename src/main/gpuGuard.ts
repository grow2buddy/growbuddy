/**
 * 显卡进程崩溃兜底（GB-003）。
 *
 * 现场：`child-process-gone { type: 'GPU', reason: 'crashed', exitCode: 2 }` 一周出现 15 次，
 * 12-13 单日 5 次；崩溃后主窗口动画、3D 养成物、视频投屏都会卡住甚至整窗重载。
 *
 * 策略：一小时内 GPU 崩溃到阈值就把「关闭硬件加速」写进标记文件，下次启动前
 * 调用 app.disableHardwareAcceleration()，用软件渲染换稳定；标记 7 天后自动失效，
 * 避免驱动升级后一直用软渲染。
 */

/** 标记文件名：放在 userData 根目录，方便人工排查与删除 */
export const GPU_FALLBACK_FILE = 'gpu-fallback.json'
/** 一小时内崩溃到这么多次就降级 */
export const GPU_CRASH_THRESHOLD = 3
/** 崩溃统计窗口 */
export const GPU_CRASH_WINDOW_MS = 60 * 60 * 1000
/** 降级标记有效期：过期后重新尝试硬件加速 */
export const GPU_FALLBACK_TTL_DAYS = 7

/**
 * 首帧耗时超过这个数就认为「显卡合成这条路过慢」。
 *
 * 实测同一份产物：软件渲染 data-loaded→首帧约 350ms，硬件合成约 4000ms。
 * 阈值取 2500ms，只抓明显的量级问题，不会误伤一般机器。
 */
export const SLOW_FIRST_FRAME_MS = 2500

export interface GpuFallbackFlag {
  disabledAt: string
  crashes: number
  reason: string
  /** 具体数字，比如首帧耗时、崩溃原因，方便事后核对 */
  detail?: string
}

/** 首帧是否慢到应该下次改用软件渲染 */
export function shouldTripSlowFirstFrame(
  elapsedMs: number | null | undefined,
  threshold = SLOW_FIRST_FRAME_MS
): boolean {
  return typeof elapsedMs === 'number' && Number.isFinite(elapsedMs) && elapsedMs > threshold
}

/** 记录一次崩溃时刻，只保留窗口内的记录 */
export function recordGpuCrash(
  times: readonly number[],
  now: number,
  windowMs = GPU_CRASH_WINDOW_MS
): number[] {
  return times.filter((at) => now - at < windowMs).concat(now)
}

/** 窗口内崩溃次数是否已达到降级阈值 */
export function shouldEnableFallback(
  times: readonly number[],
  now: number,
  windowMs = GPU_CRASH_WINDOW_MS,
  threshold = GPU_CRASH_THRESHOLD
): boolean {
  return times.filter((at) => now - at < windowMs).length >= threshold
}

/** 降级标记是否仍然有效（过期视为无效，重新尝试硬件加速） */
export function isFallbackActive(
  flag: Partial<GpuFallbackFlag> | null | undefined,
  now: Date = new Date(),
  ttlDays = GPU_FALLBACK_TTL_DAYS
): boolean {
  if (!flag?.disabledAt) return false
  const at = new Date(flag.disabledAt).getTime()
  if (!Number.isFinite(at)) return false
  return now.getTime() - at < ttlDays * 24 * 60 * 60 * 1000
}