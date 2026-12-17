import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ElectronApplication, Page } from 'playwright-core'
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

const ROOT = process.cwd()
const nodeRequire = createRequire(join(ROOT, 'e2e', 'helpers.ts'))
const OUT = join(ROOT, 'e2e', 'report', 'ui-audit')
mkdirSync(OUT, { recursive: true })

const CHILD = 'c1'
const TODAY = '2026-12-18'
const AT = '2026-12-18T09:00:00.000Z'

function hw(
  id: string,
  subject: string,
  title: string,
  date: string,
  status: 'assigned' | 'done' | 'reviewed',
  extra: Record<string, unknown> = {}
) {
  return {
    id,
    childId: CHILD,
    stage: 'lower',
    subject,
    title,
    content: '做完检查一遍，错题在旁边重新算一次。',
    date,
    status,
    at: AT,
    by: 'child',
    createdAt: AT,
    updatedAt: AT,
    ...extra
  }
}

function card(
  id: string,
  subject: string,
  name: string,
  stability: number,
  reps: number,
  due: string,
  lastReview: string
) {
  return {
    id,
    childId: CHILD,
    subject,
    name,
    due: `${due}T00:00:00.000Z`,
    stability,
    difficulty: 5,
    elapsedDays: 1,
    scheduledDays: 1,
    reps,
    lapses: stability < 10 ? 1 : 0,
    state: 2,
    lastReview: `${lastReview}T09:00:00.000Z`,
    createdAt: `${lastReview}T09:00:00.000Z`,
    updatedAt: `${lastReview}T09:00:00.000Z`
  }
}

async function prepare(dir: string): Promise<void> {
  const data = (await loadFixture('app-data.json')) as Record<string, any>
  data.settings = data.settings ?? {}
  data.settings.ai = { enabled: false, temperature: 0.4, maxTokens: 1200 }
  data.settings.display = { ...(data.settings.display ?? {}), enabled: false }
  data.children[0].stage = 'lower'
  data.studyHomework = [
    hw('h1', '数学', '[审计] 口算练习（第 12 页）', '2026-12-14', 'done', {
      knowledgePoints: ['进位加法'],
      completedAt: '2026-12-14T12:00:00.000Z',
      completedNote: '错了两道，重新算过。'
    }),
    hw('h2', '数学', '[审计] 分数应用题 3 道', '2026-12-16', 'done', {
      knowledgePoints: ['分数加减法', '应用题'],
      completedAt: '2026-12-16T12:00:00.000Z',
      teacherGrade: 'good',
      teacherNote: '过程写得清楚，单位不要漏。'
    }),
    hw('h3', '数学', '[审计] 周末练习卷（整张）', '2026-12-18', 'assigned', {
      dueDate: '2026-12-15'
    }),
    hw('h4', '语文', '[审计] 看图写话《春天来了》', '2026-12-15', 'done', {
      knowledgePoints: ['标点符号'],
      completedAt: '2026-12-15T12:00:00.000Z',
      completedNote: '写了五句话，用上了逗号和句号。'
    }),
    hw('h5', '语文', '[审计] 背诵古诗两首', '2026-12-17', 'assigned', {
      dueDate: '2026-12-17'
    }),
    hw('h6', '英语', '[审计] Unit 5 单词默写', '2026-12-18', 'assigned', {
      dueDate: '2026-12-19'
    })
  ]
  data.studyScores = [
    {
      id: 's1',
      childId: CHILD,
      stage: 'lower',
      subject: '数学',
      examName: '[审计] 单元测验（三）',
      date: '2026-12-10',
      score: 88,
      fullScore: 100,
      knowledgePoints: ['分数加减法'],
      at: AT,
      by: 'parent',
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 's2',
      childId: CHILD,
      stage: 'lower',
      subject: '语文',
      examName: '[审计] 期中考试',
      date: '2026-12-15',
      score: 92,
      fullScore: 100,
      at: AT,
      by: 'parent',
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 's3',
      childId: CHILD,
      stage: 'lower',
      subject: '英语',
      examName: '[审计] 单词小测',
      date: '2026-12-16',
      score: 76,
      fullScore: 100,
      at: AT,
      by: 'parent',
      createdAt: AT,
      updatedAt: AT
    },
    {
      id: 's4',
      childId: CHILD,
      stage: 'lower',
      subject: '数学',
      examName: '[审计] 计算专项',
      date: '2026-12-17',
      score: 95,
      fullScore: 100,
      knowledgePoints: ['进位加法'],
      at: AT,
      by: 'parent',
      createdAt: AT,
      updatedAt: AT
    }
  ]
  data.studyKnowledge = [
    card('k1', '数学', '分数加减法', 18, 4, '2026-12-20', '2026-12-15'),
    card('k2', '数学', '分数加减', 3, 1, '2026-12-18', '2026-12-14'),
    card('k3', '数学', '进位加法', 8, 3, '2026-12-17', '2026-12-14'),
    card('k4', '数学', '应用题', 15, 3, '2026-12-21', '2026-12-16'),
    card('k5', '语文', '标点符号', 12, 2, '2026-12-19', '2026-12-15'),
    card('k6', '英语', '单词拼写', 2, 1, '2026-12-18', '2026-12-13')
  ]
  data.insights = [
    {
      id: 'i1',
      childId: CHILD,
      kind: 'studyReview',
      audience: 'parent',
      title: '作业点评：数学',
      content: [
        '过程写得完整，两道应用题都先画了线段图。',
        '可改进：单位换算那一步漏了括号。',
        '建议：下次先圈出单位再列式。',
        '讲解：分数加法先看分母一样不一样，一样就把分子相加，分母不动。',
        '口头练习：二分之一加二分之一等于几？ / 三分之一加三分之一呢？ / 五分之二加五分之一是多少？',
        '陪写提示：先问他「分母一样吗」，别直接说「你算错了」。',
        '陪写提示：算完让他自己念一遍式子，比你再讲一遍管用。'
      ].join('\n'),
      data: {
        score: 4,
        strengths: ['过程写得完整，两道应用题都先画了线段图。'],
        mistakes: ['单位换算那一步漏了括号。'],
        tips: ['下次先圈出单位再列式。'],
        encouragement: '分数这块你已经能自己讲清楚了，继续。',
        knowledgePoints: [
          { name: '分数加减法', mastery: 'strong' },
          { name: '应用题', mastery: 'ok' }
        ],
        actions: {
          explain: '分数加法先看分母一样不一样，一样就把分子相加，分母不动。',
          drills: [
            '二分之一加二分之一等于几？',
            '三分之一加三分之一呢？',
            '五分之二加五分之一是多少？'
          ],
          parentTips: [
            '先问他「分母一样吗」，别直接说「你算错了」。',
            '算完让他自己念一遍式子，比你再讲一遍管用。'
          ]
        }
      },
      refId: 'h2',
      date: '2026-12-16',
      at: AT,
      read: false,
      dismissed: false
    }
  ]
  await seedJson(dir, data)
}

