import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Locator, Page } from 'playwright-core'
import {
  cleanup,
  closeApp,
  countTable,
  enterPin,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  onboard,
  readDbRows,
  seedJson,
  settle,
  todayKey
} from './helpers'

async function openParentPanel(page: Page): Promise<void> {
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
  await enterPin(page, '1234')
  await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
}

async function toggleSettingRow(page: Page, text: RegExp, needsConfirm = false): Promise<void> {
  const input = page
    .locator('.settings-row', { hasText: text })
    .locator('input[type=checkbox]')
    .first()
  await input.waitFor({ state: 'visible', timeout: 10_000 })
  if (await input.isChecked()) return
  // 开关是受控组件：点击后先弹自定义确认框，确认后才真正切换，不能用 check() 校验状态
  await input.click()
  if (needsConfirm) {
    const accept = page.getByTestId('confirm-accept')
    await accept.waitFor({ state: 'visible', timeout: 5_000 })
    await accept.click()
    await page.getByTestId('confirm-dialog').waitFor({ state: 'detached', timeout: 5_000 })
  }
}

/** 在家长中心打开「启用 AI」与「图片上送」，让拍照识别具备前置条件 */
async function enableVision(page: Page): Promise<void> {
  await page.locator('.sidebar-tab', { hasText: '小芽助手' }).click()
  await page.locator('.assistant-subtab', { hasText: '模型' }).click()
  await toggleSettingRow(page, /启用\s*AI/)
  await toggleSettingRow(page, /图片上送/, true)
  await settle(page)
}

async function openGrowth(page: Page): Promise<void> {
  await page.locator('.sidebar-tab', { hasText: '成长档案' }).click()
  await page.locator('.growth-head').waitFor({ state: 'visible', timeout: 10_000 })
}

async function openScan(page: Page): Promise<void> {
  await page.getByRole('button', { name: /拍照识别/ }).click()
  await page.locator('.growth-scan').waitFor({ state: 'visible', timeout: 10_000 })
}

function fixture(name: string): string {
  return join(process.cwd(), 'e2e', 'fixtures', 'growth', name)
}

async function waitValue(
  page: Page,
  locator: Locator,
  expected: string,
  label: string
): Promise<void> {
  const deadline = Date.now() + 10_000
  let last = ''
  while (Date.now() < deadline) {
    last = await locator.inputValue().catch(() => '')
    if (last === expected) return
    await page.waitForTimeout(150)
  }
  throw new Error(`${label} 期望「${expected}」，实际「${last}」`)
}

async function waitCount(page: Page, locator: Locator, expected: number): Promise<void> {
  const deadline = Date.now() + 10_000
  let last = -1
  while (Date.now() < deadline) {
    last = await locator.count()
    if (last === expected) return
    await page.waitForTimeout(150)
  }
  throw new Error(`元素数量期望 ${expected}，实际 ${last}`)
}

