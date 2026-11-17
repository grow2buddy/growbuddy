import { describe, expect, it } from 'vitest'
import { annotateLine, linePinyin } from './pinyin'

describe('古诗拼音标注', () => {
  it('逐字给出带声调的拼音', () => {
    const result = annotateLine('床前明月光')
    expect(result).toHaveLength(5)
    expect(result.map((item) => item.char).join('')).toBe('床前明月光')
    expect(result[0].py).toBe('chuáng')
    expect(result.every((item) => item.isHan)).toBe(true)
    expect(result.every((item) => item.py.length > 0)).toBe(true)
  })

  it('标点与空格不参与点读', () => {
    const result = annotateLine('鹅，鹅，鹅')
    expect(result).toHaveLength(5)
    const marks = result.filter((item) => !item.isHan)
    expect(marks.map((item) => item.char)).toEqual(['，', '，'])
    expect(marks.every((item) => item.py === '')).toBe(true)
  })

  it('支持多音字覆盖（斜 → xiá）', () => {
    const result = annotateLine('远上寒山石径斜', { 斜: 'xiá' })
    const last = result[result.length - 1]
    expect(last.char).toBe('斜')
    expect(last.py).toBe('xiá')
  })

  it('支持多字词覆盖（茱萸 → zhū yú）', () => {
    const result = annotateLine('遍插茱萸少一人', { 茱萸: 'zhū yú' })
    const chars = result.map((item) => item.char).join('')
    expect(chars).toBe('遍插茱萸少一人')
    const zhuyu = result.slice(2, 4)
    expect(zhuyu.map((item) => item.py)).toEqual(['zhū', 'yú'])
  })

  it('多字词覆盖优先于单字覆盖', () => {
    const result = annotateLine('茱萸', { 茱: 'mǒu', 茱萸: 'zhū yú' })
    expect(result.map((item) => item.py)).toEqual(['zhū', 'yú'])
  })

  it('整句拼音用空格连接，标点保留原样', () => {
    expect(linePinyin('床前明月光')).toBe('chuáng qián míng yuè guāng')
    expect(linePinyin('鹅，鹅')).toContain('，')
  })
})
