/**
 * 把固件启动器图标（home_icon.c）还原成两张对照图，用来确认终端「应用页」的
 * 成长伙伴磁贴上到底能看见什么。不依赖硬件、不需要跑 LVGL。
 *
 *   node scripts/preview-home-icon.cjs
 *
 * 读取的数组支持两种写法：I1（1 位图，bit=1 是房子形状）和 A8（0xFF 是房子形状）。
 * 输出：%TEMP%\gb-home-icon-preview.png —— 左「原来的 I1：实心黑底 + 白房子」，
 * 右「改成 A8 后：只有房子，磁贴底色透出来」。
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const zlib = require('node:zlib')

const SRC = path.join(__dirname, '..', 'hardware', 'firmware', 'gb-terminal', 'main', 'home_icon.c')
const text = fs.readFileSync(SRC, 'utf8')
const isA8 = /LV_COLOR_FORMAT_A8/.test(text)
const W = Number(text.match(/\.(?:header\.)?w\s*=\s*(\d+)/)?.[1] ?? 64)
const H = Number(text.match(/\.(?:header\.)?h\s*=\s*(\d+)/)?.[1] ?? 64)
const STRIDE = Number(text.match(/\.(?:header\.)?stride\s*=\s*(\d+)/)?.[1] ?? (isA8 ? W : (W + 7) >> 3))

const body = text.slice(text.indexOf('home_icon_map[] = {'), text.indexOf('};'))
const bytes = [...body.matchAll(/0x([0-9a-fA-F]{2})/g)].map((m) => parseInt(m[1], 16))
if (bytes.length < STRIDE * H) throw new Error(`像素数据不足：${bytes.length} < ${STRIDE * H}`)

/** 房子（前景）像素判定：A8 看 alpha > 127，I1 看那一位 */
function isInk(x, y) {
  if (isA8) return bytes[y * STRIDE + x] > 127
  return ((bytes[y * STRIDE + (x >> 3)] >> (7 - (x & 7))) & 1) === 1
}

const SCALE = 4
const PAD = 16
const LABEL = 10
const TILE = W * SCALE + PAD * 2
const OUT_W = TILE * 2 + PAD * 3
const OUT_H = TILE + PAD * 2

const canvas = Buffer.alloc(OUT_W * OUT_H * 3, 0xff)

function put(x, y, rgb) {
  if (x < 0 || y < 0 || x >= OUT_W || y >= OUT_H) return
  const at = (y * OUT_W + x) * 3
  canvas[at] = rgb[0]
  canvas[at + 1] = rgb[1]
  canvas[at + 2] = rgb[2]
}

/** 左：照原样画（黑底 + 白房子），磁贴底色从 icon 区域外露出来 */
function drawTiles(offsetX, withPlate) {
  const originX = offsetX + PAD
  const originY = PAD + LABEL
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const ink = isInk(x, y)
      let rgb
      if (withPlate) rgb = ink ? [255, 255, 255] : [0, 0, 0]
      else rgb = ink ? [0, 0, 0] : [255, 255, 255]
      for (let dy = 0; dy < SCALE; dy += 1) {
        for (let dx = 0; dx < SCALE; dx += 1) put(originX + x * SCALE + dx, originY + y * SCALE + dy, rgb)
      }
    }
  }
}

drawTiles(PAD, true)
drawTiles(TILE + PAD * 2, false)

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const payload = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(payload) >>> 0)
  return Buffer.concat([len, payload, crc])
}

function crc32(buf) {
  let c = ~0
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i]
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return ~c
}

const raw = Buffer.alloc((OUT_W * 3 + 1) * OUT_H)
for (let y = 0; y < OUT_H; y += 1) {
  raw[y * (OUT_W * 3 + 1)] = 0
  canvas.copy(raw, y * (OUT_W * 3 + 1) + 1, y * OUT_W * 3, (y + 1) * OUT_W * 3)
}

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(OUT_W, 0)
ihdr.writeUInt32BE(OUT_H, 4)
ihdr[8] = 8
ihdr[9] = 2

const file = path.join(os.tmpdir(), 'gb-home-icon-preview.png')
fs.writeFileSync(file, Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0))
]))
console.log(`${isA8 ? 'A8' : 'I1'} ${W}x${H} -> ${file}`)
