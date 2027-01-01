import { createReadStream, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { extname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core'
import { loadFixture, todayKey } from './helpers'
import { buildManifest, buildPart } from '../src/shared/sync/snapshot'
import type { AppData } from '../src/shared/types'
import type { SyncPartName } from '../src/shared/sync/types'

/**
 * 手机 / 平板端「打卡项目按孩子限定」：
 * 同一个真实构建产物（dist-mobile）分别用手机与平板视口跑一遍，
 * 断言孩子只看到全家共用 + 自己的项目，切换孩子后清单跟着换。
 */

const REPORT_DIR = join(process.cwd(), 'e2e', 'report', 'activity-scope')
const WEB_PORT = 5397
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`
const SERVER_URL = 'http://127.0.0.1:5396'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav'
}

function serveMobile(): Promise<Server> {
  const dir = join(process.cwd(), 'dist-mobile')
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', WEB_URL)
    let path = join(dir, decodeURIComponent(url.pathname))
    if (!path.startsWith(dir)) {
      res.writeHead(403).end()
      return
    }
    if (!existsSync(path) || url.pathname === '/' || url.pathname.endsWith('/')) {
      path = join(dir, 'index.html')
    }
    res.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream' })
    createReadStream(path).pipe(res)
  })
  return new Promise((resolvePromise) => server.listen(WEB_PORT, '127.0.0.1', () => resolvePromise(server)))
}

function chromiumOptions(): { executablePath?: string } {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) {
    return { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
  }
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : undefined,
    'D:\\cache\\playwright'
  ].filter((item): item is string => Boolean(item))
  for (const root of roots) {
    if (!existsSync(root)) continue
    const dirs = readdirSync(root).filter((name) => name.startsWith('chromium'))
    for (const name of dirs) {
      const candidates = [
        join(root, name, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
        join(root, name, 'chrome-win64', 'chrome.exe'),
        join(root, name, 'chrome-win', 'chrome.exe')
      ]
      const found = candidates.find((item) => existsSync(item))
      if (found) return { executablePath: found }
    }
  }
  return {}
}

async function pinDaytimeClock(page: Page): Promise<void> {
  const now = new Date()
  now.setHours(10, 0, 0, 0)
  await page.clock.setFixedTime(now)
}

function buildData(): AppData {
  const today = todayKey()
  return {
    ...(fixture as unknown as AppData),
    children: [
      { id: 'c1', name: '小星', avatar: '🦊', color: 'mint', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'c2', name: '小月', avatar: '🐰', color: 'rose', createdAt: '2026-01-01T00:00:00.000Z' }
    ],
    activeChildId: 'c1',
    activities: [
      { id: 'act_read', name: '亲子阅读', emoji: '📚', category: 'reading', type: 'behavior', weeklyGoal: 3 },
      {
        id: 'act_math',
        name: '口算一页',
        emoji: '🔢',
        category: 'habit',
        type: 'behavior',
        weeklyGoal: 5,
        childIds: ['c1']
      },
      {
        id: 'act_piano',
        name: '练钢琴',
        emoji: '🎹',
        category: 'talent',
        type: 'behavior',
        weeklyGoal: 4,
        childIds: ['c2']
      }
    ],
    checkins: []
  } as unknown as AppData & { activities: unknown }
}

let fixture: unknown = null

async function pairAndOpen(page: Page, data: AppData): Promise<void> {
  await page.route('**/v1/**', (route) => route.fulfill({ status: 200, body: '{}' }))
  await page.route('**/v1/pair', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        token: 'demo-device-token',
        familyId: 'fam-demo',
        familyName: '小星的家',
        deviceId: 'dev-demo',
        deviceName: '小星的设备'
      })
    })
  )
  await page.route('**/v1/sync/manifest', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ manifest: buildManifest(data) })
    })
  )
  await page.route('**/v1/sync/part/*', (route) => {
    const name = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? '')
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ part: buildPart(data, name as SyncPartName) })
    })
  })
  await page.route('**/v1/family/info', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, familyId: 'fam-demo', familyName: '小星的家' })
    })
  )

  await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
  await page.locator('.pair-card').waitFor({ state: 'visible', timeout: 20_000 })
  await page.locator('.pair-card input[type="url"]').fill(SERVER_URL)
  await page.locator('.pair-code-input').fill('123456')
  await page.getByRole('button', { name: '开始配对' }).click()
  await page.locator('.tabbar button').filter({ hasText: '打卡' }).first().click()
  await page.locator('.activity-card').first().waitFor({ state: 'visible', timeout: 40_000 })
}

async function cardNames(page: Page): Promise<string[]> {
  const cards = page.locator('.activity-grid .activity-card')
  const count = await cards.count()
  const names: string[] = []
  for (let i = 0; i < count; i += 1) names.push((await cards.nth(i).innerText()).trim())
  return names
}

describe('手机 / 平板 · 打卡项目适用孩子', () => {
  let server: Server | null = null
  let browser: Browser | null = null

  beforeAll(async () => {
    mkdirSync(REPORT_DIR, { recursive: true })
    fixture = await loadFixture('empty-data.json')
    server = await serveMobile()
  })

  afterAll(async () => {
    await browser?.close().catch(() => {})
    server?.close()
  })

  async function runViewport(
    label: 'mobile' | 'tablet',
    viewport: { width: number; height: number },
    options: { isMobile: boolean }
  ): Promise<void> {
    const data = buildData()
    browser = browser ?? (await chromium.launch({ headless: true, ...chromiumOptions() }))
    const context: BrowserContext = await browser.newContext({
      viewport,
      deviceScaleFactor: 2,
      isMobile: options.isMobile,
      hasTouch: true,
      locale: 'zh-CN'
    })
    const page = await context.newPage()
    page.on('pageerror', (error) => console.log(`[${label}-scope] 页面错误：`, error.message))
    await pinDaytimeClock(page)
    await pairAndOpen(page, data)

    // 小星：全家共用 + 自己的口算；弟弟的练钢琴不出现
    const starCards = await cardNames(page)
    expect(starCards.some((text) => text.includes('亲子阅读'))).toBe(true)
    expect(starCards.some((text) => text.includes('口算一页'))).toBe(true)
    expect(starCards.some((text) => text.includes('练钢琴'))).toBe(false)
    // 截图前把清单滚进视野，别让截图上只剩半张卡
    await page.evaluate(() => document.querySelector('.activity-grid')?.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(600)
    await page.screenshot({ path: join(REPORT_DIR, `${label}-kid-scope.png`) })

    // 切到小月：钢琴出现，口算消失
    await page.locator('.child-switch button').filter({ hasText: '小月' }).first().click()
    await page.waitForTimeout(1_200)
    const moonCards = await cardNames(page)
    expect(moonCards.some((text) => text.includes('练钢琴'))).toBe(true)
    expect(moonCards.some((text) => text.includes('口算一页'))).toBe(false)
    await page.evaluate(() => document.querySelector('.activity-grid')?.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(600)
    await page.screenshot({ path: join(REPORT_DIR, `${label}-kid-switch-scope.png`) })
    await context.close()
  }

  it('手机视口：只显示自己适用的项目，切换孩子清单跟着换', async () => {
    await runViewport('mobile', { width: 390, height: 844 }, { isMobile: true })
  }, 180_000)

  it('平板视口：平板布局下同样按孩子过滤', async () => {
    await runViewport('tablet', { width: 1024, height: 768 }, { isMobile: false })
  }, 180_000)
})

