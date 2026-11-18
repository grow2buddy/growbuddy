import { describe, expect, it } from 'vitest'
import {
  parseDeskCheck,
  parseHomeworkReview,
  parseSchoolReminder
} from './phase2'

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
})
