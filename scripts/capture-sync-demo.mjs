#!/usr/bin/env node
/**
 * 生成「云端同步服务器」演示素材：本地起一台真实中继服务器，
 * 驱动桌面端家长中心完成注册上线、生成配对码，再让一台手机设备真实配对并拉取同步清单。
 *
 * 前置条件：
 *   1. npm run build
 *   2. npm run server:build
 *   3. 在带图形会话的 Windows 桌面执行（Electron 需要可见窗口）
 *
 * 输出：docs/assets/demo/sync-connect.{gif,mp4}、sync-pair.{gif,mp4}
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const ROOT = process.cwd()
const OUT_DIR = join(ROOT, 'docs', 'assets', 'demo')
const FRAME_INTERVAL = 125
const GIF_MAX_BYTES = 3 * 1024 * 1024
const MP4_MAX_BYTES = 2 * 1024 * 1024
const SERVER_PORT = 8791
const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`
const DEMO_EMAIL = 'parent@example.com'
const DEMO_PASSWORD = 'growbuddy123'

const SCENES = ['sync-connect', 'sync-pair']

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
    child.on('error', (error) => {
      reject(new Error(`无法执行 ffmpeg：${error.message}\n请先运行 npm run fetch:ffmpeg`))
    })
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
  if (count < 4) throw new Error(`${baseName} 采集帧数过少（${count}），请确认窗口可见且应用已启动`)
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

  await encode(780)
  let gifSize = (await stat(gif)).size
  let mp4Size = (await stat(mp4)).size
  if (gifSize > GIF_MAX_BYTES || mp4Size > MP4_MAX_BYTES) {
    await encode(620)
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

async function buildSeedData() {
  const { readFile } = await import('node:fs/promises')
  const fixture = JSON.parse(await readFile(join(ROOT, 'e2e', 'fixtures', 'app-data.json'), 'utf8'))
  fixture.settings = {
    ...fixture.settings,
    display: { ...(fixture.settings.display ?? {}), enabled: false },
    ai: { ...(fixture.settings.ai ?? {}), enabled: false }
  }
  fixture.settings.assistant = { ...(fixture.settings.assistant ?? {}), enabled: false }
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

async function pairMobile(code, name) {
  const response = await fetch(`${SERVER_URL}/v1/pair`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, deviceName: name })
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || data.ok === false) throw new Error(data.error || '手机配对失败')
  return data.token
}

async function pullManifest(token) {
  const response = await fetch(`${SERVER_URL}/v1/sync/manifest`, {
    headers: { authorization: `Bearer ${token}` }
  })
  if (!response.ok) throw new Error(`同步清单拉取失败（HTTP ${response.status}）`)
}

async function main() {
  if (!existsSync(join(ROOT, 'out', 'main', 'index.js'))) {
    throw new Error('缺少 out/main/index.js，请先执行 npm run build')
  }
  if (!existsSync(join(ROOT, 'server', 'dist', 'server', 'src', 'index.js'))) {
    throw new Error('缺少 server/dist/server/src/index.js，请先执行 npm run server:build')
  }
  await mkdir(OUT_DIR, { recursive: true })

  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-sync-demo-'))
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
  const serverLogs = []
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
    server.stdout?.on('data', (chunk) => serverLogs.push(chunk.toString()))
    server.stderr?.on('data', (chunk) => serverLogs.push(chunk.toString()))
    await waitForHealth()
    console.log(`[demo] 演示服务器已启动：${SERVER_URL}`)

    const seed = await buildSeedData()
    await writeFile(join(userDataDir, 'data.json'), JSON.stringify(seed), 'utf8')
    // 演示聚焦云端中继：关闭局域网直连，让卡片状态显示「云端已连接」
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
    const page = await app.firstWindow()
    await page.waitForLoadState('domcontentloaded')
    await page.bringToFront().catch(() => undefined)
    page.on('pageerror', (error) => console.log('[demo] 页面错误：', error.message))

    const recordScene = async (name, actions) => {
      console.log(`[demo] 录制 ${name}`)
      const capture = startCapture(page, scenes[name])
      try {
        await actions()
      } finally {
        durations[name] = await capture.stop()
      }
    }

    await page.setViewportSize({ width: 1280, height: 800 })
    const task = page.locator('.task-card').first()
    const homeDeadline = Date.now() + 30_000
    while (Date.now() < homeDeadline) {
      if (await task.isVisible().catch(() => false)) break
      await page.waitForTimeout(200)
    }
    await page.waitForTimeout(700)

    // 进入家长中心 → 中转服务
    const entry = page.locator('.parent-entry')
    await page.waitForTimeout(2500)
    let pinVisible = false
    for (let attempt = 0; attempt < 3 && !pinVisible; attempt += 1) {
      const entryBox = await entry.boundingBox()
      if (entryBox) {
        await page.mouse.move(entryBox.x + entryBox.width / 2, entryBox.y + entryBox.height / 2)
        await page.waitForTimeout(200)
        await page.mouse.down()
        await page.waitForTimeout(2000)
        await page.mouse.up()
      }
      pinVisible = await page
        .locator('.pin-panel')
        .waitFor({ state: 'visible', timeout: 3000 })
        .then(() => true)
        .catch(() => false)
    }
    if (!pinVisible) throw new Error('家长模式 PIN 面板未出现')
    for (const digit of ['1', '2', '3', '4']) await page.getByTestId(`pin-key-${digit}`).click()
    await page.getByTestId('parent-panel').waitFor({ state: 'visible', timeout: 10_000 })
    await page.waitForTimeout(600)
    await page.locator('.sidebar-tab').filter({ hasText: '中转服务' }).first().click()
    await page.locator('.cloud-sync-tabs').waitFor({ state: 'visible', timeout: 10_000 })
    await page.waitForTimeout(900)

    // 场景一：注册家庭并让电脑上线
    await recordScene('sync-connect', async () => {
      await page.waitForTimeout(500)
      await page.locator('.cloud-sync-tab').filter({ hasText: '注册新家庭' }).first().click()
      await page.waitForTimeout(500)
      await page.locator('.cloud-sync-field input[type="url"]').fill(SERVER_URL)
      await page.waitForTimeout(350)
      await page.locator('.cloud-sync-field input[type="email"]').fill(DEMO_EMAIL)
      await page.waitForTimeout(350)
      await page.locator('.cloud-sync-field input[type="password"]').fill(DEMO_PASSWORD)
      await page.waitForTimeout(350)
      await page.locator('.cloud-sync-field input[type="text"]').first().fill('小满的家')
      await page.waitForTimeout(700)
      await page.locator('.cloud-sync-form button[type="submit"]').click()
      await page
        .locator('.settings-badge.ok')
        .first()
        .waitFor({ state: 'visible', timeout: 20_000 })
        .catch(() => undefined)
      await page.waitForTimeout(1500)
      await page.locator('.sidebar-tab').filter({ hasText: '设置' }).first().click()
      await page.waitForTimeout(700)
      await page.locator('.settings-nav-list button').filter({ hasText: '手机与平板' }).first().click()
      await page.locator('.mobile-link-card').first().waitFor({ state: 'visible', timeout: 10_000 })
      await page.waitForTimeout(700)
      await page.locator('.mobile-link-code').scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(1700)
    })

    // 场景二：生成配对码，手机完成配对并拉取同步清单
    await recordScene('sync-pair', async () => {
      await page.waitForTimeout(600)
      await page.locator('.mobile-link-code-side .btn-primary').click()
      await page.waitForFunction(
        () => {
          const node = document.querySelector('.mobile-link-code-value')
          return Boolean(node && /^\d{6}$/.test((node.textContent ?? '').trim()))
        },
        undefined,
        { timeout: 10_000 }
      )
      const code = (await page.locator('.mobile-link-code-value').innerText()).trim()
      await page.waitForTimeout(1400)
      await page.locator('.mobile-link-devices').scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(800)

      const mobileToken = await pairMobile(code, '小满的平板')
      await page
        .locator('.mobile-link-device')
        .filter({ hasText: '小满的平板' })
        .waitFor({ state: 'visible', timeout: 10_000 })
        .catch(() => undefined)
      await page.waitForTimeout(900)

      // 手机真实拉一次同步清单：请求经服务器中继到电脑，同时刷新最近在线时间
      await pullManifest(mobileToken)
      await page.evaluate(() => window.babyAPI?.cloudSyncRefreshDevices?.())
      await page.waitForTimeout(1600)
      await page.locator('.mobile-link-devices').scrollIntoViewIfNeeded().catch(() => undefined)
      await page.waitForTimeout(1500)
    })
  } finally {
    if (app) await app.close().catch(() => undefined)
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
  if (serverLogs.length > 0) console.log('[demo] 服务器日志摘要：', serverLogs.join('').slice(0, 600))
  await rm(userDataDir, { recursive: true, force: true }).catch(() => undefined)
  console.log(`[demo] 云端同步演示已输出到 ${OUT_DIR}`)
}

main().catch((error) => {
  console.error('[demo] 生成失败：', error.message)
  console.error('[demo] 请确认已执行 npm run build 与 npm run server:build，并在有图形会话的 Windows 桌面运行。')
  process.exit(1)
})
