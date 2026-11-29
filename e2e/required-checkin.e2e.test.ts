import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import {
  cleanup,
  closeApp,
  countTable,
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

function shiftDay(key: string, delta: number): string {
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + delta)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

async function startWithFixture(label: string, mutate?: (data: Record<string, any>) => void) {
  const dir = await makeUserDataDir()
  const data = await loadFixture()
  mutate?.(data)
  await seedJson(dir, data)
  const launched = await launchOrSkip(dir, label)
  return { dir, data, launched }
}

async function openParentPanel(page: Page): Promise<void> {
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
  await enterPin(page, '1234')
  await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
}

async function openPanelTab(page: Page, label: string): Promise<void> {
  await page.locator('.sidebar-tab').filter({ hasText: label }).click()
}

function requiredActivity(requiredSince: string) {
  return {
    id: 'act_required',
    name: '每日朗读',
    emoji: '🗣️',
    category: 'reading',
    type: 'behavior',
    weeklyGoal: 7,
    required: true,
    requiredDays: 'everyday',
    penalty: 30,
    requiredSince
  }
}

describe('必打卡与漏打自动扣减', () => {
  it('漏打自动扣减并允许负余额，重启不重复结算', async () => {
    const today = todayKey()
    const start = shiftDay(today, -2)
    const yesterday = shiftDay(today, -1)
    const { dir, launched } = await startWithFixture('必打卡自动扣减', (data) => {
      data.activities.push(requiredActivity(start))
      data.medalAdjustments = []
    })

    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await openPanelTab(page, '勋章调整')

      const list = page.getByTestId('adjust-list')
      await list.waitFor({ state: 'visible', timeout: 15_000 })
      const listText = await list.textContent()
      expect(listText).toContain('必打卡「每日朗读」未完成，自动扣减')
      expect(listText).toContain('漏打自动扣减')
      expect(await page.locator('.balance-pill').textContent()).toContain('-55')

      await settle(page)
      await closeApp(app)

      const penalties = readDbRows<{ amount: number; date: string; by: string; kind: string }>(
        dir,
        `SELECT "amount", "date", "by", "kind" FROM "medal_adjustments" WHERE "kind" = 'penalty' ORDER BY "date"`
      )
      expect(penalties).toEqual([
        { amount: -30, date: start, by: 'system', kind: 'penalty' },
        { amount: -30, date: yesterday, by: 'system', kind: 'penalty' }
      ])
      expect(countTable(dir, 'medal_adjustments')).toBe(2)

      const restarted = await launchOrSkip(dir, '必打卡重启幂等')
      await waitForHome(restarted.page)
      await settle(restarted.page)
      await closeApp(restarted.app)
      expect(countTable(dir, 'medal_adjustments')).toBe(2)
    } finally {
      await cleanup(dir)
    }
  })

  it('家长可配置必打卡日与扣减数量，重启后仍生效', async () => {
    const today = todayKey()
    const { dir, launched } = await startWithFixture('必打卡配置')

    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await openPanelTab(page, '打卡项目')

      const row = page.locator('.manage-list .manage-row').filter({ hasText: '亲子阅读' })
      await row.getByTestId('edit-activity-act_read').click()
      const required = page.getByTestId('activity-required')
      await required.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await required.isChecked()).toBe(false)
      await required.check()

      await page.getByTestId('activity-required-days').selectOption('school')
      await page.getByTestId('activity-penalty').fill('3')
      expect(await page.locator('.modal').textContent()).toContain('必打卡从今天开始生效')
      await page.getByTestId('activity-save').click()

      await row.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await row.textContent()).toContain('必打卡 · 仅上学日 · 漏打扣 3 枚')

      await openPanelTab(page, '打卡管理')
      const checkinRow = page.locator('.manage-list .manage-row').filter({ hasText: '亲子阅读' })
      expect(await checkinRow.textContent()).toContain('必打卡 · 漏打扣 3 枚')

      await settle(page)
      await closeApp(app)

      const rows = readDbRows<{
        required: number
        requiredDays: string | null
        penalty: number | null
        requiredSince: string
      }>(
        dir,
        `SELECT "required", "requiredDays", "penalty", "requiredSince" FROM "activities" WHERE "id" = 'act_read'`
      )
      expect(rows).toEqual([
        { required: 1, requiredDays: 'school', penalty: 3, requiredSince: today }
      ])

      const restarted = await launchOrSkip(dir, '必打卡配置重启')
      await waitForHome(restarted.page)
      await openParentPanel(restarted.page)
      await openPanelTab(restarted.page, '打卡项目')
      const again = restarted.page.locator('.manage-list .manage-row').filter({ hasText: '亲子阅读' })
      expect(await again.textContent()).toContain('必打卡 · 仅上学日 · 漏打扣 3 枚')
      await again.getByTestId('edit-activity-act_read').click()
      expect(await restarted.page.getByTestId('activity-required').isChecked()).toBe(true)
      expect(await restarted.page.getByTestId('activity-required-days').inputValue()).toBe('school')
      expect(await restarted.page.getByTestId('activity-penalty').inputValue()).toBe('3')
      await closeApp(restarted.app)
    } finally {
      await cleanup(dir)
    }
  })

  it('家长补记后自动退回扣减，撤销前记录保持可追溯', async () => {
    const yesterday = shiftDay(todayKey(), -1)
    const penalty = {
      id: 'pen_required',
      childId: 'c1',
      amount: -5,
      reason: '必打卡「每日朗读」未完成，自动扣减',
      at: `${yesterday}T23:59:00.000Z`,
      by: 'system',
      activityId: 'act_required',
      date: yesterday,
      kind: 'penalty'
    }
    const { dir, launched } = await startWithFixture('必打卡补记退回', (data) => {
      data.activities.push(requiredActivity(yesterday))
      data.medalAdjustments = [penalty]
    })

    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await openPanelTab(page, '打卡管理')

      await page.getByTestId('checkin-date').fill(yesterday)
      await page.locator('.panel-note').filter({ hasText: '正在补记过去的日子' }).waitFor({
        state: 'visible',
        timeout: 15_000
      })
      await page.getByTestId('checkin-action-act_required').click()

      const checkinRow = page.locator('.manage-list .manage-row').filter({ hasText: '每日朗读' })
      await checkinRow.getByText('已完成').waitFor({ state: 'visible', timeout: 15_000 })
      expect(await checkinRow.textContent()).toContain('已完成')

      await openPanelTab(page, '勋章调整')
      const list = page.getByTestId('adjust-list')
      await list.waitFor({ state: 'visible', timeout: 15_000 })
      const listText = await list.textContent()
      expect(listText).toContain('补记「每日朗读」，退回扣减')
      expect(listText).toContain('补卡自动退回')
      expect(await page.locator('.balance-pill').textContent()).toMatch(/：5 枚/)

      await settle(page)
      await closeApp(app)

      const adjustments = readDbRows<{ amount: number; kind: string; refundOf: string | null }>(
        dir,
        `SELECT "amount", "kind", "refundOf" FROM "medal_adjustments" WHERE "activityId" = 'act_required' ORDER BY "kind"`
      )
      expect(adjustments).toEqual([
        { amount: -5, kind: 'penalty', refundOf: null },
        { amount: 5, kind: 'refund', refundOf: 'pen_required' }
      ])

      const restarted = await launchOrSkip(dir, '必打卡补记重启')
      await waitForHome(restarted.page)
      await settle(restarted.page)
      await closeApp(restarted.app)
      expect(
        readDbRows<{ count: number }>(
          dir,
          `SELECT COUNT(*) AS "count" FROM "medal_adjustments" WHERE "activityId" = 'act_required'`
        )[0].count
      ).toBe(2)
    } finally {
      await cleanup(dir)
    }
  })
})
