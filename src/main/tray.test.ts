import { describe, expect, it, vi } from 'vitest'
import type { NativeImage } from 'electron'
import { createTraySafely, trayIcon } from './tray'

function image(empty = false) {
  const resized = {
    setTemplateImage: vi.fn(),
    isEmpty: () => false
  }
  return {
    isEmpty: () => empty,
    resize: vi.fn(() => resized),
    resized
  }
}

function context(platform: NodeJS.Platform, picture = image()) {
  return {
    platform,
    assetPath: (name: string) => `/assets/${name}`,
    createImage: vi.fn(() => picture as unknown as NativeImage),
    picture
  }
}

describe('托盘图标按平台选图', () => {
  it('Windows 使用 ICO，提醒态切到 alert 图标', () => {
    const ctx = context('win32')
    expect(trayIcon(false, ctx)).toBe('/assets/icon.ico')
    expect(trayIcon(true, ctx)).toBe('/assets/icon-alert.ico')
  })

  it('Linux 使用 PNG，避免 nativeImage 解不了 ICO', () => {
    const ctx = context('linux')
    expect(trayIcon(false, ctx)).toBe('/assets/icon.png')
    expect(trayIcon(true, ctx)).toBe('/assets/icon-alert.png')
  })

  it('macOS 缩到 18pt，提醒态取消 template', () => {
    const ctx = context('darwin')
    expect(trayIcon(false, ctx)).toBe(ctx.picture.resized)
    expect(ctx.picture.resize).toHaveBeenCalledWith({ width: 18, height: 18 })
    expect(ctx.picture.resized.setTemplateImage).not.toHaveBeenCalled()

    const alertCtx = context('darwin')
    trayIcon(true, alertCtx)
    expect(alertCtx.picture.resized.setTemplateImage).toHaveBeenCalledWith(false)
  })

  it('macOS 图标为空时退回 PNG 路径', () => {
    const ctx = context('darwin', image(true))
    expect(trayIcon(false, ctx)).toBe('/assets/icon.png')
  })
})

describe('托盘创建失败降级', () => {
  it('new Tray 抛错时返回 null 并上报错误', () => {
    const onError = vi.fn()
    const error = new Error('Failed to load image')
    expect(
      createTraySafely(() => {
        throw error
      }, onError)
    ).toBeNull()
    expect(onError).toHaveBeenCalledWith(error)
  })

  it('创建成功时原样返回实例', () => {
    const tray = { id: 'tray' }
    const onError = vi.fn()
    expect(createTraySafely(() => tray, onError)).toBe(tray)
    expect(onError).not.toHaveBeenCalled()
  })
})
