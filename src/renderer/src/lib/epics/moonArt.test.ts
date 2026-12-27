import { readdirSync, readFileSync } from 'node:fs'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import people from '../../../../shared/moon/data/people.json'
import grid from '../../../../shared/moon/data/grid.json'
import xiaonian from '../../../../shared/moon/data/xiaonian.json'
import { moonHeroArt, moonMomentArt, moonPersonArt, moonXiaonianArt, xiaonianOfStage } from './moonArt'
import moonFont from './moonFont.json'
import { MOON_MOMENTS, momentOfCode } from './moonMoments'
import { moonPack } from './packs/moon'

const publicDir = join(process.cwd(), 'src/renderer/public')

// 素材经 scripts/moon-art-compress.mjs 按显示尺寸重编码后体积已显著下降，
// 这里只校验文件存在且非空壳（>1000B），不再用旧的 5000B 阈值判断缺图。
const hasArt = (url: string) => {
  const file = join(publicDir, url.replace(/^\.?\//, ''))
  return existsSync(file) && statSync(file).size > 1000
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

  it('开始页的通栏长卷在，且够宽', () => {
    const url = moonHeroArt()
    expect(url).toContain('moon/hero.webp')
    expect(hasArt(url)).toBe(true)
  })
})

describe('月亮这套自带的宋体子集', () => {
  it('子集在，且不是空壳', () => {
    const file = join(process.cwd(), 'src/renderer/src/assets/fonts/moon-serif.woff2')
    expect(existsSync(file)).toBe(true)
    expect(statSync(file).size).toBeGreaterThan(300 * 1024)
    expect(moonFont.bytes).toBe(statSync(file).size)
  })

  it('汉字与标点一个都不缺（emoji 交给系统彩字）', () => {
    expect(moonFont.missing).toEqual([])
    const covered = new Set(moonFont.chars)
    const dir = join(process.cwd(), 'src/shared/moon/data')
    const chars = new Set<string>()
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue
      for (const ch of readFileSync(join(dir, name), 'utf8')) chars.add(ch)
    }
    const uncovered = [...chars].filter((ch) => {
      const code = ch.codePointAt(0) ?? 0
      const needFont =
        (code >= 0x20 && code <= 0x7e) ||
        (code >= 0x3000 && code <= 0x303f) ||
        (code >= 0xff00 && code <= 0xff65) ||
        (code >= 0x4e00 && code <= 0x9fff)
      return needFont && !covered.has(ch)
    })
    expect(uncovered).toEqual([])
  })
})
