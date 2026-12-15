#!/usr/bin/env node
/**
 * 生成「古诗脱稿背诵」演示素材：
 *   1. 手机端进古诗页 → 选《静夜思》→ 录音 → 90 分以上过关 + 逐条明细
 *   2. 返回列表 → 全部 / 还没背 / 已背过 三个选项卡 + 学段筛选
 *   3. 换一段背错的录音 → 不及格 + 漏字 / 读错 / 没读准 三类明细
 *
 * 前置条件：
 *   1. npm run build
 *   2. npm run server:build
 *   3. npm run build:mobile
 *   4. pwsh -NoProfile -File scripts/make-poem-demo-audio.ps1   （合成两段朗读样例）
 *   5. 在带图形会话的 Windows 桌面执行（Electron 需要可见窗口）
 *
 * 说明：演示服务器读 server/.env 里的腾讯云 SOE 密钥，录音由 Chromium 的
 * --use-file-for-fake-audio-capture 送进麦克风，走的是真实评测链路。
 *
 * 输出：docs/assets/demo/mobile-poem-eval.{gif,mp4}
 *       docs/assets/demo/mobile-poem-board.{gif,mp4}
 *       docs/assets/demo/mobile-poem-miss.{gif,mp4}
 */
import { spawn } from 'node:child_process'
import { createReadStream, existsSync, readdirSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { _electron, chromium } from 'playwright-core'

const ROOT = process.cwd()
const OUT_DIR = join(ROOT, 'docs', 'assets', 'demo')
const AUDIO_DIR = join(ROOT, 'scripts', 'demo-audio')
const FRAME_INTERVAL = 125
const GIF_MAX_BYTES = 3 * 1024 * 1024
const MP4_MAX_BYTES = 2 * 1024 * 1024
const SERVER_PORT = 8811
const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`
const WEB_PORT = 5211
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`
const DEMO_EMAIL = 'parent@example.com'
const DEMO_PASSWORD = 'growbuddy123'
const POEM_TITLE = '静夜思'

const SCENES = ['mobile-poem-eval', 'mobile-poem-board', 'mobile-poem-miss']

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
      .screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 8000 })
      .catch(() => undefined)
      .finally(() => {
        inflight = null
      })
  }, FRAME_INTERVAL)

  return {
    async stop() {
      stopped = true
      clearInterval(timer)
      if (inflight) {
        await Promise.race([inflight, new Promise((resolvePromise) => setTimeout(resolvePromise, 10_000))])
      }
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

/** 手机端演示数据：沿用手机演示脚本的种子数据，保证首页有打卡项 */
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
    ['habit_rule_toys', 'toys', '🧸', '玩具没收', '收进玩具箱', 1]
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
      id: 'h_poem_socks',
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
    }
  ]
  return fixture
}

/** 演示服务器需要腾讯云密钥：从 server/.env 读取，避免把密钥写进脚本 */
async function loadServerEnv() {
  const file = join(ROOT, 'server', '.env')
  if (!existsSync(file)) {
    throw new Error('缺少 server/.env，演示服务器拿不到腾讯云 SOE 密钥')
  }
  const env = {}
  for (const line of (await readFile(file, 'utf8')).split(/\r?\n/)) {
    const text = line.trim()
    if (!text || text.startsWith('#')) continue
    const at = text.indexOf('=')
    if (at <= 0) continue
    env[text.slice(0, at).trim()] = text.slice(at + 1).trim()
  }
  if (!env.SOE_SECRET_ID || !env.SOE_SECRET_KEY || !env.SOE_APP_ID) {
    throw new Error('server/.env 里缺少 SOE_SECRET_ID / SOE_SECRET_KEY / SOE_APP_ID')
  }
  return env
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
    if (!existsSync(path) || url.pathname === '/' || url.pathname.endsWith('/')) {
      path = join(dir, 'index.html')
    }
    res.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream' })
    createReadStream(path).pipe(res)
  })
  return new Promise((resolvePromise) => server.listen(WEB_PORT, '127.0.0.1', () => resolvePromise(server)))
}

/**
 * playwright-core 的版本号未必和本机缓存里的浏览器代际一致，
 * 所以按目录扫一遍已下载的 Chromium，优先用完整版 chrome.exe（对 fake audio 支持更好）。
 */
function resolveChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) {
    return { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
  }
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'ms-playwright') : null
  ].filter(Boolean)

  for (const root of roots) {
    if (!existsSync(root)) continue
    const dirs = readdirSync(root, { withFileTypes: true })
      .filter((item) => item.isDirectory())
      .map((item) => item.name)
    // headless shell 截图更快也不会卡，优先；完整 Chrome 作兜底
    const shells = dirs.filter((name) => name.startsWith('chromium_headless_shell-')).sort().reverse()
    for (const name of shells) {
      const candidate = join(root, name, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')
      if (existsSync(candidate)) return { executablePath: candidate }
    }
    const full = dirs.filter((name) => name.startsWith('chromium-')).sort().reverse()
    for (const name of full) {
      for (const relative of [
        ['chrome-win64', 'chrome.exe'],
        ['chrome-win', 'chrome.exe']
      ]) {
        const candidate = join(root, name, ...relative)
        if (existsSync(candidate)) return { executablePath: candidate }
      }
    }
  }
  return {}
}

/** 用指定朗读音频喂给麦克风，音频回环播放，够录满一次背诵 */
async function launchPhone(audioFile) {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-audio-capture=${audioFile.replace(/\\/g, '/')}`,
      '--autoplay-policy=no-user-gesture-required'
    ],
    ...resolveChromiumExecutable()
  })
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN'
  })
  await context.grantPermissions(['microphone'], { origin: WEB_URL })
  return { browser, context }
}

async function main() {
  for (const [label, path] of [
    ['out/main/index.js', join(ROOT, 'out', 'main', 'index.js')],
    ['server/dist/server/src/index.js', join(ROOT, 'server', 'dist', 'server', 'src', 'index.js')],
    ['dist-mobile/index.html', join(ROOT, 'dist-mobile', 'index.html')],
    ['scripts/demo-audio/poem-correct.wav', join(AUDIO_DIR, 'poem-correct.wav')],
    ['scripts/demo-audio/poem-wrong.wav', join(AUDIO_DIR, 'poem-wrong.wav')]
  ]) {
    if (!existsSync(path)) throw new Error(`缺少 ${label}，请先按文件头的前置条件准备`)
  }
  const serverEnv = await loadServerEnv()
  await mkdir(OUT_DIR, { recursive: true })

  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-poem-demo-'))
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
  let phone = null
  try {
    server = spawn('node', [join(ROOT, 'server', 'dist', 'server', 'src', 'index.js')], {
      cwd: join(ROOT, 'server'),
      windowsHide: true,
      env: {
        ...process.env,
        ...serverEnv,
        PORT: String(SERVER_PORT),
        HOST: '127.0.0.1',
        DATA_DIR: serverDataDir,
        SESSION_SECRET: 'growbuddy-poem-demo-secret',
        ALLOW_REGISTRATION: '1'
      }
    })
    await waitForHealth()
    console.log(`[demo] 演示服务器已启动：${SERVER_URL}（腾讯云 SOE 已启用）`)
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

    await desktop.setViewportSize({ width: 1280, height: 800 })
    const task = desktop.locator('.task-card').first()
    const homeDeadline = Date.now() + 30_000
    while (Date.now() < homeDeadline) {
      if (await task.isVisible().catch(() => false)) break
      await desktop.waitForTimeout(200)
    }
    await desktop.waitForTimeout(700)

    // 电脑端：注册家庭并生成 6 位配对码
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
    if (!pinVisible) throw new Error('家长模式 PIN 面板未出现')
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

    // ---------- 第一段：正确朗读 -> 过关 + 明细 ----------
    phone = await launchPhone(join(AUDIO_DIR, 'poem-correct.wav'))
    const page = await phone.context.newPage()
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
    await page.locator('.pair-card input[type="url"]').fill(SERVER_URL)
    await page.locator('.pair-code-input').fill(code)
    await page.waitForTimeout(400)
    await page.getByRole('button', { name: '开始配对' }).click()
    await page.locator('.activity-grid').waitFor({ state: 'visible', timeout: 40_000 })
    await page.waitForTimeout(1200)

    // 场景一：进入古诗页 -> 选诗 -> 录音 -> 自动打分（90 分以上过关）
    await recordScene('mobile-poem-eval', async () => {
      await page.locator('.poem-entry').click()
      await page.locator('.poem-screen').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(1400)
      await page.locator('.poem-bands.is-band .poem-band').filter({ hasText: '低年级' }).first().click()
      await page.waitForTimeout(900)
      const card = page.locator('.poem-card').filter({ hasText: POEM_TITLE }).first()
      await card.scrollIntoViewIfNeeded()
      await page.waitForTimeout(700)
      await card.click()
      await page.locator('.poem-mic').waitFor({ state: 'visible', timeout: 8_000 })
      await page.waitForTimeout(1200)
      await page.locator('.poem-mic').click()
      await page.locator('.poem-mic.is-stop').waitFor({ state: 'visible', timeout: 8_000 })
      await page.waitForTimeout(11500)
      await page.locator('.poem-mic.is-stop').click()
      await page.locator('.poem-result').first().waitFor({ state: 'visible', timeout: 70_000 })
      await page.waitForTimeout(1400)
      await page.evaluate(() => window.scrollTo({ top: 260, behavior: 'smooth' }))
      await page.waitForTimeout(1500)
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
      await page.waitForTimeout(1300)
    })

    // 场景二：回到首页再进古诗页，切换「全部 / 还没背 / 已背过」与学段
    await recordScene('mobile-poem-board', async () => {
      await page.locator('.poem-close').click()
      await page.locator('.poem-entry').waitFor({ state: 'visible', timeout: 8_000 })
      await page.waitForTimeout(1400)
      await page.locator('.poem-entry').click()
      await page.locator('.poem-bands.is-status').waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(1600)
      await page.locator('.poem-bands.is-status .poem-band').filter({ hasText: '还没背' }).first().click()
      await page.waitForTimeout(1400)
      await page.locator('.poem-bands.is-status .poem-band').filter({ hasText: '已背过' }).first().click()
      await page.waitForTimeout(1800)
      await page.locator('.poem-bands.is-status .poem-band').filter({ hasText: '全部' }).first().click()
      await page.waitForTimeout(900)
      await page.locator('.poem-bands.is-band .poem-band').filter({ hasText: '中年级' }).first().click()
      await page.waitForTimeout(1200)
      await page.locator('.poem-bands.is-band .poem-band').filter({ hasText: '全部学段' }).first().click()
      await page.waitForTimeout(1200)
    })

    // 记下配对信息，第二段换录音时直接注入，不再走一遍配对
    const mobileConfig = await page.evaluate(() => localStorage.getItem('growbuddy-mobile:config'))
    const reciteLogs = await page.evaluate(() => localStorage.getItem('growbuddy.poemRecite.v1') ?? '{}')
    await phone.browser.close()
    phone = null

    // ---------- 第二段：背错的录音 -> 不及格 + 漏字/读错明细 ----------
    phone = await launchPhone(join(AUDIO_DIR, 'poem-wrong.wav'))
    const context2 = phone.context
    const injected = { config: mobileConfig, logs: reciteLogs }
    await context2.addInitScript((payload) => {
      if (payload.config) localStorage.setItem('growbuddy-mobile:config', payload.config)
      if (payload.logs) localStorage.setItem('growbuddy.poemRecite.v1', payload.logs)
    }, injected)
    const page2 = await context2.newPage()
    page2.on('pageerror', (error) => console.log('[demo] 手机页面错误：', error.message))

    const recordScene2 = async (name, actions) => {
      console.log(`[demo] 录制 ${name}`)
      const capture = startCapture(page2, scenes[name])
      try {
        await actions()
      } finally {
        durations[name] = await capture.stop()
      }
    }

    await page2.goto(WEB_URL, { waitUntil: 'domcontentloaded' })
    await page2.locator('.poem-entry').waitFor({ state: 'visible', timeout: 30_000 })
    await page2.waitForTimeout(1000)

    await recordScene2('mobile-poem-miss', async () => {
      await page2.locator('.poem-entry').click()
      await page2.locator('.poem-screen').waitFor({ state: 'visible', timeout: 10_000 })
      await page2.waitForTimeout(1200)
      const card = page2.locator('.poem-card').filter({ hasText: POEM_TITLE }).first()
      await card.scrollIntoViewIfNeeded()
      await page2.waitForTimeout(600)
      await card.click()
      await page2.locator('.poem-mic').waitFor({ state: 'visible', timeout: 8_000 })
      await page2.waitForTimeout(1000)
      await page2.locator('.poem-hint-btn').click().catch(() => undefined)
      await page2.waitForTimeout(1600)
      await page2.locator('.poem-hint-btn').click().catch(() => undefined)
      await page2.waitForTimeout(900)
      await page2.locator('.poem-mic').click()
      await page2.locator('.poem-mic.is-stop').waitFor({ state: 'visible', timeout: 8_000 })
      await page2.waitForTimeout(10000)
      await page2.locator('.poem-mic.is-stop').click()
      await page2.locator('.poem-result').first().waitFor({ state: 'visible', timeout: 70_000 })
      await page2.waitForTimeout(1600)
      await page2.evaluate(() => window.scrollTo({ top: 300, behavior: 'smooth' }))
      await page2.waitForTimeout(2000)
      await page2.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
      await page2.waitForTimeout(1500)
    })
  } finally {
    if (phone) await phone.browser.close().catch(() => undefined)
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
  console.log(`[demo] 古诗背诵演示已输出到 ${OUT_DIR}`)
}

main().catch((error) => {
  console.error('[demo] 生成失败：', error.message)
  console.error('[demo] 请确认已执行 npm run build、npm run server:build、npm run build:mobile，并先跑过 scripts/make-poem-demo-audio.ps1。')
  process.exit(1)
})
