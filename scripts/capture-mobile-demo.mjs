#!/usr/bin/env node
/**
 * 生成「手机与平板端」演示素材：本地起真实中继服务器与桌面端，
 * 再用 Chromium（手机视口）打开真实的手机端 Web，完成配对、打卡与习惯收拾。
 *
 * 前置条件：
 *   1. npm run build
 *   2. npm run server:build
 *   3. npm run build:mobile
 *   4. 在带图形会话的 Windows 桌面执行（Electron 需要可见窗口；手机端用 Chromium 截图）
 *
 * 输出：docs/assets/demo/mobile-pair.{gif,mp4}、mobile-home.{gif,mp4}、mobile-habits.{gif,mp4}
 */
import { spawn } from 'node:child_process'
import { createReadStream, existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { _electron, chromium } from 'playwright-core'

const ROOT = process.cwd()
const OUT_DIR = join(ROOT, 'docs', 'assets', 'demo')
const FRAME_INTERVAL = 125
const GIF_MAX_BYTES = 3 * 1024 * 1024
const MP4_MAX_BYTES = 2 * 1024 * 1024
const SERVER_PORT = 8792
const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`
const WEB_PORT = 5199
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`
const DEMO_EMAIL = 'parent@example.com'
const DEMO_PASSWORD = 'growbuddy123'

const SCENES = ['mobile-pair', 'mobile-home', 'mobile-habits']

function resolveFfmpeg() {
  const bundled = join(ROOT, 'resources', 'ffmpeg', 'ffmpeg.exe')
  return existsSync(bundled) ? bundled : 'ffmpeg'
}

const FFMPEG = resolveFfmpeg()

function runFfmpeg(args) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(FFMPEG, args, { windowsHide: true })
    let stderr = ''
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString()
      if (stderr.length > 8000) stderr = stderr.slice(-8000)
    })
    child.on('error', (error) => reject(new Error(`无法执行 ffmpeg：${error.message}`)))
    child.on('close', (code) => {
      if (code === 0) resolvePromise()
      else reject(new Error(`ffmpeg 退出码 ${code}\n${stderr}`))
    })
  })
}

async function frameCount(dir) {
  const files = await readdir(dir)
  return files.filter((name) => /^frame_\d{5}\.jpg$/.test(name)).length
}

async function encodeScene(framesDir, baseName, durationSec) {
  const count = await frameCount(framesDir)
  if (count < 4) throw new Error(`${baseName} 采集帧数过少（${count}），请确认手机页面已打开`)
  const fps = Math.min(8, Math.max(1, Math.round((count / durationSec) * 10) / 10))
  const input = join(framesDir, 'frame_%05d.jpg')
  const mp4 = join(OUT_DIR, `${baseName}.mp4`)
  const gif = join(OUT_DIR, `${baseName}.gif`)

  const encode = async (width) => {
    await runFfmpeg([
      '-y', '-framerate', String(fps), '-i', input,
      '-vf', `scale=${width}:-2:flags=lanczos`, '-r', String(fps),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', mp4
    ])
    await runFfmpeg([
      '-y', '-framerate', String(fps), '-i', input,
      '-vf', `scale=${width}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=192[p];[b][p]paletteuse`,
      '-loop', '0', gif
    ])
  }

  await encode(360)
  let gifSize = (await stat(gif)).size
  let mp4Size = (await stat(mp4)).size
  if (gifSize > GIF_MAX_BYTES || mp4Size > MP4_MAX_BYTES) {
    await encode(300)
    gifSize = (await stat(gif)).size
    mp4Size = (await stat(mp4)).size
  }
  return { count, fps, gifSize, mp4Size }
}

