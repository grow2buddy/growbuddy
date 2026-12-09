import { describe, expect, it } from 'vitest'
import { PIXEL_ART, PIXEL_ICON_NAMES, hasPixelIcon, type PixelIconName } from './PixelIcon'
import { ACTIVITY_ICON_OPTIONS } from './ActivityIcon'

/**
 * 像素画稿是手写字符网格，最容易出的错是某一行少打或多打一格：
 * 渲染不会报错，只会让图标整体歪掉。这里把格式钉死。
 */
describe('像素图标画稿', () => {
  it('每张图都是 12 行 × 12 列', () => {
    for (const [name, rows] of Object.entries(PIXEL_ART)) {
      expect(rows, name).toHaveLength(12)
      rows.forEach((row, index) => {
        expect(row.length, `${name} 第 ${index + 1} 行`).toBe(12)
      })
    }
  })

  it('只用调色板里声明过的字符', () => {
    const allowed = new Set('.nwWsSgGyYrbp'.split(''))
    for (const [name, rows] of Object.entries(PIXEL_ART)) {
      for (const row of rows) {
        for (const char of row) {
          expect(allowed.has(char), `${name} 出现未知字符 ${char}`).toBe(true)
        }
      }
    }
  })

  it('家长能选的图标都真的有画稿', () => {
    for (const option of ACTIVITY_ICON_OPTIONS) {
      expect(hasPixelIcon(option.id), option.id).toBe(true)
    }
  })

  it('画稿名表与画稿一致', () => {
    expect([...PIXEL_ICON_NAMES].sort()).toEqual(Object.keys(PIXEL_ART).sort())
  })

  it('活动图标名可以在画稿表里查到', () => {
    const ids: PixelIconName[] = ACTIVITY_ICON_OPTIONS.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})