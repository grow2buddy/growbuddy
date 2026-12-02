import { readFile } from 'fs/promises'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { dailyLogFileName } from '../src/main/logFiles'
import { cleanup, closeApp, launchOrSkip, makeUserDataDir, waitForHome } from './helpers'

function logFile(userDataDir: string): string {
  return join(userDataDir, 'logs', dailyLogFileName(new Date()))
}

describe('日志与崩溃诊断', () => {
  it('启动时写入应用和数据库初始化日志', async () => {
    const dir = await makeUserDataDir()
    const { app, page } = await launchOrSkip(dir, '启动日志')

    try {
      await waitForHome(page)
      await closeApp(app)

      const content = await readFile(logFile(dir), 'utf8')
      expect(content).toContain('应用启动')
      expect(content).toContain('(db)')
      expect(content).toContain('[db] ready')
      expect(content).toContain('应用初始化完成')
    } finally {
      await cleanup(dir)
    }
  })

  it('渲染进程脚本异常包含来源、消息和堆栈', async () => {
    const dir = await makeUserDataDir()
    const { app, page } = await launchOrSkip(dir, '渲染异常日志')
    const marker = `e2e-renderer-error-${Date.now()}`

    try {
      await waitForHome(page)
      await page.evaluate((message) => {
        window.setTimeout(() => {
          throw new Error(message)
        }, 0)
      }, marker)
      await page.waitForTimeout(800)
      await closeApp(app)

      const content = await readFile(logFile(dir), 'utf8')
      expect(content).toContain('renderer')
      expect(content).toContain(`[error] ${marker}`)
      expect(content).toContain(`Error: ${marker}`)
      expect(content).toContain('at ')
    } finally {
      await cleanup(dir)
    }
  })

  it('渲染进程崩溃时记录 Electron 崩溃事件', async () => {
    const dir = await makeUserDataDir()
    const { app, page } = await launchOrSkip(dir, '渲染崩溃日志')

    try {
      await waitForHome(page)
      const cdp = await page.context().newCDPSession(page)
      const crashed = page.waitForEvent('crash')
      void cdp.send('Page.crash').catch(() => undefined)
      await crashed
      await new Promise((resolve) => setTimeout(resolve, 1000))

      const content = await readFile(logFile(dir), 'utf8')
      expect(content).toMatch(/render-process-gone|crashed/i)
      expect(content).toMatch(/reason|exitCode|crashed/i)
      await closeApp(app)
    } finally {
      await cleanup(dir)
    }
  })
})
