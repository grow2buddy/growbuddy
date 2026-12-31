import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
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

async function openParentPanel(page: Page): Promise<void> {
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
  await enterPin(page, '1234')
  await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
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

      expect(countTable(dir, 'checkins')).toBe(3)
      const rows = readDbRows<{ count: number }>(
        dir,
        `SELECT COUNT(*) AS "count" FROM "checkins" WHERE "activityId" = 'act_read'`
      )
      expect(Number(rows[0].count)).toBe(2)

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

  it('记账：新增支出只记收支，不再自动打卡，重启后账目仍在', async () => {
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
      // 老固件里的「记一笔支出」项目迁移时归档，首页不再出现，也不会被自动打卡
      expect(await page.getByTestId('task-act_ledger_expense').count()).toBe(0)
      await settle(page)
      await closeApp(app)

      // fixture 原有 1 条零花钱收入 + 1 条支出，这里再加一笔支出
      expect(countTable(dir, 'ledger')).toBe(3)
      // fixture 原有 2 条打卡（作品 + 阅读）；记账已解耦，不再新增打卡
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

  it('兑换：无需家长 PIN，直接生成兑换记录与屏幕时间计时', async () => {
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
      await page.getByTestId('redeem-confirm').waitFor({ state: 'visible', timeout: 15_000 })
      await page.getByTestId('redeem-confirm').click()
      await page.getByTestId('confirm-dialog').waitFor({ state: 'visible', timeout: 15_000 })
      await page.getByTestId('confirm-accept').click()
      await page.getByTestId('confirm-dialog').waitFor({ state: 'detached', timeout: 5_000 })

      await page.getByTestId('shop-records').click()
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
      await restarted.page.getByTestId('shop-records').click()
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

  it('生活习惯模板：双孩子进度独立、重复套用幂等、扩展与重启持久化', async () => {
    const { dir, data, launched } = await startWithFixture('生活习惯模板', (fixture) => {
      fixture.children.push({
        id: 'c2',
        name: '小舟',
        avatar: '🐳',
        color: 'sky',
        createdAt: '2026-01-01T00:00:00.000Z'
      })
    })
    if (!launched) {
      await cleanup(dir)
      return
    }

    const initialActivities = data.activities.length
    const initialRules = data.rules.length
    const initialRewards = data.rewards.length
    const initialCheckins = data.checkins.length
    const basicKeys = ['bed', 'vitd', 'desk', 'bag', 'sleep']
    const extensionKeys = ['wake', 'clothes', 'table_set', 'table_clear', 'eye', 'trash', 'laundry']

    try {
      const { app, page } = launched
      await waitForHome(page)
      await openParentPanel(page)
      await page.locator('.sidebar-tab').filter({ hasText: '打卡项目' }).click()
      await page.getByTestId('open-habit-template').click()
      await page.getByTestId('habit-template-modal').waitFor({ state: 'visible' })

      for (const key of basicKeys) {
        expect(await page.getByTestId(`habit-template-item-${key}`).isChecked()).toBe(true)
      }
      for (const key of extensionKeys) {
        expect(await page.getByTestId(`habit-template-item-${key}`).isChecked()).toBe(false)
      }
      expect(await page.getByTestId('habit-template-count').textContent()).toContain('已选 5 项')
      expect(await page.getByTestId('habit-template-modal').textContent()).toContain('不添加任何奖励兑换项')

      const lastItem = page.getByTestId('habit-template-item-laundry')
      await lastItem.scrollIntoViewIfNeeded()
      await lastItem.check()
      expect(await page.getByTestId('habit-template-count').textContent()).toContain('已选 6 项')
      await lastItem.uncheck()
      for (const key of basicKeys) {
        await page.getByTestId(`habit-template-item-${key}`).uncheck()
      }
      expect(await page.getByTestId('habit-template-count').textContent()).toContain('已选 0 项')
      expect(await page.getByTestId('habit-template-confirm').isDisabled()).toBe(true)
      for (const key of basicKeys) {
        await page.getByTestId(`habit-template-item-${key}`).check()
      }
      expect(await page.getByTestId('habit-template-count').textContent()).toContain('已选 5 项')
      await page.getByTestId('habit-template-confirm').click()

      const activityList = page.locator('.manage-list')
      await activityList.getByText('21点前就寝', { exact: true }).waitFor({ state: 'visible' })
      for (const name of ['床铺整理', '每天吃维D', '整理书桌', '整理书包', '21点前就寝']) {
        expect(await activityList.textContent()).toContain(name)
      }
      await page.locator('.sidebar-tab').filter({ hasText: '勋章规则' }).click()
      const ruleList = page.locator('.manage-list')
      for (const name of ['床铺小能手', '健康小卫士', '书桌小管家', '书包小管家', '准时晚安星']) {
        expect(await ruleList.textContent()).toContain(name)
      }

      await settle(page)
      await closeApp(app)
      // 模板 5 项 + 启动时补齐的 1 项默认活动/规则
      expect(countTable(dir, 'activities')).toBe(initialActivities + 6)
      expect(countTable(dir, 'rules')).toBe(initialRules + 6)
      expect(countTable(dir, 'rewards')).toBe(initialRewards)
      expect(countTable(dir, 'checkins')).toBe(initialCheckins)

      const second = await launchOrSkip(dir, '生活习惯模板双孩子验证')
      const secondPage = second.page
      await waitForHome(secondPage)
      for (const key of basicKeys) {
        await secondPage.getByTestId(`task-act_tpl_${key}`).waitFor({ state: 'visible' })
      }

      await secondPage.locator('.child-chip').filter({ hasText: '小舟' }).click()
      for (const key of basicKeys) {
        await secondPage.getByTestId(`task-act_tpl_${key}`).waitFor({ state: 'visible' })
      }

      await secondPage.locator('.child-chip').filter({ hasText: '小满' }).click()
      await secondPage.getByTestId('task-act_tpl_bed').click()
      await dismissCelebration(secondPage)
      expect(await secondPage.getByTestId('task-act_tpl_bed').textContent()).toContain('今天完成啦')

      await secondPage.locator('.child-chip').filter({ hasText: '小舟' }).click()
      expect(await secondPage.getByTestId('task-act_tpl_bed').textContent()).not.toContain('今天完成啦')

      await openParentPanel(secondPage)
      await secondPage.locator('.sidebar-tab').filter({ hasText: '打卡项目' }).click()
      await secondPage.getByTestId('open-habit-template').click()
      await secondPage.getByTestId('habit-template-confirm').click()
      await secondPage.locator('.toast').waitFor({ state: 'visible' })
      expect(await secondPage.locator('.toast').textContent()).toContain('未重复添加')

      await secondPage.getByTestId('open-habit-template').click()
      expect(await secondPage.getByTestId('habit-template-item-clothes').isChecked()).toBe(false)
      expect(await secondPage.getByTestId('habit-template-item-eye').isChecked()).toBe(false)
      await secondPage.getByTestId('habit-template-item-clothes').check()
      await secondPage.getByTestId('habit-template-item-eye').check()
      expect(await secondPage.getByTestId('habit-template-count').textContent()).toContain('已选 7 项')
      await secondPage.getByTestId('habit-template-confirm').click()
      await secondPage.locator('.manage-list').getByText('准备明日衣物', { exact: true }).waitFor({ state: 'visible' })
      await secondPage.locator('.manage-list').getByText('学习后远眺护眼', { exact: true }).waitFor({ state: 'visible' })

      await settle(secondPage)
      await closeApp(second.app)
      expect(countTable(dir, 'activities')).toBe(initialActivities + 8)
      expect(countTable(dir, 'rules')).toBe(initialRules + 8)
      expect(countTable(dir, 'rewards')).toBe(initialRewards)
      expect(countTable(dir, 'checkins')).toBe(initialCheckins + 1)
      const bedCheckins = readDbRows<{ childId: string }>(
        dir,
        'SELECT "childId" FROM "checkins" WHERE "activityId" = ?',
        ['act_tpl_bed']
      )
      expect(bedCheckins).toEqual([{ childId: 'c1' }])

      const third = await launchOrSkip(dir, '生活习惯模板重启验证')
      await waitForHome(third.page)
      await third.page.locator('.child-chip').filter({ hasText: '小满' }).click()
      expect(await third.page.getByTestId('task-act_tpl_bed').textContent()).toContain('今天完成啦')
      await third.page.getByTestId('task-act_tpl_clothes').waitFor({ state: 'visible' })
      await third.page.getByTestId('task-act_tpl_eye').waitFor({ state: 'visible' })
      await settle(third.page)
      await closeApp(third.app)
      expect(countTable(dir, 'activities')).toBe(initialActivities + 8)
      expect(countTable(dir, 'rules')).toBe(initialRules + 8)
      expect(countTable(dir, 'checkins')).toBe(initialCheckins + 1)
    } finally {
      await cleanup(dir)
    }
  })

  it('满级重新开始：保留勋章余额并开启新一轮', async () => {
    const { dir, launched } = await startWithFixture('满级重新开始', (fixture) => {
      fixture.activities.push({
        id: 'act_tpl_bed',
        name: '床铺整理',
        emoji: '🛏️',
        category: 'chores',
        type: 'behavior',
        weeklyGoal: 7
      })
      fixture.rules.push({
        id: 'rule_tpl_bed',
        name: '床铺小能手',
        emoji: '🛏️',
        description: '累计完成「床铺整理」',
        type: 'activity',
        threshold: 7,
        activityId: 'act_tpl_bed',
        levels: [7, 21, 60, 120],
        tier: 'bronze',
        enabled: true
      })
      fixture.checkins.push(
        ...Array.from({ length: 120 }, (_, index) => {
          const date = new Date(2026, 0, 1 + index)
          const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
            date.getDate()
          ).padStart(2, '0')}`
          return {
            id: `ck_bed_${index}`,
            childId: 'c1',
            activityId: 'act_tpl_bed',
            date: key,
            at: `${key}T08:00:00.000Z`,
            by: 'child'
          }
        })
      )
    })
    if (!launched) {
      await cleanup(dir)
      return
    }

    try {
      const { app, page } = launched
      await waitForHome(page)
      // 触发一次打卡让既有累计记录同步出四枚等级勋章
      await page.getByTestId('task-act_read').click()
      await dismissCelebration(page)
      await settle(page)

      await openParentPanel(page)
      await page.locator('.sidebar-tab').filter({ hasText: '勋章规则' }).click()
      const restartButton = page.getByTestId('restart-badge-rule_tpl_bed-c1')
      await restartButton.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await restartButton.isDisabled()).toBe(false)
      await restartButton.click()
      await page.locator('.toast').waitFor({ state: 'visible' })
      expect(await page.locator('.toast').textContent()).toContain('第 2 轮')
      await settle(page)
      await closeApp(app)

      expect(
        readDbRows<{ count: number }>(
          dir,
          `SELECT COUNT(*) AS "count" FROM "awards" WHERE "ruleId" = 'rule_tpl_bed'`
        )[0].count
      ).toBe(0)
      const rounds = readDbRows<{ round: number; baseline: number }>(
        dir,
        `SELECT "round", "baseline" FROM "badge_rounds" WHERE "ruleId" = 'rule_tpl_bed'`
      )
      expect(rounds).toEqual([{ round: 2, baseline: 120 }])
      const adjustments = readDbRows<{ amount: number }>(
        dir,
        `SELECT "amount" FROM "medal_adjustments" WHERE "childId" = 'c1'`
      )
      expect(adjustments.filter((item) => item.amount === 11)).toHaveLength(1)

      const restarted = await launchOrSkip(dir, '满级重新开始后重启')
      if (!restarted) return

      await waitForHome(restarted.page)
      await openParentPanel(restarted.page)
      await restarted.page.locator('.sidebar-tab').filter({ hasText: '勋章规则' }).click()
      const again = restarted.page.getByTestId('restart-badge-rule_tpl_bed-c1')
      await again.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await again.isDisabled()).toBe(true)
      expect(await again.textContent()).toContain('未满级')
      expect(await restarted.page.locator('.rule-round').first().textContent()).toContain('Lv.1/4')
      await settle(restarted.page)
      await closeApp(restarted.app)
      expect(countTable(dir, 'badge_rounds')).toBe(1)
      expect(
        readDbRows<{ count: number }>(
          dir,
          `SELECT COUNT(*) AS "count" FROM "awards" WHERE "ruleId" = 'rule_tpl_bed'`
        )[0].count
      ).toBe(0)
    } finally {
      await cleanup(dir)
    }
  })

  it('全实体覆盖：19 张表数据均可在页面读到并持久化', async () => {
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
      // 账本按月翻页：fixture 的支出在 2026 年 1 月，收入被改成今天，直接读当前月会看不到。
      // 有些月份一条账都没有，账本列表根本不渲染，所以每一步都要先判存在再读文本
      let ledgerFound = false
      for (let step = 0; step < 13; step += 1) {
        const list = page.getByTestId('ledger-list')
        if ((await list.count()) > 0) {
          const text = (await list.textContent()) ?? ''
          if (text.includes('买铅笔')) {
            ledgerFound = true
            break
          }
        }
        const prev = page.getByRole('button', { name: '上个月' })
        if ((await prev.count()) === 0) break
        await prev.click()
        await page.waitForTimeout(250)
      }
      expect(ledgerFound).toBe(true)

      await page.getByTestId('tab-works').click()
      await page.getByText('画了一只小猫').first().waitFor({ state: 'visible', timeout: 15_000 })

      await settle(page)
      await closeApp(app)

      const expected: Array<[string, number]> = [
        ['children', 1],
        ['activities', 5],
        ['goals', 1],
        ['checkins', 2],
        ['ledger', 2],
        ['ledger_allowances', 0],
        ['rules', 2],
        ['awards', 1],
        ['rewards', 1],
        ['redemptions', 1],
        ['timers', 1],
        ['timer_presets', 1],
        ['medal_adjustments', 1],
        ['epic_enrollments', 0],
        ['epic_stage_records', 0],
        ['memories', 0],
        ['assistant_tasks', 0],
        ['task_runs', 0]
      ]
      for (const [table, count] of expected) {
        expect(countTable(dir, table), `${table} 行数`).toBe(count)
      }
      // AI 成长教练可能在启动后自己生成卡片，insights 只校验字段可读，不锁定行数
      const insights = readDbRows<{ id: string; kind: string; title: string }>(
        dir,
        `SELECT "id", "kind", "title" FROM "insights"`
      )
      for (const row of insights) expect(row.title.length).toBeGreaterThan(0)
      expect(countTable(dir, 'settings')).toBe(1)
      const meta = readDbRows<{ value: string }>(
        dir,
        `SELECT "value" FROM "meta" WHERE "key" = 'schemaVersion'`
      )
      expect(meta[0]?.value).toBe('35')
    } finally {
      await cleanup(dir)
    }
  })
})
