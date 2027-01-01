/*
 * 古诗词素材的分片规则（发行版 poetry-a..f.zip 与客户端完整性索引的唯一来源）。
 *
 * 为什么单独抽成一个模块：
 *   - 发行脚本按它把 public/poetry 拆成 6 个压缩包；
 *   - 客户端按它生成的索引校验本地缓存「一个文件都不少」；
 *   - 两边必须是同一套规则，否则会出现「某首诗只有封面/朗读、没有场景图，
 *     于是整体被判为不存在、封面与音频悄悄漏出压缩包」这类缺件（GB-018）。
 *
 * 运行：node scripts/gen-poetry-index.mjs  （重新生成客户端索引）
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** 诗词关卡前缀 → 分片。按年级与实测体积均衡拆 6 包，单包控制在 100MB 内；core 内置关卡归入 a 包。 */
export const POETRY_PIECES = [
  { key: 'a', file: 'poetry-a.zip', prefixes: ['g1', 'g2', 'g3'] },
  { key: 'b', file: 'poetry-b.zip', prefixes: ['g4', 'g5', 'g6'] },
  { key: 'c', file: 'poetry-c.zip', prefixes: ['m1', 'm2'] },
  { key: 'd', file: 'poetry-d.zip', prefixes: ['m3'] },
  { key: 'e', file: 'poetry-e.zip', prefixes: ['h1', 'h2'] },
  { key: 'f', file: 'poetry-f.zip', prefixes: ['h3'] }
]

/** 每个分片都带一份的吉祥物与通用音效，保证任意单包都能独立渲染诗词页 */
const SHARED_ASSETS = ['cat-peek.png', 'cat-study.webp']
const SHARED_DIRS = ['sounds']
/** 不参与分片的说明文件 */
const IGNORED_NAMES = ['README.md']

/** 递归列出目录下所有文件（posix 相对路径） */
function walk(root, rel) {
  const out = []
  const full = join(root, rel)
  if (!existsSync(full)) return out
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    const childRel = rel ? `${rel}/${entry.name}` : entry.name
    if (entry.isDirectory()) out.push(...walk(root, childRel))
    else out.push(childRel)
  }
  return out
}

function stripExt(name) {
  return name.replace(/\.[^.]+$/, '')
}

/** 关卡前缀，如 poem_h3_260 → h3；core 关卡（open/land…）返回 null */
export function stagePrefix(stageId) {
  const match = /^poem_([a-z]+\d?)_/.exec(stageId)
  return match ? match[1] : null
}

/** 关卡所属分片；无法识别前缀的一律归入 a 包 */
export function pieceKeyOfStage(stageId) {
  const prefix = stagePrefix(stageId)
  if (!prefix) return 'a'
  const hit = POETRY_PIECES.find((piece) =>
    piece.prefixes.some((item) => prefix === item || prefix.startsWith(item))
  )
  return hit ? hit.key : 'a'
}

/**
 * 列出素材根目录里所有关卡。
 * 关键：不能只从 scenes/ 目录枚举——只有封面/朗读、没有场景图的诗也必须算作关卡，
 * 否则它的图标与音频会被分片整体漏掉（GB-018 根因）。
 */
export function listStages(root) {
  const names = new Set()
  for (const sub of ['scenes', 'audio-lines']) {
    const dir = join(root, sub)
    if (!existsSync(dir)) continue
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) names.add(entry.name)
    }
  }
  for (const sub of ['icons', 'audio']) {
    const dir = join(root, sub)
    if (!existsSync(dir)) continue
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile()) names.add(stripExt(entry.name))
    }
  }
  return [...names]
}

/** 单个关卡的全部素材相对路径 */
function stageFiles(root, stage) {
  const files = []
  for (const sub of ['scenes', 'audio-lines']) {
    if (existsSync(join(root, sub, stage))) files.push(...walk(root, `${sub}/${stage}`))
  }
  for (const sub of ['icons', 'audio']) {
    const dir = join(root, sub)
    if (!existsSync(dir)) continue
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || stripExt(entry.name) !== stage) continue
      files.push(`${sub}/${entry.name}`)
    }
  }
  return files
}

/**
 * 收集每个分片应包含的文件（posix 相对路径，已排序）。
 * 返回 { [pieceKey]: string[] }，与发行版 zip 内容一一对应。
 */
export function collectPieceFiles(root) {
  const result = Object.fromEntries(POETRY_PIECES.map((piece) => [piece.key, []]))
  for (const stage of listStages(root)) {
    const files = stageFiles(root, stage)
    if (files.length === 0) continue
    result[pieceKeyOfStage(stage)].push(...files)
  }
  for (const key of Object.keys(result)) {
    for (const name of SHARED_ASSETS) {
      if (existsSync(join(root, name))) result[key].push(name)
    }
    for (const dir of SHARED_DIRS) result[key].push(...walk(root, dir))
    result[key] = [...new Set(result[key])].sort()
  }
  return result
}

/** 源目录里没有被任何分片覆盖的文件（说明文件与 .git 等点文件除外）；非空即为漏件 */
export function findUncoveredFiles(root, collected) {
  const covered = new Set(Object.values(collected).flat())
  return walk(root, '').filter((rel) => {
    if (rel.split('/').some((segment) => segment.startsWith('.'))) return false
    const name = rel.split('/').pop()
    return !IGNORED_NAMES.includes(name) && !covered.has(rel)
  })
}

/** 漏件即抛错，供发行脚本与索引生成脚本共用 */
export function assertCoverage(root, collected) {
  const missing = findUncoveredFiles(root, collected)
  if (missing.length > 0) {
    throw new Error(
      `诗词分片漏掉 ${missing.length} 个文件（会被客户端判为素材缺失）：\n` +
        missing.slice(0, 20).join('\n') +
        (missing.length > 20 ? `\n…其余 ${missing.length - 20} 个` : '')
    )
  }
}

const GENERATED_FILE = 'src/main/artifacts/poetryIndex.generated.ts'

/** 把分片清单写成客户端可读的 TS 索引 */
export function buildIndexSource(collected) {
  const chunks = [
    '/* 自动生成，请勿手改：node scripts/gen-poetry-index.mjs */',
    '/* 用途：客户端校验本地诗词缓存是否缺件，缺件时只重下这一片（GB-018）。 */',
    '',
    'export interface PoetryPieceIndex {',
    '  /** 发行版里的分片包文件名 */',
    '  file: string',
    '  /** 该分片应包含的所有素材相对路径（posix 风格，相对 artifacts/poetry） */',
    '  files: readonly string[]',
    '}',
    '',
    'export const POETRY_INDEX: Record<string, PoetryPieceIndex> = {'
  ]
  for (const piece of POETRY_PIECES) {
    const files = collected[piece.key] ?? []
    chunks.push(`  ${piece.key}: {`)
    chunks.push(`    file: '${piece.file}',`)
    chunks.push('    files: [')
    for (const file of files) chunks.push(`      '${file}',`)
    chunks.push('    ]')
    chunks.push('  },')
  }
  chunks.push('}')
  chunks.push('')
  return chunks.join('\n')
}

/** 生成 src/main/artifacts/poetryIndex.generated.ts，返回各分片文件数 */
export function writePoetryIndex(root, collected, outFile = join(root, GENERATED_FILE)) {
  mkdirSync(dirname(outFile), { recursive: true })
  writeFileSync(outFile, buildIndexSource(collected), 'utf8')
  return Object.fromEntries(
    POETRY_PIECES.map((piece) => [piece.key, (collected[piece.key] ?? []).length])
  )
}
