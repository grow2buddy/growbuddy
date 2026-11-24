import { describe, expect, it } from 'vitest'
import { buildGrowthRecognizeMessages } from '@shared/ai/prompts'
import { parseGrowthRecognition } from './growthRecognize'

describe('parseGrowthRecognition', () => {
  it('解析视力单中的左右眼与身高', () => {
    const result = parseGrowthRecognition(
      JSON.stringify({
        date: '2026-11-01',
        confidence: 0.86,
        measurements: [
          { metric: 'vision_left', value: 150 },
          { metric: '右眼度数', value: 175 },
          { metric: 'height', value: 133.5 }
        ],
        moment: {}
      })
    )
    expect(result?.measurements).toEqual([
      { metricId: 'vision_left', value: 150 },
      { metricId: 'vision_right', value: 175 },
      { metricId: 'height', value: 133.5 }
    ])
    expect(result?.date).toBe('2026-11-01')
    expect(result?.confidence).toBeCloseTo(0.86)
  })

  it('过滤越界值与重复指标', () => {
    const result = parseGrowthRecognition(
      JSON.stringify({
        measurements: [
          { metric: 'height', value: 20 },
          { metric: 'height', value: 130 },
          { metric: '身高', value: 140 },
          { metric: 'weight', value: 30 },
          { metric: '不认识', value: 1 }
        ]
      })
    )
    expect(result?.measurements).toEqual([
      { metricId: 'height', value: 130 },
      { metricId: 'weight', value: 30 }
    ])
  })

  it('作文保留正文，奖状保留颁发单位', () => {
    const essay = parseGrowthRecognition(
      JSON.stringify({
        moment: {
          kind: 'essay',
          title: '我的妈妈',
          note: '语言生动',
          content: '妈妈像一棵大树。'
        }
      })
    )
    expect(essay?.moment).toEqual({
      kind: 'essay',
      title: '我的妈妈',
      note: '语言生动',
      content: '妈妈像一棵大树。',
      tags: []
    })

    const award = parseGrowthRecognition(
      JSON.stringify({
        moment: {
          kind: 'award',
          title: '阅读之星',
          note: '学校 · 阅读之星',
          content: '不应保留'
        }
      })
    )
    expect(award?.moment?.kind).toBe('award')
    expect(award?.moment?.note).toBe('学校 · 阅读之星')
    expect(award?.moment?.content).toBe('')
  })

  it('标题为空或类型非法时降级', () => {
    expect(parseGrowthRecognition(JSON.stringify({ moment: { kind: 'song', title: '' } }))?.moment)
      .toBeUndefined()
    const fallback = parseGrowthRecognition(
      JSON.stringify({ moment: { kind: 'song', title: '第一次坐地铁' } })
    )
    expect(fallback?.moment?.kind).toBe('custom')
    expect(fallback?.moment?.title).toBe('第一次坐地铁')
  })

  it('未来日期与非法日期降级为空', () => {
    expect(parseGrowthRecognition(JSON.stringify({ date: '2999-01-01' }))?.date).toBe('')
    expect(parseGrowthRecognition(JSON.stringify({ date: '11/01' }))?.date).toBe('')
  })

  it('容错代码块包裹的 JSON', () => {
    const text = '```json\n{"measurements":[{"metric":"weight","value":28}]}\n```'
    expect(parseGrowthRecognition(text)?.measurements).toEqual([{ metricId: 'weight', value: 28 }])
  })

  it('无法解析时返回 null', () => {
    expect(parseGrowthRecognition('not json')).toBeNull()
  })

  it('兼容英文左右眼别名与数字字符串', () => {
    const result = parseGrowthRecognition(
      JSON.stringify({
        measurements: [
          { metric: 'left_eye', value: '150' },
          { metric: 'right eye', value: 175 },
          { metric: 'weight', value: '28.6' }
        ]
      })
    )
    expect(result?.measurements).toEqual([
      { metricId: 'vision_left', value: 150 },
      { metricId: 'vision_right', value: 175 },
      { metricId: 'weight', value: 28.6 }
    ])
  })

  it('丢弃非数字、越界与空字段的脏数据', () => {
    const result = parseGrowthRecognition(
      JSON.stringify({
        date: '2026/11/01',
        confidence: 3,
        measurements: [
          { metric: 'height', value: 'abc' },
          { metric: 'height', value: null },
          { metric: 'vision_left', value: -20 },
          null,
          { metric: 'weight', value: 28.6 }
        ]
      })
    )
    expect(result?.measurements).toEqual([{ metricId: 'weight', value: 28.6 }])
    expect(result?.date).toBe('')
    expect(result?.confidence).toBe(1)
  })

  it('模型附带额外字段或空标签时不报错', () => {
    const result = parseGrowthRecognition(
      JSON.stringify({
        measurements: [{ metric: 'height', value: 133.5, unit: 'cm' }],
        moment: { kind: 'award', title: '阅读之星', tags: ['荣誉', '', null, 1] },
        extra: { anything: true }
      })
    )
    expect(result?.measurements).toEqual([{ metricId: 'height', value: 133.5 }])
    expect(result?.moment?.title).toBe('阅读之星')
    expect(result?.moment?.tags).toEqual(['荣誉'])
  })
})

describe('buildGrowthRecognizeMessages', () => {
  it('包含 JSON 结构与识别方向', () => {
    const messages = buildGrowthRecognizeMessages({
      childContext: '孩子：小星',
      hint: 'measurement',
      hasImages: true
    })
    expect(messages).toHaveLength(2)
    expect(messages[0].content).toContain('成长档案')
    expect(messages[0].content).toContain('"measurements"')
    expect(messages[0].content).toContain('只提取身体数据')
    expect(messages[1].content).toContain('孩子：小星')
    expect(messages[1].content).toContain('是否有照片：是')
  })
})
