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
      await page.getByText(/已清空/).waitFor({ state: 'visible', timeout: 15_000 })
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
})
