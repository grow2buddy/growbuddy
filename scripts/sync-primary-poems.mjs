/*
 * 从「故事猫」项目同步小学 1–6 年级（122 首）+ 初中 1–3 年级（90 首）+ 高中 1–3 年级（54 首）古诗词到 GrowBuddy：
 *   - 自动跳过 src/renderer/src/lib/epics/packs/poetry.ts 中已有的 22 首单篇古诗
 *   - 小学 1–6 年级其余 103 首按低/中/高年级分档
 *   - 初中（87 首）+ 高中（54 首）共 141 首归入「课外」拓展（id 前缀 poem_m* / poem_h*），全学段可自由选学
 *   - 注入经审校的多音字注音覆盖表
 *   - 生成 src/renderer/src/lib/epics/packs/poetryPrimary.generated.ts
 *
 * 运行：node scripts/sync-primary-poems.mjs
 * 可用环境变量：STORYCAT_ROOT（默认 /Volumes/Data/work/故事猫）
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const require = createRequire(import.meta.url)
const ROOT = resolve(import.meta.dirname, '..')
const STORYCAT = process.env.STORYCAT_ROOT ?? '/Volumes/Data/work/故事猫'

const POETRY_TS = join(ROOT, 'src/renderer/src/lib/epics/packs/poetry.ts')
const OUT_TS = join(ROOT, 'src/renderer/src/lib/epics/packs/poetryPrimary.generated.ts')

const gradeMod = require(join(STORYCAT, 'miniprogram/data/grade-level-map.v1.js'))
const idMapMod = require(join(STORYCAT, 'miniprogram/data/poem-id-map.v1.js'))
const lessonMod = require(join(STORYCAT, 'miniprogram/data/lesson-content.js'))
const poemsAll = JSON.parse(readFileSync(join(STORYCAT, 'poems_game_all.json'), 'utf8'))
const iconManifest = JSON.parse(
  readFileSync(join(STORYCAT, 'cloud-assets/poem-icons-minimax-v2/manifest.json'), 'utf8')
).items

/* ---------- 建立 poemId -> 诗对象 ---------- */
const poemById = new Map()
for (let i = 0; i < poemsAll.length; i += 1) {
  const pid = idMapMod.POEM_IDS_BY_LEGACY_INDEX[i]
  if (!poemById.has(pid)) {
    poemById.set(pid, { ...poemsAll[i], legacyIndex: i, poemId: pid })
  }
}

