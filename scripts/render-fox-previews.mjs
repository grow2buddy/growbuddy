#!/usr/bin/env node
/**
 * 生成小狐狸模型多角度渲染预览图（复用 PetViewer 光照配置）。
 * 启动一个临时静态服务器托管 art/fox/，用 Playwright Chromium（SwiftShader 软渲染，
 * 不依赖 GPU）加载 render.html?angle=N 并截取 1024×1024 画布。
 *
 * 用法： node scripts/render-fox-previews.mjs
 * 输出： art/fox/screenshots/preview-angle-{0,90,180,270}.png
 */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, readdirSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'
import { chromium } from 'playwright-core'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const ART = join(ROOT, 'art', 'fox')
const ANGLES = [0, 90, 180, 270]

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
  '.css': 'text/css; charset=utf-8'
}

function startStaticServer(root) {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      try {
        let urlPath = decodeURIComponent(req.url.split('?')[0])
        if (urlPath === '/') urlPath = '/render.html'
        const filePath = normalize(join(root, urlPath))
        if (!filePath.startsWith(normalize(root))) {
          res.writeHead(403); res.end('forbidden'); return
        }
        if (!existsSync(filePath)) { res.writeHead(404); res.end('not found'); return }
        const data = await readFile(filePath)
        res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' })
        res.end(data)
      } catch (e) {
        res.writeHead(500); res.end(String(e))
      }
    })
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

function pickChromium() {
  const root = join(process.env.LOCALAPPDATA || join(process.env.USERPROFILE, 'AppData', 'Local'), 'ms-playwright')
  if (!existsSync(root)) return null
  // 取版本号最大的 chromium-xxxx（非 headless_shell）
  const dirs = readdirSync(root)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))
  for (const d of dirs) {
    const candidates = [join(root, d, 'chrome-win', 'chrome.exe'), join(root, d, 'chrome-win64', 'chrome.exe')]
    for (const c of candidates) if (existsSync(c)) return c
  }
  return null
}

async function main() {
  const server = await startStaticServer(ART)
  const port = server.address().port
  const base = `http://127.0.0.1:${port}`

  const exe = pickChromium()
  console.log('chromium:', exe || '(playwright default)')
  const browser = await chromium.launch({
    executablePath: exe || undefined,
    headless: true,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--ignore-gpu-blocklist',
      '--enable-webgl',
      '--disable-dev-shm-usage'
    ]
  })
  const context = await browser.newContext({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 })
  const page = await context.newPage()

  for (const angle of ANGLES) {
    const url = `${base}/render.html?angle=${angle}`
    await page.goto(url, { waitUntil: 'load' })
    const ok = await page.waitForFunction(
      () => window.__foxRendered || window.__foxError,
      null,
      { timeout: 30000 }
    ).catch(() => null)
    const err = await page.evaluate(() => window.__foxError || null)
    if (err) {
      console.error(`angle ${angle} 渲染失败:`, err)
      continue
    }
    const out = join(ART, 'screenshots', `preview-angle-${angle}.png`)
    await page.locator('#c').screenshot({ path: out })
    console.log(`saved angle ${angle}: ${out}`)
  }

  await browser.close()
  server.close()
  console.log('done')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
