#!/usr/bin/env node
/**
 * 《同一轮月亮下》落地验收截图。
 *
 * 前置：npm run build
 * 用法：node scripts/capture-moon-demo.mjs
 * 输出：docs/assets/moon/*.png
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const ROOT = process.cwd()
const OUT_DIR = join(ROOT, 'docs', 'assets', 'moon')
const GRID = JSON.parse(await readFile(join(ROOT, 'src/shared/moon/data/grid.json'), 'utf8'))
const PEOPLE = JSON.parse(await readFile(join(ROOT, 'src/shared/moon/data/people.json'), 'utf8'))

const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']

function stageId(code) {
  const [volume, slot] = code.split('·')
  return `moon_${CN.indexOf(volume.replace(/^卷/, '')) + 1}${slot.toLowerCase()}`
}

function todayKey() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** 预置：开营 + 前六格已认完（图鉴里 24 人翻开，其余是剪影） */
function seed(base) {
  const now = new Date().toISOString()
  const played = GRID.slice(0, 6)
  return {
    ...base,
    epicEnrollments: [
      {
        id: 'epic-moon-demo',
        childId: 'c1',
        epicId: 'moon',
        stageBand: 'upper',
        startedAt: now,
        titles: ['moon_first_four'],
        collectibles: played.map((_, index) => `moon_x${String(index + 1).padStart(2, '0')}`)
      }
    ],
    epicStageRecords: played.map((slot) => ({
      id: `epicrec-moon-${stageId(slot.code)}`,
      childId: 'c1',
      epicId: 'moon',
      stageId: stageId(slot.code),
      stageTitle: slot.code,
      stageEmoji: '🌙',
      date: todayKey(),
      at: now,
      by: 'parent',
      play: { template: 'guessWho', attempts: 1, durationMs: 320000, stats: { people: 4 } }
    }))
  }
}

async function exitBoard(page) {
  const button = page.locator('.board-exit')
  const box = await button.boundingBox()
  if (!box) return
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(3400)
  await page.mouse.up()
  await page.locator('.board').waitFor({ state: 'detached', timeout: 10_000 }).catch(() => undefined)
}

async function waitForHome(page) {
  const tasks = page.locator('.task-card').first()
  const board = page.locator('.board')
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (await tasks.isVisible().catch(() => false)) return
    if (await board.isVisible().catch(() => false)) {
      await exitBoard(page)
      continue
    }
    await page.waitForTimeout(200)
  }
  throw new Error('等待首页超时')
}

async function shot(page, name, selector) {
  await page.waitForTimeout(500)
  if (selector) {
    await page.locator(selector).first().scrollIntoViewIfNeeded().catch(() => undefined)
    await page.waitForTimeout(300)
  }
  // 应用自己的提示条（如「已生成本地统计总结」）会压在卡面上，等它自己走
  await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined)
  await page.screenshot({ path: join(OUT_DIR, `${name}.png`) })
  console.log(`[moon] 截图 ${name}.png`)
}

