import { describe, expect, it } from 'vitest'
import type { StudyHomework } from './study'
import {
  MAX_REPEAT_DAYS,
  recentHomeworkTemplates,
  repeatHomeworkDates,
  repeatLabel,
  shiftRepeatDueDate
} from './study-template'

function homework(overrides: Partial<StudyHomework>): StudyHomework {
  return {
    id: 'h1',
    childId: 'c1',
    stage: 'lower',
    subject: '数学',
    title: '口算一页',
    date: '2026-12-14',
    status: 'assigned',
    at: '2026-12-14T08:00:00.000Z',
    by: 'child',
    createdAt: '2026-12-14T08:00:00.000Z',
    updatedAt: '2026-12-14T08:00:00.000Z',
    ...overrides
  }
}

describe('常用作业模板', () => {
  it('同标题合并成一条，保留最近一次的内容和知识点', () => {
    const templates = recentHomeworkTemplates(
      [
        homework({ id: 'a', date: '2026-12-10', content: '旧要求', knowledgePoints: ['旧点'] }),
        homework({ id: 'b', date: '2026-12-13', content: '新要求', knowledgePoints: ['口算'] })
      ],
      'c1'
    )
    expect(templates).toHaveLength(1)
    expect(templates[0].times).toBe(2)
    expect(templates[0].lastDate).toBe('2026-12-13')
    expect(templates[0].content).toBe('新要求')
    expect(templates[0].knowledgePoints).toEqual(['口算'])
  })

  it('按最近布置排序，同学科优先但不丢其他学科', () => {
    const templates = recentHomeworkTemplates(
      [
        homework({ id: 'a', subject: '语文', title: '抄写生字', date: '2026-12-16' }),
        homework({ id: 'b', subject: '数学', title: '口算一页', date: '2026-12-14' }),
        homework({ id: 'c', subject: '英语', title: '读课文', date: '2026-12-15' })
      ],
      'c1',
      { subject: '数学', limit: 3 }
    )
    expect(templates[0].title).toBe('口算一页')
    expect(templates.map((item) => item.title)).toEqual(['口算一页', '抄写生字', '读课文'])
  })

  it('忽略其他孩子、空标题，并夹住数量上限', () => {
    const list = Array.from({ length: 9 }, (_, index) =>
      homework({ id: `h${index}`, title: `作业${index}`, date: `2026-12-${10 + index}` })
    )
    list.push(homework({ id: 'x', childId: 'c2', title: '别人的作业' }))
    list.push(homework({ id: 'y', title: '   ' }))
    const templates = recentHomeworkTemplates(list, 'c1')
    expect(templates).toHaveLength(4)
    expect(templates.every((item) => item.title !== '别人的作业')).toBe(true)
  })

  it('没有历史作业时返回空列表', () => {
    expect(recentHomeworkTemplates(undefined, 'c1')).toEqual([])
    expect(recentHomeworkTemplates([], 'c1')).toEqual([])
  })
})

describe('连续布置', () => {
  it('从当天起连续生成日期', () => {
    expect(repeatHomeworkDates('2026-12-18', 3)).toEqual(['2026-12-18', '2026-12-19', '2026-12-20'])
    expect(repeatHomeworkDates('2026-12-30', 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01'])
  })

  it('天数会被夹在 1 到上限之间', () => {
    expect(repeatHomeworkDates('2026-12-18', 0)).toEqual(['2026-12-18'])
    expect(repeatHomeworkDates('2026-12-18', 99)).toHaveLength(MAX_REPEAT_DAYS)
    expect(repeatHomeworkDates('2026-12-18', 2.7)).toHaveLength(2)
  })

  it('截止日期按同样天数顺延，没填则保持为空', () => {
    expect(shiftRepeatDueDate('2026-12-20', 2)).toBe('2026-12-22')
    expect(shiftRepeatDueDate(undefined, 2)).toBeUndefined()
  })

  it('生成给人看的布置说明', () => {
    expect(repeatLabel(['2026-12-18'])).toBe('只布置今天')
    expect(repeatLabel(repeatHomeworkDates('2026-12-18', 3))).toBe(
      '连续 3 天 · 12月18日–12月20日'
    )
  })
})
