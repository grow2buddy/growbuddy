import { describe, expect, it } from 'vitest'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import {
  cleanup,
  closeApp,
  countTable,
  enterPin,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  pinDaytimeClock,
  readDbRows,
  seedJson,
  settle,
  waitForHome
} from './helpers'

async function openParentPanel(page: Page): Promise<void> {
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
  await enterPin(page, '1234')
  await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
}

async function openPanelTab(page: Page, label: string): Promise<void> {
  await page.locator('.sidebar-tab').filter({ hasText: label }).click()
}

describe('习惯提醒：记录 → 孩子端可见 → 修复不扣章', () => {
  it('家长记一条，孩子端看到位置与动作，孩子点修好后状态通过且不产生扣章', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    data.habitRules = []
    data.habitObservations = []
    data.medalAdjustments = []
    await seedJson(dir, data)
    const { app, page } = await launchOrSkip(dir, '习惯提醒全链路')

    try {
      // 习惯记录日期按 at 的 UTC 片段切分，00:00–08:00 本地时间会落到前一天，
      // 与「今日」的本地日期对不上；固定到白天时钟后再验证，产品逻辑不变。
      await pinDaytimeClock(page)

      await waitForHome(page)
      await openParentPanel(page)
      await openPanelTab(page, '习惯提醒')
      await page.locator('.habits-page').waitFor({ state: 'visible', timeout: 15_000 })

      // 预置公约应已自动补齐（6 条预设），先切到"公约"子页确认
      await page.locator('.habits-tab').filter({ hasText: '公约' }).click()
      await page.locator('.habit-rule').first().waitFor({ state: 'visible', timeout: 15_000 })
      const ruleCount = await page.locator('.habit-rule').count()
      expect(ruleCount).toBeGreaterThanOrEqual(6)
      await page.locator('.habits-tab').filter({ hasText: '今日' }).click()

      await page.locator('.habits-head-actions').getByText('+ 记一条').click()
      await page.locator('.habit-scene').filter({ hasText: '袜子乱丢' }).click()
      await page.locator('.habit-loc').filter({ hasText: '卧室' }).click()
      await page.locator('.habit-form-foot').getByText('记下，给他时间收拾').click()
      await settle(page)

      const item = page.locator('.habit-item').filter({ hasText: '袜子乱丢' }).first()
      await item.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await item.textContent()).toContain('等收拾')
      expect(await item.textContent()).toContain('卧室')

      // 回孩子端：应能看到"需要我收拾一下"和位置
      await page.locator('.topbar-exit').click()
      await page.locator('.habit-kid-card').first().waitFor({ state: 'visible', timeout: 15_000 })
      const kidCard = page.locator('.habit-kid-card').first()
      expect(await kidCard.textContent()).toContain('袜子乱丢')
      expect(await kidCard.textContent()).toContain('卧室')
      expect(await kidCard.textContent()).toContain('放进脏衣篮')

      await kidCard.getByText('我修好了').click()
      await settle(page)
      await kidCard.waitFor({ state: 'detached', timeout: 15_000 })

      // 关闭应用后直接读库断言，避免数据库被主进程占用
      await closeApp(app)
      const rows = readDbRows<{ status: string; repairedBy: string | null }>(
        dir,
        'SELECT "status", "repairedBy" FROM "habit_observations"'
      )
      expect(rows.length).toBeGreaterThanOrEqual(1)
      expect(rows[0].status).toBe('repaired')
      expect(rows[0].repairedBy).toBe('child')

      const adjustments = readDbRows<{ kind: string }>(
        dir,
        'SELECT "kind" FROM "medal_adjustments"'
      )
      expect(adjustments.filter((row) => row.kind.startsWith('habit')).length).toBe(0)
    } finally {
      await cleanup(dir)
    }
  })

  it('超时结算：同一规则 7 天内第 3 次超时才扣章，启动即补跑', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    const now = Date.now()
    const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString()
    const make = (id: string, offsetHours: number, status: string) => ({
      id,
      childId: 'c1',
      ruleId: 'habit_rule_socks',
      kind: 'reminder',
      sceneId: 'socks',
      title: '袜子乱丢',
      expectedAction: '把袜子放进脏衣篮',
      weight: 1,
      at: iso(offsetHours * 3600 * 1000),
      date: iso(offsetHours * 3600 * 1000).slice(0, 10),
      status,
      repairDeadline: iso((offsetHours + 1) * 3600 * 1000),
      childVisible: true,
      createdAt: iso(offsetHours * 3600 * 1000),
      updatedAt: iso(offsetHours * 3600 * 1000)
    })
    data.habitRules = []
    // 前两条已超时未扣（未达阈值），第三条刚超时 → 计入第 3 次，应扣 1 枚
    data.habitObservations = [
      make('h_old_1', -48, 'expired_no_deduct'),
      make('h_old_2', -24, 'expired_no_deduct'),
      make('h_due', -3, 'pending_repair')
    ]
    await seedJson(dir, data)
    const { app, page } = await launchOrSkip(dir, '习惯超时结算')

    try {
      await waitForHome(page)
      await settle(page, 3000)
      await closeApp(app)

      const rows = readDbRows<{ id: string; status: string; actualDeducted: number | null }>(
        dir,
        'SELECT "id", "status", "actualDeducted" FROM "habit_observations" WHERE "id" = ?',
        ['h_due']
      )
      expect(rows[0]?.status).toBe('expired_deducted')
      expect(rows[0]?.actualDeducted).toBe(1)

      const adjustments = readDbRows<{ kind: string; amount: number }>(
        dir,
        'SELECT "kind", "amount" FROM "medal_adjustments" WHERE "kind" = ?',
        ['habit']
      )
      expect(adjustments).toHaveLength(1)
      expect(adjustments[0].amount).toBe(-1)
    } finally {
      await cleanup(dir)
    }
  })
})

describe('习惯提醒：手机上传的定位照能在电脑端显示', () => {
  it('照片落在 works 目录时，app-media://habits/<name> 能回退读到', async () => {
    const dir = await makeUserDataDir()
    const worksDir = join(dir, 'works')
    await mkdir(worksDir, { recursive: true })
    // 1x1 PNG，够验证协议返回 200 与图片类型
    await writeFile(
      join(worksDir, 'mobile-habit-test.png'),
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
      )
    )
    const data = await loadFixture()
    await seedJson(dir, data)
    const { app, page } = await launchOrSkip(dir, '手机定位照显示')

    try {
      await waitForHome(page)
      const result = await page.evaluate(async () => {
        const response = await fetch('app-media://habits/mobile-habit-test.png')
        return { status: response.status, type: response.headers.get('content-type') ?? '' }
      })
      expect(result.status).toBe(200)
      expect(result.type).toContain('image')
    } finally {
      await closeApp(app)
      await cleanup(dir)
    }
  })
})



