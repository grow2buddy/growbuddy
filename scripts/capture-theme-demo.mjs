/**
 * 生成「方块大陆主题」演示视频（MP4 + GIF）。
 *
 * 依赖：dev server（npm run dev:web，端口 5180）与内置 ffmpeg。
 * 用法：node scripts/capture-theme-demo.mjs
 * 输出：docs/assets/demo/theme-block-world.mp4 / .gif
 *
 * 剧本（真机录屏，无剪辑拼接）：
 *   默认世界 → 商店主题世界 3/9 → 挖一次看开箱动效 → 家长试看 5 分钟（输 PIN）
 *   → 孩子端切成方块大陆 → 回到商店看倒计时 → 结束试看回到默认世界
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const ROOT = process.cwd()
const OUT_DIR = join(ROOT, 'docs', 'assets', 'demo')
const URL = 'http://localhost:5180/'
const KEY = 'growbuddy:data:v1'
const today = new Date().toISOString().slice(0, 10)
const FFMPEG = existsSync(join(ROOT, 'resources', 'ffmpeg', 'ffmpeg.exe'))
  ? join(ROOT, 'resources', 'ffmpeg', 'ffmpeg.exe')
  : 'ffmpeg'

const wait = (page, ms) => page.waitForTimeout(ms)

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFMPEG, args, { windowsHide: true })
    let stderr = ''
    child.stderr.on('data', (c) => {
      stderr += c.toString()
      if (stderr.length > 8000) stderr = stderr.slice(-8000)
    })
    child.on('error', (e) => reject(new Error(`无法执行 ffmpeg：${e.message}`)))
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new Error(`ffmpeg 退出码 ${code}\n${stderr}`))
    )
  })
}

/** 只集 3 张：主题没解锁，但矿能给满，方便演示开箱 */
async function seedPartial(page) {
  await page.waitForFunction(
    (key) => Array.isArray(JSON.parse(localStorage.getItem(key) ?? '{}').children),
    KEY,
    { timeout: 20000 }
  )
  await page.evaluate(
    ({ key, today }) => {
      const store = JSON.parse(localStorage.getItem(key) ?? '{}')
      store.fragmentStates = store.children.map((child) => ({
        childId: child.id,
        owned: { 'block-world': ['block-world.00', 'block-world.01', 'block-world.02'] },
        energyDate: today,
        energyEarned: 5,
        energySpent: 0,
        pity: {},
        generic: 2,
        themeId: 'default'
      }))
      localStorage.setItem(key, JSON.stringify(store))
    },
    { key: KEY, today }
  )
  await page.reload({ waitUntil: 'networkidle' })
  await wait(page, 1500)
}

async function openThemeShop(page) {
  await page.getByTestId('tab-rewards').click()
  await wait(page, 600)
  await page.getByTestId('shop-theme-world').click()
  await wait(page, 900)
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  const videoDir = await mkdtemp(join(tmpdir(), 'gb-theme-demo-'))
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })

  // 先在不开录制的上下文里把存档种好，再把 storageState 交给录制上下文。
  // 否则「种存档 → 刷新」会把开场动画录进去，成片前 10 秒全是启动页。
  const seedContext = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const seedPage = await seedContext.newPage()
  await seedPage.goto(URL, { waitUntil: 'networkidle' })
  await seedPage.waitForTimeout(1200)
  await seedPartial(seedPage)
  const storageState = await seedContext.storageState()
  await seedContext.close()

  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState,
    recordVideo: { dir: videoDir, size: { width: 1280, height: 900 } }
  })
  const page = await context.newPage()
  const started = Date.now()

  // 录屏从建页就开始，启动动画会被一起录进去。这里量出「首屏可用」的时间点，
  // 编码时用 -ss 剪掉，成片第一帧就是打卡首页。
  const readyStart = Date.now()
  await page.goto(URL, { waitUntil: 'networkidle' })
  await page.waitForSelector('[data-testid^="task-"]', { timeout: 60000 })
  const bootOffsetSec = (Date.now() - readyStart) / 1000
  await wait(page, 1200)

  // 1. 默认世界（对照）
  await wait(page, 900)

  // 2. 商店 → 主题世界：3/9，未集齐
  await openThemeShop(page)
  await wait(page, 1500)

  // 3. 挖一次，看开箱动效与结果
  const dig = page.getByText('挖掘一次').first()
  if (await dig.count()) {
    await dig.click()
    await wait(page, 2000)
    // 开箱结果弹窗，看过之后关掉再继续
    await page.keyboard.press('Escape')
    await wait(page, 700)
  }

  // 4. 家长试看：点按钮 → 输 PIN → 主题切换
  await page.getByText('家长试看 5 分钟').first().click()
  await wait(page, 700)
  for (const d of ['1', '2', '3', '4']) {
    await page.getByTestId(`pin-key-${d}`).click()
    await wait(page, 200)
  }
  await wait(page, 900)

  // 5. 孩子端首页：方块大陆质感
  await page.getByTestId('tab-home').click()
  await wait(page, 2200)

  // 6. 回商店看倒计时与结束入口
  await openThemeShop(page)
  await wait(page, 1400)
  const stop = page.getByText(/结束试看/).first()
  if (await stop.count()) {
    await stop.click()
    await wait(page, 1000)
  }

  // 7. 收尾：回到默认世界
  await page.getByTestId('tab-home').click()
  await wait(page, 1600)

  const durationSec = (Date.now() - started) / 1000
  console.log(`启动耗时 ${bootOffsetSec.toFixed(1)}s，录制 ${durationSec.toFixed(1)}s`)
  const video = page.video()
  await page.close()
  await context.close()
  await browser.close()
  const webm = await video.path()
  console.log(`录制完成：${durationSec.toFixed(1)}s -> ${webm}`)

  const mp4 = join(OUT_DIR, 'theme-block-world.mp4')
  const gif = join(OUT_DIR, 'theme-block-world.gif')
  const palette = join(videoDir, 'palette.png')

  // 录屏起点比 goto 早一点，实测按「首屏可用耗时 + 0.8s」剪，正好落在首页淡入之后
  const seek = ['-ss', String(Math.max(0, bootOffsetSec + 0.8).toFixed(2))]

  await runFfmpeg([
    '-y',
    ...seek,
    '-i',
    webm,
    '-vf',
    'fps=12,scale=1280:-2:flags=lanczos',
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-crf',
    '32',
    '-preset',
    'slow',
    '-movflags',
    '+faststart',
    '-an',
    mp4
  ])
  await runFfmpeg(['-y', ...seek, '-i', webm, '-vf', 'fps=5,scale=460:-1:flags=lanczos,palettegen=max_colors=64', palette])
  await runFfmpeg([
    '-y',
    ...seek,
    '-i',
    webm,
    '-i',
    palette,
    '-lavfi',
    'fps=5,scale=460:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=none',
    gif
  ])

  for (const file of [mp4, gif]) {
    const s = await stat(file)
    console.log(`输出 ${file}  ${(s.size / 1024).toFixed(0)} KB`)
  }
  await rm(videoDir, { recursive: true, force: true })
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})