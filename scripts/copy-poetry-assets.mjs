/*
 * 从「故事猫」项目复制古诗词插画子集到本应用：
 *   - 每首诗一张插画图标（512px PNG）
 *   - 每句诗一张水彩场景图（1024×768 WebP，仅当句数与 StoryCat 场景图数量一致时）
 *   - 猫咪吉祥物图 + correct/wrong/win 音效
 * 并生成 src/renderer/src/lib/epics/poetryAssets.generated.ts 映射表。
 *
 * 运行：node scripts/copy-poetry-assets.mjs
 * 可用环境变量：STORYCAT_ROOT（默认 /Volumes/Data/work/故事猫）
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const STORYCAT = process.env.STORYCAT_ROOT ?? '/Volumes/Data/work/故事猫'
const POETRY_TS = join(ROOT, 'src/renderer/src/lib/epics/packs/poetry.ts')
const ICON_MANIFEST = join(STORYCAT, 'cloud-assets/poem-icons-minimax-v2/manifest.json')
const SCENE_MANIFEST = join(STORYCAT, 'miniprogram/data/scene-image-manifest.v1.js')
const SCENE_ROOT = join(STORYCAT, 'cloud-assets/poem-scenes-mini')
const ICON_ROOT = join(STORYCAT, 'cloud-assets/poem-icons-minimax-v2')
const PUBLIC = join(ROOT, 'src/renderer/public/poetry')

/* ---------- 解析 growbuddy 诗词包：关卡 id + 诗题/作者/句数 ---------- */
const source = readFileSync(POETRY_TS, 'utf8')

const stageIdRe = /id:\s*'(poem_[a-z0-9_]+)'/g
const stageMarks = [...source.matchAll(stageIdRe)].map((m) => ({ id: m[1], index: m.index }))

