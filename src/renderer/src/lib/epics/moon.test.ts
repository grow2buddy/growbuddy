import { describe, expect, it } from 'vitest'
import type { EpicStageRecord } from '@shared/epic'
import { MOON_PEOPLE } from '@shared/moon'
import {
  GRAINS_MAX,
  candidateOrder,
  filterPeople,
  grainsFor,
  isGoldRun,
  isTruthRight,
  peopleOfCode,
  revealedCount,
  revealedPersonIds,
  searchRows,
  xiaonianId
} from './moon'

function record(stageId: string, patch: Partial<EpicStageRecord> = {}): EpicStageRecord {
  return {
    id: `rec-${stageId}`,
    childId: 'kid-1',
    epicId: 'moon',
    stageId,
    stageTitle: stageId,
    stageEmoji: '🌙',
    date: '2026-12-19',
    at: '2026-12-19T10:00:00.000Z',
    by: 'child',
    play: { template: 'guessWho', attempts: 1, durationMs: 1000 },
    ...patch
  }
}

describe('认人关计分', () => {
  it('一次就对、只听第一行、没要提示，拿满三颗', () => {
    expect(grainsFor({ revealed: 1, hints: 0, wrongs: 0 })).toBe(GRAINS_MAX)
  })

  it('听了三行或要了提示，只有两颗', () => {
    expect(grainsFor({ revealed: 3, hints: 0, wrongs: 0 })).toBe(2)
    expect(grainsFor({ revealed: 1, hints: 1, wrongs: 0 })).toBe(2)
  })

  it('猜错过再对，只有一颗', () => {
    expect(grainsFor({ revealed: 3, hints: 3, wrongs: 2 })).toBe(1)
  })

  it('四个人全满才给金粮', () => {
    expect(isGoldRun([3, 3, 3, 3])).toBe(true)
    expect(isGoldRun([3, 3, 3, 2])).toBe(false)
    expect(isGoldRun([3, 3, 3])).toBe(false)
  })

  it('真假判断按答案算对错', () => {
    expect(isTruthRight('传说', '传说')).toBe(true)
    expect(isTruthRight('确有其事', '传说')).toBe(false)
    expect(isTruthRight('传说', undefined)).toBe(true)
  })
})

describe('图鉴解锁', () => {
  it('玩过一格，这一格四张卡全翻开', () => {
    const ids = revealedPersonIds([record('moon_1a')], 'moon', 'kid-1')
    expect(ids.size).toBe(4)
    const four = peopleOfCode('卷一·A')
    expect([...ids].sort()).toEqual(four.map((person) => person.id).sort())
  })

  it('别的孩子、别的史诗的记录不算', () => {
    const ids = revealedPersonIds(
      [record('moon_2a', { childId: 'kid-2' }), record('moon_3b', { epicId: 'poetry' })],
      'moon',
      'kid-1'
    )
    expect(ids.size).toBe(0)
  })

  it('进度按认过的人数算，一共九十六', () => {
    const ids = revealedPersonIds([record('moon_1a'), record('moon_1b')], 'moon', 'kid-1')
    expect(revealedCount(ids)).toEqual({ done: 8, total: MOON_PEOPLE.length })
  })

  it('小年形态 id 稳定', () => {
    expect(xiaonianId('X-01')).toBe('moon_x01')
    expect(xiaonianId('X-24')).toBe('moon_x24')
  })
})

describe('图鉴筛选与检索', () => {
  it('按认知档筛', () => {
    expect(filterPeople(MOON_PEOPLE, { tier: '陌生' }).every((person) => person.tier === '陌生')).toBe(true)
  })

  it('按关键词能搜到人', () => {
    const hit = filterPeople(MOON_PEOPLE, { keyword: '孔子' })
    expect(hit.map((person) => person.name)).toContain('孔子')
  })

  it('空关键词返回全部', () => {
    expect(searchRows(MOON_PEOPLE, '', (person) => [person.name])).toHaveLength(MOON_PEOPLE.length)
  })

  it('候选顺序固定，重玩不变，且不丢人', () => {
    const one = candidateOrder(['孔子', '老子', '释迦牟尼', '居鲁士'], 23)
    const two = candidateOrder(['孔子', '老子', '释迦牟尼', '居鲁士'], 23)
    expect(one).toEqual(two)
    expect(new Set(one).size).toBe(4)
  })
})

describe('小地图位置点', () => {
  it('九十六个人每个人都能落到一个点上', async () => {
    const { personPin } = await import('./moonMap')
    const missing = MOON_PEOPLE.filter((person) => !personPin(person.id)).map((person) => person.name)
    expect(missing).toEqual([])
  })

  it('点落在框里，不会跑出小地图', async () => {
    const { personPin, pinPercent } = await import('./moonMap')
    for (const person of MOON_PEOPLE) {
      const pin = personPin(person.id)
      if (!pin) continue
      const at = pinPercent(pin)
      expect(at.x).toBeGreaterThanOrEqual(0)
      expect(at.x).toBeLessThanOrEqual(100)
      expect(at.y).toBeGreaterThanOrEqual(0)
      expect(at.y).toBeLessThanOrEqual(100)
    }
  })
})
