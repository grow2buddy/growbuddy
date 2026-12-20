import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import people from '../../../../shared/moon/data/people.json'
import grid from '../../../../shared/moon/data/grid.json'
import xiaonian from '../../../../shared/moon/data/xiaonian.json'
import { moonMomentArt, moonPersonArt, moonXiaonianArt, xiaonianOfStage } from './moonArt'
import { MOON_MOMENTS, momentOfCode } from './moonMoments'
import { moonPack } from './packs/moon'

const publicDir = join(process.cwd(), 'src/renderer/public')

const hasArt = (url: string) => {
  const file = join(publicDir, url.replace(/^\.?\//, ''))
  return existsSync(file) && statSync(file).size > 5000
}

describe('月亮史诗插画', () => {
  it('96 个人物都有立绘', () => {
    const missing = people.filter((p) => !hasArt(moonPersonArt(p.id))).map((p) => `${p.id} ${p.name}`)
    expect(missing).toEqual([])
  })

  it('24 个小年形态都有插画', () => {
    const missing = xiaonian.filter((x) => !hasArt(moonXiaonianArt(x.id))).map((x) => x.id)
    expect(missing).toEqual([])
  })

  it('格号换成对应形态', () => {
    expect(xiaonianOfStage('moon_1a')).toBe('X-01')
    expect(xiaonianOfStage('moon_12b')).toBe('X-24')
    expect(xiaonianOfStage('moon_5b')).toBe('X-10')
    expect(xiaonianOfStage(undefined)).toBe('X-01')
  })
})

describe('二十四个时刻的名字与封面', () => {
  it('每一格都有名字，且名字不重样、不是编号', () => {
    const missing = grid.filter((slot) => !momentOfCode(slot.code)).map((slot) => slot.code)
    expect(missing).toEqual([])
    expect(MOON_MOMENTS).toHaveLength(24)
    expect(new Set(MOON_MOMENTS.map((item) => item.name)).size).toBe(24)
    for (const item of MOON_MOMENTS) {
      expect(item.name).not.toMatch(/^卷/)
      expect(item.name.length).toBeGreaterThanOrEqual(3)
      expect(item.name.length).toBeLessThanOrEqual(11)
    }
  })

  it('名字里不出现谜面禁掉的词（人名、朝代名、都城名）', () => {
    const banned = ['卷', '秦', '汉', '唐', '宋', '元', '明', '清', '长安', '洛阳', '罗马', '巴格达']
    const hits = MOON_MOMENTS.filter((item) => banned.some((word) => item.name.includes(word)))
    expect(hits).toEqual([])
  })

  it('24 张封面都在', () => {
    const missing = MOON_MOMENTS.filter((item) => !hasArt(moonMomentArt(item.code))).map(
      (item) => `${item.code} ${item.name}`
    )
    expect(missing).toEqual([])
  })

  it('关卡卡面上是名字，编号留作小字', () => {
    const stage = moonPack.stages.find((item) => item.id === 'moon_4a')
    expect(stage?.title).toBe('把字写好，把数算准')
    expect(stage?.code).toBe('卷四·A')
    expect(stage?.cover).toContain('moon/moments/4a.webp')
    const chapter = moonPack.chapters.find((item) => item.id === 'moon_book_4')
    expect(chapter?.summary).toContain('把字写好，把数算准')
    expect(chapter?.cover).toContain('moon/moments/4a.webp')
  })
})