describe('成长档案 · 拍照识别', () => {
  it('多类真实照片经识别后正确回填并落库', async () => {
    const dir = await makeUserDataDir()
    const empty = await loadFixture('empty-data.json')
    await seedJson(dir, empty)
    const { app, page } = await launchOrSkip(dir, '成长档案拍照识别')

    try {
      // 本机没有可用的视觉模型，这里替换主进程模型网关，用真实图片验证完整识别管道
      await app.evaluate(({ ipcMain }) => {
        const scope = globalThis as unknown as { __mockGrowthAi?: string }
        ipcMain.removeHandler('ai:chat')
        ipcMain.handle('ai:chat', async () => ({
          ok: true,
          model: 'mock-vl',
          text: scope.__mockGrowthAi ?? '{}'
        }))
        ipcMain.removeHandler('ai:list-providers')
        ipcMain.handle('ai:list-providers', () => [
          {
            id: 'mock',
            presetId: 'mock',
            label: 'Mock 视觉模型',
            baseUrl: '',
            model: 'mock-vl',
            visionModel: 'mock-vl',
            hasKey: true
          }
        ])
      })

      const setMock = (text: string) =>
        app.evaluate((_electron, value) => {
          ;(globalThis as unknown as { __mockGrowthAi?: string }).__mockGrowthAi = value
        }, text)

      await onboard(page, '小测试')
      await settle(page)
      await openParentPanel(page)
      await enableVision(page)
      await openGrowth(page)

      const date = todayKey()

      // 1. 身高尺照片 → 身高数值与测量日期
      await setMock(
        JSON.stringify({
          date,
          confidence: 0.92,
          measurements: [{ metric: 'height', value: 133.5 }],
          moment: {}
        })
      )
      await openScan(page)
      await page.locator('.growth-scan input[type=file]').setInputFiles(fixture('height.jpg'))
      await waitValue(page, page.locator('.growth-scan-row input[type=number]').first(), '133.5', '身高')
      await waitValue(page, page.locator('.growth-scan-row input[type=date]').first(), date, '测量日期')
      await page.getByRole('button', { name: '确认保存' }).click()
      await settle(page)
      await page.locator('.growth-scan').waitFor({ state: 'detached', timeout: 10_000 })

      // 2. 视力筛查单照片 → 英文别名 left_eye / right_eye 也映射为左右眼
      await setMock(
        JSON.stringify({
          date,
          confidence: 0.88,
          measurements: [
            { metric: 'left_eye', value: 150 },
            { metric: 'right_eye', value: 175 }
          ]
        })
      )
      await openScan(page)
      await page.locator('.growth-scan input[type=file]').setInputFiles(fixture('vision.jpg'))
      await waitCount(page, page.locator('.growth-scan-row input[type=number]'), 2)
      await waitValue(
        page,
        page.locator('.growth-scan-row input[type=number]').nth(1),
        '175',
        '右眼度数'
      )
      await page.getByRole('button', { name: '确认保存' }).click()
      await settle(page)

      // 3. 体重秤照片 → 体重
      await setMock(
        JSON.stringify({
          date,
          confidence: 0.9,
          measurements: [{ metric: 'weight', value: 28.9 }]
        })
      )
      await openScan(page)
      await page.locator('.growth-scan input[type=file]').setInputFiles(fixture('weight.jpg'))
      await waitValue(page, page.locator('.growth-scan-row input[type=number]').first(), '28.9', '体重')
      await page.getByRole('button', { name: '确认保存' }).click()
      await settle(page)

      // 4. 奖状照片 → 奖状荣誉
      await setMock(
        JSON.stringify({
          date,
          confidence: 0.81,
          measurements: [],
          moment: {
            kind: 'award',
            title: '阅读之星',
            note: '学校 · 阅读之星',
            content: '',
            tags: ['荣誉']
          }
        })
      )
      await openScan(page)
      await page.locator('.growth-scan input[type=file]').setInputFiles(fixture('award.jpg'))
      await waitValue(page, page.locator('#scan-title'), '阅读之星', '奖状标题')
      await waitValue(page, page.locator('#scan-note'), '学校 · 阅读之星', '颁发单位')
      await page.getByRole('button', { name: '确认保存' }).click()
      await settle(page)

      // 5. 作文照片 → 优秀作文与正文
      await setMock(
        JSON.stringify({
          date,
          confidence: 0.76,
          measurements: [],
          moment: {
            kind: 'essay',
            title: '我的妈妈',
            note: '语言生动',
            content: '妈妈像一棵大树，为我遮风挡雨。',
            tags: ['作文']
          }
        })
      )
      await openScan(page)
      await page.locator('.growth-scan input[type=file]').setInputFiles(fixture('essay.jpg'))
      await waitValue(page, page.locator('#scan-title'), '我的妈妈', '作文题目')
      await waitValue(
        page,
        page.locator('#scan-content'),
        '妈妈像一棵大树，为我遮风挡雨。',
        '作文正文'
      )
      await page.getByRole('button', { name: '确认保存' }).click()
      await settle(page)

      // 6. 体检单照片 → 身高体重 + 健康瞬间；同日期数据按覆盖更新，低置信度给出提示
      await setMock(
        JSON.stringify({
          date,
          confidence: 0.42,
          measurements: [
            { metric: 'height', value: 134.2 },
            { metric: 'weight', value: 29.5 }
          ],
          moment: { kind: 'health', title: '春季体检', note: '身高体重都在正常范围' }
        })
      )
      await openScan(page)
      await page.locator('.growth-scan input[type=file]').setInputFiles(fixture('health.jpg'))
      await waitCount(page, page.locator('.growth-scan-row input[type=number]'), 2)
      await waitValue(page, page.locator('#scan-title'), '春季体检', '体检标题')
      await page
        .getByText('识别置信度较低', { exact: false })
        .waitFor({ state: 'visible', timeout: 10_000 })
      await page.getByRole('button', { name: '确认保存' }).click()
      await settle(page)

      // 7. 无法解析的模型输出 → 提示并保留手动填写
      await setMock('今天天气不错，但不是 JSON')
      await openScan(page)
      await page.locator('.growth-scan input[type=file]').setInputFiles(fixture('height.jpg'))
      await page.locator('.form-error').waitFor({ state: 'visible', timeout: 10_000 })
      expect(await page.locator('.form-error').textContent()).toContain('无法解析')
      await page.getByRole('button', { name: '取消' }).click()
      await settle(page)

      await closeApp(app)

      // 落库校验：身高（覆盖更新）、体重、左右眼共 4 条；奖状、作文、体检共 3 条瞬间
      expect(countTable(dir, 'growth_measurements')).toBe(4)
      expect(countTable(dir, 'growth_moments')).toBe(3)

      const measurements = readDbRows<{ metricId: string; value: number }>(
        dir,
        'SELECT "metricId", "value" FROM "growth_measurements"'
      )
      const byMetric = Object.fromEntries(measurements.map((row) => [row.metricId, row.value]))
      expect(byMetric).toEqual({
        height: 134.2,
        weight: 29.5,
        vision_left: 150,
        vision_right: 175
      })

      const moments = readDbRows<{ kind: string; title: string }>(
        dir,
        'SELECT "kind", "title" FROM "growth_moments"'
      )
      expect(moments.map((row) => `${row.kind}:${row.title}`).sort()).toEqual([
        'award:阅读之星',
        'essay:我的妈妈',
        'health:春季体检'
      ])
    } finally {
      await cleanup(dir)
    }
  }, 180_000)
})
