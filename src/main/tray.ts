/** 托盘图标的选图与创建降级逻辑，抽成纯函数便于单测（不直接依赖 Electron 运行时）。 */
import type { NativeImage } from 'electron'

export interface TrayIconContext {
  platform: NodeJS.Platform
  assetPath: (name: string) => string
  createImage: (path: string) => NativeImage
}

/**
 * 按平台选择托盘图标：
 * - macOS 菜单栏用 18pt PNG，提醒态取消 template；
 * - Linux 的 nativeImage 解不了 ICO，一律 PNG；
 * - Windows 用多尺寸 ICO。
 */
export function trayIcon(alert: boolean, ctx: TrayIconContext): NativeImage | string {
  const { platform, assetPath, createImage } = ctx
  if (platform === 'darwin') {
    const image = createImage(assetPath('icon.png'))
    if (!image.isEmpty()) {
      const resized = image.resize({ width: 18, height: 18 })
      if (alert) resized.setTemplateImage(false)
      return resized
    }
    return assetPath('icon.png')
  }
  if (platform !== 'win32') return assetPath(alert ? 'icon-alert.png' : 'icon.png')
  return assetPath(alert ? 'icon-alert.ico' : 'icon.ico')
}

/** 托盘创建失败时降级为无托盘运行，错误交给调用方记录，绝不让异常冒泡。 */
export function createTraySafely<T>(create: () => T, onError: (error: unknown) => void): T | null {
  try {
    return create()
  } catch (error) {
    onError(error)
    return null
  }
}
