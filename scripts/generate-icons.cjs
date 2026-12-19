/* 生成应用图标：SVG -> 多尺寸 PNG -> Windows ICO（PNG 压缩条目）
 * 使用本机 Edge + playwright-core 渲染，无任何外部图片素材。
 * 运行：node scripts/generate-icons.cjs
 */
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright-core')

const ROOT = path.resolve(__dirname, '..')
const SVG_PATH = path.join(ROOT, 'build', 'icon.svg')
const PNG_DIR = path.join(ROOT, 'build', 'icons')
const ICO_PATH = path.join(ROOT, 'build', 'icon.ico')
const ALERT_ICO_PATH = path.join(ROOT, 'build', 'icon-alert.ico')
const PNG_SIZES = [16, 24, 32, 48, 64, 128, 256, 512, 1024]
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]

const EDGE_CANDIDATES = [
  process.env.EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].filter(Boolean)

function findEdge() {
  const found = EDGE_CANDIDATES.find((p) => fs.existsSync(p))
  if (!found) throw new Error('未找到 Microsoft Edge，可设置 EDGE_PATH 环境变量')
  return found
}

function makeIco(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)

  const entries = []
  let offset = 6 + images.length * 16
  for (const { size, data } of images) {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size >= 256 ? 0 : size, 0)
    entry.writeUInt8(size >= 256 ? 0 : size, 1)
    entry.writeUInt8(0, 2)
    entry.writeUInt8(0, 3)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(data.length, 8)
    entry.writeUInt32LE(offset, 12)
    entries.push(entry)
    offset += data.length
  }

  return Buffer.concat([header, ...entries, ...images.map((item) => item.data)])
}

;(async () => {
  const svg = fs.readFileSync(SVG_PATH, 'utf8')
  fs.mkdirSync(PNG_DIR, { recursive: true })

  const browser = await chromium.launch({ executablePath: findEdge(), headless: true })
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 })

  const rendered = new Map()
  for (const size of PNG_SIZES) {
    const markup = svg
      .replace(/width="1024"/, `width="${size}"`)
      .replace(/height="1024"/, `height="${size}"`)
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(
      `<style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}svg{display:block}</style>${markup}`,
      { waitUntil: 'load' }
    )
    const data = await page.locator('svg').screenshot({ omitBackground: true })
    fs.writeFileSync(path.join(PNG_DIR, `icon-${size}.png`), data)
    rendered.set(size, data)
    console.log(`png ${size}x${size}`)
  }

  const ico = makeIco(ICO_SIZES.map((size) => ({ size, data: rendered.get(size) })))
  fs.writeFileSync(ICO_PATH, ico)
  console.log(`ico ${ICO_SIZES.join('/')} -> build/icon.ico`)

  // 托盘提醒图标：狐狸头像右下角加一个红点，小尺寸下也能看清
  const alertRendered = new Map()
  for (const size of PNG_SIZES) {
    const dot = Math.max(5, Math.round(size * 0.3))
    const ring = Math.max(1, Math.round(size * 0.06))
    const markup = svg.replace(/width="1024"/, `width="${size}"`).replace(/height="1024"/, `height="${size}"`)
    await page.setViewportSize({ width: size, height: size })
    await page.setContent(
      `<style>
        html,body{margin:0;padding:0;background:transparent;overflow:hidden}
        .wrap{position:relative;width:${size}px;height:${size}px}
        svg{display:block}
        .dot{position:absolute;right:0;bottom:0;width:${dot}px;height:${dot}px;border-radius:50%;
          background:#ff5a4f;border:${ring}px solid #fff;box-sizing:border-box;
          box-shadow:0 0 ${Math.max(1, Math.round(size * 0.05))}px rgba(0,0,0,.25)}
      </style><div class="wrap">${markup}<i class="dot"></i></div>`,
      { waitUntil: 'load' }
    )
    const data = await page.locator('.wrap').screenshot({ omitBackground: true })
    fs.writeFileSync(path.join(PNG_DIR, `icon-alert-${size}.png`), data)
    alertRendered.set(size, data)
    console.log(`alert png ${size}x${size}`)
  }

  const alertIco = makeIco(ICO_SIZES.map((size) => ({ size, data: alertRendered.get(size) })))
  fs.writeFileSync(ALERT_ICO_PATH, alertIco)
  console.log(`ico ${ICO_SIZES.join('/')} -> build/icon-alert.ico`)

  // electron-builder 通用图标入口（512 PNG）
  fs.copyFileSync(path.join(PNG_DIR, 'icon-512.png'), path.join(ROOT, 'build', 'icon.png'))
  // Linux 托盘只能用 PNG，提醒态同样补一份顶层 512 PNG
  fs.copyFileSync(path.join(PNG_DIR, 'icon-alert-512.png'), path.join(ROOT, 'build', 'icon-alert.png'))

  await browser.close()
})().catch((err) => {
  console.error(err)
  process.exit(1)
})