async function main() {
  if (!existsSync(join(ROOT, 'out', 'main', 'index.js'))) {
    throw new Error('缺少 out/main/index.js，请先执行 npm run build')
  }
  await mkdir(OUT_DIR, { recursive: true })
  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-moon-demo-'))
  const base = JSON.parse(await readFile(join(ROOT, 'e2e', 'fixtures', 'app-data.json'), 'utf8'))
  await writeFile(join(userDataDir, 'data.json'), JSON.stringify(seed(base)), 'utf8')

  let app = null
  try {
    app = await _electron.launch({
      args: [join(ROOT, 'out', 'main', 'index.js')],
      env: {
        ...process.env,
        BKHZD_USER_DATA: userDataDir,
        ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
      }
    })
    const page = await app.firstWindow()
    await page.waitForLoadState('domcontentloaded')
    await page.bringToFront().catch(() => undefined)
    await page.setViewportSize({ width: 1360, height: 900 })
    await waitForHome(page)

    // 1. 长河首页（十二册立在一条从上到下的河上）
    await page.getByTestId('tab-epics').click()
    await page.getByTestId('epic-pack-moon').click()
    await page.getByTestId('stage-moon_1a').waitFor({ state: 'visible', timeout: 20_000 })
    await page.evaluate(() => window.scrollTo(0, 0))
    // 等「勋章校准」之类的提示条自己消失，截图保持干净
    await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 8000 }).catch(() => undefined)
    await shot(page, '01-关卡地图')

    // 1b. 山石地标：石面只刻册号，悬停才展开册名（滚到第五册一带）
    await page.locator('.moon-river-book').nth(4).scrollIntoViewIfNeeded()
    await page.locator('.moon-river-book').nth(4).locator('.moon-river-peak').hover()
    await page.waitForTimeout(320)
    await shot(page, '15-关卡封面')

    // 1b2. 渡口：桥上只刻 A/B，悬停展开这一格的封面与格名
    const dock = page.getByTestId(`stage-${stageId(GRID[4].code)}`)
    await dock.scrollIntoViewIfNeeded()
    await dock.hover()
    await page.waitForTimeout(320)
    await shot(page, '18-长河-渡口悬停')

    // 1c. 河岸上较亮的星：悬停出提示（图鉴馆入口）
    const star = page.getByTestId('moon-star-people')
    await star.scrollIntoViewIfNeeded()
    await star.hover()
    await page.waitForTimeout(320)
    // 截图会触发滚动/重绘，悬停态可能半路掉线：这一张拍照时把提示钉住
    await page.evaluate(() => {
      const tip = document.querySelector('[data-testid="moon-star-people"] .moon-river-star-tip')
      if (tip) {
        tip.style.opacity = '1'
        tip.style.transform = 'translate(-50%, 0)'
      }
    })
    await shot(page, '16-长河-星提示')

    // 1d. 卷尾：第十二册与入海口
    await page.locator('.moon-river-book[data-book="12"]').scrollIntoViewIfNeeded()
    await page.waitForTimeout(320)
    await shot(page, '17-长河-卷尾')

    // 1e. 册卡：悬停在山峰上看那一幅小画卷
    const peak = page.locator('.moon-river-book[data-book="12"] .moon-river-peak').first()
    await peak.scrollIntoViewIfNeeded()
    await peak.hover()
    await page.waitForTimeout(320)
    await shot(page, '19-长河-册悬停')

    // 1f. 岸边蝴蝶：纯装饰，滚到第四只（贴右岸草洲）拍一张，确认有翅有水色
    // 蝴蝶一直在飘，scrollIntoView 会永远等"元素稳定"，这里直接算位置滚
    await page.evaluate(() => {
      const el = document.querySelectorAll('.moon-river-butterfly')[3]
      if (!el) return
      const box = el.getBoundingClientRect()
      window.scrollBy(0, box.top - window.innerHeight / 2)
    })
    await page.waitForTimeout(520)
    // 拍照时把飘动与扇翅定住，落在翅全开那一帧，图里才看得出是蝴蝶
    await page.evaluate(() => {
      for (const node of document.querySelectorAll('.moon-river-butterfly, .moon-river-butterfly img')) {
        node.style.animation = 'none'
      }
    })
    await shot(page, '20-长河-蝴蝶')

    // 1g. 岸上的小年：滚到他那一格，用真鼠标移上去让他开口说话
    const petBox = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="moon-river-pet"]')
      if (!el) return null
      const box = el.getBoundingClientRect()
      window.scrollBy(0, box.top - window.innerHeight / 2)
      return true
    })
    if (petBox) {
      await page.waitForTimeout(420)
      const spot = await page.evaluate(() => {
        const el = document.querySelector('[data-testid="moon-river-pet"]')
        if (!el) return null
        const box = el.getBoundingClientRect()
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
      })
      if (spot) {
        await page.mouse.move(spot.x, spot.y)
        await page.waitForTimeout(360)
      }
      await shot(page, '21-长河-小年')
      await page.mouse.move(8, 8)
    }

    // 2. 认人关：谜面两行 + 四个候选（卷四·A 是下一格可玩的关卡）
    const target = stageId(GRID[6].code)
    await page.getByTestId(`stage-${target}`).scrollIntoViewIfNeeded()
    await page.getByTestId(`stage-${target}`).click()
    await page.getByTestId('epic-intro').waitFor({ state: 'visible', timeout: 15_000 })
    await shot(page, '02-开营说明')
    await page.getByTestId('start-stage').click()
    await page.getByTestId('moon-game').waitFor({ state: 'visible', timeout: 15_000 })
    await page.getByTestId('moon-reveal-more').click()
    await shot(page, '03-认人关-谜面')

    // 3. 小年给提示
    await page.getByTestId('moon-ask-hint').click()
    await shot(page, '04-认人关-提示')

    // 4. 猜错一次再猜对，揭晓卡面
    const four = GRID[6].four
    const wrong = four[1]
    await page.getByTestId(`moon-choice-${wrong}`).click()
    await page.waitForTimeout(320)
    await shot(page, '04b-认人关-猜错')
    const right = four.find((name) => name !== wrong)
    await page.getByTestId(`moon-choice-${right}`).click()
    await page.getByTestId('moon-card').waitFor({ state: 'visible', timeout: 10_000 })
    await shot(page, '05-揭晓卡面')

    // 5. 真假判断
    await page.getByTestId('moon-card-next').click()
    await page.getByTestId('moon-truth').waitFor({ state: 'visible', timeout: 10_000 })
    await shot(page, '06-真假反转')
    const person = PEOPLE.find((item) => item.name === right)
    await page.getByTestId(`moon-truth-${person.truth.verdict}`).click()
    await page.getByTestId('moon-verdict').waitFor({ state: 'visible', timeout: 10_000 })
    await shot(page, '07-真假讲解')

    // 6. 四个人认完的结算
    await page.getByTestId('moon-next-person').click()
    await page.waitForTimeout(300)
    for (const name of four.filter((item) => item !== right)) {
      await page.getByTestId(`moon-choice-${name}`).click()
      await page.getByTestId('moon-card').waitFor({ state: 'visible', timeout: 10_000 })
      await page.getByTestId('moon-card-next').click()
      await page.waitForTimeout(250)
      if (await page.getByTestId('moon-truth').isVisible().catch(() => false)) {
        const item = PEOPLE.find((entry) => entry.name === name)
        await page.getByTestId(`moon-truth-${item.truth.verdict}`).click()
      }
      await page.getByTestId('moon-verdict').waitFor({ state: 'visible', timeout: 10_000 })
      await page.getByTestId('moon-next-person').click()
      await page.waitForTimeout(300)
    }
    await page.waitForTimeout(600)
    if (await page.getByTestId('moon-all').isVisible().catch(() => false)) {
      await shot(page, '08-一格结算')
      await page.getByTestId('moon-hand-over').click()
      await page.getByTestId('epic-done').waitFor({ state: 'visible', timeout: 20_000 })
      await shot(page, '09-收星')
      await page.getByTestId('finish-stage').click()
      await page.waitForTimeout(700)
    }

    // 7. 图鉴馆
    await page.getByTestId('moon-open-atlas').scrollIntoViewIfNeeded().catch(() => undefined)
    await page.getByTestId('moon-open-atlas').dispatchEvent('click')
    await page.getByTestId('moon-atlas').waitFor({ state: 'visible', timeout: 10_000 })
    await page.getByTestId('moon-atlas-search').fill('孔子')
    await page.waitForTimeout(400)
    await page.getByTestId('moon-atlas-list').locator('.moon-atlas-row').first().click()
    await shot(page, '10-图鉴馆-人名卡')
    await page.getByTestId('moon-atlas-search').fill('')
    await page.getByTestId('moon-tab-xiaonian').click()
    await page.waitForTimeout(400)
    await page.locator('.moon-atlas-list .moon-atlas-row').nth(2).click().catch(() => undefined)
    await shot(page, '11-图鉴馆-小年形态')
    await page.getByTestId('moon-tab-truth').click()
    await page.waitForTimeout(400)
    // 搜「书」：真假图鉴里「书」能命中一批，用来演示按关键词筛
    await page.getByTestId('moon-atlas-search').fill('书')
    await page.waitForTimeout(400)
    await page.locator('.moon-atlas-list .moon-atlas-row').first().click().catch(() => undefined)
    await shot(page, '12-图鉴馆-真假检索')
    await page.getByTestId('moon-atlas').locator('.icon-btn').click()
    await page.waitForTimeout(400)

    // 8. 十二册读本
    await page.getByTestId('moon-open-reader').scrollIntoViewIfNeeded().catch(() => undefined)
    await page.getByTestId('moon-open-reader').dispatchEvent('click')
    await page.getByTestId('moon-reader').waitFor({ state: 'visible', timeout: 15_000 })
    await page.waitForTimeout(1200)
    await page.getByTestId('moon-book-5').click()
    await page.waitForTimeout(900)
    await shot(page, '13-读本-第五册')
    await page.getByTestId('moon-book-12').click()
    await page.waitForTimeout(900)
    await shot(page, '14-读本-第十二册')
    await page.getByTestId('moon-reader').locator('.icon-btn').click()
    await page.waitForTimeout(300)

    console.log('[moon] 全部截图完成 →', OUT_DIR)
  } finally {
    if (app) await app.close().catch(() => undefined)
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        await rm(userDataDir, { recursive: true, force: true })
        break
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
    }
  }
}

await main()
