/*
 * 从「故事猫」项目复制古诗词插画与朗读音频到本应用：
 *   - 每首诗一张插画图标（优先 256px delivery PNG，回退 512px 原图）
 *   - 每句诗一张水彩场景图（1024×768 WebP，支持节选诗按句文本精确匹配）
 *   - 整首朗读 MP3（poem-audio）与逐句领读 MP3（poem-audio-lines，支持合并句对齐）
 *   - 猫咪吉祥物图 + correct/wrong/win 音效
 * 并生成 src/renderer/src/lib/epics/poetryAssets.generated.ts 映射表。
 *
 * 运行：node scripts/copy-poetry-assets.mjs
 * 可用环境变量：STORYCAT_ROOT（默认 /Volumes/Data/work/故事猫）
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { basename, join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const ROOT = resolve(import.meta.dirname, '..')
const STORYCAT = process.env.STORYCAT_ROOT ?? '/Volumes/Data/work/故事猫'

const POETRY_TS = join(ROOT, 'src/renderer/src/lib/epics/packs/poetry.ts')
const PRIMARY_GEN_TS = join(ROOT, 'src/renderer/src/lib/epics/packs/poetryPrimary.generated.ts')

const ICON_MANIFEST = join(STORYCAT, 'cloud-assets/poem-icons-minimax-v2/manifest.json')
const ICON_DELIVERY_ROOT = join(STORYCAT, 'cloud-assets/poem-icons-minimax-v2/delivery')
const ICON_ROOT = join(STORYCAT, 'cloud-assets/poem-icons-minimax-v2')
const SCENE_MANIFEST = join(STORYCAT, 'miniprogram/data/scene-image-manifest.v1.js')
const SCENE_ROOT = join(STORYCAT, 'cloud-assets/poem-scenes-mini')
const AUDIO_ROOT = join(STORYCAT, 'cloud-assets/poem-audio')
const AUDIO_LINES_ROOT = join(STORYCAT, 'cloud-assets/poem-audio-lines')
const POEMS_ALL_JSON = join(STORYCAT, 'poems_game_all.json')
const ID_MAP_JS = join(STORYCAT, 'miniprogram/data/poem-id-map.v1.js')

const PUBLIC = join(ROOT, 'src/renderer/public/poetry')

/* ---------- 文本归一化（去标点空白，用于节选句/合并句匹配） ---------- */
function norm(text) {
  return String(text).replace(/[\s，。、？！；：“”‘’（）()《》·,.;:!?'"\-—]/g, '')
}

/* ---------- 解析 growbuddy 诗词包（手编 poetry.ts + 自动生成 poetryPrimary.generated.ts） ---------- */
function loadGrowBuddyPoems() {
  const poems = []

  // 1. 解析 poetry.ts
  const source = readFileSync(POETRY_TS, 'utf8')
  const stageIdRe = /id:\s*'(poem_[a-z0-9_]+)'/g
  const stageMarks = [...source.matchAll(stageIdRe)].map((m) => ({ id: m[1], index: m.index }))
  const poemRe =
    /poem:\s*\{\s*title:\s*'([^']+)',\s*author:\s*'([^']+)',\s*lines:\s*\[([^\]]+)\]/g
  for (const m of source.matchAll(poemRe)) {
    const owner = stageMarks.filter((s) => s.index < m.index).pop()
    if (!owner) continue
    const lines = m[3]
      .split(',')
      .map((item) => item.trim().replace(/^'|'$/g, ''))
      .filter(Boolean)
    poems.push({ stageId: owner.id, title: m[1], author: m[2], lines })
  }

  // 2. 解析 poetryPrimary.generated.ts（JSON 数组）
  if (existsSync(PRIMARY_GEN_TS)) {
    const genSrc = readFileSync(PRIMARY_GEN_TS, 'utf8')
    const match = genSrc.match(/PRIMARY_LIBRARY_STAGES:\s*EpicStage\[\]\s*=\s*(\[[\s\S]*?\n\])/)
    if (match) {
      const stages = JSON.parse(match[1])
      for (const st of stages) {
        const p = st.game?.data?.poem
        if (p) {
          poems.push({ stageId: st.id, title: p.title, author: p.author, lines: p.lines })
        }
      }
    }
  }

  if (poems.length === 0) throw new Error('未能解析出任何 poem 数据')
  return poems
}

const poems = loadGrowBuddyPoems()

/* ---------- 解析 StoryCat 题库、图标、场景清单 ---------- */
const iconManifest = JSON.parse(readFileSync(ICON_MANIFEST, 'utf8')).items
const poemsAll = JSON.parse(readFileSync(POEMS_ALL_JSON, 'utf8'))
const idMapMod = require(ID_MAP_JS)
const scPoemById = new Map()
for (let i = 0; i < poemsAll.length; i += 1) {
  const pid = idMapMod.POEM_IDS_BY_LEGACY_INDEX[i]
  if (!scPoemById.has(pid)) scPoemById.set(pid, poemsAll[i])
}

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

/* ---------- 标题 + 作者 + 首句文本精确消歧匹配 ---------- */
const completedIcons = iconManifest.filter((item) => item.status === 'completed')
function linesMatchScPoem(poem, item) {
  const scPoem = scPoemById.get(item.poemId)
  if (!scPoem || !Array.isArray(scPoem.lines) || poem.lines.length === 0) return false
  const scNorms = scPoem.lines.map(norm)
  const first = norm(poem.lines[0])
  return scNorms.some((sl) => sl === first || sl.includes(first) || first.includes(sl))
}

function matchIcon(poem) {
  const authorEq = (item) => item.author === poem.author
  const titleOf = (item) => item.title
  const contains = (a, b) => a.includes(b) || b.includes(a)

  const pickBest = (candidates, label) => {
    if (candidates.length === 0) return null
    const textHits = candidates.filter((item) => linesMatchScPoem(poem, item))
    const pool = textHits.length > 0 ? textHits : candidates
    pool.sort((a, b) => titleOf(a).length - titleOf(b).length)
    return { item: pool[0], why: `${label}（${titleOf(pool[0])}）` }
  }

  let res = pickBest(
    completedIcons.filter((item) => titleOf(item) === poem.title && authorEq(item)),
    '题名+作者精确'
  )
  if (res) return res

  res = pickBest(
    completedIcons.filter((item) => contains(titleOf(item), poem.title) && authorEq(item)),
    '题名包含+作者'
  )
  if (res) return res

  res = pickBest(
    completedIcons.filter((item) => titleOf(item) === poem.title),
    '题名精确（作者不一致，注意核对）'
  )
  if (res) return res

  res = pickBest(
    completedIcons.filter((item) => contains(titleOf(item), poem.title)),
    '题名包含'
  )
  if (res) return res

  return { item: null, why: '未匹配' }
}

/* ---------- 按句文本匹配场景图（支持全诗 1:1 及节选诗精确抽取） ---------- */
function resolveSceneFiles(poem, item) {
  const scene = sceneEntries[item.poemId]
  if (!scene || scene.files.length === 0) return null
  if (scene.files.length === poem.lines.length) {
    return { folder: scene.folder, files: scene.files }
  }
  const scPoem = scPoemById.get(item.poemId)
  if (!scPoem || scPoem.lines.length !== scene.files.length) return null

  const scNorms = scPoem.lines.map(norm)
  const matchedFiles = poem.lines.map((line) => {
    const target = norm(line)
    const exactIdx = scNorms.findIndex((s) => s === target)
    if (exactIdx >= 0) return scene.files[exactIdx]
    const subIdx = scNorms.findIndex((s) => s && target && (s.includes(target) || target.includes(s)))
    return subIdx >= 0 ? scene.files[subIdx] : undefined
  })
  return matchedFiles.some(Boolean) ? { folder: scene.folder, files: matchedFiles } : null
}

/* ---------- 按句文本匹配逐句音频（支持 1:1 及合并句对齐） ---------- */
function resolveLineAudio(poem, folder) {
  const manifestPath = join(AUDIO_LINES_ROOT, folder, 'manifest.json')
  if (!existsSync(manifestPath)) return null
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const audioLines = manifest.lines ?? []
  if (audioLines.length === 0) return null

  // 1:1 句数一致
  if (audioLines.length === poem.lines.length) {
    return audioLines.map((entry) => basename(entry.file))
  }

  // 文本精确/包含对齐（单调递增游标，避免重复句如《式微》《山坡羊》倒序错配回前面音频）
  const audioNorms = audioLines.map((entry) => ({
    text: norm(entry.line),
    file: basename(entry.file)
  }))
  let cursor = 0
  let consumedInCurrent = 0
  const mapped = poem.lines.map((line) => {
    const target = norm(line)
    if (!target) return undefined

    // 1. 先检查当前合并句的剩余部分是否包含本句（处理如《咏鹅》《式微》《山坡羊》的合并音频）
    if (cursor < audioNorms.length) {
      const currText = audioNorms[cursor].text
      const idxInCurr = currText.indexOf(target, consumedInCurrent)
      if (idxInCurr >= 0) {
        consumedInCurrent = idxInCurr + target.length
        const file = audioNorms[cursor].file
        if (consumedInCurrent >= currText.length) {
          cursor += 1
          consumedInCurrent = 0
        }
        return file
      }
    }

    // 2. 否则从 cursor 往后查找第一个匹配项（永不倒退）
    const searchFrom = consumedInCurrent > 0 ? cursor + 1 : cursor
    for (let i = searchFrom; i < audioNorms.length; i += 1) {
      const aText = audioNorms[i].text
      const pos = aText.indexOf(target)
      if (pos >= 0) {
        cursor = i
        consumedInCurrent = pos + target.length
        const file = audioNorms[i].file
        if (consumedInCurrent >= aText.length) {
          cursor += 1
          consumedInCurrent = 0
        }
        return file
      }
      if (aText && target.includes(aText)) {
        cursor = i + 1
        consumedInCurrent = 0
        return audioNorms[i].file
      }
    }
    return undefined
  })
  return mapped.some(Boolean) ? mapped : null
}

/* ---------- 复制 ---------- */
mkdirSync(join(PUBLIC, 'icons'), { recursive: true })
mkdirSync(join(PUBLIC, 'scenes'), { recursive: true })
mkdirSync(join(PUBLIC, 'audio'), { recursive: true })
mkdirSync(join(PUBLIC, 'audio-lines'), { recursive: true })
mkdirSync(join(PUBLIC, 'sounds'), { recursive: true })

const mapping = {}
let iconCount = 0
let scenePoemCount = 0
let sceneFileCount = 0
let audioCount = 0
let lineAudioPoemCount = 0
let lineAudioFileCount = 0
const unmatched = []
const partialNotes = []

for (const poem of poems) {
  const { item } = matchIcon(poem)
  if (!item) {
    unmatched.push(`${poem.stageId}《${poem.title}》·${poem.author}`)
    continue
  }
  const entry = {}

  // 1. 图标（优先 256px delivery）
  const deliveryIcon = join(ICON_DELIVERY_ROOT, item.file)
  const rawIcon = join(ICON_ROOT, item.file)
  const iconSrc = existsSync(deliveryIcon) ? deliveryIcon : rawIcon
  if (existsSync(iconSrc)) {
    copyFileSync(iconSrc, join(PUBLIC, 'icons', `${poem.stageId}.png`))
    entry.icon = `/poetry/icons/${poem.stageId}.png`
    iconCount += 1
  } else {
    console.warn(`⚠ 图标文件缺失：${iconSrc}`)
  }

  // 2. 逐句场景图
  const resolvedScenes = resolveSceneFiles(poem, item)
  if (resolvedScenes) {
    const urls = []
    const seen = new Set()
    const destDir = join(PUBLIC, 'scenes', poem.stageId)
    resolvedScenes.files.forEach((file, lineIndex) => {
      if (!file) {
        urls[lineIndex] = undefined
        return
      }
      const src = join(SCENE_ROOT, resolvedScenes.folder, file)
      if (!existsSync(src)) {
        console.warn(`⚠ 场景图缺失：${src}`)
        urls[lineIndex] = undefined
        return
      }
      if (!seen.has(file)) {
        mkdirSync(destDir, { recursive: true })
        copyFileSync(src, join(destDir, file))
        seen.add(file)
        sceneFileCount += 1
      }
      urls[lineIndex] = `/poetry/scenes/${poem.stageId}/${file}`
    })
    if (urls.some(Boolean)) {
      entry.scenes = urls
      scenePoemCount += 1
      if (urls.filter(Boolean).length < poem.lines.length) {
        partialNotes.push(`场景图部分覆盖: ${poem.stageId}《${poem.title}》 (${urls.filter(Boolean).length}/${poem.lines.length})`)
      }
    }
  } else {
    partialNotes.push(`无场景图: ${poem.stageId}《${poem.title}》`)
  }

  // 3. 整首朗读 MP3
  const audioSrc = join(AUDIO_ROOT, `${item.folder}.mp3`)
  if (existsSync(audioSrc)) {
    copyFileSync(audioSrc, join(PUBLIC, 'audio', `${poem.stageId}.mp3`))
    entry.audio = `/poetry/audio/${poem.stageId}.mp3`
    audioCount += 1
  } else {
    partialNotes.push(`无整首音频: ${poem.stageId}《${poem.title}》`)
  }

  // 4. 逐句领读 MP3
  const resolvedLineAudio = resolveLineAudio(poem, item.folder)
  if (resolvedLineAudio) {
    const urls = []
    const seen = new Set()
    const destDir = join(PUBLIC, 'audio-lines', poem.stageId)
    resolvedLineAudio.forEach((file, lineIndex) => {
      if (!file) {
        urls[lineIndex] = undefined
        return
      }
      const src = join(AUDIO_LINES_ROOT, item.folder, file)
      if (!existsSync(src)) {
        urls[lineIndex] = undefined
        return
      }
      if (!seen.has(file)) {
        mkdirSync(destDir, { recursive: true })
        copyFileSync(src, join(destDir, file))
        seen.add(file)
        lineAudioFileCount += 1
      }
      urls[lineIndex] = `/poetry/audio-lines/${poem.stageId}/${file}`
    })
    if (urls.some(Boolean)) {
      entry.lineAudio = urls
      lineAudioPoemCount += 1
      if (urls.filter(Boolean).length < poem.lines.length) {
        partialNotes.push(`逐句音频部分覆盖: ${poem.stageId}《${poem.title}》 (${urls.filter(Boolean).length}/${poem.lines.length})`)
      }
    }
  } else {
    partialNotes.push(`无逐句音频（回退整首/TTS）: ${poem.stageId}《${poem.title}》`)
  }

  mapping[poem.stageId] = entry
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
// JSON.stringify 会把数组里的 undefined 转成 null，写入 TS 时保留 null 或在类型里允许 null
const tsBody = JSON.stringify(mapping, null, 2)
const generated = `/** 由 \`node scripts/copy-poetry-assets.mjs\` 生成；请勿手改。 */
export interface PoetryAssetEntry {
  icon?: string
  /** 按诗句下标对应的场景图；缺句为 null/undefined */
  scenes?: (string | null | undefined)[]
  /** 整首朗读 MP3 */
  audio?: string
  /** 按诗句下标对应的逐句领读 MP3；缺句为 null/undefined */
  lineAudio?: (string | null | undefined)[]
}

export const POETRY_ASSETS: Record<string, PoetryAssetEntry> = ${tsBody}
`
writeFileSync(join(ROOT, 'src/renderer/src/lib/epics/poetryAssets.generated.ts'), generated)

console.log('\n——— 同步完成 ———')
console.log(
  `诗关卡总数：${poems.length}，成功匹配：${Object.keys(mapping).length}`
)
console.log(
  `图标：${iconCount}，场景图诗篇：${scenePoemCount}（${sceneFileCount} 张），整首音频：${audioCount}，逐句音频诗篇：${lineAudioPoemCount}（${lineAudioFileCount} 段）`
)
if (unmatched.length > 0) {
  console.log(`未匹配（非单篇古诗活动关，回退 emoji）：\n  ${unmatched.join('\n  ')}`)
}
if (partialNotes.length > 0) {
  console.log(`覆盖提示：\n  ${partialNotes.join('\n  ')}`)
}
