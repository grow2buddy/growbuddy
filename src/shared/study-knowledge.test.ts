import { describe, expect, it } from 'vitest'
import type { StudyKnowledgeCard } from './study'
import {
  buildKnowledgeHeat,
  canonicalKnowledgeKey,
  findEquivalentCard,
  groupKnowledgeCards,
  normalizeKnowledgeKey
} from './study-knowledge'

function card(overrides: Partial<StudyKnowledgeCard>): StudyKnowledgeCard {
  return {
    id: 'k1',
    childId: 'c1',
    subject: '数学',
    name: '两位数进位',
    due: '2026-12-05T00:00:00.000Z',
    stability: 10,
    difficulty: 5,
    elapsedDays: 1,
    scheduledDays: 4,
    reps: 2,
    lapses: 0,
    state: 2,
    lastReview: '2026-11-30T00:00:00.000Z',
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
    ...overrides
  }
}

describe('知识点归一', () => {
  it('去空白、标点，全角转半角，英文小写', () => {
    expect(normalizeKnowledgeKey('  分数 加减。 ')).toBe('分数加减')
    expect(normalizeKnowledgeKey('ＡＢＣ　字母')).toBe('abc字母')
    expect(normalizeKnowledgeKey('分数、加减；竖式')).toBe('分数加减竖式')
    expect(normalizeKnowledgeKey('')).toBe('')
  })

  it('去掉「法 / 运算 / 练习」这类通用后缀', () => {
    expect(canonicalKnowledgeKey('分数加减法')).toBe('分数加减')
    expect(canonicalKnowledgeKey('分数加减')).toBe('分数加减')
    expect(canonicalKnowledgeKey('两位数进位运算')).toBe('两位数进位')
    expect(canonicalKnowledgeKey('长方形面积应用题')).toBe('长方形面积')
  })

  it('主体太短时不再裁，避免「加法」被裁成「加」', () => {
    expect(canonicalKnowledgeKey('加法')).toBe('加法')
    expect(canonicalKnowledgeKey('口算')).toBe('口算')
  })

  it('不同含义的知识点不会被误合并', () => {
    expect(canonicalKnowledgeKey('分数')).not.toBe(canonicalKnowledgeKey('分数加减'))
  })
})

describe('写入前去重', () => {
  const list = [
    card({ id: 'a', childId: 'c1', subject: '数学', name: '分数加减' }),
    card({ id: 'b', childId: 'c2', subject: '数学', name: '竖式对齐' })
  ]

  it('不同写法命中同一张卡，复习进度不拆分', () => {
    const found = findEquivalentCard(list, { childId: 'c1', subject: '数学', name: '分数加减法' })
    expect(found?.id).toBe('a')
  })

  it('换孩子或换学科不会串卡', () => {
    expect(findEquivalentCard(list, { childId: 'c2', subject: '数学', name: '分数加减' })).toBeUndefined()
    expect(findEquivalentCard(list, { childId: 'c1', subject: '语文', name: '分数加减' })).toBeUndefined()
  })

  it('没有卡片或名字为空时返回 undefined', () => {
    expect(findEquivalentCard(undefined, { childId: 'c1', subject: '数学', name: '分数' })).toBeUndefined()
    expect(findEquivalentCard(list, { childId: 'c1', subject: '数学', name: '   ' })).toBeUndefined()
  })
})

describe('知识点分组', () => {
  it('同学科的同一写法合成一组，跨学科不合并', () => {
    const groups = groupKnowledgeCards([
      card({ id: 'a', name: '分数加减', reps: 3 }),
      card({ id: 'b', name: '分数加减法', reps: 1 }),
      card({ id: 'c', subject: '语文', name: '分数加减' })
    ])
    expect(groups).toHaveLength(2)
    const math = groups.find((group) => group.subject === '数学')
    expect(math?.members).toHaveLength(2)
    expect(math?.variants).toBe(2)
    expect(groups.find((group) => group.subject === '语文')?.members).toHaveLength(1)
  })

  it('展示名取最短写法，代表卡片取复习次数最多的那张', () => {
    const groups = groupKnowledgeCards([
      card({ id: 'a', name: '分数加减法', reps: 1, stability: 4 }),
      card({ id: 'b', name: '分数加减', reps: 5, stability: 4 })
    ])
    expect(groups[0].name).toBe('分数加减')
    expect(groups[0].anchor.id).toBe('b')
    expect(groups[0].variants).toBe(2)
  })

  it('掌握度取组内最好的一次，复习次数累加', () => {
    const groups = groupKnowledgeCards([
      card({ id: 'a', name: '分数加减', stability: 5, reps: 2 }),
      card({ id: 'b', name: '分数加减法', stability: 60, reps: 3 })
    ])
    expect(groups[0].mastery).toBe(1)
    expect(groups[0].level).toBe('solid')
    expect(groups[0].reps).toBe(5)
  })

  it('统计组内到期卡片数与最早复习时间', () => {
    const groups = groupKnowledgeCards(
      [
        card({ id: 'a', name: '分数加减', due: '2026-12-01T00:00:00.000Z' }),
        card({ id: 'b', name: '分数加减法', due: '2026-12-20T00:00:00.000Z' })
      ],
      '2026-12-10'
    )
    expect(groups[0].dueCount).toBe(1)
    expect(groups[0].due).toBe('2026-12-01T00:00:00.000Z')
  })

  it('缺学科或缺名字的卡片直接丢弃', () => {
    const groups = groupKnowledgeCards([
      card({ id: 'a', subject: '  ' }),
      card({ id: 'b', name: '   ' })
    ])
    expect(groups).toHaveLength(0)
  })
})

describe('知识点热力', () => {
  const cards = [
    card({ id: 'a', name: '分数加减', stability: 4, due: '2026-12-01T00:00:00.000Z' }),
    card({ id: 'b', name: '分数加减法', stability: 4 }),
    card({ id: 'c', name: '竖式对齐', stability: 40 }),
    card({ id: 'd', subject: '语文', name: '拼音声调', stability: 3 })
  ]

  it('按学科聚合，组内按待巩固优先排序', () => {
    const heat = buildKnowledgeHeat(cards, { today: '2026-12-10' })
    expect(heat.subjects.map((item) => item.subject)).toEqual(['数学', '语文'])
    const math = heat.subjects[0]
    expect(math.groups.map((group) => group.level)).toEqual(['weak', 'solid'])
    expect(math.counts).toEqual({ solid: 1, ok: 0, weak: 1, total: 2 })
    expect(heat.counts.total).toBe(3)
    expect(heat.mergedVariants).toBe(1)
  })

  it('指定学科时只返回该学科', () => {
    const heat = buildKnowledgeHeat(cards, { subject: '语文' })
    expect(heat.subjects).toHaveLength(1)
    expect(heat.subjects[0].groups[0].name).toBe('拼音声调')
    expect(heat.counts.total).toBe(1)
  })

  it('没有知识点时返回空结构', () => {
    const heat = buildKnowledgeHeat([])
    expect(heat.subjects).toEqual([])
    expect(heat.counts).toEqual({ solid: 0, ok: 0, weak: 0, total: 0 })
    expect(heat.mergedVariants).toBe(0)
  })

  it('学科平均掌握度取组掌握度均值', () => {
    const heat = buildKnowledgeHeat(cards, { subject: '数学' })
    const math = heat.subjects[0]
    const expected =
      math.groups.reduce((sum, group) => sum + group.mastery, 0) / math.groups.length
    expect(math.average).toBeCloseTo(expected, 6)
  })
})
