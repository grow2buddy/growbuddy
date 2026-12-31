import { existsSync } from 'fs'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { _electron, type ElectronApplication, type Page } from 'playwright-core'

const ROOT = process.cwd()
const nodeRequire = createRequire(import.meta.url)

export interface LaunchedApp {
  app: ElectronApplication
  page: Page
}

export async function makeUserDataDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'bkhzd-e2e-'))
}

/**
 * 等第一个窗口出现。
 * 不用 firstWindow()：窗口可能在 CDP 连上之前就建好，事件已经发过了，
 * firstWindow() 会一直等下一次「新建窗口」直到超时。
 */
async function firstPage(app: ElectronApplication, timeout = 60_000): Promise<Page> {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const pages = app.windows()
    if (pages.length > 0) return pages[0]
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 150))
  }
  throw new Error('electronApplication: 60s 内没有出现任何窗口')
}

/** 用独立 userData 目录启动打包前的 Electron 主进程 */
export async function launchApp(userDataDir: string): Promise<LaunchedApp> {
  const app = await _electron.launch({
    args: [join(ROOT, 'out', 'main', 'index.js')],
    env: {
      ...process.env,
      BKHZD_USER_DATA: userDataDir,
      ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
    }
  })
  const page = await firstPage(app)
  await page.waitForLoadState('domcontentloaded')
  return { app, page }
}

export async function closeApp(app: ElectronApplication): Promise<void> {
  await app.close()
}

/** 启动失败时给出可操作的提示，避免把环境问题误报成业务断言失败 */
export async function launchOrSkip(userDataDir: string, label: string): Promise<LaunchedApp> {
  try {
    return await launchApp(userDataDir)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(
      `[e2e] 无法启动 Electron（${label}）：${detail}\n` +
        '请确认已执行 npm run build，并在有图形会话的环境中运行 npm run test:ui。'
    )
  }
}

/** 等待渲染层 200ms 防抖 + 数据库事务落盘 */
export async function settle(page: Page, ms = 800): Promise<void> {
  await page.waitForTimeout(ms)
}

/**
 * 把渲染层时钟固定到当天白天（默认 10:00）并重载。
 *
 * 夜间跑 E2E 时有两类真实时段依赖：
 * - 小芽默认 21:30–07:00 静默，点击气泡会被策略丢弃；
 * - 习惯记录按 ISO 字符串切日期（UTC），00:00–08:00 会落到前一天，和本地“今日”对不上。
 * 这里只固定测试内的渲染层时钟，产品逻辑与默认策略保持原样。
 */
export async function pinDaytimeClock(page: Page, hour = 10): Promise<void> {
  const daytime = new Date()
  daytime.setHours(hour, 0, 0, 0)
  await page.clock.setFixedTime(daytime)
  await page.reload()
  await page.waitForLoadState('domcontentloaded')
}

/** 本地日期 YYYY-MM-DD，与渲染层 todayKey() 保持一致 */
export function todayKey(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * 等待首页任务卡出现。
 * v1.24 起默认落点是 GrowBuddy 聊天页，所以要先点「打卡」页签回到任务卡页面；
 * 老布局没有页签时退回直接等任务卡。自动进入成长看板时长按退出后再等。
 */
export async function waitForHome(page: Page): Promise<void> {
  const tasks = page.locator('.task-card').first()
  const board = page.locator('.board')
  const homeTab = page.getByTestId('tab-home')
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (await board.isVisible().catch(() => false)) {
      await exitDisplayBoard(page)
      continue
    }
    if (await tasks.isVisible().catch(() => false)) return
    if (await homeTab.isVisible().catch(() => false)) {
      const active = await homeTab.getAttribute('class')
      if (!active?.includes('active')) await homeTab.click().catch(() => {})
    }
    await page.waitForTimeout(200)
  }
  throw new Error('等待首页任务卡超时：页面既没有任务卡，也没有成长看板')
}

/** 长按「长按退出」按钮，回到普通界面 */
export async function exitDisplayBoard(page: Page): Promise<void> {
  const button = page.locator('.board-exit')
  const box = await button.boundingBox()
  if (!box) throw new Error('成长看板退出按钮不可见')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(3400)
  await page.mouse.up()
  await page.locator('.board').waitFor({ state: 'detached', timeout: 10_000 })
}

