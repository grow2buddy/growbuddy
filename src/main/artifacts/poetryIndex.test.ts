/**
 * 诗词分片索引与素材目录的一致性守卫。
 *
 * 索引（poetryIndex.generated.ts）由 scripts/gen-poetry-index.mjs 生成，客户端靠它判断本地缓存缺哪些文件。
 * 素材通过 growbuddy-media 子模块更新；只要有人更新了素材却忘了重新生成索引，
 * 就会出现「新素材不在任何分片里」的缺件（GB-018），所以这里在单测阶段直接拦下来。
 */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { POETRY_INDEX } from './poetryIndex.generated'

const SOURCE = join(process.cwd(), 'src', 'renderer', 'public', 'poetry')
/** 子模块未初始化时跳过，避免在精简环境里误报 */
const available = existsSync(join(SOURCE, 'icons'))

function walk(rel: string, out: string[] = []): string[] {
  const full = rel ? join(SOURCE, rel) : SOURCE
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    const childRel = rel ? `${rel}/${entry.name}` : entry.name
    if (entry.isDirectory()) walk(childRel, out)
    else out.push(childRel)
  }
  return out
}

describe.skipIf(!available)('诗词分片索引', () => {
  it('索引里列出的文件都真实存在', () => {
    const missing = Object.entries(POETRY_INDEX).flatMap(([key, entry]) =>
      entry.files.filter((rel) => !existsSync(join(SOURCE, rel))).map((rel) => `${key}:${rel}`)
    )
    expect(missing).toEqual([])
  })

  it('素材目录里的每个文件都被某个分片覆盖（说明文件与点文件除外）', () => {
    const covered = new Set(Object.values(POETRY_INDEX).flatMap((entry) => entry.files))
    const uncovered = walk('').filter((rel) => {
      if (rel.split('/').some((segment) => segment.startsWith('.'))) return false
      if (rel.split('/').pop() === 'README.md') return false
      return !covered.has(rel)
    })
    expect(uncovered).toEqual([])
  })

  it('每个分片都带吉祥物与音效，保证单包可独立渲染', () => {
    for (const entry of Object.values(POETRY_INDEX)) {
      expect(entry.files).toContain('cat-peek.png')
      expect(entry.files.some((rel) => rel.startsWith('sounds/'))).toBe(true)
    }
  })
})
