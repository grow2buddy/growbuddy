import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import {
  cleanup,
  closeApp,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  readDbRows,
  seedJson,
  settle,
  waitForHome
} from './helpers'

type GameRewardSeed = Record<string, unknown> & { id: string }

async function startWithGameReward(label: string, reward: GameRewardSeed) {
  const dir = await makeUserDataDir()
  const data = await loadFixture()
  data.rewards.push(reward)
  await seedJson(dir, data)
  const launched = await launchOrSkip(dir, label)
  return { dir, launched }
}

async function openRewards(page: Page, rewardId: string): Promise<void> {
  await waitForHome(page)
  await page.getByTestId('tab-rewards').click()
  await page
    .getByTestId(`redeem-${rewardId}`)
    .waitFor({ state: 'visible', timeout: 15_000 })
}

async function redeemAndStart(page: Page, rewardId: string): Promise<void> {
  await openRewards(page, rewardId)
  await page.getByTestId(`redeem-${rewardId}`).click()
  await page.getByTestId('redeem-confirm').waitFor({ state: 'visible', timeout: 15_000 })
  await page.getByTestId('redeem-confirm').click()
  await page.getByTestId('confirm-dialog').waitFor({ state: 'visible', timeout: 15_000 })
  await page.getByTestId('confirm-accept').click()
  await page.getByTestId('confirm-dialog').waitFor({ state: 'detached', timeout: 5_000 })

  await page.getByTestId('game-stage').waitFor({ state: 'visible', timeout: 15_000 })
  await page
    .getByTestId('game-canvas')
    .locator('canvas')
    .waitFor({ state: 'visible', timeout: 30_000 })
}

describe('内置游戏端到端', () => {
  it('局数游戏：兑换后直接开局，退出后落库且不扣局数', async () => {
    const reward: GameRewardSeed = {
      id: 'reward_game_snake',
      name: '贪吃蛇 2 局',
      emoji: '🐍',
      type: 'game',
      cost: 2,
      category: 'small',
      stock: null,
      gameId: 'snake',
      playMode: 'rounds',
      plays: 2,
      minutes: 10
    }
    const { dir, launched } = await startWithGameReward('内置游戏兑换', reward)
    const { app, page } = launched

    try {
      await redeemAndStart(page, 'reward_game_snake')

      const hud = await page.locator('.game-hud').textContent()
      expect(hud).toContain('贪吃蛇')
      expect(hud).toContain('还剩 2 局')

      await page.locator('.game-exit').click()
      await page.getByTestId('game-stage').waitFor({ state: 'detached', timeout: 10_000 })

      await settle(page)
      await closeApp(app)

      const rows = readDbRows<{
        gameId: string
        playMode: string
        plays: number
        playsUsed: number
        used: number
      }>(
        dir,
        `SELECT "gameId", "playMode", "plays", "playsUsed", "used"
           FROM "redemptions" WHERE "rewardId" = 'reward_game_snake'`
      )
      expect(rows).toHaveLength(1)
      expect(rows[0].gameId).toBe('snake')
      expect(rows[0].playMode).toBe('rounds')
      expect(Number(rows[0].plays)).toBe(2)
      expect(Number(rows[0].playsUsed)).toBe(0)
      expect(Number(rows[0].used)).toBe(0)
    } finally {
      await cleanup(dir)
    }
  })

  it('时间游戏：全屏层铺满视口且隐藏全局计时浮条，关闭后浮条恢复、计时继续', async () => {
    const reward: GameRewardSeed = {
      id: 'reward_game_2048',
      name: '玩 10 分钟 2048',
      emoji: '🔢',
      type: 'game',
      cost: 3,
      category: 'small',
      stock: null,
      gameId: '2048',
      playMode: 'time',
      minutes: 10,
      plays: 1
    }
    const { dir, launched } = await startWithGameReward('时间游戏全屏与浮条', reward)
    const { app, page } = launched

    try {
      await redeemAndStart(page, 'reward_game_2048')

      // 游戏内 HUD 显示倒计时
      const hud = await page.locator('.game-hud').textContent()
      expect(hud).toContain('2048')
      expect(hud).toMatch(/\d{2}:\d{2}/)

      // 游戏全屏层必须铺满整个视口（portal 修复：不再被 .page 的 transform 限制）
      // 允许与 innerWidth/innerHeight 有约 20px 的差值，用于容纳系统滚动条
      const box = await page.getByTestId('game-stage').boundingBox()
      const inner = await page.evaluate(() => ({
        w: window.innerWidth,
        h: window.innerHeight
      }))
      expect(box).toBeTruthy()
      expect(box!.x).toBeLessThanOrEqual(2)
      expect(box!.y).toBeLessThanOrEqual(2)
      expect(box!.width).toBeGreaterThanOrEqual(inner.w - 20)
      expect(box!.height).toBeGreaterThanOrEqual(inner.h - 20)

      // 游戏打开期间，全局计时浮条必须隐藏，避免遮挡游戏
      expect(await page.locator('.timer-dock').count()).toBe(0)

      // 退出需确认（时间不退还）
      await page.locator('.game-exit').click()
      await page.getByTestId('confirm-accept').click()
      await page.getByTestId('game-stage').waitFor({ state: 'detached', timeout: 10_000 })

      // 关闭游戏后，计时浮条应恢复显示，且游戏计时器仍在后台运行
      await page.locator('.timer-dock').waitFor({ state: 'visible', timeout: 10_000 })

      await settle(page)
      await closeApp(app)

      const redemptions = readDbRows<{ id: string; gameId: string; playMode: string; used: number }>(
        dir,
        `SELECT "id", "gameId", "playMode", "used"
           FROM "redemptions" WHERE "rewardId" = 'reward_game_2048'`
      )
      expect(redemptions).toHaveLength(1)
      expect(redemptions[0].gameId).toBe('2048')
      expect(redemptions[0].playMode).toBe('time')
      expect(Number(redemptions[0].used)).toBe(1)

      const timers = readDbRows<{ source: string; redemptionId: string; status: string }>(
        dir,
        `SELECT "source", "redemptionId", "status" FROM "timers"
           WHERE "redemptionId" = '${redemptions[0].id}'`
      )
      expect(timers).toHaveLength(1)
      expect(timers[0].source).toBe('reward')
      expect(timers[0].status).toBe('running')
    } finally {
      await cleanup(dir)
    }
  })
})
