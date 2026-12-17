import { describe, expect, it } from 'vitest'
import {
  MIN_WINDOW_SIZE,
  defaultWindowGeometry,
  ensureVisible,
  minSizeFor,
  normalizeGpuPreference,
  normalizeWindowGeometry,
  normalizeZoom
} from './windowState'

const primary = { x: 0, y: 0, width: 1920, height: 1040 }
const secondary = { x: 1920, y: 0, width: 1280, height: 984 }

describe('窗口默认尺寸', () => {
  it('在 1920 宽的主屏上居中，且不超过默认上限', () => {
    const geometry = defaultWindowGeometry(primary)
    expect(geometry.bounds.width).toBe(1360)
    expect(geometry.bounds.height).toBe(900)
    expect(geometry.bounds.x).toBe(Math.round((1920 - 1360) / 2))
    expect(geometry.bounds.y).toBe(Math.round((1040 - 900) / 2))
    expect(geometry.maximized).toBe(false)
    expect(geometry.zoom).toBe(1)
  })

  it('小屏上最小尺寸跟着工作区收敛，不会比屏幕还大', () => {
    const small = { x: 0, y: 0, width: 1280, height: 680 }
    const min = minSizeFor(small)
    expect(min.height).toBeLessThanOrEqual(small.height)
    const geometry = defaultWindowGeometry(small)
    expect(geometry.bounds.height).toBeLessThanOrEqual(small.height)
    expect(geometry.bounds.width).toBeLessThanOrEqual(small.width)
  })
})

describe('历史窗口状态校正', () => {
  it('看不懂的数据返回 null，交给默认值', () => {
    expect(normalizeWindowGeometry(null, [primary])).toBeNull()
    expect(normalizeWindowGeometry({}, [primary])).toBeNull()
    expect(normalizeWindowGeometry({ bounds: { x: 'a' } }, [primary])).toBeNull()
    expect(normalizeWindowGeometry({ bounds: { x: 0, y: 0, width: 800, height: 600 } }, [])).toBeNull()
  })

  it('窗口还在屏幕上时原样恢复，并把尺寸抬到最小值', () => {
    const restored = normalizeWindowGeometry(
      { bounds: { x: 100, y: 80, width: 1200, height: 800 }, maximized: false, zoom: 1.2 },
      [primary, secondary]
    )
    expect(restored).toEqual({
      bounds: { x: 100, y: 80, width: 1200, height: 800 },
      maximized: false,
      zoom: 1.2
    })
  })

  it('副屏被拔掉后，窗口挪回主屏可见区域', () => {
    const restored = normalizeWindowGeometry(
      { bounds: { x: 2200, y: 100, width: 1100, height: 800 }, maximized: false },
      [primary]
    )
    expect(restored).not.toBeNull()
    const bounds = restored!.bounds
    expect(bounds.x).toBeGreaterThanOrEqual(primary.x)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(primary.x + primary.width)
  })

  it('最大化状态保留，尺寸收敛到屏幕内', () => {
    const restored = normalizeWindowGeometry(
      { bounds: { x: 0, y: 0, width: 1920, height: 1040 }, maximized: true },
      [primary]
    )
    expect(restored?.maximized).toBe(true)
    expect(restored!.bounds.width).toBeLessThanOrEqual(primary.width)
  })

  it('缩放比例限制在 0.8～1.5', () => {
    expect(normalizeZoom(0.1)).toBe(0.8)
    expect(normalizeZoom(3)).toBe(1.5)
    expect(normalizeZoom('1.2')).toBe(1)
    expect(normalizeZoom(Number.NaN)).toBe(1)
  })

  it('最小尺寸常量没有被随手改小', () => {
    expect(MIN_WINDOW_SIZE.width).toBeGreaterThanOrEqual(1024)
    expect(MIN_WINDOW_SIZE.height).toBeGreaterThanOrEqual(700)
  })
})

describe('显示器变化后的可见性保证', () => {
  it('窗口还看得见时不做任何移动', () => {
    expect(ensureVisible({ x: 100, y: 100, width: 1200, height: 800 }, [primary])).toBeNull()
  })

  it('窗口跑到屏幕外时拉回主屏并居中', () => {
    const next = ensureVisible({ x: 3000, y: 50, width: 1200, height: 800 }, [primary])
    expect(next).not.toBeNull()
    expect(next!.x).toBeGreaterThanOrEqual(0)
    expect(next!.x + next!.width).toBeLessThanOrEqual(primary.width)
  })
})

describe('normalizeGpuPreference', () => {
  it('只认 on / off，其余一律回落到自动', () => {
    expect(normalizeGpuPreference('on')).toBe('on')
    expect(normalizeGpuPreference('off')).toBe('off')
    expect(normalizeGpuPreference('auto')).toBe('auto')
    expect(normalizeGpuPreference(undefined)).toBe('auto')
    expect(normalizeGpuPreference('ON')).toBe('auto')
    expect(normalizeGpuPreference(1)).toBe('auto')
  })
})