function startCapture(page, dir) {
  let index = 0
  let stopped = false
  let inflight = null
  const startedAt = Date.now()
  const timer = setInterval(() => {
    if (stopped || inflight) return
    const file = join(dir, `frame_${String(++index).padStart(5, '0')}.jpg`)
    inflight = page
      .screenshot({ path: file, type: 'jpeg', quality: 82 })
      .catch(() => undefined)
      .finally(() => {
        inflight = null
      })
  }, FRAME_INTERVAL)

  return {
    async stop() {
      stopped = true
      clearInterval(timer)
      if (inflight) await inflight
      return (Date.now() - startedAt) / 1000
    }
  }
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function todayKey() {
  const now = new Date()
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** 手机端演示数据：fixture + 习惯提醒清单，让「收拾」页有待修复项 */
async function buildSeedData() {
  const fixture = JSON.parse(await readFile(join(ROOT, 'e2e', 'fixtures', 'app-data.json'), 'utf8'))
  const now = Date.now()
  const today = todayKey()
  const iso = (ms) => new Date(ms).toISOString()
  fixture.settings = {
    ...fixture.settings,
    display: { ...(fixture.settings.display ?? {}), enabled: false },
    ai: { ...(fixture.settings.ai ?? {}), enabled: false },
    habit: {
      enabled: true,
      dailyLimit: 3,
      civilDailyLimit: 9,
      autoApproveProof: true,
      photoRetentionDays: 7,
      showPhotoToChild: true,
      rooms: ['玄关', '客厅', '卧室', '书桌', '卫生间', '厨房']
    }
  }
  fixture.settings.assistant = { ...(fixture.settings.assistant ?? {}), enabled: false }
  const presets = [
    ['habit_rule_socks', 'socks', '🧦', '袜子乱丢', '把袜子放进脏衣篮', 1],
    ['habit_rule_shoes', 'shoes', '👟', '鞋子乱放', '把鞋摆回鞋架', 1],
    ['habit_rule_trash', 'trash', '🗑️', '垃圾没进桶', '捡起来丢进垃圾桶', 2],
    ['habit_rule_toys', 'toys', '🧸', '玩具没收', '收进玩具箱', 1],
    ['habit_rule_desk', 'desk', '📚', '桌面凌乱', '清空桌面，只留学习用品', 2],
    ['habit_rule_dishes', 'dishes', '🍚', '碗筷不收', '把碗放进水槽', 1]
  ]
  fixture.habitRules = presets.map(([id, sceneId, icon, title, expectedAction, weight], index) => ({
    id,
    sceneId,
    icon,
    title,
    expectedAction,
    weight,
    deductMedals: weight,
    repeatThreshold: 3,
    repairWindowHours: 12,
    enabled: true,
    sort: index,
    createdAt: iso(now - 30 * 86_400_000),
    updatedAt: iso(now - 30 * 86_400_000)
  }))
  fixture.habitObservations = [
    {
      id: 'h_mobile_socks',
      childId: 'c1',
      ruleId: 'habit_rule_socks',
      kind: 'reminder',
      sceneId: 'socks',
      title: '袜子乱丢',
      expectedAction: '把袜子放进脏衣篮',
      weight: 1,
      at: iso(now - 25 * 60_000),
      date: today,
      location: '客厅',
      note: '沙发下面一双',
      status: 'pending_repair',
      repairDeadline: iso(now + 11 * 3_600_000),
      childVisible: true,
      source: 'desktop',
      createdAt: iso(now - 25 * 60_000),
      updatedAt: iso(now - 25 * 60_000)
    },
    {
      id: 'h_mobile_toys',
      childId: 'c1',
      ruleId: 'habit_rule_toys',
      kind: 'reminder',
      sceneId: 'toys',
      title: '玩具没收',
      expectedAction: '收进玩具箱',
      weight: 1,
      at: iso(now - 15 * 60_000),
      date: today,
      location: '客厅',
      status: 'pending_repair',
      repairDeadline: iso(now + 11 * 3_600_000),
      childVisible: true,
      source: 'desktop',
      createdAt: iso(now - 15 * 60_000),
      updatedAt: iso(now - 15 * 60_000)
    }
  ]
  return fixture
}

async function waitForHealth(deadlineMs = 20_000) {
  const started = Date.now()
  while (Date.now() - started < deadlineMs) {
    try {
      const response = await fetch(`${SERVER_URL}/health`)
      if (response.ok) return
    } catch {
      // 服务器还没起来，继续等
    }
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 300))
  }
  throw new Error('本地演示服务器启动超时：/health 未返回正常')
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4'
}

