import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Page } from 'playwright-core'
import {
  cleanup,
  closeApp,
  countTable,
  dismissCelebration,
  enterPin,
  launchOrSkip,
  loadFixture,
  makeUserDataDir,
  readDbRows,
  seedJson,
  settle,
  todayKey,
  waitForHome
} from './helpers'

const ROOT = process.cwd()
const REPORT_DIR = join(ROOT, 'e2e', 'report', 'study-ui')
const REAL_USERDATA = join(
  process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'),
  'GrowBuddy'
)
const REAL_PROVIDERS = join(REAL_USERDATA, 'ai-providers.json')

interface RealModelInfo {
  activeId: string
  preset: string
  model: string
  visionModel: string
  hasVision: boolean
}

function detectRealModel(): RealModelInfo | null {
  if (!existsSync(REAL_PROVIDERS)) return null
  try {
    const cfg = JSON.parse(readFileSync(REAL_PROVIDERS, 'utf8')) as {
      activeId?: string
      providers?: Array<{ id?: string; presetId?: string; model?: string; visionModel?: string; apiKeyEnc?: string }>
    }
    const providers = Array.isArray(cfg.providers) ? cfg.providers : []
    const active = providers.find((p) => p.id === cfg.activeId) ?? providers[0]
    if (!active || !active.apiKeyEnc) return null
    return {
      activeId: active.id ?? '',
      preset: active.presetId ?? '',
      model: active.model ?? '',
      visionModel: active.visionModel ?? '',
      hasVision: Boolean(active.visionModel)
    }
  } catch {
    return null
  }
}

const REAL_MODEL = detectRealModel()
mkdirSync(REPORT_DIR, { recursive: true })
writeFileSync(
  join(REPORT_DIR, 'MODEL.txt'),
  REAL_MODEL
    ? `real model detected: preset=${REAL_MODEL.preset} model=${REAL_MODEL.model} vision=${REAL_MODEL.visionModel} activeId=${REAL_MODEL.activeId}\n`
    : 'NO configured model with API key found in %APPDATA%/GrowBuddy/ai-providers.json — AI tests will be skipped\n',
  'utf8'
)

async function prepareDir(dir: string, withAi: boolean): Promise<void> {
  const data = await loadFixture('app-data.json')
  data.settings = data.settings ?? {}
  data.settings.ai = {
    enabled: true,
    activeProviderId: REAL_MODEL?.activeId ?? '',
    model: REAL_MODEL?.model ?? '',
    visionModel: REAL_MODEL?.visionModel ?? '',
    temperature: 0.4,
    maxTokens: 1200
  }
  data.settings.assistant = { ...(data.settings.assistant ?? {}), allowImageToCloud: true }
  data.settings.display = { ...(data.settings.display ?? {}), enabled: false }
  if (Array.isArray(data.children) && data.children[0]) data.children[0].stage = 'lower'
  await seedJson(dir, data)
  if (withAi) {
    // 复制模型配置 + safeStorage 主密钥（Local State 中的 os_crypt），
    // 否则换 userData 目录后主密钥不同，apiKeyEnc 无法解密
    if (existsSync(REAL_PROVIDERS)) copyFileSync(REAL_PROVIDERS, join(dir, 'ai-providers.json'))
    const localState = join(REAL_USERDATA, 'Local State')
    if (existsSync(localState)) copyFileSync(localState, join(dir, 'Local State'))
  }
}

function attachLogger(page: Page, logPath: string): string[] {
  const lines: string[] = []
  page.on('console', (msg) => {
    lines.push(`[console:${msg.type()}] ${msg.text()}`)
  })
  page.on('pageerror', (err) => {
    lines.push(`[pageerror] ${err.message}`)
  })
  return lines
}

function flush(lines: string[], name: string): void {
  writeFileSync(join(REPORT_DIR, `${name}.log`), lines.join('\n'), 'utf8')
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: join(REPORT_DIR, `${name}.png`), fullPage: true })
}

async function openParent(page: Page): Promise<void> {
  await page.keyboard.press('Control+Shift+P')
  await page.locator('.pin-panel').waitFor({ state: 'visible', timeout: 15_000 })
  await enterPin(page, '1234')
  await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
}

