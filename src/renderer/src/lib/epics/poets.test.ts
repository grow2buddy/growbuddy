import { describe, expect, it } from 'vitest'
import { poetCards } from './poets'
import { poetryPack } from './packs/poetry'

function cardNames(band: 'lower' | 'middle' | 'upper' | 'junior', completed: string[] = []): string[] {
  return poetCards(poetryPack, band, new Set(completed)).map((card) => card.poet.name)
}

describe('诗人卡册', () => {
  it('按学段只展示能走到的诗人', () => {
    expect(cardNames('lower')).toEqual([
      '李白',
      '骆宾王',
      '杜牧',
      '王维',
      '孟浩然',
      '王之涣',
      '柳宗元',
      '高鼎'
    ])
    expect(cardNames('upper')).toEqual([
      '李白',
      '杜甫',
      '苏轼',
      '骆宾王',
      '杜牧',
      '王维',
      '王昌龄',
      '李清照',
      '孟浩然',
      '王之涣',
      '柳宗元',
      '高鼎',
      '张继',
      '白居易',
      '孟郊',
      '郑燮'
    ])
  })

  it('集句、自选与「你」不生成诗人卡', () => {
    const names = cardNames('upper')
    expect(names).not.toContain('古诗集句')
    expect(names).not.toContain('小诗人')
    expect(names).not.toContain('你')
  })

  it('每通关一首诗点亮一张卡，全部点亮才算集齐', () => {
    const before = poetCards(poetryPack, 'lower', new Set())
    const libai = before.find((card) => card.poet.id === 'libai')
    expect(libai?.total).toBe(2)
    expect(libai?.done).toBe(0)
    expect(libai?.unlocked).toBe(false)
    expect(libai?.complete).toBe(false)

    const partial = poetCards(poetryPack, 'lower', new Set(['poem_open_2']))
    const partialLibai = partial.find((card) => card.poet.id === 'libai')
    expect(partialLibai?.done).toBe(1)
    expect(partialLibai?.unlocked).toBe(true)
    expect(partialLibai?.complete).toBe(false)

    const full = poetCards(poetryPack, 'lower', new Set(['poem_open_2', 'poem_land_1']))
    expect(full.find((card) => card.poet.id === 'libai')?.complete).toBe(true)
  })

  it('李白/杜甫/苏轼是重点套牌', () => {
    const cards = poetCards(poetryPack, 'upper', new Set())
    for (const id of ['libai', 'dufu', 'sushi']) {
      expect(cards.find((card) => card.poet.id === id)?.poet.featured).toBe(true)
    }
    expect(cards.find((card) => card.poet.id === 'dumu')?.poet.featured).toBeUndefined()
  })
})
