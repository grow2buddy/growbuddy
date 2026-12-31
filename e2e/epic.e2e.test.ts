import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import {
  cleanup,
  closeApp,
  countTable,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  readDbRows,
  seedJson,
  settle,
  waitForHome
} from './helpers'

async function hasClass(page: Page, testId: string, className: string): Promise<boolean> {
  const value = await page.getByTestId(testId).getAttribute('class')
  return (value ?? '').split(/\s+/).includes(className)
}

/** 有逐句场景图的诗词关：读诗后进入「诗句故事」，跳过故事进入闯关 */
async function skipStoryIfPresent(page: Page): Promise<void> {
  const skip = page.getByTestId('story-skip')
  await skip.waitFor({ state: 'visible', timeout: 3_000 }).catch(() => {})
  if (await skip.isVisible().catch(() => false)) {
    await skip.click()
    await page.getByTestId('poem-story').waitFor({ state: 'detached', timeout: 10_000 })
  }
}

/** 闯关后如进入「脱稿背诵」，自评背出来再收星 */
async function finishRecallIfPresent(page: Page): Promise<void> {
  const finish = page.getByTestId('recall-finish')
  await finish.waitFor({ state: 'visible', timeout: 3_000 }).catch(() => {})
  if (await finish.isVisible().catch(() => false)) {
    await finish.click()
    await page.getByTestId('poem-recall').waitFor({ state: 'detached', timeout: 10_000 })
  }
}

/** 依次完成拼诗关的四句 */
async function playAssemble(page: Page, beforePlay?: () => Promise<void>): Promise<void> {
  await page.getByTestId('start-stage').click()
  await skipStoryIfPresent(page)
  await beforePlay?.()
  const pairs: [string, string][] = [
    ['p1', 's1'],
    ['p2', 's2'],
    ['p3', 's3'],
    ['p4', 's4']
  ]
  for (const [piece, slot] of pairs) {
    await page.getByTestId(`piece-${piece}`).click()
    await page.getByTestId(`slot-${slot}`).click()
  }
  await finishRecallIfPresent(page)
  await page.getByTestId('epic-done').waitFor({ state: 'visible', timeout: 10_000 })
}

/** 依次完成四组「诗句 ↔ 画面」配对 */
async function playMatch(page: Page): Promise<void> {
  await page.getByTestId('start-stage').click()
  await skipStoryIfPresent(page)
  const pairs: [string, string][] = [
    ['l1', 'r1'],
    ['l2', 'r2'],
    ['l3', 'r3'],
    ['l4', 'r4']
  ]
  for (const [left, right] of pairs) {
    await page.getByTestId(`left-${left}`).click()
    await page.getByTestId(`right-${right}`).click()
  }
  await finishRecallIfPresent(page)
  await page.getByTestId('epic-done').waitFor({ state: 'visible', timeout: 10_000 })
}

async function openEpic(page: Page): Promise<void> {
  await page.getByTestId('tab-epics').click()
  await page.getByTestId('epic-hero').waitFor({ state: 'visible', timeout: 15_000 })
}

async function openParentPanel(page: Page): Promise<void> {
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
  for (const digit of '1234') {
    await page.getByTestId(`pin-key-${digit}`).click()
  }
  await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
}

async function closeParentPanel(page: Page): Promise<void> {
  await page.getByRole('button', { name: '返回孩子界面' }).click()
  await page.getByTestId('parent-panel').waitFor({ state: 'detached', timeout: 15_000 })
}

async function confirmTell(page: Page): Promise<void> {
  const block = page.getByTestId('epic-tell')
  await block.waitFor({ state: 'visible', timeout: 15_000 })
  await block.getByTestId('tell-confirm').first().click()
  await settle(page, 400)
}

