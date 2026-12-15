import { describe, expect, it } from 'vitest'
import {
  attachStreamErrorGuard,
  createRepeatLimiter,
  isBrokenPipeError,
  type StreamLike
} from './logSafety'

/** 假写出流：记录 error 监听，用来模拟管道断开 */
class FakeStream implements StreamLike {
  private readonly listeners: Array<(error: NodeJS.ErrnoException) => void> = []

  on(_event: 'error', listener: (error: NodeJS.ErrnoException) => void): this {
    this.listeners.push(listener)
    return this
  }

  emitError(error: NodeJS.ErrnoException): void {
    for (const listener of this.listeners) listener(error)
  }
}

describe('isBrokenPipeError', () => {
  it('只把断管类错误当作不可恢复', () => {
    expect(isBrokenPipeError({ code: 'EPIPE' })).toBe(true)
    expect(isBrokenPipeError({ code: 'ERR_STREAM_DESTROYED' })).toBe(true)
    expect(isBrokenPipeError({ code: 'ENOENT' })).toBe(false)
    expect(isBrokenPipeError(null)).toBe(false)
  })
})

describe('attachStreamErrorGuard', () => {
  it('同一个流断管只回调一次，避免日志回环里反复处理', () => {
    const stream = new FakeStream()
    let calls = 0
    attachStreamErrorGuard(stream, () => {
      calls += 1
    })

    stream.emitError({ code: 'EPIPE' } as NodeJS.ErrnoException)
    stream.emitError({ code: 'EPIPE' } as NodeJS.ErrnoException)
    stream.emitError({ code: 'EPIPE' } as NodeJS.ErrnoException)

    expect(calls).toBe(1)
  })

  it('没有流时安全跳过', () => {
    expect(() => attachStreamErrorGuard(null, () => undefined)).not.toThrow()
  })
})

describe('createRepeatLimiter', () => {
  it('窗口内超过上限的消息被丢弃', () => {
    const limiter = createRepeatLimiter({ limit: 3, windowMs: 60_000, summaryEvery: 100 })
    const results = Array.from({ length: 5 }, () => limiter.shouldWrite('EPIPE', 1_000).write)

    expect(results).toEqual([true, true, true, false, false])
    expect(limiter.suppressedCount('EPIPE')).toBe(2)
  })

  it('不同签名各算各的额度', () => {
    const limiter = createRepeatLimiter({ limit: 1, windowMs: 60_000 })
    expect(limiter.shouldWrite('A', 1_000).write).toBe(true)
    expect(limiter.shouldWrite('A', 1_000).write).toBe(false)
    expect(limiter.shouldWrite('B', 1_000).write).toBe(true)
  })

  it('每省略到阈值时补一条汇总', () => {
    const limiter = createRepeatLimiter({ limit: 1, windowMs: 60_000, summaryEvery: 2 })
    limiter.shouldWrite('EPIPE', 1_000) // 写入
    const second = limiter.shouldWrite('EPIPE', 1_000) // 省略 1
    const third = limiter.shouldWrite('EPIPE', 1_000) // 省略 2 → 汇总

    expect(second.write).toBe(false)
    expect(third.write).toBe(true)
    expect(third.summary).toBe(true)
    expect(third.suppressed).toBe(2)
  })

  it('窗口结束后恢复写入额度', () => {
    const limiter = createRepeatLimiter({ limit: 1, windowMs: 1_000 })
    expect(limiter.shouldWrite('EPIPE', 1_000).write).toBe(true)
    expect(limiter.shouldWrite('EPIPE', 1_500).write).toBe(false)
    expect(limiter.shouldWrite('EPIPE', 2_100)).toEqual({
      write: true,
      suppressed: 0,
      summary: false
    })
  })
})