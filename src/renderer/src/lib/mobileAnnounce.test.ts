import { describe, expect, it } from 'vitest'
import type { AppData, Checkin } from '@shared/types'
import { mobileCheckinAnnouncements, MOBILE_ANNOUNCE_WINDOW_MS } from './mobileAnnounce'

const CHILD_ID = 'child_1'
const TODAY = '2026-12-09'
const AT = '2026-12-09T11:00:00.000Z'
const NOW = Date.parse(AT)

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    children: [{ id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: AT }],
    activities: [
      { id: 'act_read', name: '阅读', emoji: '📖', category: 'reading', type: 'behavior', weeklyGoal: 7 },
      { id: 'act_run', name: '跳绳', emoji: '🪢', category: 'sport', type: 'behavior', weeklyGoal: 5 },
      { id: 'act_art', name: '画画', emoji: '🎨', category: 'create', type: 'work', weeklyGoal: 2 },
      { id: 'act_old', name: '旧项目', emoji: '📦', category: 'habit', type: 'behavior', weeklyGoal: 0, archived: true }
    ],
    checkins: [],
    rules: [{ id: 'rule_1', name: '阅读小达人' }],
    ...overrides
  } as unknown as AppData
}

function checkin(overrides: Partial<Checkin> = {}): Checkin {
  return {
    id: 'chk_1',
    childId: CHILD_ID,
    activityId: 'act_read',
    date: TODAY,
    at: AT,
    by: 'child',
    ...overrides
  }
}

describe('手机端打卡播报', () => {
  it('单个打卡生成一条播报，带当天完成数与未归档项目总数', () => {
    const before = makeData()
    const after = makeData({ checkins: [checkin()] })
    const list = mobileCheckinAnnouncements({ before, after, now: NOW, today: TODAY })
    expect(list).toEqual([
      {
        kind: 'checkin',
        childName: '小满',
        activityName: '阅读',
        doneCount: 1,
        totalCount: 3,
        badges: []
      }
    ])
  })

  it('同一批连点多个项目合并成一条，不连播好几段', () => {
    const before = makeData()
    const after = makeData({
      checkins: [
        checkin({ id: 'chk_1', activityId: 'act_read' }),
        checkin({ id: 'chk_2', activityId: 'act_run' })
      ]
    })
    const list = mobileCheckinAnnouncements({ before, after, now: NOW, today: TODAY })
    expect(list).toHaveLength(1)
    expect(list[0].activityName).toBe('阅读、跳绳')
    expect(list[0].doneCount).toBe(2)
  })

  it('同一项目重复推送只算一次', () => {
    const record = checkin()
    const before = makeData({ checkins: [record] })
    const after = makeData({ checkins: [record] })
    expect(mobileCheckinAnnouncements({ before, after, now: NOW, today: TODAY })).toEqual([])
  })

  it('家长代打卡不播报', () => {
    const before = makeData()
    const after = makeData({ checkins: [checkin({ by: 'parent' })] })
    expect(mobileCheckinAnnouncements({ before, after, now: NOW, today: TODAY })).toEqual([])
  })

  it('电脑端离线太久才补到的打卡只补数据，不补播报', () => {
    const late = new Date(NOW - MOBILE_ANNOUNCE_WINDOW_MS - 60_000).toISOString()
    const before = makeData()
    const after = makeData({ checkins: [checkin({ at: late })] })
    expect(mobileCheckinAnnouncements({ before, after, now: NOW, today: TODAY })).toEqual([])
  })

  it('补发的新勋章跟着打卡播报一起念', () => {
    const before = makeData()
    const after = makeData({ checkins: [checkin()] })
    const list = mobileCheckinAnnouncements({
      before,
      after,
      newAwards: [
        { id: 'aw1', childId: CHILD_ID, ruleId: 'rule_1', date: TODAY, at: AT, medals: 2 },
        { id: 'aw2', childId: CHILD_ID, ruleId: 'rule_1', date: TODAY, at: AT, medals: 2 }
      ],
      now: NOW,
      today: TODAY
    })
    expect(list[0].badges).toEqual(['阅读小达人'])
  })

  it('昨天的补记不播报', () => {
    const before = makeData()
    const after = makeData({ checkins: [checkin({ date: '2026-12-08' })] })
    expect(mobileCheckinAnnouncements({ before, after, now: NOW, today: TODAY })).toEqual([])
  })

  it('一次补记多个孩子时按孩子分开播报', () => {
    const before = makeData({
      children: [
        { id: 'child_1', name: '小满', avatar: '🐻', color: 'sky', createdAt: AT },
        { id: 'child_2', name: '小川', avatar: '🐯', color: 'amber', createdAt: AT }
      ]
    } as Partial<AppData>)
    const after = makeData({
      children: [
        { id: 'child_1', name: '小满', avatar: '🐻', color: 'sky', createdAt: AT },
        { id: 'child_2', name: '小川', avatar: '🐯', color: 'amber', createdAt: AT }
      ],
      checkins: [checkin({ id: 'chk_1' }), checkin({ id: 'chk_2', childId: 'child_2', activityId: 'act_run' })]
    } as Partial<AppData>)
    const list = mobileCheckinAnnouncements({ before, after, now: NOW, today: TODAY })
    expect(list.map((item) => [item.childName, item.activityName])).toEqual([
      ['小满', '阅读'],
      ['小川', '跳绳']
    ])
  })
})