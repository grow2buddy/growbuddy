#!/usr/bin/env node
/**
 * 《同一轮月亮下》开始页（未开营状态）验收截图。
 *
 * 前置：npm run build
 * 用法：node scripts/capture-moon-portal.mjs
 * 输出：docs/assets/moon/00-开始页.png、00b-开始页-书脊.png
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const ROOT = process.cwd()
const OUT_DIR = join(ROOT, 'docs', 'assets', 'moon')

async function exitBoard(page) {
  const button = page.locator('.board-exit')
  const box = await button.boundingBox()
  if (!box) return
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(3400)
  await page.mouse.up()
  await page.locator('.board').waitFor({ state: 'detached', timeout: 10_000 }).catch(() => undefined)
}

async function waitForHome(page) {
  const tasks = page.locator('.task-card').first()
  const board = page.locator('.board')
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (await tasks.isVisible().catch(() => false)) return
    if (await board.isVisible().catch(() => false)) {
      await exitBoard(page)
      continue
    }
    await page.waitForTimeout(200)
  }
  throw new Error('等待首页超时')
}

async function shot(page, name) {
  await page.waitForTimeout(400)
  await page.locator('.toast').first().waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined)
  await page.screenshot({ path: join(OUT_DIR, `${name}.png`) })
  console.log(`[moon] 截图 ${name}.png`)
}

async function main() {
  if (!existsSync(join(ROOT, 'out', 'main', 'index.js'))) {
    throw new Error('缺少 out/main/index.js，请先执行 npm run build')
  }
  await mkdir(OUT_DIR, { recursive: true })
  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-moon-portal-'))
  const base = JSON.parse(await readFile(join(ROOT, 'e2e', 'fixtures', 'app-data.json'), 'utf8'))
  // 只去掉月亮这一套的进度，其它数据原样保留 → 页面停在「还没开始」的开始页
  const data = {
    ...base,
    epicEnrollments: (base.epicEnrollments ?? []).filter((item) => item.epicId !== 'moon'),
    epicStageRecords: (base.epicStageRecords ?? []).filter((item) => item.epicId !== 'moon')
  }
  await writeFile(join(userDataDir, 'data.json'), JSON.stringify(data), 'utf8')

  let app = null
  try {
    app = await _electron.launch({
      args: [join(ROOT, 'out', 'main', 'index.js')],
      env: {
        ...process.env,
        BKHZD_USER_DATA: userDataDir,
        ELECTRON_DISABLE_SECURITY_WARNINGS: '1'
      }
    })
    const page = await app.firstWindow()
    await page.waitForLoadState('domcontentloaded')
    await page.bringToFront().catch(() => undefined)
    await page.setViewportSize({ width: 1360, height: 900 })
    await waitForHome(page)

    await page.getByTestId('tab-epics').click()
    await page.getByTestId('epic-pack-moon').click()
    await page.locator('.moon-portal').waitFor({ state: 'visible', timeout: 20_000 })
    await page.evaluate(() => window.scrollTo(0, 0))
    await shot(page, '00-开始页')

    await page.locator('.moon-portal-shelf').scrollIntoViewIfNeeded()
    await shot(page, '00b-开始页-书脊')

    console.log('[moon] 开始页截图完成 →', OUT_DIR)
  } finally {
    if (app) await app.close().catch(() => undefined)
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        await rm(userDataDir, { recursive: true, force: true })
        break
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 300))
      }
    }
  }
}

await main()
