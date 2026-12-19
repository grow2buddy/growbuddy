import { describe, expect, it } from 'vitest'
import type { ElectronApplication } from 'playwright-core'
import {
  cleanup,
  closeApp,
  launchOrSkip,
  makeUserDataDir,
  settle,
  waitForHome
} from './helpers'

interface WindowSnapshot {
  visible: boolean
  alwaysOnTop: boolean
  focused: boolean
}

/** 读取主窗口当前的真实状态：是否显示、是否置顶、是否在前台 */
async function windowSnapshot(app: ElectronApplication): Promise<WindowSnapshot> {
  return app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    if (!win) return { visible: false, alwaysOnTop: false, focused: false }
    return {
      visible: win.isVisible(),
      alwaysOnTop: win.isAlwaysOnTop(),
      focused: win.isFocused()
    }
  })
}

describe('成长看板不抢其他应用焦点', () => {
  it('窗口收起到托盘时，自动到点/空闲请求不会把窗口放出来或置顶', async () => {
    const dir = await makeUserDataDir()
    const launched = await launchOrSkip(dir, '看板焦点回归')
    if (!launched) {
      await cleanup(dir)
      return
    }

    try {
      const { app, page } = launched
      await waitForHome(page)
      await settle(page)

      // 模拟「用户把窗口收起来去用别的软件」
      await app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.hide()
      })
      await settle(page)
      const hiddenState = await windowSnapshot(app)
      expect(hiddenState.visible).toBe(false)

      // 渲染层收到到点/空闲信号后按自动来源请求进入看板：窗口状态必须原样不动
      await page.evaluate(() => window.babyAPI?.enterDisplayMode?.('schedule'))
      await settle(page)
      expect(await windowSnapshot(app)).toEqual(hiddenState)

      await page.evaluate(() => window.babyAPI?.enterDisplayMode?.('idle'))
      await settle(page)
      expect(await windowSnapshot(app)).toEqual(hiddenState)

      // 用户主动从托盘打开看板时仍然正常显示（置顶层级在不带窗口管理器的 Xvfb 下不可断言）
      await page.evaluate(() => window.babyAPI?.enterDisplayMode?.('user'))
      await settle(page)
      expect((await windowSnapshot(app)).visible).toBe(true)

      await page.evaluate(() => window.babyAPI?.exitDisplayMode?.())
      await settle(page)
      expect((await windowSnapshot(app)).alwaysOnTop).toBe(false)
    } finally {
      await closeApp(launched.app).catch(() => undefined)
      await cleanup(dir)
    }
  })
})
