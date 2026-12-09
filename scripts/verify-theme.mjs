/**
 * 主题与碎片商店的视觉验收脚本：打开真实界面，逐屏截图。
 * 用法：node scripts/verify-theme.mjs
 */
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const OUT = join(process.cwd(), '.screenshots', 'theme')
const URL = 'http://localhost:5180/'
const STORAGE_KEY = 'growbuddy:data:v1'

async function openFragments(page) {
  await page.getByTestId('tab-rewards').click()
  await page.waitForTimeout(400)
  await page.getByTestId('shop-theme-world').click()
  await page.waitForTimeout(600)
}

async function main() {
  await mkdir(OUT, { recursive: true })
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })
  const errors = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('pageerror', (err) => errors.push(String(err)))

  await page.goto(URL, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)

  // 1. 默认主题首页
  await page.screenshot({ path: join(OUT, '01-home-default.png'), fullPage: false })

  // 2. 商店里新增的「主题世界」入口
  await openFragments(page)
  await page.screenshot({ path: join(OUT, '02-fragments-default.png'), fullPage: true })

  // 3. 概率公示
  const probBtn = page.getByText('查看掉落概率')
  if (await probBtn.count()) {
    await probBtn.first().click()
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(OUT, '03-probability.png') })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }

  // 4. 集齐一部分的中间态：已得 5 张，其余仍是问号
  await page.evaluate((key) => {
    const store = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (!store.children) return
    store.fragmentStates = store.children.map((child) => ({
      childId: child.id,
      owned: { 'block-world': Array.from({ length: 5 }, (_, i) => `block-world.0${i}`) },
      energyDate: new Date().toISOString().slice(0, 10),
      energyEarned: 0,
      energySpent: 0,
      pity: {},
      generic: 3,
      themeId: 'block-world'
    }))
    localStorage.setItem(key, JSON.stringify(store))
  }, STORAGE_KEY)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  await openFragments(page)
  await page.screenshot({ path: join(OUT, '04a-fragments-partial.png'), fullPage: true })

  // 5. 直接塞满碎片，验证集齐后的解锁与换装
  await page.evaluate((key) => {
    const store = JSON.parse(localStorage.getItem(key) ?? '{}')
    if (!store.children) return
    store.fragmentStates = store.children.map((child) => ({
      childId: child.id,
      owned: { 'block-world': Array.from({ length: 9 }, (_, i) => `block-world.0${i}`) },
      energyDate: new Date().toISOString().slice(0, 10),
      energyEarned: 5,
      energySpent: 0,
      pity: {},
      generic: 14,
      themeId: 'block-world'
    }))
    localStorage.setItem(key, JSON.stringify(store))
  }, STORAGE_KEY)
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)

  // 5. 方块大陆主题下的首页
  await page.screenshot({ path: join(OUT, '04-home-blockworld.png') })

  // 6. 方块大陆主题下的碎片页
  await openFragments(page)
  await page.screenshot({ path: join(OUT, '05-fragments-blockworld.png'), fullPage: true })

  // 7. 完整世界封面
  const coverBtn = page.getByText('查看完整世界')
  if (await coverBtn.count()) {
    await coverBtn.first().click()
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(OUT, '06-cover.png') })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }

  // 8. 主题下的商店页，确认没被方角与材质色打破版
  await page.getByTestId('tab-home').click()
  await page.waitForTimeout(500)
  await page.getByTestId('tab-rewards').click()
  await page.waitForTimeout(800)
  await page.screenshot({ path: join(OUT, '08-shop-blockworld.png'), fullPage: true })
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(800)
  await openFragments(page)
  await page.waitForTimeout(400)

  // 9. 换回默认世界
  const backBtn = page.getByText('回到默认世界')
  if (await backBtn.count()) {
    await backBtn.first().click()
    await page.waitForTimeout(700)
    await page.getByTestId('tab-home').click()
    await page.waitForTimeout(600)
    await page.screenshot({ path: join(OUT, '07-back-to-default.png') })
  }

  await browser.close()
  console.log('screenshots ->', OUT)
  console.log('console errors:', errors.length ? errors.join('\n') : 'none')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})