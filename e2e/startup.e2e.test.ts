import { describe, expect, it } from 'vitest'
import {
  cleanup,
  closeApp,
  countTable,
  dataJsonExists,
  dbFileExists,
  findBackupFiles,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  readDbRows,
  seedJson,
  settle,
  waitForHome
} from './helpers'

describe('启动与首启数据', () => {
  it('空目录首启：创建 growup.db，并把种子数据真实落库', async () => {
    const dir = await makeUserDataDir()
    const launched = await launchOrSkip(dir, '空目录首启')
    if (!launched) {
      await cleanup(dir)
      return
    }

    try {
      const { app, page } = launched
      await waitForHome(page)
      await settle(page)

      expect(dbFileExists(dir)).toBe(true)
      expect(dataJsonExists(dir)).toBe(false)

      await closeApp(app)

      // 首次启动写入的是内置示例数据（两个孩子）
      expect(countTable(dir, 'children')).toBe(2)
      expect(countTable(dir, 'activities')).toBeGreaterThanOrEqual(10)
      expect(countTable(dir, 'settings')).toBe(1)
    } finally {
      await cleanup(dir)
    }
  })

  it('重启同一 userData：不再出现引导页，直接进入首页', async () => {
    const dir = await makeUserDataDir()
    const first = await launchOrSkip(dir, '首启')
    if (!first) {
      await cleanup(dir)
      return
    }

    try {
      await waitForHome(first.page)
      await settle(first.page)
      await closeApp(first.app)

      const second = await launchOrSkip(dir, '重启')
      if (!second) return

      await waitForHome(second.page)
      expect(await second.page.getByTestId('onboarding-name').count()).toBe(0)
      const hero = await second.page.locator('.hero-kicker').first().textContent()
      expect(hero).toContain('小星')
      await closeApp(second.app)
    } finally {
      await cleanup(dir)
    }
  })

  it('空孩子档案：完成引导后写入 children，重启保留', async () => {
    const dir = await makeUserDataDir()
    const empty = await loadFixture('empty-data.json')
    await seedJson(dir, empty)

    const launched = await launchOrSkip(dir, '引导页')
    if (!launched) {
      await cleanup(dir)
      return
    }

    try {
      const { app, page } = launched
      await page.getByTestId('onboarding-name').waitFor({ state: 'visible', timeout: 30_000 })
      await page.getByTestId('onboarding-name').fill('测试宝宝')
      await page.getByTestId('onboarding-submit').click()

      await waitForHome(page)
      expect(await page.locator('.task-card').count()).toBe(4)
      await settle(page)
      await closeApp(app)

      expect(countTable(dir, 'children')).toBe(1)
      const rows = readDbRows<{ name: string }>(dir, 'SELECT "name" FROM "children"')
      expect(rows[0]?.name).toBe('测试宝宝')
      expect(dataJsonExists(dir)).toBe(false)
      expect((await findBackupFiles(dir)).length).toBe(1)

      const restarted = await launchOrSkip(dir, '引导后重启')
      if (!restarted) return

      await waitForHome(restarted.page)
      expect(await restarted.page.getByTestId('onboarding-name').count()).toBe(0)
      const hero = await restarted.page.locator('.hero-kicker').first().textContent()
      expect(hero).toContain('测试宝宝')
      await closeApp(restarted.app)
    } finally {
      await cleanup(dir)
    }
  })
})
