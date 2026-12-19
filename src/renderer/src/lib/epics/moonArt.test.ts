import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import people from '../../../../shared/moon/data/people.json'
import xiaonian from '../../../../shared/moon/data/xiaonian.json'
import { moonPersonArt, moonXiaonianArt, xiaonianOfStage } from './moonArt'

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
