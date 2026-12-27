/**
 * 《同一轮月亮下》素材压缩脚本
 *
 * 把 public/moon 下的 webp 按显示尺寸重编码，去掉冗余分辨率，降低首屏解码与内存占用。
 * 压缩前的原图不保留本地副本（docs/moon-art-backup 已于 2026-12-27 清理）；
 * 需要原图时从 git 历史取：`git show 84a9003^:src/renderer/public/moon/scene/<文件名>`。
 *
 * 流程：先在 stage 暂存区产出压缩图（避开 public 下被句柄占用的文件），
 * 再把 stage 里的图 copy 回 public 目录；原地写失败的图记为未替换并打印出来。
 *
 * 用法：
 *   node scripts/moon-art-compress.mjs scene   # 只压场景图
 *   node scripts/moon-art-compress.mjs people  # 只压人物立绘
 *   node scripts/moon-art-compress.mjs all     # 全部
 */
import { readdirSync, statSync, readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync } from 'node:fs'
import { join, basename } from 'node:path'
import sharp from 'sharp'

const ROOT = join(process.cwd(), 'src', 'renderer', 'public', 'moon')
const STAGE = join(process.cwd(), 'docs', 'moon-art-backup', 'stage')

/** 各目录的重编码参数：最长边与 webp 质量 */
const GROUPS = {
  // 长卷场景：点景 ~120px、远山 ~600px、峰 ~150px，取最长边 640 足够，质量 72
  scene: { dir: join(ROOT, 'scene'), key: 'scene', maxEdge: 640, quality: 72, threshold: 60 * 1024 },
  // 人物立绘：显示 92×112，2x 屏 184×224，最长边 224，质量 75
  people: { dir: join(ROOT, 'people'), key: 'people', maxEdge: 224, quality: 75, threshold: 40 * 1024 },
  // 格封面：列表小图，最长边 240
  moments: { dir: join(ROOT, 'moments'), key: 'moments', maxEdge: 240, quality: 74, threshold: 50 * 1024 },
  // 小年形态：小窗展示，最长边 240
  xiaonian: { dir: join(ROOT, 'xiaonian'), key: 'xiaonian', maxEdge: 240, quality: 74, threshold: 50 * 1024 }
}

function stageDir(cfg) {
  return join(STAGE, cfg.key)
}

async function encodeOne(file, cfg) {
  const meta = await sharp(file).metadata()
  const buf = readFileSync(file)
  const before = buf.length
  const shrink = Math.min(meta.width ?? 1, meta.height ?? 1) > cfg.maxEdge
  const out = await sharp(buf)
    .resize(shrink ? cfg.maxEdge : null, shrink ? cfg.maxEdge : null, {
      fit: 'inside',
      withoutEnlargement: true
    })
    .webp({ quality: cfg.quality, effort: 6 })
    .toBuffer()
  return { before, after: out.length, buf: out }
}

async function runGroup(key) {
  const cfg = GROUPS[key]
  if (!cfg) throw new Error(`未知分组：${key}`)
  mkdirSync(stageDir(cfg), { recursive: true })
  const files = readdirSync(cfg.dir).filter((f) => f.toLowerCase().endsWith('.webp'))
  let beforeTotal = 0
  let afterTotal = 0
  let staged = 0
  const skipped = []
  for (const f of files) {
    const file = join(cfg.dir, f)
    const st = statSync(file)
    if (st.size < cfg.threshold) {
      beforeTotal += st.size
      afterTotal += st.size
      continue
    }
    const r = await encodeOne(file, cfg)
    beforeTotal += r.before
    if (r.after < r.before) {
      // 先落 stage，不直接动 public 下的占用文件
      writeFileSync(join(stageDir(cfg), f), r.buf)
      staged += 1
      afterTotal += r.after
      console.log(`  ✓ ${f}  ${(r.before / 1024).toFixed(0)}KB → ${(r.after / 1024).toFixed(0)}KB (-${((1 - r.after / r.before) * 100).toFixed(0)}%)`)
    } else {
      afterTotal += r.before
      console.log(`  · ${f}  保持 ${(r.before / 1024).toFixed(0)}KB`)
    }
  }
  console.log(`\n[${key}] ${files.length} 张，暂存压缩 ${staged} 张`)
  return { cfg, beforeTotal, afterTotal, staged, skipped }
}

/** 把 stage 里的压缩图 copy 回 public；copy 失败的收集起来重试一轮 */
async function installStage(groups) {
  const pending = []
  for (const g of groups) {
    const files = readdirSync(stageDir(g.cfg)).filter((f) => f.toLowerCase().endsWith('.webp'))
    for (const f of files) {
      const from = join(stageDir(g.cfg), f)
      const to = join(g.cfg.dir, f)
      try {
        copyFileSync(from, to)
      } catch (error) {
        pending.push({ from, to, error })
      }
    }
  }
  if (pending.length === 0) return
  // 短暂等待句柄释放后再重试一轮
  await new Promise((resolve) => setTimeout(resolve, 400))
  const still = []
  for (const p of pending) {
    try {
 copyFileSync(p.from, p.to)
    } catch (error) {
      still.push({ ...p, error })
    }
  }
  if (still.length) {
    console.log(`\n⚠️  ${still.length} 张未能写回（占用），已留在 stage：`)
    still.forEach((p) => console.log(`   ${p.to}  ${p.error.code}`))
  }
  return still
}

const arg = process.argv[2] ?? 'all'
const keys = arg === 'all' ? Object.keys(GROUPS) : [arg]
const groups = []
let allBefore = 0
let allAfter = 0
for (const key of keys) {
  const g = await runGroup(key)
  groups.push(g)
  allBefore += g.beforeTotal
  allAfter += g.afterTotal
}

const still = await installStage(groups)

console.log(`\n合计：${(allBefore / 1024 / 1024).toFixed(2)} MB → ${(allAfter / 1024 / 1024).toFixed(2)} MB (-${((1 - allAfter / allBefore) * 100).toFixed(0)}%)`)
if (still && still.length) process.exit(1)
