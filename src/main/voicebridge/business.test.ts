import { describe, expect, it } from 'vitest'
import type { Activity, AppData, Reward } from '../../shared/types'
import { DEFAULT_SETTINGS } from '../../renderer/src/lib/seed'
import { applyVoiceAction, correctTranscript, describeSituation, pendingActivities } from './business'

/**
 * M5 语音业务动作的规则测试。
 *
 * 重点不是「话术对不对」，而是三件会被家长抓到的事：
 * 1. 非法/越界/重复的指令不许写库；
 * 2. 打卡守时段、兑换守库存与限次；
 * 3. 变更确实落到返回的数据上（调用方据此落库）。
 */

const CHILD_ID = 'child_1'
const NOW = new Date('2026-12-16T19:30:00+08:00')
const TODAY = '2026-12-16'

function activity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 'act_read',
    name: '阅读',
    emoji: '📖',
    category: 'reading',
    type: 'behavior',
    weeklyGoal: 5,
    ...overrides
  }
}

function reward(overrides: Partial<Reward> = {}): Reward {
  return {
    id: 'rwd_tv',
    name: '看电视',
    emoji: '📺',
    type: 'screen',
    cost: 5,
    device: '电视',
    minutes: 20,
    ...overrides
  }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 1,
    children: [{ id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-12-01T00:00:00.000Z' }],
    activities: [activity(), activity({ id: 'act_sport', name: '跳绳', emoji: '🤸' })],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [reward()],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    settings: { ...DEFAULT_SETTINGS, checkin: { enabled: false, weekdayStart: '18:00' } },
    activeChildId: CHILD_ID,
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    ...overrides
  } as AppData
}

describe('打卡', () => {
  it('说「跳绳」就记一条今天的打卡，返回数据里有记录', () => {
    const result = applyVoiceAction(makeData(), { type: 'checkin', activity: '跳绳' }, { childId: CHILD_ID, now: NOW })
    expect(result.ok).toBe(true)
    expect(result.reply).toContain('跳绳')
    expect(result.data?.checkins).toHaveLength(1)
    expect(result.data?.checkins[0]).toMatchObject({ childId: CHILD_ID, activityId: 'act_sport', date: TODAY, by: 'child' })
    expect(result.emotion).toBe('happy')
  })

  it('同一天同一个项目再打一次会被拦下，且不重复写', () => {
    const once = applyVoiceAction(makeData(), { type: 'checkin', activity: '跳绳' }, { childId: CHILD_ID, now: NOW })
    const twice = applyVoiceAction(once.data!, { type: 'checkin', activity: '跳绳' }, { childId: CHILD_ID, now: NOW })
    expect(twice.ok).toBe(false)
    expect(twice.data).toBeUndefined()
    expect(twice.reply).toContain('已经打过卡')
  })

  it('项目不存在时不写库，并把今天还没打的报出来', () => {
    const result = applyVoiceAction(makeData(), { type: 'checkin', activity: '弹钢琴' }, { childId: CHILD_ID, now: NOW })
    expect(result.ok).toBe(false)
    expect(result.data).toBeUndefined()
    expect(result.reply).toContain('阅读')
  })

  it('工作日时段未到就拒绝打卡（和界面侧同一条规则）', () => {
    const data = makeData({ settings: { ...DEFAULT_SETTINGS, checkin: { enabled: true, weekdayStart: '20:00' } } })
    const result = applyVoiceAction(data, { type: 'checkin', activity: '跳绳' }, { childId: CHILD_ID, now: NOW })
    expect(result.ok).toBe(false)
    expect(result.reply).toContain('20:00')
    expect(result.data).toBeUndefined()
  })

  it('归档项目不出现在待打清单里', () => {
    const data = makeData({ activities: [activity(), activity({ id: 'act_old', name: '旧项目', archived: true })] })
    expect(pendingActivities(data, CHILD_ID, TODAY).map((item) => item.id)).toEqual(['act_read'])
  })
})

describe('查询', () => {
  it('问今天还剩什么，报出未打卡项目数', () => {
    const result = applyVoiceAction(makeData(), { type: 'query', kind: 'today' }, { childId: CHILD_ID, now: NOW })
    expect(result.ok).toBe(true)
    expect(result.reply).toContain('2 项')
  })

  it('问勋章余额，按打卡奖与调整累计', () => {
    const data = makeData({
      awards: [{ id: 'a1', childId: CHILD_ID, ruleId: 'r1', date: TODAY, at: '2026-12-16T10:00:00.000Z', medals: 3 }],
      medalAdjustments: []
    })
    const result = applyVoiceAction(data, { type: 'query', kind: 'medals' }, { childId: CHILD_ID, now: NOW })
    expect(result.reply).toContain('3 枚')
  })

  it('没有计时就不编', () => {
    const result = applyVoiceAction(makeData(), { type: 'query', kind: 'timers' }, { childId: CHILD_ID, now: NOW })
    expect(result.reply).toContain('没有在计时')
  })
})

describe('兑换', () => {
  function richData(overrides: Partial<AppData> = {}): AppData {
    return makeData({
      awards: [{ id: 'a1', childId: CHILD_ID, ruleId: 'r1', date: TODAY, at: '2026-12-16T10:00:00.000Z', medals: 20 }],
      ...overrides
    })
  }

  it('勋章够、库存够时扣勋章并生成兑换记录', () => {
    const result = applyVoiceAction(richData(), { type: 'redeem', reward: '看电视' }, { childId: CHILD_ID, now: NOW })
    expect(result.ok).toBe(true)
    expect(result.data?.redemptions).toHaveLength(1)
    expect(result.data?.redemptions[0]).toMatchObject({ reward: '看电视', cost: 5, rewardId: 'rwd_tv' })
    expect(result.reply).toContain('还剩 15 枚')
  })

  it('勋章不够时不写库，并说清差多少', () => {
    const data = makeData({
      awards: [{ id: 'a1', childId: CHILD_ID, ruleId: 'r1', date: TODAY, at: '2026-12-16T10:00:00.000Z', medals: 2 }]
    })
    const result = applyVoiceAction(data, { type: 'redeem', reward: '看电视' }, { childId: CHILD_ID, now: NOW })
    expect(result.ok).toBe(false)
    expect(result.data).toBeUndefined()
    expect(result.reply).toContain('还差 3 枚')
  })

  it('库存为 0 时拒绝', () => {
    const data = richData({ rewards: [reward({ stock: 0 })] })
    const result = applyVoiceAction(data, { type: 'redeem', reward: '看电视' }, { childId: CHILD_ID, now: NOW })
    expect(result.ok).toBe(false)
    expect(result.reply).toMatch(/兑完/)
  })

  it('奖励名对不上时不瞎猜', () => {
    const result = applyVoiceAction(richData(), { type: 'redeem', reward: '冰淇淋' }, { childId: CHILD_ID, now: NOW })
    expect(result.ok).toBe(false)
    expect(result.data).toBeUndefined()
  })
})

describe('倒计时', () => {
  it('说 10 分钟就建一个 10 分钟的计时，归属绑定孩子', () => {
    const result = applyVoiceAction(makeData(), { type: 'timer', minutes: 10, title: '写作业' }, { childId: CHILD_ID, now: NOW })
    expect(result.ok).toBe(true)
    expect(result.data?.timers).toHaveLength(1)
    expect(result.data?.timers[0]).toMatchObject({ title: '写作业', minutes: 10, childId: CHILD_ID, status: 'running' })
  })

  it('超过两小时压到 120 分钟，防止一句话把计时开成一天', () => {
    const result = applyVoiceAction(makeData(), { type: 'timer', minutes: 600 }, { childId: CHILD_ID, now: NOW })
    expect(result.data?.timers[0].minutes).toBe(120)
  })
})

describe('背诵', () => {
  it('说诗名时只应一声，不写库（评测在下一轮录音）', () => {
    const result = applyVoiceAction(makeData(), { type: 'recite', title: '静夜思' }, { childId: CHILD_ID, now: NOW })
    expect(result.ok).toBe(true)
    expect(result.data).toBeUndefined()
    expect(result.reply).toContain('静夜思')
  })
})

describe('识别纠错', () => {
  it('把真机上听错的「多少肾脏」纠回「多少勋章」', () => {
    expect(correctTranscript('还有多少肾脏？')).toBe('还有多少勋章？')
    expect(correctTranscript('我还有多少胜脏？')).toBe('我还有多少勋章？')
    expect(correctTranscript('我还有几枚熏章')).toBe('我还有几枚勋章')
  })

  it('只纠固定搭配，不改正常的身体问题', () => {
    expect(correctTranscript('我的肾脏在哪里')).toBe('我的肾脏在哪里')
  })

  it('兑换、倒计时、打卡的常见谐音也纠', () => {
    expect(correctTranscript('我要对换零食')).toBe('我要兑换零食')
    expect(correctTranscript('帮我到计时五分钟')).toBe('帮我倒计时五分钟')
    expect(correctTranscript('给我打咖')).toBe('给我打卡')
  })
})

describe('现状摘要', () => {
  it('把待打卡与可兑换写进提示词上下文', () => {
    const text = describeSituation(makeData(), CHILD_ID, NOW)
    expect(text).toContain('小满')
    expect(text).toContain('阅读')
    expect(text).toContain('看电视')
  })

  it('摘要里不给数字，避免模型照着念错', () => {
    const text = describeSituation(makeData(), CHILD_ID, NOW)
    const body = text.replace(/\d{4}-\d{2}-\d{2}/g, '')
    expect(body).not.toMatch(/\d/)
  })
})