const poemRe =
  /poem:\s*\{\s*title:\s*'([^']+)',\s*author:\s*'([^']+)',\s*lines:\s*\[([^\]]+)\]/g
const poems = []
for (const m of source.matchAll(poemRe)) {
  const owner = stageMarks.filter((s) => s.index < m.index).pop()
  if (!owner) continue
  const lines = m[3]
    .split(',')
    .map((item) => item.trim().replace(/^'|'$/g, ''))
    .filter(Boolean)
  poems.push({ stageId: owner.id, title: m[1], author: m[2], lines })
}
if (poems.length === 0) throw new Error('未能从 poetry.ts 解析出任何 poem 数据')

/* ---------- 解析 StoryCat 图标清单 ---------- */
const iconManifest = JSON.parse(readFileSync(ICON_MANIFEST, 'utf8')).items

/* ---------- 解析 StoryCat 场景清单（CommonJS） ---------- */
const sceneSource = readFileSync(SCENE_MANIFEST, 'utf8')
const sceneEntries = {}
const sceneRe =
  /'(poem-v1-\d+)':\s*Object\.freeze\(\{\s*folder:\s*'(\d+)',\s*files:\s*Object\.freeze\(\[([^\]]*)\]\)/g
for (const m of sceneSource.matchAll(sceneRe)) {
  sceneEntries[m[1]] = {
    folder: m[2],
    files: m[3]
      .split(',')
      .map((item) => item.trim().replace(/^'|'$/g, ''))
      .filter(Boolean)
  }
}

/* ---------- 标题 + 作者匹配 ---------- */
function matchIcon(poem) {
  const items = iconManifest.filter((item) => item.status === 'completed')
  const authorEq = (item) => item.author === poem.author
  const titleOf = (item) => item.title
  const contains = (a, b) => a.includes(b) || b.includes(a)

  // 同名异作者（如两首《凉州词》）靠作者消歧，作者一致优先于题名精确
  let hits = items.filter((item) => titleOf(item) === poem.title && authorEq(item))
  if (hits.length === 1) return { item: hits[0], why: '题名+作者精确' }
  hits = items.filter((item) => contains(titleOf(item), poem.title) && authorEq(item))
  if (hits.length >= 1) {
    hits.sort((a, b) => titleOf(a).length - titleOf(b).length)
    return { item: hits[0], why: `题名包含+作者（${titleOf(hits[0])}）` }
  }
  hits = items.filter((item) => titleOf(item) === poem.title)
  if (hits.length === 1) return { item: hits[0], why: '题名精确（作者不一致，注意核对）' }
  hits = items.filter((item) => contains(titleOf(item), poem.title))
  if (hits.length === 1) return { item: hits[0], why: `题名包含（${titleOf(hits[0])}）` }
  return { item: null, why: '未匹配' }
}

/* ---------- 复制 ---------- */
mkdirSync(join(PUBLIC, 'icons'), { recursive: true })
mkdirSync(join(PUBLIC, 'scenes'), { recursive: true })
mkdirSync(join(PUBLIC, 'sounds'), { recursive: true })

const mapping = {}
let iconCount = 0
let sceneFileCount = 0
const unmatched = []

for (const poem of poems) {
  const { item, why } = matchIcon(poem)
  if (!item) {
    unmatched.push(`${poem.stageId}《${poem.title}》·${poem.author}`)
    continue
  }
  const entry = {}

  const iconSrc = join(ICON_ROOT, item.file)
  if (existsSync(iconSrc)) {
    const iconPath = `/poetry/icons/${poem.stageId}.png`
    copyFileSync(iconSrc, join(PUBLIC, 'icons', `${poem.stageId}.png`))
    entry.icon = iconPath
    iconCount += 1
  } else {
    console.warn(`⚠ 图标文件缺失：${iconSrc}`)
  }

  const scene = sceneEntries[item.poemId]
  if (scene && scene.files.length === poem.lines.length) {
    const urls = []
    const seen = new Set()
    scene.files.forEach((file, lineIndex) => {
      const src = join(SCENE_ROOT, scene.folder, file)
      if (!existsSync(src)) {
        console.warn(`⚠ 场景图缺失：${src}`)
        return
      }
      if (!seen.has(file)) {
        const destDir = join(PUBLIC, 'scenes', poem.stageId)
        mkdirSync(destDir, { recursive: true })
        copyFileSync(src, join(destDir, file))
        seen.add(file)
        sceneFileCount += 1
      }
      urls[lineIndex] = `/poetry/scenes/${poem.stageId}/${file}`
    })
    if (urls.filter(Boolean).length === poem.lines.length) entry.scenes = urls
  }

  mapping[poem.stageId] = entry
  console.log(`✓ ${poem.stageId}《${poem.title}》·${poem.author} ← ${item.poemId}《${item.title}》 [${why}]`)
}

/* ---------- 吉祥物与音效 ---------- */
const extras = [
  [join(STORYCAT, 'miniprogram/images/assemble-cat-peek.png'), join(PUBLIC, 'cat-peek.png')],
  [join(STORYCAT, 'miniprogram/images/review-cat-study-v1.webp'), join(PUBLIC, 'cat-study.webp')],
  [join(STORYCAT, 'miniprogram/sounds/correct.wav'), join(PUBLIC, 'sounds/correct.wav')],
  [join(STORYCAT, 'miniprogram/sounds/wrong.wav'), join(PUBLIC, 'sounds/wrong.wav')],
  [join(STORYCAT, 'miniprogram/sounds/win.wav'), join(PUBLIC, 'sounds/win.wav')]
]
for (const [src, dest] of extras) {
  if (!existsSync(src)) {
    console.warn(`⚠ 附加素材缺失：${src}`)
    continue
  }
  copyFileSync(src, dest)
}

/* ---------- 生成映射表 ---------- */
const tsBody = JSON.stringify(mapping, null, 2)
const generated = `/** 由 \`node scripts/copy-poetry-assets.mjs\` 生成；请勿手改。 */
export interface PoetryAssetEntry {
  icon?: string
  /** 按诗句下标对应的场景图；缺句为 undefined */
  scenes?: (string | undefined)[]
}

export const POETRY_ASSETS: Record<string, PoetryAssetEntry> = ${tsBody}
`
writeFileSync(join(ROOT, 'src/renderer/src/lib/epics/poetryAssets.generated.ts'), generated)

console.log('\n——— 完成 ———')
console.log(`诗关卡：${poems.length}，图标：${iconCount}，场景图文件：${sceneFileCount}`)
if (unmatched.length > 0) console.log(`未匹配（回退 emoji）：\n  ${unmatched.join('\n  ')}`)