/* ---------- 识别 poetry.ts 中已有的诗（避免重复） ---------- */
const poetrySrc = readFileSync(POETRY_TS, 'utf8')
const poemRe = /poem:\s*\{\s*title:\s*'([^']+)',\s*author:\s*'([^']+)'/g
const existingPairs = [...poetrySrc.matchAll(poemRe)].map((m) => ({
  title: m[1],
  author: m[2]
}))

const completedIcons = iconManifest.filter((item) => item.status === 'completed')
function matchExistingPoemId(title, author) {
  const contains = (a, b) => a.includes(b) || b.includes(a)
  let hits = completedIcons.filter((item) => item.title === title && item.author === author)
  if (hits.length === 1) return hits[0].poemId
  hits = completedIcons.filter((item) => contains(item.title, title) && item.author === author)
  if (hits.length >= 1) {
    hits.sort((a, b) => a.title.length - b.title.length)
    return hits[0].poemId
  }
  return null
}

const existingPoemIds = new Set()
for (const pair of existingPairs) {
  const pid = matchExistingPoemId(pair.title, pair.author)
  if (pid) existingPoemIds.add(pid)
}

/* ---------- 经审校的小学古诗多音字/古读覆盖表（词组优先，精准命中） ---------- */
const CURATED_PINYIN_RULES = [
  // 词组级覆盖（最安全，不误伤同诗其他位置的同字）
  ['见牛羊', 'xiàn niú yáng'],
  ['一行白鹭', 'yì háng bái lù'],
  ['草长莺飞', 'cǎo zhǎng yīng fēi'],
  ['朝辞白帝', 'zhāo cí bái dì'],
  ['一日还', 'yí rì huán'],
  ['万重山', 'wàn chóng shān'],
  ['少女', 'shào nǚ'],
  ['白发', 'bái fà'],
  ['单于', 'chán yú'],
  ['风一更', 'fēng yì gēng'],
  ['雪一更', 'xuě yì gēng'],
  ['只有', 'zhǐ yǒu'],
  ['学种瓜', 'xué zhòng guā'],
  ['春种', 'chūn zhòng'],
  ['好还乡', 'hǎo huán xiāng'],
  ['终不还', 'zhōng bù huán'],
  ['照我还', 'zhào wǒ huán'],
  ['还来就菊花', 'huán lái jiù jú huā'],
  ['逶迤', 'wēi yí'],
  ['重阳', 'chóng yáng'],
  ['九曲', 'jiǔ qū'],
  ['脉脉', 'mò mò'],
  ['鬓毛衰', 'bìn máo cuī'],
  ['燕山', 'yān shān'],
  ['少壮', 'shào zhuàng'],
  ['少小', 'shào xiǎo'],
  ['再少', 'zài shào'],
  ['数重山', 'shù chóng shān'],
  ['出没', 'chū mò'],
  ['卷起', 'juǎn qǐ'],
  ['卷地', 'juǎn dì'],
  ['漫卷', 'màn juǎn'],
  ['铺水中', 'pū shuǐ zhōng'],
  ['移舟泊', 'yí zhōu bó'],
  ['亡赖', 'wú lài'],
  ['供耕织', 'gòng gēng zhī'],
  ['水满陂', 'shuǐ mǎn bēi'],
  ['一水间', 'yì shuǐ jiàn'],
  ['忽见', 'hū xiàn'],
  ['雨雪霏霏', 'yù xuě fēi fēi'],
  ['不应人', 'bú yìng rén'],
  ['应声', 'yìng shēng'],
  ['弗能应', 'fú néng yìng'],
  ['应怜', 'yīng lián'],
  ['为设果', 'wèi shè guǒ'],
  ['为有源头', 'wèi yǒu yuán tóu'],
  ['夫不可陷', 'fú bù kě xiàn'],
  ['不教', 'bú jiào'],
  ['琵琶', 'pí pa'],
  ['燕子', 'yàn zi'],
  ['茱萸', 'zhū yú'],
  ['石径斜', 'shí jìng xiá'],
  ['还坚劲', 'hái jiān jìng'],
  ['吹散', 'chuī sàn'],
  ['散入', 'sàn rù'],
  ['似剪刀', 'sì jiǎn dāo'],
  ['露似', 'lù sì'],
  ['月似', 'yuè sì'],
  ['似雪', 'sì xuě']
]

function buildPinyinOverrides(lines) {
  const joined = lines.join('\n')
  const overrides = {}
  for (const [key, val] of CURATED_PINYIN_RULES) {
    if (joined.includes(key)) {
      overrides[key] = val
    }
  }
  return Object.keys(overrides).length > 0 ? overrides : undefined
}

/* ---------- 题材 Emoji 推断 ---------- */
const EMOJI_RULES = [
  [/雪|梅|寒|冰|霜/, '❄️'],
  [/月|夜|秋|中秋/, '🌕'],
  [/花|春|桃|杏|荷|莲|菊|柳/, '🌸'],
  [/山|岭|峰|岳|庐|泰/, '⛰️'],
  [/江|河|湖|海|水|池|溪|舟|船|渔|潭/, '🌊'],
  [/鸟|鹅|鹭|莺|蝉|蜂|鸡|马|牛|兔|鱼/, '🐦'],
  [/风|雨|云|雷/, '🌧️'],
  [/塞|关|军|征|城|剑/, '🏯'],
  [/竹|松|草|林|木|树/, '🎋'],
  [/日|晨|晓|阳|晴/, '🌅'],
  [/童|儿|子|村|农|田|家/, '🪁']
]

function pickEmoji(title, lines) {
  const text = `${title} ${lines.join('')}`
  for (const [re, emoji] of EMOJI_RULES) {
    if (re.test(text)) return emoji
  }
  return '📜'
}

const FX_POOL = [
  'ink-glow',
  'petal-storm',
  'water-flow',
  'ink-ripple',
  'moon-glow',
  'leaf-fall',
  'river-glow',
  'sunset-glow'
]

/* ---------- 确定性打乱（保证不等于原顺序） ---------- */
function deterministicShuffle(arr, seed) {
  const out = [...arr]
  let s = seed * 9301 + 49297
  for (let i = out.length - 1; i > 0; i -= 1) {
    s = (s * 9301 + 49297) % 233280
    const j = s % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  if (out.length > 1 && out.every((item, idx) => item === arr[idx])) {
    ;[out[0], out[1]] = [out[1], out[0]]
  }
  return out
}

const CARD_EMOJIS = ['📜', '🌿', '🌙', '⛰️', '🌊', '🌸', '🪶', '🏮']

function buildGame(poem, index, curated) {
  const { title, lines } = poem
  const fx = { success: FX_POOL[index % FX_POOL.length] }
  const firstHint = `第一句是「${lines[0]}」。`
  const secondHint =
    curated?.theme
      ? `这首诗写的是「${curated.theme}」，最后一句是「${lines[lines.length - 1]}」。`
      : `最后一句是「${lines[lines.length - 1]}」。`

  const poemObj = {
    title,
    author: poem.a,
    lines,
    ...(poem.pinyin ? { pinyin: poem.pinyin } : {}),
    ...(curated?.hook ? { hint: curated.hook } : {})
  }

  // 超过 8 句的长诗/古文：用节奏跟读（取前 4 句作为鼓点接句，poem.lines 保留完整全篇）
  if (lines.length > 8) {
    const seq = lines.slice(0, 4)
    return {
      template: 'rhythmTap',
      skin: 'ink',
      taskCard: `跟着鼓点，把《${title}》开头的四句接出来。`,
      hints: [firstHint, `按顺序接住前四句，到「${seq[seq.length - 1]}」。`],
      data: {
        poem: poemObj,
        bpm: 92,
        sequence: seq
      },
      win: { type: 'comboReached', value: seq.length },
      fx
    }
  }

  // 7-8 句：轮换 sortLine / rhythmTap（取前 4 句或全句）
  if (lines.length >= 7) {
    if (index % 2 === 0) {
      return {
        template: 'sortLine',
        skin: 'ink',
        taskCard: `《${title}》的诗句被打乱了，按先后顺序把它们排回原位。`,
        hints: [firstHint, secondHint],
        data: {
          poem: poemObj,
          cards: lines.map((line, i) => ({
            id: `l${i + 1}`,
            label: line,
            emoji: CARD_EMOJIS[i % CARD_EMOJIS.length]
          }))
        },
        win: { type: 'allSorted' },
        fx
      }
    }
    const seq = lines.slice(0, 4)
    return {
      template: 'rhythmTap',
      skin: 'ink',
      taskCard: `听着节拍，按顺序接出《${title}》的前四句。`,
      hints: [firstHint, `第四句是「${seq[3]}」。`],
      data: {
        poem: poemObj,
        bpm: 94,
        sequence: seq
      },
      win: { type: 'comboReached', value: seq.length },
      fx
    }
  }

  // 4-6 句：轮换 linkChars / assemble / sortLine / rhythmTap
  const mode = index % 4
  if (mode === 0) {
    return {
      template: 'linkChars',
      skin: 'ink',
      taskCard: `按住并滑过相邻汉字，把《${title}》的 ${lines.length} 句诗逐一连起来。`,
      hints: [firstHint, secondHint],
      data: {
        poem: poemObj
      },
      win: { type: 'allLinked' },
      fx
    }
  }

  if (mode === 1) {
    const slots = lines.map((_, i) => ({ id: `s${i + 1}`, accept: `p${i + 1}` }))
    const orderedPieces = lines.map((line, i) => ({
      id: `p${i + 1}`,
      label: line,
      slot: `s${i + 1}`
    }))
    const pieces = deterministicShuffle(orderedPieces, poem.legacyIndex + 7)
    return {
      template: 'assemble',
      skin: 'ink',
      taskCard: `《${title}》的诗碑散开了，把 ${lines.length} 句诗按顺序拼回卷轴。`,
      hints: [firstHint, secondHint],
      data: {
        poem: poemObj,
        slots,
        pieces
      },
      win: { type: 'allPlaced' },
      fx
    }
  }

  if (mode === 2) {
    return {
      template: 'sortLine',
      skin: 'ink',
      taskCard: `把《${title}》的 ${lines.length} 句诗按顺序排成一首完整的诗。`,
      hints: [firstHint, secondHint],
      data: {
        poem: poemObj,
        cards: lines.map((line, i) => ({
          id: `l${i + 1}`,
          label: line,
          emoji: CARD_EMOJIS[i % CARD_EMOJIS.length]
        }))
      },
      win: { type: 'allSorted' },
      fx
    }
  }

  return {
    template: 'rhythmTap',
    skin: 'ink',
    taskCard: `跟着节奏鼓点，把《${title}》一句句点亮。`,
    hints: [firstHint, secondHint],
    data: {
      poem: poemObj,
      bpm: 94,
      sequence: [...lines]
    },
    win: { type: 'comboReached', value: lines.length },
    fx
  }
}

/* ---------- 生成小学 1–6 年级 + 初中 1–3 年级 + 高中 1–3 年级诗库关卡 ---------- */
const stages = []
const skipped = []
const curatedMap = lessonMod.CURATED_CONTENT_BY_ID ?? {}

const ALL_BANDS = ['lower', 'middle', 'upper', 'junior']
const BANDS_BY_GRADE = {
  1: ['lower', 'middle', 'upper', 'junior'],
  2: ['lower', 'middle', 'upper', 'junior'],
  3: ['middle', 'upper', 'junior'],
  4: ['middle', 'upper', 'junior'],
  5: ['upper', 'junior'],
  6: ['upper', 'junior']
}

const seenPoemIds = new Set(existingPoemIds)
let genIndex = 0
let primaryAdded = 0
let middleAdded = 0
let highAdded = 0

function pushPoemStage({ poemId, stageId, ageBands, label }) {
  const raw = poemById.get(poemId)
  if (!raw) throw new Error(`找不到诗篇：${poemId}`)
  if (seenPoemIds.has(poemId)) {
    skipped.push(`${label} ${poemId} 《${raw.t}》(${raw.a})`)
    return false
  }
  seenPoemIds.add(poemId)
  const num = String(raw.legacyIndex).padStart(3, '0')
  const curated = curatedMap[poemId]
  const pinyin = buildPinyinOverrides(raw.lines)
  const poem = { ...raw, title: raw.t, pinyin }
  const emoji = pickEmoji(raw.t, raw.lines)
  const summary =
    curated?.hook ??
    `读懂${raw.d}代${raw.a}的《${raw.t}》，把诗句和画面记在心里。`

  stages.push({
    id: stageId,
    chapterId: 'open',
    title: raw.t,
    emoji,
    ageBands,
    kind: 'game',
    verify: 'game',
    primarySubject: 'chinese',
    optional: true,
    summary,
    collectibleId: `poem_lib_${num}`,
    game: buildGame(poem, genIndex, curated)
  })
  genIndex += 1
  return true
}

for (const grade of [1, 2, 3, 4, 5, 6]) {
  for (const poemId of gradeMod.PRIMARY_IDS_BY_GRADE[grade]) {
    const raw = poemById.get(poemId)
    const num = String(raw.legacyIndex).padStart(3, '0')
    if (
      pushPoemStage({
        poemId,
        stageId: `poem_g${grade}_${num}`,
        ageBands: BANDS_BY_GRADE[grade],
        label: `小学G${grade}`
      })
    ) {
      primaryAdded += 1
    }
  }
}

for (const grade of [1, 2, 3]) {
  for (const poemId of gradeMod.MIDDLE_IDS_BY_GRADE[grade]) {
    const raw = poemById.get(poemId)
    const num = String(raw.legacyIndex).padStart(3, '0')
    if (
      pushPoemStage({
        poemId,
        stageId: `poem_m${grade}_${num}`,
        ageBands: ALL_BANDS,
        label: `初中G${grade}`
      })
    ) {
      middleAdded += 1
    }
  }
}

for (const grade of [1, 2, 3]) {
  for (const poemId of gradeMod.HIGH_IDS_BY_GRADE[grade]) {
    const raw = poemById.get(poemId)
    const num = String(raw.legacyIndex).padStart(3, '0')
    if (
      pushPoemStage({
        poemId,
        stageId: `poem_h${grade}_${num}`,
        ageBands: ALL_BANDS,
        label: `高中G${grade}`
      })
    ) {
      highAdded += 1
    }
  }
}

const header = `/**
 * 由 \`node scripts/sync-primary-poems.mjs\` 从「故事猫」诗库自动生成；请勿手改。
 * 包含小学（${primaryAdded} 首）+ 初中（${middleAdded} 首）+ 高中（${highAdded} 首）共 ${stages.length} 首古诗词关卡。
 */
import type { EpicStage } from '@shared/epic'

export const PRIMARY_LIBRARY_STAGES: EpicStage[] = ${JSON.stringify(stages, null, 2)}

export const PRIMARY_LIBRARY_STAGE_IDS: string[] = PRIMARY_LIBRARY_STAGES.map((stage) => stage.id)
`

writeFileSync(OUT_TS, header, 'utf8')

console.log(
  `✓ 已生成 ${stages.length} 首古诗关卡（小学 ${primaryAdded} + 初中 ${middleAdded} + 高中 ${highAdded}）→ ${OUT_TS}`
)
console.log(`✓ 已跳过既有/重复诗 ${skipped.length} 首`)
