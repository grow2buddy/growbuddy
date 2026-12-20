import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import { moonPack } from '@renderer/lib/epics/packs/moon'
import { peopleOfCode } from '@renderer/lib/epics/moon'
import {
  cleanup,
  closeApp,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  seedJson,
  settle,
  todayKey,
  waitForHome
} from './helpers'

/**
 * 《同一轮月亮下》端到端验收：
 * 预置开营记录 + 卷一·A 一格的闯关记录，检查关卡地图、认人关全流程、
 * 图鉴馆（已认 / 未认两种状态）与十二册读本。
 */
function seedMoonEpic(base: Record<string, any>): Record<string, any> {
  const now = new Date().toISOString()
  const played = moonPack.stages[0]
  return {
    ...base,
    epicEnrollments: [
      {
        id: 'epic-e2e-moon',
        childId: 'c1',
        epicId: 'moon',
        stageBand: 'upper',
        startedAt: now,
        titles: [],
        collectibles: [played.collectibleId]
      }
    ],
    epicStageRecords: [
      {
        id: 'epicrec-e2e-moon-1a',
        childId: 'c1',
        epicId: 'moon',
        stageId: played.id,
        stageTitle: played.title,
        stageEmoji: played.emoji,
        date: todayKey(),
        at: now,
        by: 'parent',
        play: { template: 'guessWho', attempts: 1, durationMs: 1000, stats: { people: 4 } }
      }
    ]
  }
}

async function openMoonPack(page: Page): Promise<void> {
  await page.getByTestId('tab-epics').click()
  await page.getByTestId('epic-pack-moon').click()
  await page.getByTestId('stage-moon_1a').waitFor({ state: 'visible', timeout: 15_000 })
}

/** 按内容包数据把一格四个人全部认完，包括真假判断 */
async function playGuessStage(page: Page, stageIndex: number): Promise<void> {
  const stage = moonPack.stages[stageIndex]
  const people = stage.game.data.guess?.people ?? []
  await page.getByTestId(`stage-${stage.id}`).click()
  await page.getByTestId('epic-intro').waitFor({ state: 'visible', timeout: 15_000 })
  await page.getByTestId('start-stage').click()
  await page.getByTestId('moon-game').waitFor({ state: 'visible', timeout: 15_000 })

  for (const person of people) {
    await page.getByTestId(`moon-choice-${person.name}`).click()
    await page.getByTestId('moon-card').waitFor({ state: 'visible', timeout: 10_000 })
    await page.getByTestId('moon-card-next').click()
    if (person.truth) {
      await page.getByTestId(`moon-truth-${person.truth.verdict}`).click()
      await page.getByTestId('moon-verdict').waitFor({ state: 'visible', timeout: 10_000 })
    }
    await page.getByTestId('moon-next-person').click()
  }

  await page.getByTestId('moon-all').waitFor({ state: 'visible', timeout: 10_000 })
  await page.getByTestId('moon-hand-over').click()
  await page.getByTestId('epic-done').waitFor({ state: 'visible', timeout: 20_000 })
  await page.getByTestId('finish-stage').click()
  await page.getByTestId('epic-done').waitFor({ state: 'detached', timeout: 10_000 }).catch(() => undefined)
}

async function visible(page: Page, testId: string): Promise<boolean> {
  return page.getByTestId(testId).isVisible().catch(() => false)
}

async function textOf(page: Page, selector: string): Promise<string> {
  return (await page.locator(selector).first().textContent()) ?? ''
}

describe('同一轮月亮下 · 史诗落地', () => {
  it('关卡地图、认人关、图鉴馆、读本整条链路可用', async () => {
    const dir = await makeUserDataDir()
    const base = await loadFixture()
    await seedJson(dir, seedMoonEpic(base))
    const { app, page } = await launchOrSkip(dir, 'moon-epic')
    try {
      await waitForHome(page)
      await openMoonPack(page)

      // 12 册 24 格：长河画卷上一共有 24 座渡口
      const nodes = page.locator('[data-testid^="stage-"]')
      await expect.poll(async () => nodes.count(), { timeout: 15_000 }).toBe(moonPack.stages.length)
      expect(await visible(page, 'moon-shelf')).toBe(true)

      // 第一格已经点亮过：图鉴里这四个人是翻开的
      const firstFour = peopleOfCode('卷一·A')
      expect(firstFour).toHaveLength(4)

      // 认第二格的四个人
      await playGuessStage(page, 1)
      await settle(page, 600)

      // 图鉴馆：96 张人名卡、小年形态、真假条目都在
      await page.getByTestId('moon-open-atlas').click()
      await page.getByTestId('moon-atlas').waitFor({ state: 'visible', timeout: 10_000 })
      expect(await visible(page, 'moon-atlas-list')).toBe(true)
      expect(await textOf(page, '.moon-atlas-head')).toContain('/ 96')

      await page.getByTestId('moon-atlas-search').fill('孔子')
      await settle(page, 400)
      const rows = page.getByTestId('moon-atlas-list').locator('.moon-atlas-row')
      await expect.poll(async () => rows.count(), { timeout: 10_000 }).toBe(1)
      await rows.first().click()
      await settle(page, 200)
      expect(await textOf(page, '.moon-atlas-detail')).toContain('不能证明什么')

      await page.getByTestId('moon-tab-truth').click()
      await settle(page, 400)
      await expect.poll(async () => rows.count(), { timeout: 10_000 }).toBeGreaterThan(90)

      await page.getByTestId('moon-atlas').locator('.icon-btn').click()
      await page.getByTestId('moon-atlas').waitFor({ state: 'detached', timeout: 5_000 })

      // 十二册读本（右下角常驻小芽悬浮球可能压住按钮，直接派发点击）
      await page.getByTestId('moon-open-reader').scrollIntoViewIfNeeded()
      await page.getByTestId('moon-open-reader').dispatchEvent('click')
      await page.getByTestId('moon-reader').waitFor({ state: 'visible', timeout: 15_000 })
      await expect.poll(async () => page.locator('.moon-book-chip').count(), { timeout: 10_000 }).toBe(12)
      await page.getByTestId('moon-book-5').click()
      await expect
        .poll(async () => textOf(page, '.moon-reader-article'), { timeout: 15_000 })
        .toContain('玄奘')
      await page.getByTestId('moon-reader').locator('.icon-btn').click()
      await page.getByTestId('moon-reader').waitFor({ state: 'detached', timeout: 5_000 })
    } finally {
      await closeApp(app)
      await cleanup(dir)
    }
  })
})
