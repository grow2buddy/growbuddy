import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  cleanup,
  closeApp,
  enterPin,
  launchOrSkip,
  makeUserDataDir,
  settle,
  waitForHome
} from './helpers'

const REPORT_DIR = join(process.cwd(), 'e2e', 'report', 'board-quote')

/**
 * 成长看板（大屏投屏/录屏）也要能看名人名句：
 * 1. 看板上有一句带出处的名句；
 * 2. 和孩子当天在学习页看到的那句不同，避免同一台电脑上重复。
 */
describe('成长看板 · 今日一句', () => {
  it('看板展示名句，且与学习页当天那句不同', async () => {
    mkdirSync(REPORT_DIR, { recursive: true })
    const dir = await makeUserDataDir()
    const { app, page } = await launchOrSkip(dir, '看板名句')
    try {
      await waitForHome(page)

      // 先记下学习页当天那句
      await page.getByTestId('tab-study').click()
      await page.locator('.study-page').waitFor({ state: 'visible', timeout: 15_000 })
      const studyQuote = (await page.locator('.daily-quote-text').first().textContent())?.trim()
      expect(studyQuote && studyQuote.length).toBeGreaterThan(3)

      await page.getByTestId('tab-home').click()
      await page.locator('.home').waitFor({ state: 'visible', timeout: 10_000 })

      // 家长中心 → 设置 → 成长看板 → 预览看板
      await page.keyboard.press('Control+Shift+P')
      await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
      await enterPin(page, '1234')
      await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
      await page.locator('.sidebar-tab', { hasText: '设置' }).click()
      await page.locator('.settings-nav-item', { hasText: '成长看板' }).click()
      await settle(page, 300)
      await page.getByRole('button', { name: '预览看板' }).click()

      await page.locator('.board').waitFor({ state: 'visible', timeout: 15_000 })
      await settle(page, 400)
      const boardQuote = (await page.locator('.board-quote-text').textContent())?.trim()
      expect(boardQuote && boardQuote.length).toBeGreaterThan(3)
      expect(boardQuote).not.toBe(studyQuote)
      expect(await page.locator('.board-quote-source').textContent()).toContain('—')
      await page.screenshot({ path: join(REPORT_DIR, 'board-quote.png') })
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 120_000)
})
