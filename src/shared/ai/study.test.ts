import { describe, expect, it } from 'vitest'
import {
  parseScoreCard,
  parseStudyActions,
  parseStudyHomeworkBrief,
  parseStudyHomeworkReview,
  studyActionsOf
} from './study'

describe('作业解读解析', () => {
  it('解析解读字段并归一化难度', () => {
    const result = parseStudyHomeworkBrief(
      JSON.stringify({
        summary: '练习两位数进位加法，重点是进位处理。',
        difficulty: 'hard',
        focus: ['个位相加满十要进位'],
        tips: ['先做竖式再口算'],
        encouragement: '慢慢算，你一定可以！'
      })
    )
    expect(result?.summary).toContain('两位数进位')
    expect(result?.difficulty).toBe('hard')
    expect(result?.focus).toHaveLength(1)
    expect(result?.tips[0]).toContain('竖式')
  })

  it('难度未知时回退为适中，空内容返回 null', () => {
    const result = parseStudyHomeworkBrief(
      JSON.stringify({ summary: '复习课文', difficulty: '未知', focus: [], tips: [] })
    )
    expect(result?.difficulty).toBe('normal')
    expect(parseStudyHomeworkBrief('{}')).toBeNull()
    expect(parseStudyHomeworkBrief('不是 JSON')).toBeNull()
  })
})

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

describe('结构化动作解析', () => {
  it('嵌套在 actions 里的讲解、练习、家长提示都能读出来', () => {
    const result = parseStudyHomeworkReview(
      JSON.stringify({
        score: 4,
        strengths: [],
        mistakes: ['进位漏了'],
        tips: [],
        encouragement: '继续加油',
        knowledgePoints: [],
        actions: {
          explain: '个位相加满十，就要向十位进 1。',
          drills: ['7+8 等于几？', '16+9 先算哪一位？', '38+25 满十了吗？'],
          parentTips: ['先问他是怎么算的，别急着说错了']
        }
      })
    )
    expect(result?.actions.explain).toContain('进 1')
    expect(result?.actions.drills).toHaveLength(3)
    expect(result?.actions.parentTips[0]).toContain('别急着')
  })

  it('模型把三个字段平铺在顶层时也能兼容', () => {
    const actions = parseStudyActions({
      explain: '先读题再动笔',
      drills: ['这道题问什么？'],
      parentTips: []
    })
    expect(actions.explain).toBe('先读题再动笔')
    expect(actions.drills).toEqual(['这道题问什么？'])
    expect(actions.parentTips).toEqual([])
  })

  it('练习最多 3 道、单条最长 60 字，家长提示最多 2 条', () => {
    const actions = parseStudyActions({
      explain: '一'.repeat(200),
      drills: Array.from({ length: 6 }, (_, index) => `练习${index}${'长'.repeat(80)}`),
      parentTips: ['提示一', '提示二', '提示三']
    })
    expect(actions.explain).toHaveLength(120)
    expect(actions.drills).toHaveLength(3)
    expect(actions.drills[0]).toHaveLength(60)
    expect(actions.parentTips).toHaveLength(2)
  })

  it('缺字段或类型不对时返回空动作，不抛错', () => {
    const actions = parseStudyActions({ drills: 'not-an-array', parentTips: [1, 2] })
    expect(actions).toEqual({ explain: '', drills: [], parentTips: [] })
  })

  it('解读结果也带结构化动作', () => {
    const brief = parseStudyHomeworkBrief(
      JSON.stringify({
        summary: '练习两位数进位加法。',
        difficulty: 'normal',
        focus: ['满十进一'],
        tips: [],
        encouragement: '慢慢来',
        actions: { explain: '满十进一', drills: ['9+6 怎么算？'], parentTips: ['别代劳'] }
      })
    )
    expect(brief?.actions.explain).toBe('满十进一')
    expect(brief?.actions.drills).toHaveLength(1)
  })

  it('旧版本存下的洞察没有 actions 时不炸，返回空动作', () => {
    expect(studyActionsOf(undefined)).toEqual({ explain: '', drills: [], parentTips: [] })
    expect(studyActionsOf({})).toEqual({ explain: '', drills: [], parentTips: [] })
    expect(studyActionsOf({ actions: { explain: '旧数据' } })).toEqual({
      explain: '旧数据',
      drills: [],
      parentTips: []
    })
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
