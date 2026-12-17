import { describe, expect, it } from 'vitest'
import {
  greetingScene,
  hasLine,
  pickLine,
  remainingLine,
  type LineScene
} from './lines'

/**
 * 台词的硬约束（方案 8.4 + persona）：
 * - 每个场景都得有句子，不能空着；
 * - 同一 seed 挑同一句，不能每帧换话；
 * - 早上不说晚安，晚上不说早上好；
 * - 句式短、不用 Markdown、不叠感叹号、不承诺做不到的事。
 */

/** 语料清单在这里抄一份：新增场景忘了写文案，这条会先红 */
const SCENES: LineScene[] = [
  'greeting.morning',
  'greeting.back',
  'tap',
  'tapMany',
  'wake',
  'drag',
  'celebrate.checkin',
  'celebrate.goal',
  'celebrate.badge',
  'celebrate.petStage',
  'celebrate.epic',
  'deny.medals',
  'deny.window',
  'deny.soldOut',
  'listen',
  'thinking',
  'quiet',
  'pet',
  'works',
  'badges',
  'rewards',
  'remaining',
  'study',
  'sleep'
]

describe('lines 语料', () => {
  it('每个场景都有句子', () => {
    for (const scene of SCENES) {
      expect(hasLine(scene), scene).toBe(true)
    }
  })

  it('挑出来的句子都不空、不超长、不带 Markdown', () => {
    for (const scene of SCENES) {
      for (let seed = 0; seed < 12; seed += 1) {
        const line = pickLine(scene, { childName: '东东', remaining: 3 }, seed)
        expect(line.length, `${scene}#${seed}`).toBeGreaterThan(0)
        // 一句一口气说完，40 字封顶；{n} 与名字替换后再判断
        expect(line.length, `${scene}#${seed}:${line}`).toBeLessThanOrEqual(40)
        expect(line).not.toMatch(/[*_`#]/)
        expect(line).not.toMatch(/!!|！！/)
      }
    }
  })

  it('同一 seed 永远挑同一句', () => {
    const first = pickLine('tap', {}, 7)
    const again = pickLine('tap', {}, 7)
    expect(again).toBe(first)
  })

  it('不承诺做不到的事', () => {
    for (const scene of SCENES) {
      for (let seed = 0; seed < 12; seed += 1) {
        const line = pickLine(scene, { remaining: 2 }, seed)
        expect(line).not.toMatch(/播放|视频|放歌|打开动画/)
      }
    }
  })
})

describe('时段语料不串', () => {
  it('早上 6–9 点用早上好，其余用「你回来啦」', () => {
    const at = (hour: number) => new Date(2026, 11, 17, hour, 0, 0).getTime()
    expect(greetingScene(at(6))).toBe('greeting.morning')
    expect(greetingScene(at(9))).toBe('greeting.morning')
    expect(greetingScene(at(5))).toBe('greeting.back')
    expect(greetingScene(at(10))).toBe('greeting.back')
    expect(greetingScene(at(21))).toBe('greeting.back')
  })

  it('早上那一组里不出现晚安与明天见', () => {
    for (let seed = 0; seed < 20; seed += 1) {
      expect(pickLine('greeting.morning', {}, seed)).not.toMatch(/晚安|明天见|睡/)
    }
  })

  it('晚安那一组里不出现早上好', () => {
    for (let seed = 0; seed < 20; seed += 1) {
      expect(pickLine('sleep', {}, seed)).not.toMatch(/早上好|早呀/)
    }
  })
})

describe('「还有 N 项」', () => {
  it('把 n 换成实际数量', () => {
    const line = remainingLine(3)
    expect(line).toBeTruthy()
    expect(line).toContain('3')
    expect(line).not.toContain('{n}')
  })

  it('0 项与未知数量都不说', () => {
    expect(remainingLine(0)).toBeNull()
    expect(remainingLine(undefined)).toBeNull()
  })

  it('1 项也照说，不会变成 0', () => {
    expect(remainingLine(1)).toContain('1')
  })
})
