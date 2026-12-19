import { describe, expect, it } from 'vitest'
import {
  cleanup,
  closeApp,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  seedJson,
  settle,
  waitForHome
} from './helpers'

describe('勋章账本展示', () => {
  it('渲染待核对提示，并把超过 50 条的更早记录汇总成一行', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    const adjustments = data.medalAdjustments as Array<Record<string, unknown>>
    adjustments[0].ruleId = 'rule_read'
    for (let index = 0; index < 55; index += 1) {
      const at = new Date(Date.UTC(2026, 0, 6, 0, index)).toISOString()
      adjustments.push({
        id: `ma-cal-${index}`,
        childId: 'c1',
        amount: -1,
        reason: '启动校准：历史勋章已失效，待家长核对',
        at,
        by: 'system',
        kind: 'calibration',
        occurredAt: at,
        ruleId: 'rule_read'
      })
    }
    await seedJson(dir, data)

    const launched = await launchOrSkip(dir, '勋章账本展示')
    const { app, page } = launched
    try {
      await waitForHome(page)
      await page.getByRole('button', { name: /勋章墙/ }).first().click()
      await page.locator('.badge-wall').waitFor({ state: 'visible', timeout: 15_000 })

      await page
        .getByText('发现 55 枚待核对，请家长在「勋章调整」里确认处理')
        .waitFor({ state: 'visible', timeout: 10_000 })
      await page
        .getByText('更早 6 条记录合计 -6 枚')
        .waitFor({ state: 'visible', timeout: 10_000 })
      expect(await page.locator('.medal-log-list').textContent()).toContain('待核对 1 枚勋章')
      await settle(page)
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 60_000)
})
