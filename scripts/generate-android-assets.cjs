/* 生成 Android 图标与启动图：复用 build/icon.svg，用本机 Edge + playwright-core 渲染
 * 运行：node scripts/generate-android-assets.cjs（先执行 npx cap add android）
 */
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright-core')

const ROOT = path.resolve(__dirname, '..')
const SVG_PATH = path.join(ROOT, 'build', 'icon.svg')
const RES = path.join(ROOT, 'android', 'app', 'src', 'main', 'res')
const BG = '#fff7ec'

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

function html(svg, { background, logoRatio, round }) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: transparent; overflow: hidden; }
    .wrap {
      width: 100%; height: 100%; background: ${background};
      display: flex; align-items: center; justify-content: center;
      ${round ? 'border-radius: 50%; overflow: hidden;' : ''}
    }
    svg { display: block; width: ${Math.round(logoRatio * 1000) / 10}%; height: ${Math.round(logoRatio * 1000) / 10}%; }
  </style></head><body><div class="wrap">${svg}</div></body></html>`
}

;(async () => {
  if (!fs.existsSync(RES)) {
    throw new Error('未找到 android/app/src/main/res，请先执行 npx cap add android')
  }
  const svg = fs.readFileSync(SVG_PATH, 'utf8')
  const browser = await chromium.launch({ executablePath: findEdge(), headless: true })
  const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 })

  const output = async (dir, name, width, height, options) => {
    const target = path.join(RES, dir)
    if (!fs.existsSync(target)) return
    await page.setViewportSize({ width, height })
    await page.setContent(html(svg, options), { waitUntil: 'load' })
    await page.screenshot({
      path: path.join(target, name),
      omitBackground: options.background === 'transparent'
    })
  }

  const densities = [
    ['mdpi', 48],
    ['hdpi', 72],
    ['xhdpi', 96],
    ['xxhdpi', 144],
    ['xxxhdpi', 192]
  ]

  for (const [density, size] of densities) {
    // 普通图标与圆形图标：奶油色底 + 居中狐狸
    await output(`mipmap-${density}`, 'ic_launcher.png', size, size, {
      background: BG,
      logoRatio: 0.76
    })
    await output(`mipmap-${density}`, 'ic_launcher_round.png', size, size, {
      background: BG,
      logoRatio: 0.72,
      round: true
    })
    // 自适应图标前景：透明底，留出系统裁切的安全区
    const foreground = Math.round(size * 2.25)
    await output(`mipmap-${density}`, 'ic_launcher_foreground.png', foreground, foreground, {
      background: 'transparent',
      logoRatio: 0.58
    })
  }

  const splashes = [
    ['drawable', 2732, 2732],
    ['drawable-land-mdpi', 480, 320],
    ['drawable-land-hdpi', 800, 480],
    ['drawable-land-xhdpi', 1280, 720],
    ['drawable-land-xxhdpi', 1600, 960],
    ['drawable-land-xxxhdpi', 1920, 1280],
    ['drawable-port-mdpi', 320, 480],
    ['drawable-port-hdpi', 480, 800],
    ['drawable-port-xhdpi', 720, 1280],
    ['drawable-port-xxhdpi', 960, 1600],
    ['drawable-port-xxxhdpi', 1280, 1920]
  ]

  for (const [dir, width, height] of splashes) {
    const min = Math.min(width, height)
    const ratio = Math.max(0.18, Math.min(0.32, 260 / min))
    await output(dir, 'splash.png', width, height, { background: BG, logoRatio: ratio })
  }

  await browser.close()
  console.log('Android 图标与启动图已生成')
})()
