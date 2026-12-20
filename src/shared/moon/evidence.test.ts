import { describe, expect, it } from 'vitest'
import { MOON_PEOPLE, MOON_TRUTHS } from './index'
import {
  classifyNature,
  evidenceBadge,
  evidenceOfPerson,
  evidenceOfTruth,
  externalGeneratedAt,
  externalLink,
  externalRefs
} from './evidence'

describe('依据分级', () => {
  it('本人留下的材料判一手', () => {
    expect(classifyNature('本人著作').level).toBe('一手')
    expect(classifyNature('本人手稿').level).toBe('一手')
    expect(classifyNature('一手（本人著作与书信）').level).toBe('一手')
  })

  it('同时代的他人记录也算一手', () => {
    expect(classifyNature('弟子记述（同时代）').level).toBe('一手')
    expect(classifyNature('口述、他人笔录').level).toBe('一手')
    expect(classifyNature('他身边的法官').level).toBe('一手')
    expect(classifyNature('正史（同时代史官）').level).toBe('一手')
  })

  it('后世追记判二手', () => {
    expect(classifyNature('正史（汉代追记）').level).toBe('二手')
    expect(classifyNature('后世传记（两百年后）').level).toBe('二手')
    expect(classifyNature('元末笔记，距她一百多年').level).toBe('二手')
    expect(classifyNature('正史（后一朝，据汉廷档案）').level).toBe('二手')
    expect(classifyNature('教内结集（数百年后写定）').level).toBe('二手')
  })

  it('本人著作经转述转抄要降一档', () => {
    expect(classifyNature('本人著作（大量转述）').level).toBe('二手')
    expect(classifyNature('本人记录（经转抄）').level).toBe('二手')
  })

  it('只有口耳相传的判仅传说', () => {
    expect(classifyNature('民间传说').level).toBe('仅传说')
    expect(classifyNature('').level).toBe('仅传说')
  })

  it('没有明显线索时保守判二手，并标记 low', () => {
    const result = classifyNature('他国地图')
    expect(result.level).toBe('二手')
    expect(result.confidence).toBe('low')
  })

  it('一手材料与后世转述并存时标 mixed', () => {
    const result = classifyNature('正史＋本人作品')
    expect(result.level).toBe('一手')
    expect(result.mixed).toBe(true)
  })

  it('命中的关键词一并返回，便于审计', () => {
    const result = classifyNature('正史（汉代追记）')
    expect(result.matched).toContain('追记')
  })
})

describe('真假档与依据强度的冲突提示', () => {
  it('确有其事但只有二手材料，提示结论过强', () => {
    const evidence = evidenceOfTruth(
      { id: 'TR-x', person: '某人', claim: 'a', truth: 'b', verdict: '确有其事', kind: 'k' },
      MOON_PEOPLE.find((person) => person.name === '孔子') ?? null
    )
    expect(evidence.flags.length).toBeGreaterThan(0)
  })

  it('传说档却有一手材料，提示该纠正是说法本身', () => {
    const person = MOON_PEOPLE.find((item) => item.source && classifyNature(item.source.nature).level === '一手' && item.truth?.verdict === '传说')
    if (person?.truth) {
      expect(evidenceOfPerson(person).flags.some((flag) => flag.includes('一手材料'))).toBe(true)
    }
  })
})

describe('外部数据的边界行为', () => {
  it('采集与否都不影响调用方：时间戳可空、未知条目给空结果', () => {
    // 采集跑过是 ISO 串，没跑过是 null —— 两种都允许，界面不应崩
    const generated = externalGeneratedAt()
    expect(generated === null || typeof generated === 'string').toBe(true)
    expect(externalLink('P-999')).toBeNull()
    expect(externalRefs('TR-999')).toEqual([])
  })
})

describe('96 条内容全量可判级', () => {
  it('每个人都能给出等级与理由', () => {
    const counts = { 一手: 0, 二手: 0, 仅传说: 0 }
    const low: string[] = []
    for (const person of MOON_PEOPLE) {
      const evidence = evidenceOfPerson(person)
      counts[evidence.level] += 1
      expect(evidence.reason.length).toBeGreaterThan(0)
      expect(evidenceBadge(evidence).length).toBeGreaterThan(0)
      if (evidence.confidence === 'low') low.push(`${person.id} ${person.source?.nature ?? ''}`)
    }
    console.log('依据分布', JSON.stringify(counts), '低置信', low.length, JSON.stringify(low))
    expect(counts.一手 + counts.二手 + counts.仅传说).toBe(MOON_PEOPLE.length)
  })

  it('96 条真假判断都能挂上依据', () => {
    for (const truth of MOON_TRUTHS) {
      const person = MOON_PEOPLE.find((item) => item.name === truth.person) ?? null
      const evidence = evidenceOfTruth(truth, person)
      expect(['一手', '二手', '仅传说']).toContain(evidence.level)
    }
  })
})