describe('史诗 01 · 古诗词', () => {
  it('开营、拼诗、配对、称号上墙，并在重启后保留进度', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, '古诗词史诗')

    try {
      const { app, page } = launched
      await waitForHome(page)

      // 开营：选学段后进入诗门
      await openEpic(page)
      await page.getByTestId('band-lower').click()
      await page.getByTestId('start-epic').click()
      await page.getByTestId('stage-poem_open_1').waitFor({ state: 'visible', timeout: 15_000 })
      expect(await page.getByTestId('stage-poem_open_1').isEnabled()).toBe(true)
      expect(await page.getByTestId('stage-poem_open_2').isDisabled()).toBe(true)

      // 第一关：拼出《静夜思》，点词可读、拼音可见
      await page.getByTestId('stage-poem_open_1').click()
      await page.getByTestId('epic-intro').waitFor({ state: 'visible', timeout: 10_000 })
      // 弹窗必须完整落在可视区域内，不能被底部导航遮挡
      const viewport = page.viewportSize() ?? { width: 1280, height: 800 }
      const panelBox = await page.locator('.epic-stage-panel').boundingBox()
      expect(panelBox).toBeTruthy()
      expect(panelBox!.y).toBeGreaterThanOrEqual(0)
      expect(panelBox!.y + panelBox!.height).toBeLessThanOrEqual(viewport.height + 2)
      await page.getByTestId('poem-panel').waitFor({ state: 'visible', timeout: 10_000 })
      expect(await page.getByTestId('poetry-text').first().isVisible()).toBe(true)
      await playAssemble(page, async () => {
        const helpButton = page.getByTestId('epic-assistant-help')
        const assistantHints = page.getByTestId('epic-assistant-hints')
        await helpButton.click()
        await assistantHints.waitFor({ state: 'visible', timeout: 10_000 })
        expect(await assistantHints.locator('li').count()).toBe(1)
        expect(await assistantHints.innerText()).toContain('先看每块碑上的字')

        await helpButton.click()
        await assistantHints.locator('li').nth(1).waitFor({ state: 'visible', timeout: 10_000 })
        expect(await assistantHints.locator('li').count()).toBe(2)
        expect(await assistantHints.innerText()).toContain('第一句在说鹅的样子')
        expect(await helpButton.isEnabled()).toBe(true)
        expect(await helpButton.innerText()).toContain('再问问小芽')
      })
      await page.getByTestId('finish-stage').click()
      await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 10_000 })

      // 第一关完成后先进入「待家人确认」，不立即算完成，也不能解锁下一关
      expect(await hasClass(page, 'stage-poem_open_1', 'is-pending')).toBe(true)
      expect(await hasClass(page, 'stage-poem_open_1', 'is-done')).toBe(false)
      expect(await page.getByTestId('stage-poem_open_2').isDisabled()).toBe(true)

      // 家长点亮第一关后，这一关才算完成并发勋章
      await openParentPanel(page)
      await confirmTell(page)
      const dailyAfterFirst = page.getByTestId('daily-epic')
      await dailyAfterFirst.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await dailyAfterFirst.locator('.daily-work').count()).toBe(1)
      expect(await dailyAfterFirst.innerText()).toContain('咏鹅')

      await page.locator('.sidebar-tab').filter({ hasText: '设置' }).click()
      await page.locator('.settings-nav-item', { hasText: '史诗探险' }).click()
      const firstResetRow = page.getByTestId('epic-reset-poetry')
      await firstResetRow.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await firstResetRow.innerText()).toContain('已通关 1 关')
      expect(await firstResetRow.innerText()).toContain('已获得 1 枚勋章')
      await closeParentPanel(page)

      expect(await hasClass(page, 'stage-poem_open_1', 'is-done')).toBe(true)
      expect(await hasClass(page, 'stage-poem_open_1', 'is-pending')).toBe(false)
      expect(await page.getByTestId('stage-poem_open_2').isEnabled()).toBe(true)
      expect(await hasClass(page, 'title-poem_title_1', 'is-unlocked')).toBe(false)

      // 第二关：诗句与画面配对，完成后仍需家人确认
      await page.getByTestId('stage-poem_open_2').click()
      await playMatch(page)
      await page.getByTestId('finish-stage').click()
      await page.getByTestId('epic-stage-modal').waitFor({ state: 'detached', timeout: 10_000 })
      expect(await hasClass(page, 'stage-poem_open_2', 'is-pending')).toBe(true)
      expect(await page.getByTestId('stage-poem_land_1').isDisabled()).toBe(true)

      // 家长点亮第二关后，两关完成并解锁「初入诗门」
      await openParentPanel(page)
      await confirmTell(page)
      await closeParentPanel(page)

      expect(await hasClass(page, 'stage-poem_open_2', 'is-done')).toBe(true)
      expect(await page.getByTestId('stage-poem_land_1').isEnabled()).toBe(true)
      expect(await hasClass(page, 'title-poem_title_1', 'is-unlocked')).toBe(true)

      // 诗人卡：骆宾王套牌集齐，李白点亮 1/2 张
      // 卡册默认收起，先展开再断言卡片类名与套牌标签
      await page.getByTestId('poet-album-toggle').click()
      await page.getByTestId('poet-card-luobinwang').waitFor({ state: 'visible', timeout: 10_000 })
      expect(await hasClass(page, 'poet-card-luobinwang', 'is-complete')).toBe(true)
      const libaiCard = page.getByTestId('poet-card-libai')
      // 李白套牌张数会随诗篇扩充变化，只校验「点亮 1 张」和标签，不写死总张数
      expect(await libaiCard.innerText()).toMatch(/1 \/ \d+ 张/)
      expect(await page.getByTestId('poet-set-libai').innerText()).toBe('重点套牌')
      // 重点套牌不止李白一位：没通关的诗人照样挂「重点套牌」，但不该是「套牌集齐」
      expect(await page.getByTestId('poet-set-dufu').innerText()).toBe('重点套牌')
      expect(await hasClass(page, 'poet-card-dufu', 'is-complete')).toBe(false)

      // 称号出现在勋章墙
      await page.getByTestId('tab-badges').click()
      await page.getByTestId('epic-titles').waitFor({ state: 'visible', timeout: 15_000 })
      expect(await hasClass(page, 'title-card-poem_title_1', 'is-unlocked')).toBe(true)
      expect(await hasClass(page, 'title-card-poem_title_2', 'is-locked')).toBe(true)

      // 今日动态能看到两关已确认的史诗通关，亲子任务已清空
      await openParentPanel(page)
      const dailyEpic = page.getByTestId('daily-epic')
      await dailyEpic.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await dailyEpic.locator('.daily-work').count()).toBe(2)
      const dailyText = await dailyEpic.innerText()
      expect(dailyText).toContain('咏鹅')
      expect(dailyText).toContain('静夜思')
      expect(await page.getByTestId('epic-tell').count()).toBe(0)

      // 家长重置入口：显示确认后的进度与史诗勋章
      await page.locator('.sidebar-tab').filter({ hasText: '设置' }).click()
      await page.locator('.settings-nav-item', { hasText: '史诗探险' }).click()
      const resetRow = page.getByTestId('epic-reset-poetry')
      await resetRow.waitFor({ state: 'visible', timeout: 15_000 })
      const resetText = await resetRow.innerText()
      expect(resetText).toContain('已通关 2 关')
      expect(resetText).toContain('已获得 2 枚勋章')

      await settle(page)
      await closeApp(app)

      // 落库：一次开营、两条通关记录、称号写入
      expect(countTable(dir, 'epic_enrollments')).toBe(1)
      expect(countTable(dir, 'epic_stage_records')).toBe(2)
      const enrollment = readDbRows<{ stageBand: string; titles: string }>(
        dir,
        'SELECT "stageBand", "titles" FROM "epic_enrollments"'
      )[0]
      expect(enrollment.stageBand).toBe('lower')
      expect(enrollment.titles).toContain('poem_title_1')
      const stages = readDbRows<{ stageId: string }>(
        dir,
        'SELECT "stageId" FROM "epic_stage_records" ORDER BY "stageId"'
      ).map((row) => row.stageId)
      expect(stages).toEqual(['poem_open_1', 'poem_open_2'])
      const tells = readDbRows<{ tell: string | null }>(
        dir,
        'SELECT "tell" FROM "epic_stage_records"'
      )
      expect(tells.filter((row) => row.tell && JSON.parse(row.tell).confirmedAt)).toHaveLength(2)
      // 两关各产出 1 枚史诗勋章
      const epicAwards = readDbRows<{ total: number }>(
        dir,
        `SELECT COUNT(*) AS total FROM "awards" WHERE "ruleId" LIKE 'epic:poetry:%'`
      )[0]
      expect(epicAwards.total).toBe(2)

      // 重启后进度还在
      const restarted = await launchOrSkip(dir, '古诗词史诗重启')
      try {
        await waitForHome(restarted.page)
        await restarted.page.getByTestId('tab-epics').click()
        await restarted.page.getByTestId('stage-poem_open_1').waitFor({ state: 'visible', timeout: 15_000 })
        expect(await hasClass(restarted.page, 'stage-poem_open_1', 'is-done')).toBe(true)
        expect(await hasClass(restarted.page, 'title-poem_title_1', 'is-unlocked')).toBe(true)
        expect(await restarted.page.getByTestId('stage-poem_land_1').isEnabled()).toBe(true)

        // 家长重置：必须确认后才清空
        await restarted.page.keyboard.press('Control+Shift+P')
        await restarted.page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
        for (const digit of '1234') {
          await restarted.page.getByTestId(`pin-key-${digit}`).click()
        }
        await restarted.page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
        await restarted.page.locator('.sidebar-tab').filter({ hasText: '设置' }).click()
        await restarted.page.locator('.settings-nav-item', { hasText: '史诗探险' }).click()
        const resetButton = restarted.page.getByTestId('reset-epic-poetry')
        await resetButton.waitFor({ state: 'visible', timeout: 15_000 })
        await resetButton.click()
        const confirmDialog = restarted.page.getByTestId('confirm-dialog')
        await confirmDialog.waitFor({ state: 'visible', timeout: 10_000 })
        const confirmTitle = (await confirmDialog.locator('.confirm-title').textContent()) ?? ''
        expect(confirmTitle).toContain('重置《古诗词 · 诗境之旅》')
        await restarted.page.getByTestId('confirm-accept').click()
        await settle(restarted.page, 500)

        await restarted.page.getByRole('button', { name: '返回孩子界面' }).click()
        await restarted.page.getByTestId('epic-hero').waitFor({ state: 'visible', timeout: 15_000 })
      } finally {
        await closeApp(restarted.app)
      }

      // 重置后落库：开营、关卡与史诗勋章全部清空
      expect(countTable(dir, 'epic_enrollments')).toBe(0)
      expect(countTable(dir, 'epic_stage_records')).toBe(0)
      const awardsAfterReset = readDbRows<{ total: number }>(
        dir,
        `SELECT COUNT(*) AS total FROM "awards" WHERE "ruleId" LIKE 'epic:poetry:%'`
      )[0]
      expect(awardsAfterReset.total).toBe(0)
    } finally {
      await cleanup(dir)
    }
  })
})
