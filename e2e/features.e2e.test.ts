import { describe, expect, it } from 'vitest'
import {
  cleanup,
  closeApp,
  countTable,
  dismissCelebration,
  enterPin,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  readDbRows,
  seedJson,
  settle,
  todayKey,
  waitForHome
} from './helpers'

async function startWithFixture(label: string, mutate?: (data: Record<string, any>) => void) {
  const dir = await makeUserDataDir()
  const data = await loadFixture()
  mutate?.(data)
  await seedJson(dir, data)
  const launched = await launchOrSkip(dir, label)
  return { dir, data, launched }
}

describe('核心功能端到端', () => {
  it('打卡：点击任务后落库，重启仍然完成', async () => {
    const { dir, launched } = await startWithFixture('打卡')
    if (!launched) {
      await cleanup(dir)
      return
    }

    try {
      const { app, page } = launched
      await waitForHome(page)
      await page.getByTestId('task-act_read').click()
      await page.waitForTimeout(400)

      const cardText = await page.getByTestId('task-act_read').textContent()
      expect(cardText).toContain('今天完成啦')
      await dismissCelebration(page)
      await settle(page)
      await closeApp(app)

      expect(countTable(dir, 'checkins')).toBe(2)
      const rows = readDbRows<{ count: number }>(
        dir,
        `SELECT COUNT(*) AS "count" FROM "checkins" WHERE "activityId" = 'act_read'`
      )
      expect(Number(rows[0].count)).toBe(1)

      const restarted = await launchOrSkip(dir, '打卡后重启')
      if (!restarted) return

      await waitForHome(restarted.page)
      const again = await restarted.page.getByTestId('task-act_read').textContent()
      expect(again).toContain('今天完成啦')
      await closeApp(restarted.app)
    } finally {
      await cleanup(dir)
    }
  })

  it('记账：新增支出自动完成打卡，重启后账目仍在', async () => {
    const { dir, launched } = await startWithFixture('记账')
    if (!launched) {
      await cleanup(dir)
      return
    }

    try {
      const { app, page } = launched
      await waitForHome(page)
      await page.getByTestId('tab-ledger').click()
      await page.getByTestId('ledger-add').click()
      await page.getByTestId('ledger-dir-expense').click()
      await page.getByTestId('ledger-amount').fill('12.5')
      await page.getByTestId('ledger-note').fill('买铅笔')
      await page.getByTestId('ledger-save').click()

      await page.getByTestId('ledger-list').waitFor({ state: 'visible', timeout: 15_000 })
      expect(await page.getByTestId('ledger-list').textContent()).toContain('买铅笔')
      await dismissCelebration(page)

      await page.getByTestId('tab-home').click()
      await waitForHome(page)
      const cardText = await page.getByTestId('task-act_ledger_expense').textContent()
      expect(cardText).toContain('今天完成啦')
      await settle(page)
      await closeApp(app)

      expect(countTable(dir, 'ledger')).toBe(2)
      // fixture 1 条作品打卡 + 记账自动生成的 1 条支出打卡
      expect(countTable(dir, 'checkins')).toBe(2)

      const restarted = await launchOrSkip(dir, '记账后重启')
      if (!restarted) return

      await waitForHome(restarted.page)
      await restarted.page.getByTestId('tab-ledger').click()
      await restarted.page.getByTestId('ledger-list').waitFor({ state: 'visible', timeout: 15_000 })
      expect(await restarted.page.getByTestId('ledger-list').textContent()).toContain('买铅笔')
      await closeApp(restarted.app)
    } finally {
      await cleanup(dir)
    }
  })

  it('兑换：家长 PIN 校验后生成兑换记录与屏幕时间计时', async () => {
    const { dir, launched } = await startWithFixture('兑换', (data) => {
      // 清空历史消耗，让余额足够兑换 5 枚的屏幕时间
      data.redemptions = []
      data.medalAdjustments = []
    })
    if (!launched) {
      await cleanup(dir)
      return
    }

    try {
      const { app, page } = launched
      await waitForHome(page)
      await page.getByTestId('tab-rewards').click()
      await page.getByTestId('redeem-rw_screen').click()
      await enterPin(page, '1234')
      await page.getByTestId('redeem-confirm').waitFor({ state: 'visible', timeout: 15_000 })
      await page.getByTestId('redeem-confirm').click()

      await page.getByTestId('redemption-list').waitFor({ state: 'visible', timeout: 15_000 })
      expect(await page.getByTestId('redemption-list').textContent()).toContain('看动画片')
      await settle(page)
      await closeApp(app)

      expect(countTable(dir, 'redemptions')).toBe(1)
      const timers = readDbRows<{ source: string; redemptionId: string | null }>(
        dir,
        `SELECT "source", "redemptionId" FROM "timers" WHERE "source" = 'reward'`
      )
      expect(timers).toHaveLength(1)
      expect(timers[0].redemptionId).toBeTruthy()

      const restarted = await launchOrSkip(dir, '兑换后重启')
      if (!restarted) return

      await waitForHome(restarted.page)
      await restarted.page.getByTestId('tab-rewards').click()
      await restarted.page
        .getByTestId('redemption-list')
        .waitFor({ state: 'visible', timeout: 15_000 })
      expect(await restarted.page.getByTestId('redemption-list').textContent()).toContain('看动画片')
      await closeApp(restarted.app)
    } finally {
      await cleanup(dir)
    }
  })

  it('家长 PIN：错误提示后可用正确 PIN 进入家长中心', async () => {
    const { dir, launched } = await startWithFixture('家长 PIN')
    if (!launched) {
      await cleanup(dir)
      return
    }

    try {
      const { app, page } = launched
      await waitForHome(page)
      await page.keyboard.press('Control+Shift+P')
      await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })

      await enterPin(page, '9999')
      await page.locator('.pin-error.visible').waitFor({ state: 'visible', timeout: 5_000 })
      await page.waitForTimeout(900)

      await enterPin(page, '1234')
      await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
      await closeApp(app)
    } finally {
      await cleanup(dir)
    }
  })

  it('全实体覆盖：13 张表数据均可在页面读到并持久化', async () => {
    const today = todayKey()
    const { dir, launched } = await startWithFixture('全实体覆盖', (data) => {
      // 让记账、作品和计时器都处于当前有效状态
      data.checkins[0].date = today
      data.ledger[0].date = today
      const now = Date.now()
      data.timers[0].status = 'running'
      data.timers[0].startedAt = new Date(now - 60_000).toISOString()
      data.timers[0].endsAt = new Date(now + 19 * 60_000).toISOString()
      delete data.timers[0].endedAt
    })
    if (!launched) {
      await cleanup(dir)
      return
    }

    try {
      const { app, page } = launched
      await waitForHome(page)
      expect(await page.locator('.home').textContent()).toContain('画了一只小猫')

      await page.getByTestId('tab-goals').click()
      await page.getByText('读完 10 本书').first().waitFor({ state: 'visible', timeout: 15_000 })

      await page.getByTestId('tab-badges').click()
      await page.getByText('阅读达人').first().waitFor({ state: 'visible', timeout: 15_000 })

      await page.getByTestId('tab-timers').click()
      await page.getByText('刷牙').first().waitFor({ state: 'visible', timeout: 15_000 })

      await page.getByTestId('tab-ledger').click()
      await page.getByTestId('ledger-list').waitFor({ state: 'visible', timeout: 15_000 })
      expect(await page.getByTestId('ledger-list').textContent()).toContain('买铅笔')

      await page.getByTestId('tab-works').click()
      await page.getByText('画了一只小猫').first().waitFor({ state: 'visible', timeout: 15_000 })

      await settle(page)
      await closeApp(app)

      const expected: Array<[string, number]> = [
        ['children', 1],
        ['activities', 4],
        ['goals', 1],
        ['checkins', 1],
        ['ledger', 1],
        ['rules', 1],
        ['awards', 1],
        ['rewards', 1],
        ['redemptions', 1],
        ['timers', 1],
        ['timer_presets', 1],
        ['medal_adjustments', 1]
      ]
      for (const [table, count] of expected) {
        expect(countTable(dir, table), `${table} 行数`).toBe(count)
      }
      expect(countTable(dir, 'settings')).toBe(1)
      const meta = readDbRows<{ value: string }>(
        dir,
        `SELECT "value" FROM "meta" WHERE "key" = 'schemaVersion'`
      )
      expect(meta[0]?.value).toBe('10')
    } finally {
      await cleanup(dir)
    }
  })
})
