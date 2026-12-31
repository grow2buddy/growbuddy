import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import {
  cleanup,
  closeApp,
  enterPin,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  readDbRows,
  seedJson,
  settle
} from './helpers'

const REPORT_DIR = join(process.cwd(), 'e2e', 'report', 'activity-scope')

/**
 * 打卡项目按孩子限定范围：
 * - 孩子端只出现「全家共用」和自己专属的项目；
 * - 家长端项目列表写明范围，编辑弹窗里能把项目从「只给一个人」改回全家共用。
 */
describe('打卡项目 · 适用孩子', () => {
  it('孩子端只显示自己适用的项目，家长端可改回全家共用', async () => {
    mkdirSync(REPORT_DIR, { recursive: true })
    const dir = await makeUserDataDir()
    const data = await loadFixture('empty-data.json')
    data.children = [
      { id: 'c1', name: '小星', avatar: '🦊', color: 'mint', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'c2', name: '小月', avatar: '🐰', color: 'rose', createdAt: '2026-01-01T00:00:00.000Z' }
    ]
    data.activeChildId = 'c1'
    data.activities = [
      { id: 'act_read', name: '亲子阅读', emoji: '📚', category: 'reading', type: 'behavior', weeklyGoal: 3 },
      {
        id: 'act_math',
        name: '口算一页',
        emoji: '🔢',
        category: 'habit',
        type: 'behavior',
        weeklyGoal: 5,
        childIds: ['c1']
      },
      {
        id: 'act_piano',
        name: '练钢琴',
        emoji: '🎹',
        category: 'talent',
        type: 'behavior',
        weeklyGoal: 4,
        childIds: ['c2']
      }
    ]
    data.checkins = []
    await seedJson(dir, data)

    const { app, page } = await launchOrSkip(dir, '打卡项目适用孩子')
    try {
      // 默认页是 GrowBuddy，切到打卡页看清单
      await page.getByTestId('tab-home').waitFor({ state: 'visible', timeout: 30_000 })
      await page.getByTestId('tab-home').click()

      const read = page.getByTestId('task-act_read')
      const math = page.getByTestId('task-act_math')
      await read.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await math.count()).toBe(1)
      // 弟弟的项目不该出现在姐姐这一页
      expect(await page.getByTestId('task-act_piano').count()).toBe(0)
      await settle(page, 1_200)
      await page.screenshot({ path: join(REPORT_DIR, 'kid-home-scoped.png') })

      // 家长端：列表写明范围
      await page.keyboard.press('Control+Shift+P')
      await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
      await enterPin(page, '1234')
      await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
      await page.locator('.sidebar-tab').filter({ hasText: '打卡项目' }).click()

      const rows = page.locator('.manage-list .manage-row')
      const mathRow = rows.filter({ hasText: '口算一页' })
      const pianoRow = rows.filter({ hasText: '练钢琴' })
      await mathRow.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await mathRow.textContent()).toContain('只给 小星')
      expect(await pianoRow.textContent()).toContain('只给 小月')
      expect(await rows.filter({ hasText: '亲子阅读' }).textContent()).toContain('全家共用')

      // 编辑弹窗：只勾了小月，取消小月就等于不限定
      await pianoRow.getByTestId('edit-activity-act_piano').click()
      const scopeC1 = page.getByTestId('activity-scope-c1')
      const scopeC2 = page.getByTestId('activity-scope-c2')
      await scopeC1.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await scopeC1.getAttribute('aria-pressed')).toBe('false')
      expect(await scopeC2.getAttribute('aria-pressed')).toBe('true')
      await settle(page, 600)
      await page.screenshot({ path: join(REPORT_DIR, 'activity-scope-modal.png') })

      await scopeC1.click()
      expect(await scopeC1.getAttribute('aria-pressed')).toBe('true')
      expect(await scopeC2.getAttribute('aria-pressed')).toBe('true')
      await page.getByTestId('activity-save').click()
      await pianoRow.waitFor({ state: 'visible', timeout: 15_000 })
      // 两个孩子都勾上 = 全家共用
      expect(await pianoRow.textContent()).toContain('全家共用')

      await settle(page)
      await closeApp(app)

      const stored = readDbRows<{ childIds: string | null }>(
        dir,
        `SELECT "childIds" FROM "activities" WHERE "id" = 'act_piano'`
      )
      expect(stored[0]?.childIds ?? null).toBeNull()
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 180_000)
})

/** 让 Page 类型导入不被摇成未使用 */
export type ScopePage = Page
