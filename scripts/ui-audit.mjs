#!/usr/bin/env node
/**
 * UI 一致性体检（只读）
 * ---------------------------------
 * 扫描渲染层样式，把「令牌外的裸数值」统计出来，用于每次改 UI 前后对照。
 * 用法：node scripts/ui-audit.mjs [--top 15]
 *
 * 只做统计，不改文件；口径见 docs/ui-style-guide.md。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = process.cwd()
const STYLE_DIR = join(ROOT, 'src', 'renderer', 'src', 'styles')

/** 允许的档位：新代码只该用这些值（令牌或等价裸值） */
const SCALE = {
  radius: [0, 8, 10, 12, 14, 16, 18, 22, 24, 30, 38, 40, 99, 999],
  fontSize: [8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 14, 15, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 44, 48]
}

/** 分段：1–6px 是描边/细节，30px+ 是展示字/装饰，这两段不按正文档位管 */
const isDetail = (v) => v > 0 && v <= 6
const isDisplay = (v) => v >= 30

const offScale = (list, kind) =>
  list.filter((v) => (kind === 'radius' ? !isDetail(v) : !isDetail(v) && !isDisplay(v)) && !SCALE[kind].includes(v))

const args = process.argv.slice(2)
const topArg = args.indexOf('--top')
const TOP = topArg >= 0 ? Number(args[topArg + 1]) || 15 : 15

function files(dir) {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.css'))
    .map((name) => ({ name, path: join(dir, name) }))
}

function pxValues(css, prop) {
  const re = new RegExp(`${prop}\\s*:\\s*(\\d+(?:\\.\\d+)?)px`, 'g')
  const out = []
  let m
  while ((m = re.exec(css))) out.push(Number(m[1]))
  return out
}

function countBy(list) {
  const map = new Map()
  for (const item of list) map.set(item, (map.get(item) ?? 0) + 1)
  return [...map.entries()].sort((a, b) => b[1] - a[1])
}

const rows = []
const totals = { radius: [], fontSize: [], shadow: new Set(), color: new Set(), weight: [] }
let shadowDecls = 0
let shadowTokens = 0
let radiusTokens = 0

for (const file of files(STYLE_DIR)) {
  const css = readFileSync(file.path, 'utf8')
  const radius = pxValues(css, 'border-radius')
  const fontSize = pxValues(css, 'font-size')
  const shadows = [...css.matchAll(/box-shadow\s*:\s*([^;]+);/g)].map((m) => m[1].trim())
  const colors = [...css.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase())
  const weights = [...css.matchAll(/font-weight\s*:\s*([^;]+);/g)].map((m) => m[1].trim())

  totals.radius.push(...radius)
  totals.fontSize.push(...fontSize)
  shadows.forEach((s) => totals.shadow.add(s))
  colors.forEach((c) => totals.color.add(c))
  totals.weight.push(...weights)

  radiusTokens += [...css.matchAll(/border-radius\s*:\s*([^;]+);/g)].filter((m) => /var\(--r-(10|12|14|16|18|22|24|30|pill|sm|md|lg|xl)\)/.test(m[1])).length

  for (const s of shadows) {
    shadowDecls++
    if (/^var\(--shadow-[a-z0-9-]+\)$/.test(s)) shadowTokens++
  }

  const offRadius = offList(radius, 'radius')
  const offFont = offList(fontSize, 'fontSize')

  rows.push({
    file: relative(ROOT, file.path),
    radius: radius.length,
    offRadius: offRadius.length,
    font: fontSize.length,
    offFont: offFont.length,
    shadow: shadows.length,
    offExamples: [...new Set([...offRadius.map((v) => `r${v}`), ...offFont.map((v) => `f${v}`)])].slice(0, 6)
  })
}

function offList(list, kind) {
  return list.filter(
    (v) => (kind === 'radius' ? !isDetail(v) : !isDetail(v) && !isDisplay(v)) && !SCALE[kind].includes(v)
  )
}
const sum = (list) => list.reduce((a, b) => a + b, 0)
const offRadiusAll = offList(totals.radius, 'radius')
const offFontAll = offList(totals.fontSize, 'fontSize')

console.log('=== UI 一致性体检 ===')
console.log(`样式文件：${rows.length} 个`)
console.log(
  `圆角：${totals.radius.length} 处，档位外 ${offRadiusAll.length} 处（${pct(offRadiusAll.length, totals.radius.length)}），去重值 ${new Set(totals.radius).size}`
)
console.log(
  `字号：${totals.fontSize.length} 处，档位外 ${offFontAll.length} 处（${pct(offFontAll.length, totals.fontSize.length)}），去重值 ${new Set(totals.fontSize).size}`
)
console.log(`圆角走令牌：${radiusTokens} 处（--r-* / --r-pill）`)
console.log(
  `阴影：${shadowDecls} 处声明，走令牌 ${shadowTokens} 处（${pct(shadowTokens, shadowDecls)}），写法 ${totals.shadow.size} 种`
)
console.log(`颜色字面量：${totals.color.size} 种`)
console.log(`字重写法：${[...new Set(totals.weight)].join(' / ')}`)

if (offRadiusAll.length) console.log(`\n圆角离档：${topList(offRadiusAll)}`)
if (offFontAll.length) console.log(`字号离档：${topList(offFontAll)}`)

console.log(`\n--- 离档最多的 ${TOP} 个文件 ---`)
rows
  .filter((r) => r.offRadius + r.offFont > 0)
  .sort((a, b) => b.offRadius + b.offFont - (a.offRadius + a.offFont))
  .slice(0, TOP)
  .forEach((r) => {
    console.log(
      `${String(r.offRadius + r.offFont).padStart(4)} 处  ${r.file}  (圆角 ${r.offRadius}/${r.radius}，字号 ${r.offFont}/${r.font})${
        r.offExamples.length ? '  ' + r.offExamples.join(' ') : ''
      }`
    )
  })

function pct(a, b) {
  return b ? `${Math.round((a / b) * 100)}%` : '0%'
}
function topList(list) {
  return countBy(list)
    .slice(0, 12)
    .map(([v, n]) => `${v}px×${n}`)
    .join('  ')
}
