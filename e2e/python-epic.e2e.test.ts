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

async function waitForContains(
  page: Page,
  testId: string,
  text: string,
  timeout = 10_000
): Promise<void> {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const value = await page.getByTestId(testId).innerText().catch(() => '')
    if (value.includes(text)) return
    await page.waitForTimeout(150)
  }
  throw new Error(`等待 ${testId} 出现「${text}」超时`)
}

/** 打开史诗页并切到 Python 内容包 */
async function openPythonHero(page: Page): Promise<void> {
  await page.getByTestId('tab-epics').click()
  await page.getByTestId('epic-hero').waitFor({ state: 'visible', timeout: 15_000 })
  await page.getByTestId('epic-pack-python').click()
  await page.getByTestId('band-upper').waitFor({ state: 'visible', timeout: 10_000 })
}

/** 从工具箱拖一块积木到代码工作区，验证 Blockly 真正可操作 */
async function dragFirstBlock(page: Page): Promise<void> {
  const category = page.locator('.blocklyToolboxCategory').filter({ hasText: '说话' }).first()
  await category.click()
  const block = page.locator('.blocklyFlyout .blocklyDraggable').first()
  await block.waitFor({ state: 'visible', timeout: 15_000 })
  const source = await block.boundingBox()
  const target = await page.getByTestId('code-workspace').boundingBox()
  if (!source || !target) throw new Error('积木或代码工作区不可见')
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2)
  await page.mouse.down()
  await page.mouse.move(
    target.x + target.width * 0.35,
    target.y + target.height * 0.3,
    { steps: 15 }
  )
  await page.mouse.up()
}

describe('史诗 06 · Python 入门', () => {
  it('切换内容包、按学段开营、加载代码编辑器并执行积木', async () => {
    const dir = await makeUserDataDir()
    const data = await loadFixture()
    await seedJson(dir, data)
    const launched = await launchOrSkip(dir, 'Python 史诗')

    try {
      const { app, page } = launched
      await waitForHome(page)

      await openPythonHero(page)
      // Python 只支持高年级与初中，低年级入口不出现
      expect(await page.getByTestId('band-lower').count()).toBe(0)
      expect(await page.getByTestId('band-upper').isVisible()).toBe(true)
      expect(await page.getByTestId('band-junior').isVisible()).toBe(true)

      await page.getByTestId('band-upper').click()
      await page.getByTestId('start-epic').click()

      // 开营后只解锁第一关，第二关按章节顺序锁定
      const firstStage = page.getByTestId('stage-py_print_1')
      await firstStage.waitFor({ state: 'visible', timeout: 15_000 })
      expect(await firstStage.isEnabled()).toBe(true)
      expect(await page.getByTestId('stage-py_print_2').isDisabled()).toBe(true)

      await firstStage.click()
      await page.getByTestId('epic-intro').waitFor({ state: 'visible', timeout: 10_000 })
      await page.getByTestId('start-stage').click()

      // Blockly 工作区与 Skulpt 运行时都要正常加载，不能落到降级提示
      await page.getByTestId('code-workspace').waitFor({ state: 'visible', timeout: 20_000 })
      expect(await page.getByTestId('code-error').count()).toBe(0)
      expect(await page.getByTestId('code-preview').innerText()).toContain('拖入积木')

      await dragFirstBlock(page)
      await waitForContains(page, 'code-preview', 'print(')

      // 空参数的 print('') 能跑完，但没有命中预期输出，应出现可读的失败提示
      await page.locator('.code-toolbar button').first().click()
      await page.getByTestId('code-message').waitFor({ state: 'visible', timeout: 20_000 })
      expect(await page.getByTestId('code-message').innerText()).toContain('比特')

      await settle(page, 600)
      await closeApp(app)

      // 开营信息落库：内容包、学段正确
      const enrollment = readDbRows<{ epicId: string; stageBand: string }>(
        dir,
        'SELECT "epicId", "stageBand" FROM "epic_enrollments"'
      )[0]
      expect(enrollment.epicId).toBe('python')
      expect(enrollment.stageBand).toBe('upper')
    } finally {
      await cleanup(dir)
    }
  })
})