/** 打卡后的庆祝层会自动消失，先点掉避免挡住后续操作 */
export async function dismissCelebration(page: Page): Promise<void> {
  const overlay = page.locator('.celebration')
  if ((await overlay.count()) > 0) {
    await overlay.click({ force: true }).catch(() => {})
    await overlay.waitFor({ state: 'detached', timeout: 5_000 }).catch(() => {})
  }
}

export async function cleanup(userDataDir: string): Promise<void> {
  // 启动失败时 Electron 可能仍占用数据库文件，重试几次避免掩盖真正的失败原因
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      await rm(userDataDir, { recursive: true, force: true })
      return
    } catch {
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 300))
    }
  }
}

export function dbFileExists(userDataDir: string): boolean {
  return existsSync(join(userDataDir, 'growup.db'))
}

export function dataJsonExists(userDataDir: string): boolean {
  return existsSync(join(userDataDir, 'data.json'))
}

export async function findBackupFiles(userDataDir: string): Promise<string[]> {
  const files = await readdir(userDataDir)
  return files.filter((name) => name.startsWith('data.json.bak'))
}

export async function findBrokenDatabases(userDataDir: string): Promise<string[]> {
  const files = await readdir(userDataDir)
  return files.filter((name) => name.startsWith('growup.db.broken-'))
}

/** 把 fixture 写成旧版 data.json，用于验证首启迁移 */
export async function seedLegacyJson(userDataDir: string, fixture = 'legacy-data.json'): Promise<void> {
  const raw = await readFile(resolve(ROOT, 'e2e', 'fixtures', fixture), 'utf8')
  await writeFile(join(userDataDir, 'data.json'), raw, 'utf8')
}

/** 读取当前形状的数据 fixture 并允许就地修改 */
export async function loadFixture(fixture = 'app-data.json'): Promise<Record<string, any>> {
  const raw = await readFile(resolve(ROOT, 'e2e', 'fixtures', fixture), 'utf8')
  return JSON.parse(raw) as Record<string, any>
}

export async function seedJson(userDataDir: string, data: Record<string, unknown>): Promise<void> {
  await writeFile(join(userDataDir, 'data.json'), JSON.stringify(data), 'utf8')
}

/** 读取单表行数，用于断言全实体是否都经过真实读写 */
export function countTable(userDataDir: string, table: string): number {
  const rows = readDbRows<{ count: number }>(userDataDir, `SELECT COUNT(*) AS "count" FROM "${table}"`)
  return Number(rows[0]?.count ?? 0)
}

/** 应用关闭后直接读数据库断言落库结果 */
export function readDbRows<T = Record<string, unknown>>(
  userDataDir: string,
  sql: string,
  params: Array<string | number | null> = []
): T[] {
  const { DatabaseSync } = nodeRequire('node:sqlite') as {
    DatabaseSync: new (path: string) => {
      prepare: (sql: string) => { all: (...params: Array<string | number | null>) => unknown[] }
      close: () => void
    }
  }
  const db = new DatabaseSync(join(userDataDir, 'growup.db'))
  try {
    return db.prepare(sql).all(...params) as T[]
  } finally {
    db.close()
  }
}

/** 进入引导页创建孩子，返回后停在首页 */
export async function onboard(page: Page, name: string): Promise<void> {
  await page.getByTestId('onboarding-name').waitFor({ state: 'visible', timeout: 30_000 })
  await page.getByTestId('onboarding-name').fill(name)
  await page.getByTestId('onboarding-submit').click()
  // v1.24 起引导完成后落在 GrowBuddy 聊天页，先按 waitForHome 回到打卡页再等任务卡
  await waitForHome(page)
  await page.getByTestId('task-act_read').waitFor({ state: 'visible', timeout: 15_000 })
}

/** 输入 4 位家长 PIN */
export async function enterPin(page: Page, pin: string): Promise<void> {
  for (const digit of pin) {
    await page.getByTestId(`pin-key-${digit}`).click()
  }
}