/** 把主题试穿直接写进真库，等价于在主题页点「试穿」，用于验收非默认皮肤下的布局 */
function writeTrialTheme(dir: string, themeId: string, until: number): void {
  const { DatabaseSync } = nodeRequire('node:sqlite') as {
    DatabaseSync: new (path: string) => {
      prepare: (sql: string) => {
        run: (...params: Array<string | number | null>) => { changes?: number }
        all: (...params: Array<string | number | null>) => unknown[]
      }
      close: () => void
    }
  }
  const db = new DatabaseSync(join(dir, 'growup.db'))
  try {
    const rows = db.prepare('SELECT "childId" FROM "fragment_states"').all()
    if (rows.length === 0) {
      db.prepare(
        `INSERT INTO "fragment_states"
          ("childId","themeId","owned","pity","energyDate","energyEarned","energySpent","generic","trialThemeId","trialUntil","trialCooldownUntil","parentPreviewThemeId","parentPreviewUntil","termMode")
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
      ).run(CHILD, 'default', '{}', '{}', '', 0, 0, 0, themeId, until, 0, '', 0, 'theme')
      return
    }
    db.prepare(
      'UPDATE "fragment_states" SET "trialThemeId" = ?, "trialUntil" = ?, "trialCooldownUntil" = 0'
    ).run(themeId, until)
  } finally {
    db.close()
  }
}

async function resize(app: ElectronApplication, width: number, height: number): Promise<void> {  await app.evaluate(
    ({ BrowserWindow }, size) => {
      const win = BrowserWindow.getAllWindows()[0]
      if (!win) return
      if (win.isMaximized()) win.unmaximize()
      win.setSize(size.width, size.height)
      win.center()
    },
    { width, height }
  )
  await new Promise((resolve) => setTimeout(resolve, 600))
}

async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage })
}

async function closeOverlay(page: Page): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    if ((await page.locator('.modal-backdrop').count()) === 0) break
    const closeBtn = page.locator('.modal .icon-btn[aria-label="关闭"]').first()
    if ((await closeBtn.count()) > 0) {
      await closeBtn.click({ force: true }).catch(() => {})
    } else {
      await page.keyboard.press('Escape')
    }
    await page
      .locator('.modal-backdrop')
      .waitFor({ state: 'detached', timeout: 3_000 })
      .catch(() => {})
    await settle(page, 250)
  }
  await settle(page, 200)
}

async function openParent(page: Page): Promise<void> {
  const pin = page.locator('.pin-panel')
  const waitPin = () =>
    pin
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true)
      .catch(() => false)
  await page.keyboard.press('Control+Shift+P')
  let ready = await waitPin()
  if (!ready) {
    await page.getByRole('button', { name: /家长模式/ }).first().click()
    ready = await waitPin()
  }
  if (!ready) {
    throw new Error(`家长模式没有弹出 PIN 面板：${(await page.locator('body').innerText()).slice(0, 600)}`)
  }
  await enterPin(page, '1234')
  await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 15_000 })
}

async function closeParent(page: Page): Promise<void> {
  await page.getByRole('button', { name: '返回孩子界面' }).click()
  await page.getByTestId('parent-panel').waitFor({ state: 'detached', timeout: 10_000 })
}

async function gotoChildStudy(page: Page): Promise<void> {
  await page.getByTestId('tab-study').click()
  await page.locator('.study-page--child').waitFor({ state: 'visible', timeout: 10_000 })
}

async function gotoParentStudy(page: Page): Promise<void> {
  await page.locator('.sidebar-tab', { hasText: '学习管理' }).click()
  await page.locator('.study-page--parent').waitFor({ state: 'visible', timeout: 10_000 })
}

function studyRoot(page: Page, which: 'child' | 'parent' = 'child') {
  return page.locator(which === 'child' ? '.study-page--child' : '.study-page--parent')
}

async function gotoStats(page: Page, which: 'child' | 'parent' = 'child'): Promise<void> {
  await studyRoot(page, which).locator('.study-segmented button', { hasText: '学情' }).click()
  await settle(page, 600)
}

describe('学习模块 · 布局审计', () => {
  it('多尺寸截图：作业 / 学情 / 记作业 / 作业详情', async () => {
    const dir = await makeUserDataDir()
    await prepare(dir)
    const { app, page } = await launchOrSkip(dir, 'UI 布局审计')
    try {
      await waitForHome(page)
      await gotoChildStudy(page)
      await settle(page, 500)

      await resize(app, 1440, 900)
      await settle(page, 300)
      await shot(page, '01-child-homework-1440', true)
      await gotoStats(page)
      await shot(page, '02-child-stats-1440', true)
      await shot(page, '03-child-stats-1440-view')

      await page.locator('.study-segmented button', { hasText: '作业' }).click()
      await settle(page, 300)
      await page.getByRole('button', { name: /记作业/ }).click()
      await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
      await settle(page, 300)
      await shot(page, '04-modal-top-1440')
      await page.locator('.study-modal .study-chip', { hasText: '3 天' }).first().click()
      await settle(page, 200)
      await shot(page, '05-modal-repeat-1440')
      await page.locator('.modal-body').evaluate((el) => {
        el.scrollTop = el.scrollHeight
      })
      await settle(page, 300)
      await shot(page, '06-modal-bottom-1440')
      await closeOverlay(page)

      const reviewed = page.locator('.study-card', { hasText: '分数应用题' }).first()
      await reviewed.getByRole('button', { name: '看点评' }).click()
      await page.locator('.study-detail-section', { hasText: '作业点评' }).first().waitFor({
        state: 'visible',
        timeout: 10_000
      })
      await page.locator('.modal-body').evaluate((el) => {
        el.scrollTop = 260
      })
      await settle(page, 300)
      await shot(page, '07-detail-actions-1440')
      await page.locator('.modal-body').evaluate((el) => {
        el.scrollTop = el.scrollHeight
      })
      await settle(page, 300)
      await shot(page, '08-detail-bottom-1440')
      await closeOverlay(page)

      await openParent(page)
      await gotoParentStudy(page)
      await settle(page, 400)
      await gotoStats(page, 'parent')
      const parent = studyRoot(page, 'parent')
      
      const scrollParent = async (top: number) => {
        // 宽窗口是内部 .panel-scroll 滚动，窄窗口整页滚动，挑真正有溢出的那个
        await page.evaluate((value) => {
          const candidates = [
            document.querySelector('.panel-scroll'),
            document.querySelector('.parent-panel'),
            document.querySelector('.panel-main'),
            document.querySelector('.panel-body')
          ].filter((el): el is HTMLElement => el instanceof HTMLElement)
          const scroller = candidates.find((el) => el.scrollHeight - el.clientHeight > 40)
          if (scroller) {
            scroller.scrollTop = value
            return
          }
          window.scrollTo(0, value)
          const root = document.scrollingElement
          if (root instanceof HTMLElement) root.scrollTop = value
        }, top)
        await settle(page, 350)
      }
      await scrollParent(0)
      await shot(page, '09-parent-stats-1440-top')
      await scrollParent(470)
      await shot(page, '10-parent-stats-1440-report')
      await scrollParent(1200)
      await shot(page, '11-parent-stats-1440-heat')

      await resize(app, 1024, 720)
      await settle(page, 300)
      await scrollParent(0)
      await shot(page, '12-parent-stats-1024-top')
      await scrollParent(470)
      await shot(page, '13-parent-stats-1024-report')
      await scrollParent(1300)
      await shot(page, '14-parent-stats-1024-heat')

      await parent.locator('.study-segmented button', { hasText: '作业' }).click()
      await settle(page, 300)
      await scrollParent(0)
      await shot(page, '15-parent-homework-1024')
      await parent.getByRole('button', { name: /记作业/ }).first().click()
      await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
      await settle(page, 300)
      await shot(page, '16-modal-1024')
      await page.locator('.modal-body').evaluate((el) => {
        el.scrollTop = el.scrollHeight
      })
      await settle(page, 300)
      await shot(page, '17-modal-bottom-1024')
      await closeOverlay(page)

      // 家长端详情是唯一会渲染「陪写提示」的地方，单独看一眼
      await parent
        .getByRole('button', { name: /看点评/ })
        .first()
        .click()
      await page.locator('.modal-backdrop').first().waitFor({ state: 'visible', timeout: 10_000 })
      await page
        .locator('.study-detail-section', { hasText: '陪写提示' })
        .first()
        .waitFor({ state: 'visible', timeout: 10_000 })
      await page.locator('.modal-body').evaluate((el) => {
        el.scrollTop = el.scrollHeight
      })
      await settle(page, 350)
      await shot(page, '18-parent-detail-1024')
      await closeOverlay(page)

      await resize(app, 900, 700)
      await gotoStats(page, 'parent')
      await scrollParent(470)
      await shot(page, '19-parent-stats-900-report')

      await closeParent(page)
      await resize(app, 1024, 720)
      await settle(page, 300)
      await gotoChildStudy(page)
      await shot(page, '20-child-homework-1024', true)
      await gotoStats(page)
      await shot(page, '21-child-stats-1024', true)

      expect(await page.locator('.study-report').count()).toBe(1)
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 240_000)

  it('方块大陆皮肤：周报 / 热力 / 动作块不跑版', async () => {
    const dir = await makeUserDataDir()
    await prepare(dir)
    // 主题是否生效由 fragment_states 决定（effectiveThemeId 会校验碎片是否集齐），
    // 先空跑一次让 App 建库，再把「试穿」写进真库，等价于孩子真的在主题页点了试穿。
    const first = await launchOrSkip(dir, '方块大陆皮肤')
    await first.page.waitForLoadState('domcontentloaded')
    await closeApp(first.app)
    writeTrialTheme(dir, 'block-world', Date.now() + 3_600_000)

    const { app, page } = await launchOrSkip(dir, '方块大陆皮肤')
    try {
      await resize(app, 1440, 900)
      await waitForHome(page)
      await gotoChildStudy(page)
      await gotoStats(page)
      await settle(page, 500)
      await shot(page, '30-skin-stats-1440', true)
      await page.locator('.study-segmented button', { hasText: '作业' }).click()
      await settle(page, 300)
      await page
        .locator('.study-page--child')
        .getByRole('button', { name: /记作业/ })
        .first()
        .click()
      await page.locator('.study-modal').waitFor({ state: 'visible', timeout: 10_000 })
      await settle(page, 300)
      await shot(page, '31-skin-modal-1440')
      await page.locator('.modal-body').evaluate((el) => {
        el.scrollTop = el.scrollHeight
      })
      await settle(page, 300)
      await shot(page, '32-skin-modal-bottom-1440')
      await closeOverlay(page)
      expect(await page.locator('html').getAttribute('data-theme')).toBe('block-world')
    } finally {
      await closeApp(app).catch(() => {})
      await cleanup(dir)
    }
  }, 240_000)
})



