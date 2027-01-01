import { describe, expect, it } from 'vitest'
import { missingFiles, parsePoetryMark, poetryPieceReady } from './poetry'

const SHA_A = 'a'.repeat(64)
const SHA_B = 'b'.repeat(64)

describe('parsePoetryMark', () => {
  it('旧版纯时间戳标记视为无标记', () => {
    expect(parsePoetryMark('2026-12-06T04:26:01.123Z')).toBeNull()
    expect(parsePoetryMark('')).toBeNull()
    expect(parsePoetryMark(null)).toBeNull()
  })

  it('读取新版 JSON 标记，sha 统一小写', () => {
    const mark = parsePoetryMark(JSON.stringify({ sha256: SHA_A.toUpperCase(), at: '2027-01-01T00:00:00.000Z' }))
    expect(mark?.sha256).toBe(SHA_A)
    expect(mark?.at).toBe('2027-01-01T00:00:00.000Z')
  })

  it('sha 不是 64 位十六进制时丢弃该字段', () => {
    expect(parsePoetryMark(JSON.stringify({ sha256: 'xyz' }))).toBeNull()
  })

  it('保留 shortfall 列表并过滤非字符串', () => {
    const mark = parsePoetryMark(JSON.stringify({ sha256: SHA_A, shortfall: ['a.png', 1, null, 'b.mp3'] }))
    expect(mark?.shortfall).toEqual(['a.png', 'b.mp3'])
  })

  it('空数组 / 空对象不产生标记', () => {
    expect(parsePoetryMark(JSON.stringify({}))).toBeNull()
    expect(parsePoetryMark(JSON.stringify({ shortfall: [] }))).toBeNull()
    expect(parsePoetryMark('[]')).toBeNull()
  })
})

describe('poetryPieceReady', () => {
  it('文件齐了直接可用，即使没有标记', () => {
    expect(poetryPieceReady(null, [], SHA_A)).toBe(true)
  })

  it('缺文件且无标记时要下载', () => {
    expect(poetryPieceReady(null, ['icons/poem_h3_260.png'], SHA_A)).toBe(false)
  })

  it('缺文件、标记是旧格式时也要下载一次', () => {
    expect(poetryPieceReady({ at: '2026-12-06T04:26:01.123Z' }, ['a.png'], SHA_A)).toBe(false)
  })

  it('已按同一压缩包确认远端就没有这些文件时不再重下', () => {
    const mark = { sha256: SHA_A, shortfall: ['a.png'] }
    expect(poetryPieceReady(mark, ['a.png'], SHA_A)).toBe(true)
  })

  it('远端分片换了新哈希后，重新允许下载', () => {
    const mark = { sha256: SHA_A, shortfall: ['a.png'] }
    expect(poetryPieceReady(mark, ['a.png'], SHA_B)).toBe(false)
  })

  it('标记里没有 sha 时不认为已确认', () => {
    expect(poetryPieceReady({ shortfall: ['a.png'] }, ['a.png'], SHA_A)).toBe(false)
  })
})

describe('missingFiles', () => {
  it('只返回不存在的条目', () => {
    const have = new Set(['a.png', 'b.mp3'])
    expect(missingFiles(['a.png', 'b.mp3', 'c.webp'], (rel) => have.has(rel))).toEqual(['c.webp'])
  })
})
