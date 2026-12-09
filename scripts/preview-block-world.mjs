/**
 * 开一个「已解锁方块大陆」的预览窗口，方便人工验收。
 *
 * 为什么要单独一个 profile：主题是存在 localStorage 里的，
 * 用干净的浏览器配置打开只会看到默认主题，得先把碎片集齐、主题切过去。
 * 这里用有头浏览器直接开窗口，脚本不退出、窗口就一直留着。
 *
 * 用法：node scripts/preview-block-world.mjs
 */
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const PROFILE = join(tmpdir(), 'growbuddy-preview-profile')
const URL = 'http://localhost:5180/'
const STORAGE_KEY = 'growbuddy:data:v1'

async function main() {
  await mkdir(PROFILE, { recursive: true })
  const context = await chromium.launchPersistentContext(PROFILE, {
    executablePath: process.env.CHROME_PATH || undefined,
    headless: false,
    viewport: { width: 1280, height: 880 },
    args: ['--window-size=1320,960', '--window-position=60,40']
  })
  const page = context.pages()[0] ?? (await context.newPage())
  await page.goto(URL, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)

  await page.evaluate(
    ([key, owned]) => {
      const store = JSON.parse(localStorage.getItem(key) ?? '{}')
      if (!store.children) return
      const today = new Date().toISOString().slice(0, 10)
      store.fragmentStates = store.children.map((child) => ({
        childId: child.id,
        owned: { 'block-world': owned },
        energyDate: today,
        energyEarned: 5,
        energySpent: 0,
        pity: {},
        generic: 14,
        themeId: 'block-world'
      }))
      localStorage.setItem(key, JSON.stringify(store))
    },
    [STORAGE_KEY, Array.from({ length: 9 }, (_, i) => `block-world.0${i}`)]
  )

  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1500)

  const theme = await page.evaluate(() => document.documentElement.dataset.theme)
  console.log('preview ready, theme =', theme)

  // 不关闭 context：窗口留着给用户看
  await new Promise(() => {})
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})