/** 伺服 dist-mobile，让手机端 Web 以真实构建产物运行 */
function serveMobileWeb() {
  const dir = join(ROOT, 'dist-mobile')
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', WEB_URL)
    let path = join(dir, decodeURIComponent(url.pathname))
    if (!path.startsWith(dir)) {
      res.writeHead(403).end()
      return
    }
    if (!existsSync(path) || url.pathname === '/' || url.pathname.endsWith('/')) path = join(dir, 'index.html')
    res.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream' })
    createReadStream(path).pipe(res)
  })
  return new Promise((resolvePromise) => server.listen(WEB_PORT, '127.0.0.1', () => resolvePromise(server)))
}

/** playwright-core 未绑定浏览器时，优先使用本机已下载的 Chromium，避免重复下载 */
function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) {
    return { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
  }
  const local = process.env.LOCALAPPDATA
  if (!local) return {}
  const candidates = [
    join(local, 'ms-playwright', 'chromium_headless_shell-1255', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'),
    join(local, 'ms-playwright', 'chromium-1255', 'chrome-win64', 'chrome.exe'),
    join(local, 'ms-playwright', 'chromium-1217', 'chrome-win', 'chrome.exe')
  ]
  const found = candidates.find((item) => existsSync(item))
  return found ? { executablePath: found } : {}
}

async function main() {
  if (!existsSync(join(ROOT, 'out', 'main', 'index.js'))) {
    throw new Error('缺少 out/main/index.js，请先执行 npm run build')
  }
  if (!existsSync(join(ROOT, 'server', 'dist', 'server', 'src', 'index.js'))) {
    throw new Error('缺少 server/dist/server/src/index.js，请先执行 npm run server:build')
  }
  if (!existsSync(join(ROOT, 'dist-mobile', 'index.html'))) {
    throw new Error('缺少 dist-mobile/index.html，请先执行 npm run build:mobile')
  }
  await mkdir(OUT_DIR, { recursive: true })

  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-mobile-demo-'))
  const serverDataDir = join(userDataDir, 'server-data')
  const framesRoot = join(userDataDir, 'frames')
  const scenes = {}
  for (const name of SCENES) {
    scenes[name] = join(framesRoot, name)
    await mkdir(scenes[name], { recursive: true })
  }
  await mkdir(serverDataDir, { recursive: true })

  const durations = {}
  let app = null
  let server = null
  let web = null
  let browser = null
  try {
    server = spawn('node', [join(ROOT, 'server', 'dist', 'server', 'src', 'index.js')], {
      cwd: join(ROOT, 'server'),
      windowsHide: true,
      env: {
        ...process.env,
        PORT: String(SERVER_PORT),
        HOST: '127.0.0.1',
        DATA_DIR: serverDataDir,
        SESSION_SECRET: 'growbuddy-demo-secret-2026',
        ALLOW_REGISTRATION: '1'
      }
    })
    await waitForHealth()
    console.log(`[demo] 演示服务器已启动：${SERVER_URL}`)
    web = await serveMobileWeb()
    console.log(`[demo] 手机端 Web 已启动：${WEB_URL}`)

    await writeFile(join(userDataDir, 'data.json'), JSON.stringify(await buildSeedData()), 'utf8')
    await writeFile(
      join(userDataDir, 'cloud-sync.json'),
      JSON.stringify({
        enabled: false,
        serverUrl: '',
        familyId: '',
        email: '',
        deviceId: '',
        deviceToken: '',
        deviceName: '家里的电脑',
        lanEnabled: false
      }),
      'utf8'
    )

    app = await _electron.launch({
      args: [join(ROOT, 'out', 'main', 'index.js')],
      env: {
        ...process.env,
        BKHZD_USER_DATA: userDataDir,
        BKHZD_DEMO_CAPTURE: '1',
        ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
      }
    })
    const desktop = await app.firstWindow()
    await desktop.waitForLoadState('domcontentloaded')
    await desktop.bringToFront().catch(() => undefined)
    desktop.on('pageerror', (error) => console.log('[demo] 桌面页面错误：', error.message))

    await desktop.setViewportSize({ width: 1280, height: 800 })
    const task = desktop.locator('.task-card').first()
    const homeDeadline = Date.now() + 30_000
    while (Date.now() < homeDeadline) {
      if (await task.isVisible().catch(() => false)) break
      await desktop.waitForTimeout(200)
    }
    await desktop.waitForTimeout(700)

    // 电脑端：注册家庭并上线，生成 6 位配对码
    const entry = desktop.locator('.parent-entry')
    await desktop.waitForTimeout(2500)
    let pinVisible = false
    for (let attempt = 0; attempt < 3 && !pinVisible; attempt += 1) {
      const entryBox = await entry.boundingBox()
      if (entryBox) {
        await desktop.mouse.move(entryBox.x + entryBox.width / 2, entryBox.y + entryBox.height / 2)
        await desktop.waitForTimeout(200)
        await desktop.mouse.down()
        await desktop.waitForTimeout(2000)
        await desktop.mouse.up()
      }
      pinVisible = await desktop
        .locator('.pin-panel')
        .waitFor({ state: 'visible', timeout: 3000 })
        .then(() => true)
        .catch(() => false)
    }
    if (!pinVisible) {
      await mkdir(join(ROOT, '.screenshots'), { recursive: true })
      await desktop.screenshot({ path: join(ROOT, '.screenshots', 'mobile-debug.png') }).catch(() => undefined)
      throw new Error('家长模式 PIN 面板未出现')
    }
    for (const digit of ['1', '2', '3', '4']) await desktop.getByTestId(`pin-key-${digit}`).click()
    await desktop.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 10_000 })
    await desktop.waitForTimeout(600)
    await desktop.locator('.sidebar-tab').filter({ hasText: '中转服务' }).first().click()
    await desktop.locator('.cloud-sync-tabs').waitFor({ state: 'visible', timeout: 10_000 })
    await desktop.waitForTimeout(700)
    await desktop.locator('.cloud-sync-tab').filter({ hasText: '注册新家庭' }).first().click()
    await desktop.locator('.cloud-sync-field input[type="url"]').fill(SERVER_URL)
    await desktop.locator('.cloud-sync-field input[type="email"]').fill(DEMO_EMAIL)
    await desktop.locator('.cloud-sync-field input[type="password"]').fill(DEMO_PASSWORD)
    await desktop.locator('.cloud-sync-field input[type="text"]').first().fill('小满的家')
    await desktop.locator('.cloud-sync-form button[type="submit"]').click()
    await desktop.locator('.settings-badge.ok').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => undefined)
    await desktop.waitForTimeout(900)
    await desktop.locator('.sidebar-tab').filter({ hasText: '设置' }).first().click()
    await desktop.waitForTimeout(700)
    await desktop.locator('.settings-nav-list button').filter({ hasText: '手机与平板' }).first().click()
    await desktop.locator('.mobile-link-card').first().waitFor({ state: 'visible', timeout: 10_000 })
    await desktop.waitForTimeout(700)
    await desktop.locator('.mobile-link-code-side .btn-primary').click()
    await desktop.waitForFunction(
      () => {
        const node = document.querySelector('.mobile-link-code-value')
        return Boolean(node && /^\d{6}$/.test((node.textContent ?? '').trim()))
      },
      undefined,
      { timeout: 10_000 }
    )
    const code = (await desktop.locator('.mobile-link-code-value').innerText()).trim()
    console.log(`[demo] 配对码已生成：${code}`)

    // 手机端：Chromium 手机视口，真实配对并同步
    browser = await chromium.launch({ headless: true, ...resolveChromiumExecutable() })
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: 'zh-CN'
    })
    const page = await context.newPage()
    page.on('pageerror', (error) => console.log('[demo] 手机页面错误：', error.message))

    const recordScene = async (name, actions) => {
      console.log(`[demo] 录制 ${name}`)
      const capture = startCapture(page, scenes[name])
      try {
        await actions()
      } finally {
        durations[name] = await capture.stop()
      }
    }

    await page.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page.locator('.pair-card').waitFor({ state: 'visible', timeout: 20_000 })
    await page.waitForTimeout(900)

    // 场景一：填服务器地址与配对码，配对成功进入首页
    await recordScene('mobile-pair', async () => {
      await page.locator('.pair-card input[type="url"]').fill('')
      await page.waitForTimeout(300)
      await page.locator('.pair-card input[type="url"]').fill(SERVER_URL)
      await page.waitForTimeout(600)
      await page.locator('.pair-code-input').fill(code)
      await page.waitForTimeout(900)
      await page.getByRole('button', { name: '开始配对' }).click()
      await page.locator('.activity-grid').waitFor({ state: 'visible', timeout: 40_000 })
      await page.waitForTimeout(1800)
    })

    // 场景二：首页浏览与一次真实打卡
    await recordScene('mobile-home', async () => {
      await page.waitForTimeout(1200)
      await page.evaluate(() => window.scrollTo({ top: 240, behavior: 'smooth' }))
      await page.waitForTimeout(1100)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
      await page.waitForTimeout(1000)
      const first = page.locator('.activity-grid button').first()
      await first.scrollIntoViewIfNeeded()
      await page.waitForTimeout(600)
      await first.click()
      await page.waitForTimeout(2200)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
      await page.waitForTimeout(1200)
    })

    // 场景三：收拾页，查看待修复清单并完成一次修复
    await recordScene('mobile-habits', async () => {
      await page.locator('.tabbar button').filter({ hasText: '收拾' }).first().click()
      await page.locator('.habits-screen').waitFor({ state: 'visible', timeout: 15_000 })
      await page.waitForTimeout(1600)
      const item = page.locator('.habits-list > li').filter({ hasText: '袜子乱丢' }).first()
      await item.scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(1200)
      const repairButton = item.getByRole('button', { name: '我修好了' })
      if (!(await repairButton.isVisible().catch(() => false))) {
        await mkdir(join(ROOT, '.screenshots'), { recursive: true })
        await page.screenshot({ path: join(ROOT, '.screenshots', 'mobile-habits-debug.png') }).catch(() => undefined)
        console.log('[demo] 收拾页文本：', (await page.locator('body').innerText()).slice(0, 500))
      }
      await repairButton.click()
      await page.waitForTimeout(2000)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
      await page.waitForTimeout(1200)
      await page.locator('.tabbar button').filter({ hasText: '设置' }).first().click()
      await page.waitForTimeout(1800)
    })
  } finally {
    if (browser) await browser.close().catch(() => undefined)
    if (app) await app.close().catch(() => undefined)
    if (web) web.close()
    if (server) {
      server.kill()
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 300))
    }
  }

  for (const name of SCENES) {
    const result = await encodeScene(scenes[name], name, durations[name] ?? 1)
    console.log(
      `[demo] ${name}.gif ${(result.gifSize / 1024).toFixed(0)} KB · ${name}.mp4 ${(
        result.mp4Size / 1024
      ).toFixed(0)} KB（${result.count} 帧 / ${result.fps}fps）`
    )
  }
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined)
  console.log(`[demo] 手机端演示已输出到 ${OUT_DIR}`)
}

main().catch((error) => {
  console.error('[demo] 生成失败：', error.message)
  console.error('[demo] 请确认已执行 npm run build、npm run server:build 与 npm run build:mobile。')
  process.exit(1)
})
