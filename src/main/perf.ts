import { app } from 'electron'
import type { BrowserWindow } from 'electron'
import log from './logger'

const logger = log.scope('perf')

/**
 * 启动耗时埋点。
 *
 * 目的只有一个：升级 Electron / 构建链前后能有同一套数字对比，而不是靠手感判断。
 * 所有标记都以「进程创建时间」为原点，写在主日志里，形如：
 *   [perf] main-window-ready-to-show +3326ms
 * 取值方式：%APPDATA%\GrowBuddy\logs\ 下当天的日志，grep "[perf]"。
 */

/** 原点：进程创建时刻（毫秒时间戳）；取不到时退回模块加载时刻 */
let origin = Date.now()
let inited = false
/** 每个标记相对原点的耗时，供「两段之间差多少」这类判断使用 */
const marks = new Map<string, number>()

export interface PerfMark {
  name: string
  /** 相对进程创建的耗时（毫秒） */
  deltaMs: number
  at: string
  extra?: Record<string, unknown>
}

/** 诊断包用：保留最近 200 个标记，只存固定字段，不读业务数据 */
const recentMarks: PerfMark[] = []
const MAX_MARKS = 200

export function getPerfMarks(): PerfMark[] {
  return recentMarks.map((item) => ({ ...item }))
}

export function initPerf(): void {
  if (inited) return
  inited = true
  const created = typeof process.getCreationTime === 'function' ? process.getCreationTime() : null
  if (typeof created === 'number' && created > 0) origin = created
  mark('perf-init', { packaged: app.isPackaged })
  void app.whenReady().then(() => mark('app-ready'))
}

export function mark(name: string, extra?: Record<string, unknown>): void {
  markAt(name, Date.now(), extra)
}

/** 由渲染层上报的时刻换算成相对进程创建的耗时 */
export function markAt(name: string, atMs: number, extra?: Record<string, unknown>): void {
  const delta = Math.max(0, Math.round(atMs - origin))
  marks.set(name, delta)
  const tail = extra && Object.keys(extra).length > 0 ? ` ${JSON.stringify(extra)}` : ''
  logger.info(`[perf] ${name} +${delta}ms${tail}`)
  recentMarks.push({
    name,
    deltaMs: delta,
    at: new Date().toISOString(),
    extra: extra && Object.keys(extra).length > 0 ? { ...extra } : undefined
  })
  if (recentMarks.length > MAX_MARKS) recentMarks.splice(0, recentMarks.length - MAX_MARKS)
}

/** 两个标记之间相隔多少毫秒；任一不存在返回 null */
export function elapsedBetween(from: string, to: string): number | null {
  const start = marks.get(from)
  const end = marks.get(to)
  if (typeof start !== 'number' || typeof end !== 'number') return null
  return Math.max(0, end - start)
}

/**
 * 记录「从调用这一刻到窗口真正画出下一帧」的耗时。
 *
 * `win.show()` 立刻返回，不代表画面已经刷新；这里让渲染层跑一帧再回报，
 * 量到的才是用户眼睛看到画面变化的时刻。超时按 timeoutMs 记一笔，不阻塞流程。
 */
export function markToNextFrame(
  win: BrowserWindow | null,
  name: string,
  timeoutMs = 1500
): void {
  const from = Date.now()
  if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return
  const done = (reason: string): void => mark(name, { cost: Date.now() - from, reason })
  const timer = setTimeout(() => done('timeout'), timeoutMs)
  void win.webContents
    .executeJavaScript('new Promise((resolve) => requestAnimationFrame(() => resolve(1)))', true)
    .then(() => {
      clearTimeout(timer)
      done('painted')
    })
    .catch(() => {
      clearTimeout(timer)
      done('error')
    })
}