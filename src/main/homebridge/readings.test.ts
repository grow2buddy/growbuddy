import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  READING_LINE_CHARS,
  READING_PAGE_LINES,
  loadReadings,
  paginateReading,
  plainText,
  readingsForChild,
  saveReadings,
  type ReadingItem
} from './readings'

const item = (patch: Partial<ReadingItem> = {}): ReadingItem => ({
  id: 'r1',
  childId: '',
  title: '小猫钓鱼',
  body: '从前有一只小猫，跟着妈妈去河边钓鱼。',
  sort: 0,
  createdAt: '2026-12-11T00:00:00.000Z',
  updatedAt: '2026-12-11T00:00:00.000Z',
  ...patch
})

describe('阅读分页', () => {
  it('一屏一页、每行不超过 23 个汉字、一页不超过 10 行', () => {
    const body = '小猫钓鱼。'.repeat(75) // 300 字
    const pages = paginateReading(body)
    expect(pages.length).toBeGreaterThan(1)
    for (const page of pages) {
      const lines = page.split('\n')
      expect(lines.length).toBeLessThanOrEqual(READING_PAGE_LINES)
      for (const line of lines) expect([...line].length).toBeLessThanOrEqual(READING_LINE_CHARS)
    }
    // 全部字都还在（分页不丢字）
    expect(pages.join('').replace(/\n/g, '')).toBe(body)
  })

  it('600 字以内不超过 8 页上限，超长正文被截断而不是撑爆固件', () => {
    const ok = paginateReading('字'.repeat(600))
    expect(ok.length).toBeLessThanOrEqual(8)
    const huge = paginateReading('字'.repeat(5000))
    expect(huge.length).toBe(8)
  })

  it('段落空行保留一行，行首不留空格', () => {
    const pages = paginateReading('第一段。\n\n\n第二段。')
    expect(pages[0].split('\n').filter((line) => line === '').length).toBeLessThanOrEqual(1)
    expect(pages[0]).not.toMatch(/^ /)
  })

  it('英文按半角算，不会一行只挤几个词', () => {
    const pages = paginateReading('The quick brown fox jumps over the lazy dog. '.repeat(4))
    for (const line of pages[0].split('\n')) expect(line.length).toBeGreaterThan(20)
  })
})

describe('阅读材料存储', () => {
  it('读写往返并优先返回通用文章 + 自己孩子那篇', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gb-read-'))
    const file = join(dir, 'readings.json')
    saveReadings([item(), item({ id: 'r2', childId: 'kid-a' }), item({ id: 'r3', childId: 'kid-b' })], file)
    expect(loadReadings(file).map((each) => each.id)).toEqual(['r1', 'r2', 'r3'])
    expect(readingsForChild('kid-a', file).map((each) => each.id)).toEqual(['r1', 'r2'])
    expect(readingsForChild('kid-c', file).map((each) => each.id)).toEqual(['r1'])
  })

  it('坏文件不炸，返回空列表', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gb-read-'))
    const file = join(dir, 'readings.json')
    writeFileSync(file, '{ not json', 'utf8')
    expect(loadReadings(file)).toEqual([])
  })

  it('去掉引号和反斜杠，避免固件的极简 JSON 解析被截断', () => {
    expect(plainText('他说"你好"\\走吧')).toBe('他说”你好”／走吧')
  })
})