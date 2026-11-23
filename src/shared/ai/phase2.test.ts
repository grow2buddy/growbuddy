import { describe, expect, it } from 'vitest'
import {
  parseDeskCheck,
  parseEpicStageHint,
  parseHomeworkReview,
  parseSchoolReminder
} from './phase2'
import { buildEpicStageHintMessages } from './prompts'

describe('Phase 2 模型输出解析', () => {
  it('作业检查：解析字段并限制分数范围', () => {
    const review = parseHomeworkReview(
      JSON.stringify({
        score: 9,
        strengths: ['字迹工整', '完成度高'],
        mistakes: ['第 3 题进位漏了'],
        tips: ['做完检查一遍'],
        encouragement: '你今天的字写得特别认真！'
      })
    )
    expect(review?.score).toBe(5)
    expect(review?.strengths).toHaveLength(2)
    expect(review?.mistakes[0]).toContain('进位')
    expect(review?.encouragement).toContain('认真')
  })

  it('作业检查：容忍 markdown 代码块包裹', () => {
    const review = parseHomeworkReview(
      '```json\n{"score": 3, "strengths": ["完成"], "mistakes": [], "tips": [], "encouragement": "继续加油"}\n```'
    )
    expect(review?.score).toBe(3)
    expect(review?.encouragement).toBe('继续加油')
  })

  it('作业检查：无法解析时返回 null', () => {
    expect(parseHomeworkReview('这不是 JSON')).toBeNull()
  })

  it('书桌检查：缺失整体评价时兜底为未判断', () => {
    const check = parseDeskCheck(JSON.stringify({ found: ['课本'], missing: [], suggestions: [] }))
    expect(check?.overall).toBe('未判断')
    expect(check?.found).toEqual(['课本'])
  })

  it('书桌检查：限制条目数量', () => {
    const check = parseDeskCheck(
      JSON.stringify({
        overall: '需要整理',
        found: ['a', 'b', 'c', 'd', 'e', 'f'],
        missing: ['x', 'y', 'z', 'w'],
        suggestions: ['s1', 's2', 's3']
      })
    )
    expect(check?.found).toHaveLength(5)
    expect(check?.missing).toHaveLength(3)
    expect(check?.suggestions).toHaveLength(2)
  })

  it('上学提醒：解析并兜底标题', () => {
    const reminder = parseSchoolReminder(
      JSON.stringify({
        items: ['语文书', '水杯'],
        clothing: '薄外套',
        notes: '有雨，带伞'
      })
    )
    expect(reminder?.title).toBe('今日上学提醒')
    expect(reminder?.items).toEqual(['语文书', '水杯'])
    expect(reminder?.notes).toContain('带伞')
  })

  it('上学提醒：非法输出返回 null', () => {
    expect(parseSchoolReminder('')).toBeNull()
  })

  it('史诗提示：解析普通 JSON 与 Markdown 代码块', () => {
    expect(parseEpicStageHint(JSON.stringify({ hint: '先观察每句诗写了什么。' }))).toBe(
      '先观察每句诗写了什么。'
    )
    expect(parseEpicStageHint('```json\n{"hint":"试着找出你最有把握的一项。"}\n```')).toBe(
      '试着找出你最有把握的一项。'
    )
  })

  it('史诗提示：拒绝非法或空输出并限制长度', () => {
    expect(parseEpicStageHint('这不是 JSON')).toBeNull()
    expect(parseEpicStageHint('{"hint":"   "}')).toBeNull()
    expect(parseEpicStageHint(JSON.stringify({ hint: '芽'.repeat(130) }))).toHaveLength(120)
  })

  it('史诗提示词：包含小芽身份、引导边界和当前上下文，不读取额外答案数据', () => {
    const input = {
      childContext: '孩子：小满',
      bandLabel: '小学低年级',
      epicTitle: '诗境之旅',
      stageTitle: '初见诗门',
      stageSummary: '把诗句送回石碑',
      taskCard: '完成拼诗',
      template: 'assemble',
      progress: { done: 1, total: 4 },
      builtInHints: ['先看每块碑上的字。'],
      previousHints: ['先读一遍诗句。'],
      code: 'print("hello")',
      gameData: { pairs: [{ left: '机密答案', right: '不应发送' }] }
    }
    const messages = buildEpicStageHintMessages(input)
    const content = messages.map((message) => message.content).join('\n')
    expect(content).toContain('你是小芽')
    expect(content).toContain('不得给出最终答案')
    expect(content).toContain('当前进度：1 / 4')
    expect(content).toContain('先读一遍诗句。')
    expect(content).toContain('print("hello")')
    expect(content).not.toContain('机密答案')
  })
})
