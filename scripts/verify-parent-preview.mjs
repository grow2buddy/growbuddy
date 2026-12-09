/**
 * 家长试看 5 分钟：端到端验收。
 * 用法：node scripts/verify-parent-preview.mjs
 */
import { chromium } from 'playwright-core'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const OUT = join(process.cwd(), '.screenshots', 'theme')
const URL = 'http://localhost:5180/'
const KEY = 'growbuddy:data:v1'
const today = new Date().toISOString().slice(0, 10)

async function openFragmentShop(page) {
  await page.getByTestId('tab-rewards').click()
  await page.waitForTimeout(400)
  await page.getByTestId('shop-theme-world').click()
  await page.waitForTimeout(600)
}

async function seed(page, extra) {
  // 首屏数据是异步落盘的，等 children 出现再写，否则种子会被应用初始化覆盖
  await page.waitForFunction(
    (key) => {
      const s = JSON.parse(localStorage.getItem(key) ?? '{}')
      return Array.isArray(s.children) && s.children.length > 0
    },
    KEY,
    { timeout: 15000 }
  )
  await page.evaluate(
    ({ key, today, extra }) => {
      const store = JSON.parse(localStorage.getItem(key) ?? '{}')
      if (!store.children) return
      store.fragmentStates = store.children.map((child) => ({
        childId: child.id,
        owned: { 'block-world': ['block-world.01', 'block-world.02', 'block-world.03'] },
        energyDate: today,
        energyEarned: 5,
        energySpent: 0,
        pity: {},
        generic: 2,
        themeId: 'default',
        ...extra
      }))
      localStorage.setItem(key, JSON.stringify(store))
    },
    { key: KEY, today, extra }
  )
}

async function main() {
  await mkdir(OUT, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined })
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(String(e)))

  const theme = () => page.evaluate(() => document.documentElement.dataset.theme ?? '(none)')

  await page.goto(URL, { waitUntil: 'networkidle' })
  await seed(page, {})
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  await openFragmentShop(page)
  console.log('步骤1 只集 3 张，主题 =', await theme())
  await page.screenshot({ path: join(OUT, '09-parent-preview-entry.png'), fullPage: true })

  await page.getByText('家长试看 5 分钟').first().click()
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(OUT, '10-parent-pin.png') })

  // 先输错一位看提示，再输对
  for (const d of ['9', '9', '9', '9']) await page.getByTestId(`pin-key-${d}`).click()
  await page.waitForTimeout(900)
  await page.screenshot({ path: join(OUT, '11-parent-pin-error.png') })
  for (const d of ['1', '2', '3', '4']) await page.getByTestId(`pin-key-${d}`).click()
  await page.waitForTimeout(1200)

  console.log('步骤2 输入 PIN 后主题 =', await theme())
  const state = await page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key) ?? '{}')
    return s.fragmentStates?.[0] ?? null
  }, KEY)
  const until = state?.parentPreviewUntil
  console.log('步骤3 parentPreviewUntil =', until, '剩余分钟 ≈', until ? ((until - Date.now()) / 60000).toFixed(1) : '-')
  console.log('步骤4 未消耗碎片：装备字段 =', state?.themeId, '碎片数 =', state?.owned?.['block-world']?.length, JSON.stringify(state).slice(0, 200))
  await page.screenshot({ path: join(OUT, '12-parent-preview-shop.png'), fullPage: true })

  await page.getByTestId('tab-home').click()
  await page.waitForTimeout(700)
  await page.screenshot({ path: join(OUT, '13-parent-preview-home.png') })

  // 步骤5：把到期时间拨到过去，模拟 5 分钟走完
  await seed(page, { parentPreviewThemeId: 'block-world', parentPreviewUntil: Date.now() - 1000 })
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  console.log('步骤5 到期后主题 =', await theme())
  await page.screenshot({ path: join(OUT, '14-parent-preview-expired.png') })

  // 步骤6：手动结束
  await openFragmentShop(page)
  await page.getByText('家长试看 5 分钟').first().click()
  await page.waitForTimeout(300)
  for (const d of ['1', '2', '3', '4']) await page.getByTestId(`pin-key-${d}`).click()
  await page.waitForTimeout(900)
  console.log('步骤6 再次开启主题 =', await theme())
  await page.getByText(/结束试看/).first().click()
  await page.waitForTimeout(700)
  console.log('步骤7 手动结束后主题 =', await theme())

  await browser.close()
  console.log('screenshots ->', OUT)
  console.log('console errors:', errors.length ? errors.join('\n') : 'none')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})