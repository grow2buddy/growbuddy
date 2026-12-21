#!/usr/bin/env node
/**
 * 把点景素材的白底抠成透明：借 Electron 里的 Chromium 做 canvas 抠像，
 * 再用 Chromium 的 webp 编码（这条路保 alpha；本机 ffmpeg 的 libwebp 会丢 alpha）。
 *
 * 用法：node scripts/key-sprites.mjs
 */
import { readFile, writeFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const ROOT = process.cwd()
const REF = join(ROOT, 'docs', 'assets', 'moon', 'ref2')
const OUT = join(ROOT, 'src', 'renderer', 'public', 'moon', 'scene')
const NAMES = [
  'mark-gate',
  'mark-tower',
  'mark-obs',
  'mark-palace',
  'mark-light',
  'mark-stele',
  'mark-pine',
  'mark-fall',
  'range-a',
  'range-b',
  'item-boat',
  'item-fish',
  'item-leaf',
  'item-butterfly',
  'item-butterfly-blue',
  'pet-xiaonian'
]
/** 山石（peak-a / peak-c）不走这里：白底泛洪会把整座山吃空，
 *  产物由 ffmpeg 直接导成不透明 webp（scale=900 后 q:v 82），见 docs/同一轮月亮下-落地说明.md */
const WIDTH = 900

/** 逐张宽度：远山横披要宽，河上小物件要小 */
const WIDTHS = { 'range-a': 1680, 'range-b': 1680, 'pet-xiaonian': 520 }
/** 抠像阈值：默认给点景用（白底 240 起透明），小物件与坡岸按实测底色泛洪 */
const THRESHOLD = {
  'item-boat': [0, 6],
  'item-fish': [0, 6],
  'item-leaf': [0, 6],
  'item-butterfly': [0, 6],
  'item-butterfly-blue': [0, 6],
  'pet-xiaonian': [0, 6]
}
/** 少数素材的源图不在 ref2 里，单独指路 */
const KEEP = new Set(['pet-xiaonian'])
const SOURCE = { 'ridge-b': ['ref', 'ridge-b-v2'], 'peak-a': ['ref', 'peak-a-v2'], 'peak-c': ['ref', 'peak-c'] }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const userDataDir = await mkdtemp(join(tmpdir(), 'gb-key-'))
  const app = await _electron.launch({
    args: [join(ROOT, 'out', 'main', 'index.js')],
    env: { ...process.env, BKHZD_USER_DATA: userDataDir, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' }
  })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  await sleep(1200)

  // 可以只跑一张：node scripts/key-sprites.mjs pet-xiaonian
  const list = process.argv[2] ? NAMES.filter((item) => item === process.argv[2]) : NAMES
  for (const name of list) {
    const [refDir, fileStem] = SOURCE[name] ?? ['ref2', name]
    const b64 = (await readFile(join(ROOT, 'docs', 'assets', 'moon', refDir, `${fileStem}.png`))).toString('base64')
    const width = WIDTHS[name] ?? (name.startsWith('range-') ? 1680 : name.startsWith('item-') ? 460 : WIDTH)
    const [edge, span] = THRESHOLD[name] ?? [240, 22]
    const keep = KEEP.has(name)
    const dataUrl = await page.evaluate(
      async ({ b64, width, edge, span, keep }) => {
        const bin = atob(b64)
        const bytes = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i)
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
        const scale = Math.min(width / bitmap.width, 1)
        const w = Math.round(bitmap.width * scale)
        const h = Math.round(bitmap.height * scale)
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        ctx.drawImage(bitmap, 0, 0, w, h)
        // 自带 alpha 的素材（生成时就给了透明底）不用抠，只缩尺寸再编码
        if (keep) return canvas.toDataURL('image/webp', 0.92)
        const img = ctx.getImageData(0, 0, w, h)
        const d = img.data
        const lumaAt = (x, y) => {
          const i = (y * w + x) * 4
          return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        }
        if (!edge) {
          // 小物件走"从四边泛洪"：只有跟画布边缘连通的水彩纸底才吃掉，
          // 物件内部的浅色（鱼肚、船帆）外面有深色轮廓拦着，不会被误删
          const patch = Math.max(4, Math.round(Math.min(w, h) * 0.05))
          let sum = 0
          let n = 0
          for (const [cx, cy] of [
            [0, 0],
            [w - patch, 0],
            [0, h - patch],
            [w - patch, h - patch]
          ]) {
            for (let y = cy; y < cy + patch; y += 1) {
              for (let x = cx; x < cx + patch; x += 1) {
                sum += lumaAt(x, y)
                n += 1
              }
            }
          }
          const bgLuma = sum / n
          const limit = bgLuma - 16
          const mask = new Uint8Array(w * h)
          const stack = []
          for (let x = 0; x < w; x += 1) {
            stack.push(x, 0, x, h - 1)
          }
          for (let y = 0; y < h; y += 1) {
            stack.push(0, y, w - 1, y)
          }
          while (stack.length) {
            const y = stack.pop()
            const x = stack.pop()
            if (x < 0 || y < 0 || x >= w || y >= h) continue
            const p = y * w + x
            if (mask[p]) continue
            if (lumaAt(x, y) < limit) continue
            mask[p] = 1
            stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1)
          }
          // 边缘羽化：紧挨透明区的一圈给半透明，避免刀切感
          const alpha = new Uint8Array(w * h)
          for (let y = 0; y < h; y += 1) {
            for (let x = 0; x < w; x += 1) {
              const p = y * w + x
              if (mask[p]) {
                alpha[p] = 0
                continue
              }
              // 被物件轮廓围住的纸白（湿画法的浅浅水痕）也要吃掉
              if (lumaAt(x, y) > bgLuma - 6) {
                alpha[p] = 0
                continue
              }
              let touch = 0
              for (let dy = -1; dy <= 1; dy += 1) {
                for (let dx = -1; dx <= 1; dx += 1) {
                  const nx = x + dx
                  const ny = y + dy
                  if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
                  if (mask[ny * w + nx]) touch += 1
                }
              }
              alpha[p] = touch >= 5 ? 90 : touch >= 2 ? 170 : 255
            }
          }
          for (let p = 0; p < w * h; p += 1) {
            const i = p * 4
            const a = alpha[p] / 255
            if (a > 0.05 && a < 0.98) {
              d[i] = Math.min(255, Math.round(d[i]))
            }
            d[i + 3] = alpha[p]
          }
          ctx.putImageData(img, 0, 0)
          return canvas.toDataURL('image/webp', 0.9)
        }
        let cut = edge
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i]
          const g = d[i + 1]
          const b = d[i + 2]
          const luma = 0.299 * r + 0.587 * g + 0.114 * b
          // cut 以上全透明，cut - span 以下全留，中间线性过渡
          let a = (cut - luma) / span
          a = a < 0 ? 0 : a > 1 ? 1 : a
          // 反预乘：把半透明像素里混进去的白底剥掉，边缘才不会留白边
          if (a > 0.02 && a < 0.99) {
            d[i] = Math.max(0, Math.min(255, Math.round((r - 255 * (1 - a)) / a)))
            d[i + 1] = Math.max(0, Math.min(255, Math.round((g - 255 * (1 - a)) / a)))
            d[i + 2] = Math.max(0, Math.min(255, Math.round((b - 255 * (1 - a)) / a)))
          }
          d[i + 3] = Math.round(a * 255)
        }
        ctx.putImageData(img, 0, 0)
        return canvas.toDataURL('image/webp', 0.88)
      },
      { b64, width, edge, span, keep }
    )
    const buf = Buffer.from(dataUrl.split(',')[1], 'base64')
    await writeFile(join(OUT, `${name}.webp`), buf)
    console.log(`[key] ${name}.webp ${Math.round(buf.length / 1024)}KB`)
  }

  await app.close()
}

await main()
