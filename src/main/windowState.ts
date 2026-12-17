/**
 * 桌面窗口状态的读写与校正。
 *
 * 这里只做纯计算 + 一个小文件的读写，不 import electron：
 * 1. 记住上次的窗口位置、大小、是否最大化、缩放比例，下次原样打开；
 * 2. 换显示器 / 拔掉副屏 / 分辨率变化时，把窗口拉回可见区域，避免"窗口在屏幕外"；
 * 3. 记住"已提示过关闭到托盘"，让气泡只出现一次。
 *
 * 之所以单独成文件：这些规则最容易被显示器数量和 DPI 变化打脸，
 * 放在纯函数里可以用 node 环境直接单测。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface WindowGeometry {
  bounds: Rect
  maximized: boolean
  /** 渲染层缩放比例，1 为标准；范围 0.8～1.5 */
  zoom: number
}

/** 图形加速的用户偏好：auto = 跟着自动判定，on = 强制硬件，off = 强制软件 */
export type GpuPreference = 'auto' | 'on' | 'off'

export interface DesktopState {
  window?: WindowGeometry
  /** 「窗口已收起到托盘」的气泡是否提示过，只在第一次关闭窗口时出现 */
  closeHintShown: boolean
  /** 设置页里的「图形加速」偏好，缺省等于 auto */
  gpu?: GpuPreference
  /** 「已自动改用软件渲染」的提示是否说过 */
  slowFrameNoticeShown?: boolean
}

export const MIN_WINDOW_SIZE = { width: 1024, height: 700 } as const
export const DEFAULT_WINDOW_SIZE = { width: 1360, height: 900 } as const
export const MIN_ZOOM = 0.8
export const MAX_ZOOM = 1.5
/** 窗口至少要有这么多像素留在屏幕内，否则视为"跑到屏幕外了" */
const MIN_VISIBLE = 96

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** 四舍五入到整数像素：Electron 的 bounds 只接受整数 */
function roundRect(rect: Rect): Rect {
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height)
  }
}

function intersectsEnough(rect: Rect, area: Rect): boolean {
  const overlapX = Math.min(rect.x + rect.width, area.x + area.width) - Math.max(rect.x, area.x)
  const overlapY = Math.min(rect.y + rect.height, area.y + area.height) - Math.max(rect.y, area.y)
  return overlapX >= Math.min(MIN_VISIBLE, rect.width) && overlapY >= Math.min(MIN_VISIBLE, rect.height)
}

/** 屏幕不够大时，最小尺寸也要跟着收敛，否则窗口必然超出工作区 */
export function minSizeFor(workArea: Rect): { width: number; height: number } {
  return {
    width: Math.min(MIN_WINDOW_SIZE.width, Math.max(640, Math.floor(workArea.width))),
    height: Math.min(MIN_WINDOW_SIZE.height, Math.max(480, Math.floor(workArea.height)))
  }
}

/** 首次启动：按主屏工作区取一个不越界的默认尺寸，并居中 */
export function defaultWindowGeometry(workArea: Rect): WindowGeometry {
  const min = minSizeFor(workArea)
  const width = clamp(DEFAULT_WINDOW_SIZE.width, min.width, Math.max(min.width, workArea.width))
  const height = clamp(DEFAULT_WINDOW_SIZE.height, min.height, Math.max(min.height, workArea.height))
  return {
    bounds: roundRect({
      x: workArea.x + Math.max(0, Math.round((workArea.width - width) / 2)),
      y: workArea.y + Math.max(0, Math.round((workArea.height - height) / 2)),
      width,
      height
    }),
    maximized: false,
    zoom: 1
  }
}

/**
 * 把磁盘上的历史状态校正到当前显示器环境。
 * 返回 null 表示没有可用状态（首次启动，或数据格式不认识），调用方用默认值。
 */
export function normalizeWindowGeometry(
  value: unknown,
  workAreas: Rect[]
): WindowGeometry | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as { bounds?: unknown; maximized?: unknown; zoom?: unknown }
  if (!raw.bounds || typeof raw.bounds !== 'object') return null
  const bounds = raw.bounds as Record<string, unknown>
  const areas = workAreas.filter((area) => area.width > 0 && area.height > 0)
  if (areas.length === 0) return null
  if (
    !isFiniteNumber(bounds.x) ||
    !isFiniteNumber(bounds.y) ||
    !isFiniteNumber(bounds.width) ||
    !isFiniteNumber(bounds.height)
  ) {
    return null
  }

  const primary = areas[0]
  const min = minSizeFor(primary)
  // 宽度上限取所有屏幕里最大的那个：副屏可以比主屏宽
  const maxWidth = Math.max(...areas.map((area) => area.width))
  const maxHeight = Math.max(...areas.map((area) => area.height))
  const size = {
    width: clamp(Math.round(bounds.width), min.width, maxWidth),
    height: clamp(Math.round(bounds.height), min.height, maxHeight)
  }

  const maximized = raw.maximized === true
  let rect = roundRect({ x: bounds.x, y: bounds.y, ...size })

  if (maximized) {
    // 最大化状态只需要保证落在一块屏幕上，具体位置由系统接管
    const host = areas.find((area) => intersectsEnough(rect, area)) ?? primary
    rect = roundRect({ x: host.x, y: host.y, ...size })
  } else if (!areas.some((area) => intersectsEnough(rect, area))) {
    // 上次那块屏幕已经不在了：挪回主屏并居中
    const fallback = defaultWindowGeometry(primary)
    rect = roundRect({ ...fallback.bounds, ...size })
  }

  const zoom = isFiniteNumber(raw.zoom) ? clamp(raw.zoom, MIN_ZOOM, MAX_ZOOM) : 1
  return { bounds: rect, maximized, zoom }
}

/** 显示器变化后，把当前窗口拉回可见区域；已经可见时返回 null，避免无谓的 setBounds */
export function ensureVisible(bounds: Rect, workAreas: Rect[]): Rect | null {
  const areas = workAreas.filter((area) => area.width > 0 && area.height > 0)
  if (areas.length === 0) return null
  if (areas.some((area) => intersectsEnough(bounds, area))) return null
  const primary = areas[0]
  const min = minSizeFor(primary)
  const width = clamp(bounds.width, min.width, primary.width)
  const height = clamp(bounds.height, min.height, primary.height)
  return roundRect({
    x: primary.x + Math.max(0, Math.round((primary.width - width) / 2)),
    y: primary.y + Math.max(0, Math.round((primary.height - height) / 2)),
    width,
    height
  })
}

export function normalizeZoom(value: unknown): number {
  return isFiniteNumber(value) ? clamp(value, MIN_ZOOM, MAX_ZOOM) : 1
}

export function normalizeGpuPreference(value: unknown): GpuPreference {
  return value === 'on' || value === 'off' ? value : 'auto'
}

export function readDesktopState(file: string): DesktopState {
  try {
    if (!existsSync(file)) return { closeHintShown: false }
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
    return {
      window: parsed.window as WindowGeometry | undefined,
      closeHintShown: parsed.closeHintShown === true,
      gpu: normalizeGpuPreference(parsed.gpu),
      slowFrameNoticeShown: parsed.slowFrameNoticeShown === true
    }
  } catch {
    // 文件损坏就当作首次启动，不要因为一个 UI 状态文件挡住应用
    return { closeHintShown: false }
  }
}

export function writeDesktopState(file: string, state: DesktopState): void {
  try {
    writeFileSync(file, JSON.stringify(state, null, 2), 'utf8')
  } catch {
    // 写失败只影响"记住窗口大小"，不影响主流程
  }
}
