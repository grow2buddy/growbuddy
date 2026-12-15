/**
 * 日志安全阀：标准输出断管检测 + 同一消息限速。
 *
 * 背景（GB-002）：应用从脚本/终端启动时，父进程退出后 stdout 管道断开，
 * 之后每次写控制台都会触发 EPIPE；electron-log 的 errorHandler 把它当成未捕获异常
 * 再写回日志，形成「写日志 → EPIPE → 记一条日志 → 再 EPIPE」的回环，
 * 一天能写出两万多条同样的报错、把单日日志顶到 20MB。
 *
 * 这里做两件事：
 * 1. 给 stdout/stderr 挂 error 监听，断管只上报一次，调用方据此关掉控制台输出；
 * 2. 对同一签名（级别+来源+正文前缀）的消息按时间窗口限速，超限直接丢弃，
 *    并按固定间隔补一条「已省略 N 条」的汇总，保证日志仍能看出发生过什么。
 */

/** 只依赖 on('error') 的最小写出流接口，便于单测传入假流 */
export interface StreamLike {
  on(event: 'error', listener: (error: NodeJS.ErrnoException) => void): unknown
}

/** 判断是否是「管道已断」类错误：这类错误重试没有意义，只会重复触发 */
export function isBrokenPipeError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | undefined)?.code
  return code === 'EPIPE' || code === 'ERR_STREAM_DESTROYED' || code === 'EIO'
}

/**
 * 给写出流挂断管监听：同一个流只回调一次，避免每条日志都重复处理。
 * 返回解绑函数，方便测试与热重载时清理。
 */
export function attachStreamErrorGuard(
  stream: StreamLike | null | undefined,
  onBrokenPipe: (error: NodeJS.ErrnoException) => void
): () => void {
  if (!stream) return () => undefined
  let tripped = false
  const listener = (error: NodeJS.ErrnoException): void => {
    if (tripped) return
    tripped = true
    onBrokenPipe(error)
  }
  stream.on('error', listener)
  return () => undefined
}

export interface RepeatLimiterOptions {
  /** 同一签名在一个窗口内最多写入多少条 */
  limit?: number
  /** 统计窗口长度，毫秒 */
  windowMs?: number
  /** 窗口内每省略多少条补一条汇总 */
  summaryEvery?: number
}

export interface RepeatDecision {
  /** 本条是否写入 */
  write: boolean
  /** 当前窗口内累计省略条数 */
  suppressed: number
  /** 本条是否为「已省略 N 条」的汇总 */
  summary: boolean
}

export interface RepeatLimiter {
  shouldWrite(signature: string, now?: number): RepeatDecision
  /** 供日志统计/单测查看当前窗口状态 */
  suppressedCount(signature: string): number
}

interface WindowState {
  windowStart: number
  count: number
  suppressed: number
}

/**
 * 同消息限速器：默认每 60 秒同一签名最多 20 条，之后每 200 条补一条汇总。
 * 纯函数式状态机，不依赖时间源以外的环境，便于单测。
 */
export function createRepeatLimiter(options: RepeatLimiterOptions = {}): RepeatLimiter {
  const limit = Math.max(1, Math.floor(options.limit ?? 20))
  const windowMs = Math.max(1000, Math.floor(options.windowMs ?? 60_000))
  const summaryEvery = Math.max(1, Math.floor(options.summaryEvery ?? 200))
  const state = new Map<string, WindowState>()

  function entryFor(signature: string, now: number): WindowState {
    const current = state.get(signature)
    if (current && now - current.windowStart < windowMs) return current
    const fresh: WindowState = { windowStart: now, count: 0, suppressed: 0 }
    // 限制 map 体量：条目太多时清掉已经过窗的旧签名，避免长跑进程里无限增长
    if (state.size > 500) {
      for (const [key, value] of state) {
        if (now - value.windowStart >= windowMs) state.delete(key)
      }
    }
    state.set(signature, fresh)
    return fresh
  }

  return {
    shouldWrite(signature: string, now = Date.now()): RepeatDecision {
      const entry = entryFor(signature, now)
      entry.count += 1
      if (entry.count <= limit) {
        return { write: true, suppressed: entry.suppressed, summary: false }
      }
      entry.suppressed += 1
      if (entry.suppressed % summaryEvery === 0) {
        return { write: true, suppressed: entry.suppressed, summary: true }
      }
      return { write: false, suppressed: entry.suppressed, summary: false }
    },
    suppressedCount(signature: string): number {
      return state.get(signature)?.suppressed ?? 0
    }
  }
}