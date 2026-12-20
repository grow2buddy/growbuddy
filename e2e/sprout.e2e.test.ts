import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  cleanup,
  closeApp,
  enterPin,
  launchOrSkip,
  makeUserDataDir,
  pinDaytimeClock,
  settle,
  waitForHome
} from './helpers'

const REPORT_DIR = join(process.cwd(), 'e2e', 'report', 'sprout')

/**
 * 孩子端的小芽得"一直在场、但不挡路"：
 * 1. 首页能看到它，点一下会说话；
 * 2. 双击出四个快捷入口；
 * 3. 切页之后还在（全局浮层，不是某一页的组件）；
 * 4. 家长端打开时必须藏起来，别盖在设置面板上。
 *
 * 录音不在 e2e 里点：真机麦克风与云端语音都没有确定结果，
 * 语音这一层由 `src/shared/sprout/*.test.ts` 与主进程单测覆盖。
 */
describe('孩子端 · 小芽全局伙伴', () => {
  it('点一下会说话、双击出菜单、切页还在、进家长端就藏起来', async () => {
    mkdirSync(REPORT_DIR, { recursive: true })
    const dir = await makeUserDataDir()
    const { app, page } = await launchOrSkip(dir, '小芽')
    try {
      // 小芽默认 21:30–07:00 静默，夜间跑 E2E 时点击气泡会被静默策略丢弃，
      // 固定到白天时钟后再验证，产品逻辑与默认静默策略不变。
      await pinDaytimeClock(page)

      await waitForHome(page)

      const dock = page.locator('.sprout-dock')
      await dock.waitFor({ state: 'visible', timeout: 15_000 })
      await settle(page, 500)

      // 1. 点一下：出气泡
      await page.locator('.sprout-body').click()
      await page.locator('.sprout-bubble').waitFor({ state: 'visible', timeout: 5_000 })
      const bubble = (await page.locator('.sprout-bubble').textContent())?.trim() ?? ''
      expect(bubble.length).toBeGreaterThan(1)
      await page.screenshot({ path: join(REPORT_DIR, 'sprout-tap.png') })

      // 2. 双击：四个快捷入口
      await settle(page, 1_800) // 等连点窗口过去，避免被算成连点
      await page.locator('.sprout-body').dblclick()
      await page.locator('.sprout-menu').waitFor({ state: 'visible', timeout: 5_000 })
      const menuItems = await page.locator('.sprout-menu > button').count()
      expect(menuItems).toBeGreaterThanOrEqual(4)
      // 菜单必须整个落在视口里：贴右边时向左展开，不能探出屏幕
      const menuBox = await page.locator('.sprout-menu').boundingBox()
      const viewport = page.viewportSize()
      if (menuBox && viewport) {
        expect(menuBox.x).toBeGreaterThanOrEqual(0)
        expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(viewport.width)
      }
      await page.screenshot({ path: join(REPORT_DIR, 'sprout-menu.png') })
      await page.locator('.sprout-scrim').click()

      // 3. 切到学习页：还在
      await page.getByTestId('tab-study').click()
      await page.locator('.study-page').waitFor({ state: 'visible', timeout: 15_000 })
      await settle(page, 600)
      expect(await dock.isVisible()).toBe(true)

      // 4. 家长端：藏起来
      await page.keyboard.press('Control+Shift+P')
      await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
      await enterPin(page, '1234')
      await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
      await settle(page, 600)
      // 组件在隐藏时返回 null，节点应当不在文档里
      expect(await page.locator('.sprout-dock').count()).toBe(0)
      await page.screenshot({ path: join(REPORT_DIR, 'sprout-parent-hidden.png') })
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 120_000)
})
