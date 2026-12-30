import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import {
  cleanup,
  closeApp,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  pinDaytimeClock,
  seedJson,
  settle,
  todayKey
} from './helpers'

const REPORT_DIR = join(process.cwd(), 'e2e', 'report', 'daily-brief')

/** 小芽的气泡可能先被进页面的问候占着，等它换成小结那一句再断言 */
async function waitForBubbleText(page: Page, needle: string, timeout = 20_000): Promise<string> {
  const bubble = page.locator('.sprout-bubble')
  const deadline = Date.now() + timeout
  let text = ''
  while (Date.now() < deadline) {
    if ((await bubble.count()) > 0) {
      text = (await bubble.first().textContent())?.trim() ?? ''
      if (text.includes(needle)) return text
    }
    await page.waitForTimeout(300)
  }
  throw new Error(`等小芽说出「${needle}」超时，当前气泡：${text || '（空）'}`)
}

/**
 * 「每天第一次」的两处出口：
 * 1. 孩子第一次进首页，聊天里就已经有小芽写的近期打卡小结（不用问）；
 * 2. 孩子第一次看到小芽助手，它自己把同一份结论简短播报一句。
 *
 * 都要求同一天只出现一次：刷新、切页、再打开都不能重复刷屏。
 */
describe('孩子端 · 每天的打卡小结', () => {
  it('首页聊天自动出小结，小芽随后自己播报，且同一天不重复', async () => {
    mkdirSync(REPORT_DIR, { recursive: true })
    const dir = await makeUserDataDir()
    const today = todayKey()
    // 用空档案起底再补孩子与打卡：整份 app-data.json 是老结构，钱包校验会拦下迁移
    const data = await loadFixture('empty-data.json')

    data.children = [
      { id: 'c1', name: '小满', avatar: '🐣', color: 'mint', createdAt: '2026-01-01T00:00:00.000Z' }
    ]
    data.activeChildId = 'c1'
    data.activities = [
      { id: 'act_read', name: '亲子阅读', emoji: '📚', category: 'reading', type: 'behavior', weeklyGoal: 3 },
      { id: 'act_draw', name: '画画', emoji: '🎨', category: 'create', type: 'work', group: 'art', weeklyGoal: 3 }
    ]
    data.checkins = [
      { id: 'k1', childId: 'c1', activityId: 'act_read', date: today, at: `${today}T02:00:00.000Z`, by: 'child' },
      { id: 'k2', childId: 'c1', activityId: 'act_read', date: addDays(today, -1), at: `${addDays(today, -1)}T02:00:00.000Z`, by: 'child' },
      { id: 'k3', childId: 'c1', activityId: 'act_draw', date: addDays(today, -2), at: `${addDays(today, -2)}T02:00:00.000Z`, by: 'child' },
      { id: 'k4', childId: 'c1', activityId: 'act_read', date: addDays(today, -9), at: `${addDays(today, -9)}T02:00:00.000Z`, by: 'child' }
    ]
    await seedJson(dir, data)

    const { app, page } = await launchOrSkip(dir, '每日小结')
    try {
      // 固定到白天：小芽默认 21:30–07:00 静默，夜间跑不出来是环境假象
      await pinDaytimeClock(page)

      // 1. 首页聊天：不用问，小结自己冒出来
      const chatBubble = page.locator('.buddy-chat-msg.assistant .buddy-chat-bubble').first()
      await chatBubble.waitFor({ state: 'visible', timeout: 30_000 })
      const chatText = (await chatBubble.textContent())?.trim() ?? ''
      expect(chatText).toContain('小结')
      expect(chatText).toContain('最近 7 天打卡 3 次')
      expect(chatText).toContain('今天完成 1/')
      expect(chatText).toContain('「亲子阅读」最稳：2 次')
      // 启动遮罩是独立窗口，会盖在截图最上层：等它收起来再留证
      await settle(page, 2_500)
      await page.screenshot({ path: join(REPORT_DIR, 'buddy-chat-daily-brief.png') })
      await settle(page, 1_500) // 等这条消息落库，再看重开会不会重复

      // 同一天重开不重复：仍是一条助手消息
      await page.reload()
      await page.waitForLoadState('domcontentloaded')
      await page.locator('.buddy-chat-msg.assistant').first().waitFor({ state: 'visible', timeout: 30_000 })
      await settle(page, 1_200)
      expect(await page.locator('.buddy-chat-msg.assistant').count()).toBe(1)

      // 2. 切到打卡页：小芽自己把同一份结论说一句
      await page.getByTestId('tab-home').click()
      const sproutText = await waitForBubbleText(page, '今天还剩')
      expect(sproutText).toContain('7 天打卡 3 次')
      await page.screenshot({ path: join(REPORT_DIR, 'sprout-daily-brief.png') })

      // 切走再回来，当天不再重复播报
      await page.getByTestId('tab-badges').click()
      await settle(page, 800)
      await page.getByTestId('tab-home').click()
      await settle(page, 4_000)
      const again = (await page.locator('.sprout-bubble').first().textContent())?.trim() ?? ''
      expect(again).not.toContain('7 天打卡 3 次')
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 180_000)
})

function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  date.setDate(date.getDate() + days)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
