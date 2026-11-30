import { describe, expect, it } from 'vitest'
import { parseScoreCard, parseStudyHomeworkReview } from './study'

describe('作业点评解析', () => {
  it('解析字段并夹住分数范围', () => {
    const result = parseStudyHomeworkReview(
      JSON.stringify({
        score: 9,
        strengths: ['书写工整'],
        mistakes: ['第 3 题忘记进位'],
        tips: ['做完检查一遍'],
        encouragement: '今天很认真！',
        knowledgePoints: [
          { name: '两位数进位', mastery: 'strong' },
          { name: '竖式对齐', mastery: 'weak' }
        ]
      })
    )
    expect(result?.score).toBe(5)
    expect(result?.mistakes[0]).toContain('进位')
    expect(result?.knowledgePoints).toHaveLength(2)
    expect(result?.knowledgePoints[1].mastery).toBe('weak')
  })

  it('兼容 markdown 代码块，限制知识点数量与长度', () => {
    const points = Array.from({ length: 12 }, (_, index) => ({
      name: `知识点${index}超过八个字的情况`,
      mastery: 'strong'
    }))
    const result = parseStudyHomeworkReview(
      '```json\n' +
        JSON.stringify({ score: 3, strengths: [], mistakes: [], tips: [], encouragement: '加油', knowledgePoints: points }) +
        '\n```'
    )
    expect(result?.knowledgePoints).toHaveLength(8)
    expect(result?.knowledgePoints[0].name).toHaveLength(8)
  })

  it('无法解析返回 null', () => {
    expect(parseStudyHomeworkReview('这不是 JSON')).toBeNull()
  })
})

describe('成绩单识别解析', () => {
  it('解析各科成绩并保留合法排名', () => {
    const result = parseScoreCard(
      JSON.stringify({
        examName: '期中考试',
        date: '2026-11-10',
        items: [
          { subject: '语文', score: 92, fullScore: 100, rank: 3 },
          { subject: '数学', score: 88.6, fullScore: 100 }
        ],
        warnings: ['英语那行被遮挡']
      })
    )
    expect(result?.examName).toBe('期中考试')
    expect(result?.date).toBe('2026-11-10')
    expect(result?.items[0]).toEqual({ subject: '语文', score: 92, fullScore: 100, rank: 3 })
    expect(result?.items[1].score).toBe(89)
    expect(result?.warnings[0]).toContain('英语')
  })

  it('丢弃越界成绩，非法日期留空', () => {
    const result = parseScoreCard(
      JSON.stringify({
        examName: '',
        date: '11月10日',
        items: [
          { subject: '数学', score: 120, fullScore: 100 },
          { subject: '', score: 80, fullScore: 100 },
          { subject: '英语', score: 70 }
        ]
      })
    )
    expect(result?.examName).toBe('考试成绩')
    expect(result?.date).toBe('')
    expect(result?.items).toHaveLength(1)
    expect(result?.items[0]).toEqual({ subject: '英语', score: 70, fullScore: 100 })
  })

  it('无法解析返回 null', () => {
    expect(parseScoreCard('')).toBeNull()
  })
})