async function closeParent(page: Page): Promise<void> {
  await page.getByRole('button', { name: '返回孩子界面' }).click()
  await page.getByTestId('parent-panel').waitFor({ state: 'detached', timeout: 10_000 })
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

/** 在家长中心开启「启用 AI」与「图片上送」，与本机已配置的模型配合 */
async function enableAi(page: Page): Promise<void> {
  await page.locator('.sidebar-tab', { hasText: '小芽助手' }).click()
  await page.locator('.assistant-subtab', { hasText: '模型' }).click()
  await settle(page, 300)
  await toggleSettingRow(page, /启用\s*AI/)
  await toggleSettingRow(page, /图片上送/, true)
  await settle(page)
}

async function gotoChildStudy(page: Page): Promise<void> {
  await page.getByTestId('tab-study').click()
  await page.locator('.study-page').waitFor({ state: 'visible', timeout: 10_000 })
}

async function gotoParentStudy(page: Page): Promise<void> {
  await page.locator('.sidebar-tab', { hasText: '学习管理' }).click()
  await page.locator('.study-page').waitFor({ state: 'visible', timeout: 10_000 })
}

async function createHomework(page: Page, subject: string, title: string, content: string): Promise<void> {
  await page.getByRole('button', { name: /记作业/ }).click()
  await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
  await page.locator('.study-modal .study-chip', { hasText: subject }).first().click()
  await page.locator('.study-modal input[placeholder*="数学口算"]').fill(title)
  await page.locator('.study-modal textarea').first().fill(content)
  await page.locator('.modal').getByRole('button', { name: '保存' }).click()
  await page.locator('.study-modal').waitFor({ state: 'detached', timeout: 10_000 })
  await closeDetailModal(page)
  await settle(page)
}

/** 保存后应用会自动打开「作业详情」层，先关掉再操作列表里的按钮 */
async function closeDetailModal(page: Page): Promise<void> {
  const backdrop = page.locator('.modal-backdrop')
  if ((await backdrop.count()) === 0) return
  await page.keyboard.press('Escape')
  await backdrop.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => {})
  await settle(page, 200)
}

async function completeHomework(page: Page, title: string, knowledge: string): Promise<void> {
  await closeDetailModal(page)
  const card = page.locator('.study-card', { hasText: title })
  await card.getByRole('button', { name: '完成' }).click()
  await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
  await page.locator('.study-modal input[placeholder*="两位数进位"]').fill(knowledge)
  await page.keyboard.press('Enter')
  await settle(page, 300)
  await page.locator('.modal').getByRole('button', { name: '保存' }).click()
  await page.locator('.study-modal').waitFor({ state: 'detached', timeout: 10_000 })
  await settle(page)
  await dismissCelebration(page)
  await closeDetailModal(page)
}

async function makeScoreCardPng(page: Page, filePath: string): Promise<void> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 900
    canvas.height = 620
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, 900, 620)
    ctx.fillStyle = '#111111'
    ctx.font = 'bold 30px sans-serif'
    ctx.fillText('三年级（2）班 期中考试成绩单', 40, 60)
    ctx.font = '22px sans-serif'
    ctx.fillText('姓名：小满    日期：2026-11-30', 40, 105)
    const rows: Array<[string, string, string]> = [
      ['科目', '分数', '满分'],
      ['语文', '92', '100'],
      ['数学', '88', '100'],
      ['英语', '76', '100']
    ]
    let y = 170
    for (const row of rows) {
      ctx.fillText(row[0], 70, y)
      ctx.fillText(row[1], 360, y)
      ctx.fillText(row[2], 560, y)
      y += 70
    }
    return canvas.toDataURL('image/png').split(',')[1] ?? ''
  })
  if (!base64) throw new Error('canvas 生成成绩单图片失败')
  writeFileSync(filePath, Buffer.from(base64, 'base64'))
}

async function lastToast(page: Page): Promise<string> {
  const toast = page.locator('.toast').last()
  if ((await toast.count()) > 0) return (await toast.textContent()) ?? ''
  return ''
}

const realModelIt = REAL_MODEL ? it : it.skip

