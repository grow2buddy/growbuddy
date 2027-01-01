import { readdir, readFile } from 'fs/promises'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import {
  cleanup,
  closeApp,
  enterPin,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  seedJson,
  settle,
  waitForHome
} from './helpers'
import type { Page } from 'playwright-core'

async function openParentPanel(page: Page, pin: string): Promise<void> {
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
  await enterPin(page, pin)
  await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
}

async function gotoTxLog(page: Page): Promise<void> {
  const panel = page.getByTestId('parent-panel')
  await panel.locator('.sidebar-nav .sidebar-tab').filter({ hasText: /事务日志/ }).click()
  await page.getByTestId('txlog-page').waitFor({ state: 'visible', timeout: 15_000 })
}

async function submitPin(page: Page, pin: string): Promise<void> {
  const input = page.locator('.txlog-pin-input')
  await input.waitFor({ state: 'visible', timeout: 10_000 })
  await input.fill(pin)
  await page.locator('.txlog-pin-actions .btn-primary').click()
}

describe('v1.22 事务日志端到端', () => {
  it('业务写入 → 查询 → 导出 → 清空（IPC/UI 闭环）', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    data.settings.parentPin = '2468'
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, '事务日志')
    const { app, page } = launched
    try {
      await waitForHome(page)

      // 走真实 IPC：改孩子显示名，触发 writeData → 事务日志
      const changed = await page.evaluate(async () => {
        const api = (window as unknown as { babyAPI?: { loadData: () => Promise<any>; saveData: (data: any) => Promise<boolean> } }).babyAPI
        if (!api) return false
        const current = await api.loadData()
        if (!current?.children?.length) return false
        current.children[0].name = `${current.children[0].name}改`
        return api.saveData(current)
      })
      expect(changed).toBe(true)
      await settle(page, 500)

      await openParentPanel(page, '2468')
      await gotoTxLog(page)

      // 查询页：能看到 children 更新、详情含 changed、无缺口警告
      await page
        .locator('.txlog-table tbody tr')
        .filter({ hasText: 'children' })
        .first()
        .waitFor({ state: 'visible', timeout: 15_000 })
      expect(await page.getByTestId('txlog-gap-warning').count()).toBe(0)
      await page
        .locator('.txlog-table tbody tr')
        .filter({ hasText: 'children' })
        .first()
        .click()
      await page.getByTestId('txlog-detail').waitFor({ state: 'visible', timeout: 10_000 })
      const detail = await page.getByTestId('txlog-detail').innerText()
      expect(detail).toContain('name')

      // 导出：替换原生目录选择框，走 UI 按钮 + PIN
      await app.evaluate(({ dialog }, target) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [target] })
      }, dir)
      await page.getByRole('button', { name: '导出 JSONL' }).click()
      await submitPin(page, '2468')
      await page.getByText(/已导出/).waitFor({ state: 'visible', timeout: 15_000 })
      const exported = (await readdir(dir)).filter((name) => name.startsWith('growbuddy-txlog-'))
      expect(exported.length).toBeGreaterThan(0)
      const content = await readFile(join(dir, exported[0]), 'utf8')
      expect(content).toContain('"entity":"children"')
      expect(content).not.toContain('"type":"export"')

      // 清空：PIN → manifest clear → 删段；页面清空后仍可继续查询
      await page.getByTestId('txlog-clear').click()
      await submitPin(page, '2468')
      const beforeClear = await page.evaluate(async () => {
        const api = (window as unknown as { babyAPI?: { txlogStats: () => Promise<any> } }).babyAPI
        return api?.txlogStats()
      })
      const oldChainId = beforeClear?.chainId
      await page.getByTestId('confirm-accept').click()
      // 清空要写 manifest 再删日志段，机器满载时十几秒才回来；toast 只活几秒，
      // 光等 toast 容易扑空。改为轮询 stats 到「chain 换新 + lastClearAt 落库」为准，
      // 再核对面板里的「已清空 N 条」文案。
      await expect
        .poll(
          async () =>
            page.evaluate(async () => {
              const api = (window as unknown as { babyAPI?: { txlogStats: () => Promise<any> } }).babyAPI
              const next = await api?.txlogStats()
              return { chainId: next?.chainId as string | undefined, cleared: Boolean(next?.lastClearAt) }
            }),
          { timeout: 60_000, interval: 1000 }
        )
        .toMatchObject({ cleared: true })
      await expect
        .poll(
          async () =>
            page.evaluate(async () => {
              const api = (window as unknown as { babyAPI?: { txlogStats: () => Promise<any> } }).babyAPI
              const next = await api?.txlogStats()
              return next?.chainId as string | undefined
            }),
          { timeout: 60_000 }
        )
        .not.toBe(oldChainId)
      await page.locator('.txlog-message', { hasText: '已清空' }).waitFor({ state: 'visible', timeout: 60_000 })
      await settle(page, 800)
      const stats = await page.evaluate(async () => {
        const api = (window as unknown as { babyAPI?: { txlogStats: () => Promise<any> } }).babyAPI
        return api?.txlogStats()
      })
      // 清空后可能仍有新的业务写入（新 chain），但旧 chain 的条目必须全部消失
      expect(stats?.chainId).not.toBe(oldChainId)
      expect(stats?.lastClearAt).toBeTruthy()
      expect(stats?.lastClearOperator).toBe('parent')
      const afterEntries = await page.evaluate(async () => {
        const api = (window as unknown as { babyAPI?: { txlogQuery: (filter: any) => Promise<any> } }).babyAPI
        return api?.txlogQuery({ pageSize: 200 })
      })
      expect(afterEntries?.entries?.every((entry: { chainId: string }) => entry.chainId === stats?.chainId)).toBe(
        true
      )
    } finally {
      await closeApp(app)
      await cleanup(dir)
    }
  }, 120_000)

  it('B2：未设 PIN 时导出/清空 disabled；自设 1234 后启用', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    data.settings.parentPin = '1234'
    delete (data.settings as { pinConfigured?: boolean }).pinConfigured
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, '事务日志 B2')
    const { app, page } = launched
    try {
      await waitForHome(page)
      await openParentPanel(page, '1234')
      await gotoTxLog(page)

      const clearButton = page.getByTestId('txlog-clear')
      const exportButton = page.getByRole('button', { name: '导出 JSONL' })
      await expect.poll(async () => clearButton.isDisabled(), { timeout: 10_000 }).toBe(true)
      expect(await exportButton.isDisabled()).toBe(true)

      // 用户自设 1234：pinConfigured=true 后按钮启用
      await page.getByLabel('设置家长 PIN').fill('1234')
      await page.getByRole('button', { name: '设置 PIN' }).click()
      await expect.poll(async () => clearButton.isDisabled(), { timeout: 10_000 }).toBe(false)
      expect(await exportButton.isDisabled()).toBe(false)
    } finally {
      await closeApp(app)
      await cleanup(dir)
    }
  }, 120_000)

  it('B3：家长入口连错 5 次锁定，正确 PIN 仍被拒', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    data.settings.parentPin = '2468'
    data.settings.pinConfigured = true
    await seedJson(dir, data)
    const { app, page } = await launchOrSkip(dir, '事务日志 B3')
    try {
      await waitForHome(page)
      await page.keyboard.press('Control+Shift+P')
      await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
      // 每次录入前先清空，避免上一轮残留圆点把 4 位数字拼错：错误提示 620ms 后自动清空，
      // 固定 60ms 连点会和这次清空抢时序，导致部分轮次根本没提交（旧写法就因此假失败）。
      for (let index = 0; index < 5; index += 1) {
        for (let back = 0; back < 6; back += 1) {
          const key = page.getByTestId('pin-back')
          if ((await key.count()) === 0) break
          await key.click({ timeout: 5_000 }).catch(() => undefined)
        }
        for (const digit of '0000') {
          await page.getByTestId(`pin-key-${digit}`).click()
          await page.waitForTimeout(60)
        }
        await page.locator('.pin-error.visible').waitFor({ state: 'visible', timeout: 8_000 })
        if (index < 4) {
          // 等提示消失、面板复位再录下一位，确保每次都是一次完整提交
          await page.locator('.pin-error.visible').waitFor({ state: 'hidden', timeout: 8_000 })
        }
      }
      expect(await page.locator('.pin-error').textContent()).toContain('锁定')
      await enterPin(page, '2468')
      await page.waitForTimeout(900)
      expect(await page.getByTestId('parent-panel').count()).toBe(0)
    } finally {
      await closeApp(app)
      await cleanup(dir)
    }
  }, 240_000)
})
