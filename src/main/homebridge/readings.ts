/**
 * 阅读材料（家长精选的短文）
 *
 * 单独存一个 JSON 文件，不塞进 AppData / SQLite：
 * 1) 内容随时会被家长增删，单独文件好备份、好手改；
 * 2) 家庭桥只读，不需要参与 App 的数据迁移；
 * 3) 卡片机只按页取文本，分页规则放在这里，固件端不用做排版。
 *
 * 版式口径（跟固件 400×300、gb_font_16 对齐）：
 * 一行 23 个汉字，一页 10 行，最多 8 页 —— 也就是一篇 ≤ 600 字最舒服。
 */
import { app } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'

export interface ReadingItem {
  id: string
  /** 空字符串 = 所有孩子都能看 */
  childId: string
  title: string
  body: string
  sort: number
  createdAt: string
  updatedAt: string
}

export const READING_LINE_CHARS = 23
export const READING_PAGE_LINES = 10
export const READING_MAX_PAGES = 8

export function readingsFile(): string {
  return join(app.getPath('userData'), 'readings.json')
}

function normalize(raw: unknown): ReadingItem | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Partial<ReadingItem>
  if (typeof item.title !== 'string' || typeof item.body !== 'string') return null
  if (!item.title.trim() || !item.body.trim()) return null
  return {
    id: typeof item.id === 'string' && item.id ? item.id : randomUUID(),
    childId: typeof item.childId === 'string' ? item.childId : '',
    title: item.title.trim(),
    body: item.body,
    sort: typeof item.sort === 'number' && Number.isFinite(item.sort) ? item.sort : 0,
    createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString()
  }
}

export function loadReadings(file = readingsFile()): ReadingItem[] {
  if (!existsSync(file)) return []
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as { items?: unknown[] } | unknown[]
    const list = Array.isArray(parsed) ? parsed : parsed?.items
    if (!Array.isArray(list)) return []
    return list
      .map(normalize)
      .filter((item): item is ReadingItem => !!item)
      .sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title, 'zh-CN'))
  } catch {
    return []
  }
}

export function saveReadings(items: ReadingItem[], file = readingsFile()): void {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify({ version: 1, items }, null, 2), 'utf8')
}

/** 孩子能看到的东西：通用的（childId 为空）+ 自己的 */
export function readingsForChild(childId: string, file = readingsFile()): ReadingItem[] {
  return loadReadings(file).filter((item) => !item.childId || !childId || item.childId === childId)
}

/** 半角按 0.5 个汉字宽算：gb_font_16 里 ASCII 字形约 8px */
function charWidth(ch: string): number {
  return (ch.codePointAt(0) ?? 0) <= 0x7f ? 0.5 : 1
}

/** 行首禁则：这些字符不许出现在一行开头，宁可把上一行的最后一个字挤下来 */
const NO_LINE_START = '，。、；：？！）》」』】”’…—·%′″℃'

function wrapLine(text: string): string[] {
  const out: string[] = []
  let cur: string[] = []
  let width = 0
  for (const ch of text) {
    const w = ch === '\t' ? 2 : charWidth(ch)
    if (width + w > READING_LINE_CHARS) {
      if (NO_LINE_START.includes(ch) && cur.length > 1) {
        // 让标点跟着上一行：把上一行最后一个字挪下来
        const last = cur.pop() as string
        out.push(cur.join('').trimEnd())
        cur = [last]
        width = charWidth(last)
      } else {
        out.push(cur.join('').trimEnd())
        cur = []
        width = 0
        if (ch === ' ') continue
      }
    }
    cur.push(ch)
    width += w
  }
  out.push(cur.join('').trimEnd())
  return out
}

/** 把正文切成「一屏一页」的字符串数组，每页内部用 \n 换行 */
export function paginateReading(body: string): string[] {
  const lines: string[] = []
  const paragraphs = body.replace(/\r\n?/g, '\n').split('\n')
  for (const para of paragraphs) {
    const text = para.trimEnd()
    if (!text.trim()) {
      // 空行保留一行，段落之间有呼吸感，但不允许连续空行堆满屏
      if (lines.length && lines[lines.length - 1] !== '') lines.push('')
      continue
    }
    for (const line of wrapLine(text)) lines.push(line)
  }
  while (lines.length && lines[lines.length - 1] === '') lines.pop()

  const pages: string[] = []
  const chunks: string[][] = []
  for (let i = 0; i < lines.length; i += READING_PAGE_LINES) {
    const chunk = lines.slice(i, i + READING_PAGE_LINES)
    while (chunk.length && chunk[chunk.length - 1] === '') chunk.pop()
    chunks.push(chunk)
    if (chunks.length >= READING_MAX_PAGES) break
  }
  // 最后一页只剩一两行会很难看：从上一页匀几行下来，两边都别太空
  if (chunks.length > 1) {
    const last = chunks[chunks.length - 1]
    const prev = chunks[chunks.length - 2]
    if (last.length < 4 && prev.length > 3) {
      const move = Math.min(4 - last.length, prev.length - 3)
      if (move > 0) last.unshift(...prev.splice(prev.length - move, move))
    }
  }
  for (const chunk of chunks) pages.push(chunk.join('\n'))
  return pages.length ? pages : ['']
}

/** 固件用的是极简 JSON 解析：把引号、反斜杠换掉，避免提前截断 */
export function plainText(text: string): string {
  return text.replace(/\\/g, '／').replace(/"/g, '”')
}