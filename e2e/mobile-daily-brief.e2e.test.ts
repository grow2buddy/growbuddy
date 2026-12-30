import { createReadStream, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { extname, join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser, type Page } from 'playwright-core'
import { loadFixture, todayKey } from './helpers'
import { buildManifest, buildPart } from '../src/shared/sync/snapshot'
import type { AppData } from '../src/shared/types'
import type { SyncPartName } from '../src/shared/sync/types'

/**
 * 手机端同一件事：孩子每天第一次进首页，聊天里就有小结；第一次见到小芽，它播报一句。
 *
 * 手机端没有 Electron 可用，所以这里用真实构建产物（dist-mobile）+ Chromium 手机视口，
 * 由 Playwright 拦截 /v1/* 冒充中转服务端，分区数据直接从桌面端的 buildPart 生成，
 * 保证手机读到的是和电脑端同一份结构。
 */

const REPORT_DIR = join(process.cwd(), 'e2e', 'report', 'daily-brief')
const WEB_PORT = 5399
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`
const SERVER_URL = 'http://127.0.0.1:5398'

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

/** 本机已下载的 Chromium：playwright-core 的版本号未必与缓存对得上，按目录现找 */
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

function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  date.setDate(date.getDate() + days)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** 白天：绕开小芽默认 21:30–07:00 的静默时段，夜间跑不出来是环境假象 */
async function pinDaytimeClock(page: Page): Promise<void> {
  const now = new Date()
  now.setHours(10, 0, 0, 0)
  await page.clock.setFixedTime(now)
}

async function waitForBubbleText(page: Page, needle: string, timeout = 20_000): Promise<string> {
  const bubble = page.locator('.sprout-bubble')
  const deadline = Date.now() + timeout
  let text = ''
  while (Date.now() < deadline) {
    if ((await bubble.count()) > 0) {
      text = (await bubble.first().textContent())?.trim() ?? ''
      if (text.includes(needle)) return text
    }
    await page.waitForTimeout(300)
  }
  throw new Error(`等小芽说出「${needle}」超时，当前气泡：${text || '（空）'}`)
}

describe('手机端 · 每天的打卡小结', () => {
  let server: Server | null = null
  let browser: Browser | null = null

  beforeAll(async () => {
    mkdirSync(REPORT_DIR, { recursive: true })
    server = await serveMobile()
  })

  afterAll(async () => {
    await browser?.close().catch(() => {})
    server?.close()
  })

  it('首页聊天自带小结，小芽随后播报，且同一天不重复', async () => {
    const today = todayKey()
    const data = (await loadFixture('empty-data.json')) as unknown as AppData
    data.children = [
      { id: 'c1', name: '小满', avatar: '🐣', color: 'mint', createdAt: '2026-01-01T00:00:00.000Z' }
    ] as AppData['children']
    data.activeChildId = 'c1'
    data.activities = [
      { id: 'act_read', name: '亲子阅读', emoji: '📚', category: 'reading', type: 'behavior', weeklyGoal: 3 },
      { id: 'act_draw', name: '画画', emoji: '🎨', category: 'create', type: 'work', group: 'art', weeklyGoal: 3 }
    ] as AppData['activities']
    data.checkins = [
      { id: 'k1', childId: 'c1', activityId: 'act_read', date: today, at: `${today}T02:00:00.000Z`, by: 'child' },
      { id: 'k2', childId: 'c1', activityId: 'act_read', date: addDays(today, -1), at: `${addDays(today, -1)}T02:00:00.000Z`, by: 'child' },
      { id: 'k3', childId: 'c1', activityId: 'act_draw', date: addDays(today, -2), at: `${addDays(today, -2)}T02:00:00.000Z`, by: 'child' },
      { id: 'k4', childId: 'c1', activityId: 'act_read', date: addDays(today, -9), at: `${addDays(today, -9)}T02:00:00.000Z`, by: 'child' }
    ] as AppData['checkins']

    browser = await chromium.launch({ headless: true, ...chromiumOptions() })
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: 'zh-CN'
    })
    const page = await context.newPage()
    page.on('pageerror', (error) => console.log('[mobile-brief] 页面错误：', error.message))
    await pinDaytimeClock(page)

    // 兜底：任何没显式伪装的 /v1 接口都回空对象，别让页面卡在等待
    await page.route('**/v1/**', (route) => route.fulfill({ status: 200, body: '{}' }))
    await page.route('**/v1/pair', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          token: 'demo-device-token',
          familyId: 'fam-demo',
          familyName: '小满的家',
          deviceId: 'dev-demo',
          deviceName: '小满的手机'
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
      const part = buildPart(data, name as SyncPartName)
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ part })
      })
    })
    await page.route('**/v1/family/info', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, familyId: 'fam-demo', familyName: '小满的家' })
      })
    )

    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page.locator('.pair-card').waitFor({ state: 'visible', timeout: 20_000 })
    await page.locator('.pair-card input[type="url"]').fill(SERVER_URL)
    await page.locator('.pair-code-input').fill('123456')
    await page.getByRole('button', { name: '开始配对' }).click()

    // 1. 首页聊天：不用问，小结自己冒出来
    const chatBubble = page.locator('.buddy-chat-msg.assistant .buddy-chat-bubble').first()
    await chatBubble.waitFor({ state: 'visible', timeout: 40_000 })
    const chatText = (await chatBubble.textContent())?.trim() ?? ''
    expect(chatText).toContain('小结')
    expect(chatText).toContain('最近 7 天打卡 3 次')
    expect(chatText).toContain('「亲子阅读」最稳：2 次')
    await page.waitForTimeout(1_200)
    await page.screenshot({ path: join(REPORT_DIR, 'mobile-buddy-daily-brief.png') })

    // 同一天重开不重复：仍是一条助手消息
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.locator('.buddy-chat-msg.assistant').first().waitFor({ state: 'visible', timeout: 40_000 })
    await page.waitForTimeout(1_200)
    expect(await page.locator('.buddy-chat-msg.assistant').count()).toBe(1)

    // 2. 切到打卡页：小芽自己把同一份结论说一句
    await page.locator('.tabbar button').filter({ hasText: '打卡' }).first().click()
    const sproutText = await waitForBubbleText(page, '天打卡')
    expect(sproutText).toContain('3 次')
    await page.screenshot({ path: join(REPORT_DIR, 'mobile-sprout-daily-brief.png') })

    // 切走再回来，当天不再重复播报
    await page.locator('.tabbar button').filter({ hasText: '勋章' }).first().click()
    await page.waitForTimeout(800)
    await page.locator('.tabbar button').filter({ hasText: '打卡' }).first().click()
    await page.waitForTimeout(4_000)
    const again = (await page.locator('.sprout-bubble').first().textContent())?.trim() ?? ''
    expect(again).not.toContain('天打卡 3 次')
  }, 240_000)
})