describe('学习模块 · UI 验证（真实 Electron + 本机已配置模型）', () => {
  it('孩子端：学习页签 / 记作业 / 完成 / 学情统计 / 写作业打卡', async () => {
    const dir = await makeUserDataDir()
    await prepareDir(dir, false)
    const { app, page } = await launchOrSkip(dir, '孩子端学习')
    const logs = attachLogger(page, 'child-study')
    try {
      await waitForHome(page)
      const homeQuote = page.locator('.daily-quote--home')
      await homeQuote.waitFor({ state: 'visible', timeout: 10_000 })
      const homeQuoteText = await homeQuote.locator('.daily-quote-text').textContent()
      expect(homeQuoteText).toBeTruthy()
      await shot(page, '00-home-quote')
      await gotoChildStudy(page)
      await shot(page, '10-child-study-empty')
      expect(await page.locator('.study-page h2').textContent()).toContain('学习')

      // 每日一句：默认有内容，点「换一句」会换成另一句（尽量不重复）
      const quote = page.locator('.daily-quote')
      await quote.waitFor({ state: 'visible', timeout: 10_000 })
      const firstQuote = await quote.locator('.daily-quote-text').textContent()
      expect(firstQuote?.trim().length ?? 0).toBeGreaterThan(3)
      expect(await quote.locator('.daily-quote-source').textContent()).toContain('—')
      await quote.getByRole('button', { name: /换一句/ }).click()
      await settle(page, 200)
      const nextQuote = await quote.locator('.daily-quote-text').textContent()
      expect(nextQuote).not.toBe(firstQuote)
      // 换一句也不能撞到打卡首页正在显示的那句
      expect(nextQuote).not.toBe(homeQuoteText)
      await shot(page, '10b-daily-quote')

      const title = '[UI验证] 数学口算'
      await createHomework(page, '数学', title, '第 12 页全部口算题，注意进位。')
      const card = page.locator('.study-card', { hasText: title })
      expect(await card.count()).toBe(1)
      expect(await card.locator('.study-status').textContent()).toContain('待完成')
      await shot(page, '11-homework-assigned')

      await completeHomework(page, title, '进位加法')
      expect(await card.locator('.study-status').textContent()).toContain('已完成')
      await shot(page, '12-homework-done')

      // 学情页：学科完成率 + 知识点掌握度 + 下次复习
      await page.locator('.study-segmented button', { hasText: '学情' }).click()
      await settle(page, 500)
      const stats = page.locator('.study-stat-card')
      expect(await stats.count()).toBe(1)
      expect(await stats.first().textContent()).toContain('数学')
      expect(await page.locator('.study-knowledge-list').textContent()).toContain('进位加法')
      await shot(page, '13-stats-knowledge')

      // 手动复习：良好 → 复习次数 +1，下次复习日期顺延
      const pointRow = page.locator('.study-knowledge-list li', { hasText: '进位加法' })
      await pointRow.getByRole('button', { name: '复习' }).click()
      await page.locator('.modal').waitFor({ state: 'visible', timeout: 10_000 })
      await page.locator('.modal').getByRole('button', { name: /良好/ }).click()
      await page.locator('.modal').waitFor({ state: 'detached', timeout: 10_000 })
      await settle(page, 300)
      expect(await pointRow.textContent()).toContain('复习 2 次')
      await shot(page, '14-knowledge-reviewed')

      await closeApp(app)
      flush(logs, 'child-study')

      expect(countTable(dir, 'study_homework')).toBe(1)
      const hw = readDbRows<{ title: string; status: string; knowledgePoints: string }>(
        dir,
        'SELECT title, status, knowledgePoints FROM study_homework'
      )
      expect(hw[0].title).toBe(title)
      expect(hw[0].status).toBe('done')
      expect(hw[0].knowledgePoints).toContain('进位加法')

      expect(countTable(dir, 'study_knowledge')).toBeGreaterThanOrEqual(1)
      const kp = readDbRows<{ name: string; reps: number }>(
        dir,
        'SELECT name, reps FROM study_knowledge'
      )
      expect(kp.map((r) => r.name)).toContain('进位加法')
      expect(kp.find((r) => r.name === '进位加法')?.reps).toBe(2)

      // 完成今天作业自动写作业打卡
      const checkins = readDbRows<{ activityId: string; date: string }>(
        dir,
        'SELECT activityId, date FROM checkins WHERE activityId = ?',
        ['act_homework']
      )
      expect(checkins.length).toBeGreaterThanOrEqual(1)
      expect(checkins[0].date).toBe(todayKey())
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 120_000)

  it('家长端：学习管理 / 手动录入成绩 / 学情 / 删除', async () => {
    const dir = await makeUserDataDir()
    await prepareDir(dir, false)
    const { app, page } = await launchOrSkip(dir, '家长端学习管理')
    const logs = attachLogger(page, 'parent-score')
    try {
      await waitForHome(page)
      await openParent(page)
      await gotoParentStudy(page)
      await shot(page, '20-parent-study-empty')

      await page.locator('.study-segmented button', { hasText: '成绩' }).click()
      await page.getByRole('button', { name: /手动录入/ }).first().click()
      await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
      await page.locator('.study-modal .study-chip', { hasText: '语文' }).first().click()
      await page.locator('.study-modal input[placeholder*="期中考试"]').fill('[UI验证] 单元测验')
      await page.locator('.study-modal input[placeholder="如 95"]').fill('90')
      await page.locator('.modal').getByRole('button', { name: '保存' }).click()
      await page.locator('.study-modal').waitFor({ state: 'detached', timeout: 10_000 })
      await settle(page)
      const scoreCard = page.locator('.study-card', { hasText: '[UI验证] 单元测验' })
      expect(await scoreCard.count()).toBe(1)
      expect(await scoreCard.textContent()).toContain('90')
      await shot(page, '21-score-saved')

      // 删除成绩 → 列表清空（自定义确认框）
      await scoreCard.getByRole('button', { name: '删除' }).click()
      await page.getByTestId('confirm-accept').click()
      await page.getByTestId('confirm-dialog').waitFor({ state: 'detached', timeout: 5_000 })
      await settle(page)
      expect(await scoreCard.count()).toBe(0)
      await shot(page, '22-score-deleted')

      await closeApp(app)
      flush(logs, 'parent-score')

      expect(countTable(dir, 'study_scores')).toBe(0)
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 120_000)

  realModelIt('孩子端：作业 AI 点评（调用本机已配置模型）', async () => {
    if (!REAL_MODEL) return
    const dir = await makeUserDataDir()
    await prepareDir(dir, true)
    const { app, page } = await launchOrSkip(dir, '作业AI点评')
    const logs = attachLogger(page, 'ai-review')
    try {
      await waitForHome(page)
      await openParent(page)
      await enableAi(page)
      await closeParent(page)
      await gotoChildStudy(page)

      const title = '[UI验证] AI点评作文'
      await createHomework(
        page,
        '语文',
        title,
        '写一篇看图写话《春天来了》，不少于三句话，注意标点。'
      )
      await completeHomework(page, title, '标点符号')

      const card = page.locator('.study-card', { hasText: title })

      // 真实 LLM 调用：成功后卡片出现「看点评」，详情弹层里出现「作业点评」段落。
      // 本机模型服务在 25 个 e2e 文件并发时会排队，单次 150 秒不够，给两轮机会。
      let reviewed = false
      for (let attempt = 0; attempt < 2 && !reviewed; attempt += 1) {
        if (attempt > 0) {
          // 上一轮可能已经失败落回「AI 点评」按钮，再点一次重试
          const retry = card.getByRole('button', { name: 'AI 点评' })
          if ((await retry.count()) > 0 && (await retry.isEnabled())) await retry.click()
        } else {
          await card.getByRole('button', { name: 'AI 点评' }).click()
        }
        const deadline = Date.now() + 150_000
        while (Date.now() < deadline) {
          if (
            (await card.getByRole('button', { name: '看点评' }).count()) > 0 ||
            (await page.locator('.study-review-scorebox').count()) > 0
          ) {
            reviewed = true
            break
          }
          await page.waitForTimeout(500)
        }
      }
      const toast = await lastToast(page)
      flush(logs, 'ai-review')
      if (!reviewed) {
        throw new Error(`AI 点评未在限时内完成。toast=${JSON.stringify(toast)}`)
      }

      await shot(page, '30-ai-review-ready')
      // 点评结果在「作业详情」弹层里；先关掉可能残留的弹层，再点「看点评」打开
      await closeDetailModal(page)
      const lookReview = card.getByRole('button', { name: '看点评' })
      if ((await lookReview.count()) > 0) await lookReview.click()
      const reviewSection = page.locator('.study-detail-section', { hasText: '作业点评' })
      await reviewSection.first().waitFor({ state: 'visible', timeout: 15_000 })
      const reviewText = (await reviewSection.first().textContent()) ?? ''
      expect(reviewText.length).toBeGreaterThan(10)
      await shot(page, '31-ai-review-detail')
      await page.locator('.modal .icon-btn[aria-label="关闭"]').click()

      await closeApp(app)
      flush(logs, 'ai-review')

      const insights = readDbRows<{ kind: string; refId: string; data: string }>(
        dir,
        'SELECT kind, refId, data FROM insights WHERE kind = ?',
        ['studyReview']
      )
      expect(insights.length).toBeGreaterThanOrEqual(1)
      const payload = JSON.parse(insights[0].data) as Record<string, unknown>
      expect(['score', 'strengths', 'mistakes', 'tips', 'encouragement'].some((k) => k in payload)).toBe(true)

      const hw = readDbRows<{ id: string; knowledgePoints: string }>(
        dir,
        'SELECT id, knowledgePoints FROM study_homework WHERE title = ?',
        [title]
      )
      expect(hw[0].knowledgePoints).toContain('标点符号')
      expect(insights[0].refId).toBe(hw[0].id)

      const knowledgeCount = countTable(dir, 'study_knowledge')
      expect(knowledgeCount).toBeGreaterThanOrEqual(1)
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 360_000)

  realModelIt('家长端：成绩单拍照识别（调用本机已配置视觉模型）', async () => {
    if (!REAL_MODEL) return
    const dir = await makeUserDataDir()
    await prepareDir(dir, true)
    const { app, page } = await launchOrSkip(dir, '成绩单识别')
    const logs = attachLogger(page, 'ai-scorecard')
    const pngPath = join(dir, 'score-card.png')
    try {
      await waitForHome(page)
      await openParent(page)
      await enableAi(page)
      await gotoParentStudy(page)
      await page.locator('.study-segmented button', { hasText: '成绩' }).click()

      await page.getByRole('button', { name: /拍成绩单导入/ }).first().click()
      await page.locator('.study-scan').waitFor({ state: 'visible', timeout: 10_000 })
      await makeScoreCardPng(page, pngPath)
      await page.locator('.study-scan-actions input[type=file]').setInputFiles(pngPath)
      await page.locator('.study-scan img').waitFor({ state: 'visible', timeout: 10_000 })
      await shot(page, '40-scorecard-preview')
      await page.getByRole('button', { name: '开始识别' }).click()

      let recognized = false
      const deadline = Date.now() + 150_000
      while (Date.now() < deadline) {
        if ((await page.locator('.study-import-list').count()) > 0) {
          recognized = true
          break
        }
        const err = page.locator('.form-error').last()
        if ((await err.count()) > 0) {
          flush(logs, 'ai-scorecard')
          throw new Error(`成绩单识别失败：${await err.textContent()}`)
        }
        await page.waitForTimeout(500)
      }
      flush(logs, 'ai-scorecard')
      if (!recognized) throw new Error('成绩单识别未在限时内返回结果')

      const rows = page.locator('.study-import-row')
      const rowCount = await rows.count()
      expect(rowCount).toBeGreaterThanOrEqual(1)
      await shot(page, '41-scorecard-recognized')

      await page.getByRole('button', { name: /^导入/ }).click()
      await settle(page)
      const listCount = await page.locator('.study-page .study-card').count()
      expect(listCount).toBeGreaterThanOrEqual(1)
      await shot(page, '42-scorecard-imported')

      await closeApp(app)
      flush(logs, 'ai-scorecard')

      const scores = readDbRows<{ subject: string; score: number; fullScore: number }>(
        dir,
        'SELECT subject, score, fullScore FROM study_scores'
      )
      expect(scores.length).toBeGreaterThanOrEqual(1)
      writeFileSync(
        join(REPORT_DIR, 'recognized-scores.json'),
        JSON.stringify(scores, null, 2),
        'utf8'
      )
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 240_000)

  it('孩子端：常用作业模板 / 连续布置 / 本周小结 / 知识点热力', async () => {
    const dir = await makeUserDataDir()
    await prepareDir(dir, false)
    const { app, page } = await launchOrSkip(dir, '连续布置与周报')
    const logs = attachLogger(page, 'study-repeat')
    const title = '[UI验证] 连续口算'
    try {
      await waitForHome(page)
      await gotoChildStudy(page)

      // 连续布置：选 3 天后提示区间，保存后一次落三条
      await page.getByRole('button', { name: /记作业/ }).click()
      await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
      await page.locator('.study-modal .study-chip', { hasText: '3 天' }).first().click()
      await page
        .locator('.study-modal .form-hint', { hasText: '连续 3 天' })
        .first()
        .waitFor({ state: 'visible', timeout: 5_000 })
      await page.locator('.study-modal .study-chip', { hasText: '数学' }).first().click()
      await page.locator('.study-modal input[placeholder*="数学口算"]').fill(title)
      await page.locator('.study-modal textarea').first().fill('每天一页口算，注意进位。')
      await page.locator('.modal').getByRole('button', { name: '保存' }).click()
      await page.locator('.study-modal').waitFor({ state: 'detached', timeout: 10_000 })
      await closeDetailModal(page)
      await settle(page, 300)
      const repeatCards = await page.locator('.study-card', { hasText: title }).count()
      if (repeatCards !== 3) {
        writeFileSync(
          join(REPORT_DIR, 'repeat-debug.txt'),
          `cards=${repeatCards}\nbody=${(await page.locator('body').innerText()).slice(0, 4000)}`,
          'utf8'
        )
      }
      expect(repeatCards).toBe(3)
      await shot(page, '50-repeat-created')

      // 常用作业：再开弹窗时历史标题变成一键填充的模板
      await page.getByRole('button', { name: /记作业/ }).click()
      await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
      const template = page.locator('.study-modal .study-template-chips .study-chip').first()
      await template.waitFor({ state: 'visible', timeout: 5_000 })
      expect(await template.textContent()).toContain(title)
      await template.click()
      expect(await page.locator('.study-modal input[placeholder*="数学口算"]').inputValue()).toBe(title)
      await shot(page, '51-template-filled')
      await closeDetailModal(page)

      // 完成今天这条并补一个知识点，热力图才有格子
      const firstCard = page.locator('.study-card', { hasText: title }).first()
      await firstCard.getByRole('button', { name: '完成' }).click()
      await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
      await page.locator('.study-modal input[placeholder*="两位数进位"]').fill('进位加法')
      await page.keyboard.press('Enter')
      await settle(page, 300)
      await page.locator('.modal').getByRole('button', { name: '保存' }).click()
      await page.locator('.study-modal').waitFor({ state: 'detached', timeout: 10_000 })
      await settle(page)
      await dismissCelebration(page)
      await closeDetailModal(page)

      // 学情：本周小结 + 知识点热力，点格子直接进复习
      await page.locator('.study-segmented button', { hasText: '学情' }).click()
      await settle(page, 500)
      const report = page.locator('.study-report')
      await report.waitFor({ state: 'visible', timeout: 10_000 })
      const reportText = (await report.textContent()) ?? ''
      expect(reportText).toContain('本周小结')
      expect(reportText).toContain('作业完成')
      const heat = page.locator('.study-heat')
      await heat.waitFor({ state: 'visible', timeout: 10_000 })
      expect(await heat.textContent()).toContain('进位加法')
      await shot(page, '52-stats-report-heat')

      await page.locator('.study-heat-cell', { hasText: '进位加法' }).first().click()
      await page.locator('.modal').waitFor({ state: 'visible', timeout: 10_000 })
      await page.locator('.modal').getByRole('button', { name: /简单/ }).click()
      await page.locator('.modal').waitFor({ state: 'detached', timeout: 10_000 })
      await settle(page, 300)
      await shot(page, '53-heat-reviewed')

      await closeApp(app)
      flush(logs, 'study-repeat')

      expect(countTable(dir, 'study_homework')).toBe(3)
      const done = readDbRows<{ status: string; date: string }>(
        dir,
        'SELECT status, date FROM study_homework'
      )
      expect(done.filter((item) => item.status === 'done')).toHaveLength(1)
      expect(new Set(done.map((item) => item.date)).size).toBe(3)
      const kp = readDbRows<{ name: string; reps: number }>(
        dir,
        'SELECT name, reps FROM study_knowledge'
      )
      expect(kp.find((item) => item.name === '进位加法')?.reps).toBe(2)
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 180_000)
})
