import { describe, expect, it } from 'vitest'
import { mediaMime, normalizeMediaName } from './mediaName'

describe('mediaMime', () => {
  it('按扩展名还原缓存图片类型', () => {
    expect(mediaMime('photo.webp')).toBe('image/webp')
    expect(mediaMime('photo.PNG')).toBe('image/png')
    expect(mediaMime('photo.jpeg')).toBe('image/jpeg')
    expect(mediaMime('photo')).toBe('image/jpeg')
  })
})

describe('normalizeMediaName', () => {
  it('兼容旧数据的 works/ 前缀', () => {
    expect(normalizeMediaName('works/photo.webp')).toBe('photo.webp')
    expect(normalizeMediaName(' works\\photo.webp ')).toBe('photo.webp')
    expect(normalizeMediaName('photo.webp')).toBe('photo.webp')
  })
})
