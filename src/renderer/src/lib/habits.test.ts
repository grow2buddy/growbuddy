import { describe, expect, it } from 'vitest'
import type { AppData, Child } from '@shared/types'
import { createSeedData } from './seed'
import {
  HABIT_DEFAULT_SETTINGS,
  HABIT_PRESETS,
  autoExcuseStaleDisputes,
  civilCount,
  confirmHabitRepair,
  createPresetRules,
  ensureHabitRules,
  habitChecklist,
  habitDailyUsed,
  habitNoBalanceLabel,
  habitObservationDay,
  habitSettings,
  habitTodaySummary,
  habitWeekReport,
  rejectHabitProof,
  repairExpiredHabit,
  repairHabitByChild,
  requestHabitHelp,
  disputeHabit,
  resolveHabitDispute,
  excuseHabit,
  recordHabits,
  revokeHabit,
  revokeHabitBatch,
  settleHabitObservations
} from '@shared/habits'

const T = '2026-12-05T10:00:00.000Z'

function child(id: string, name: string): Child {
  return { id, name, avatar: '🐻', color: 'sky', createdAt: '2026-11-01T12:00:00.000Z' }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  const base = createSeedData()
  return {
    ...base,
    children: [child('c1', '哥哥'), child('c2', '弟弟')],
    awards: [
      { id: 'a1', childId: 'c1', ruleId: 'r1', date: '2026-12-01', at: '2026-12-01T00:00:00.000Z', medals: 10 },
      { id: 'a2', childId: 'c2', ruleId: 'r1', date: '2026-12-01', at: '2026-12-01T00:00:00.000Z', medals: 10 }
    ],
    medalAdjustments: [],
    habitRules: createPresetRules(T),
    habitObservations: [],
    ...overrides
  }
}

function record(
  data: AppData,
  overrides: Partial<Parameters<typeof recordHabits>[1]> = {}
): AppData {
  return recordHabits(data, {
    childIds: ['c1'],
    ruleId: 'habit_rule_socks',
    at: T,
    ...overrides
  }).data
}

describe('记录归属日期按本地时区算', () => {
  it('本地 0 点后记的记录不会落到前一天', () => {
    const early = new Date(2026, 11, 24, 0, 30, 0) // 本地 2026-12-24 00:30
    const data = record(makeData(), { at: early.toISOString() })
    expect(data.habitObservations?.[0].date).toBe('2026-12-24')
    expect(habitDailyUsed(data, 'c1', '2026-12-24')).toBe(1)
    expect(habitTodaySummary(data, '2026-12-24').recorded).toBe(1)
  })

  it('历史数据里按 UTC 截出的错日期也能被纠正着读', () => {
    const early = new Date(2026, 11, 24, 0, 30, 0).toISOString()
    expect(habitObservationDay({ at: early, date: '2026-12-23' })).toBe('2026-12-24')
    const data = makeData({
      habitObservations: [
        {
          ...record(makeData(), { at: early }).habitObservations![0],
          date: '2026-12-23'
        }
      ]
    })
    expect(habitDailyUsed(data, 'c1', '2026-12-24')).toBe(1)
  })
})

describe('一张定位照挂到每一条记录', () => {
  it('多选孩子时每个孩子的记录都带照片', () => {
    const data = record(makeData(), { childIds: ['c1', 'c2'], photoName: 'habit-x.webp' })
    expect(data.habitObservations).toHaveLength(2)
    expect(data.habitObservations?.map((item) => item.photoName)).toEqual([
      'habit-x.webp',
      'habit-x.webp'
    ])
  })

  it('同一次记多条公约时每条都带照片', () => {
    let data = makeData()
    for (const ruleId of ['habit_rule_socks', 'habit_rule_shoes']) {
      data = recordHabits(data, {
        childIds: ['c1'],
        ruleId,
        at: T,
        photoName: 'habit-x.webp'
      }).data
    }
    expect(data.habitObservations?.map((item) => item.photoName)).toEqual([
      'habit-x.webp',
      'habit-x.webp'
    ])
  })
})

describe('公约预设', () => {
  it('补齐 6 条预设且重复调用不重复插入', () => {
    const seeded = ensureHabitRules({ ...makeData(), habitRules: [] }, T)
    expect(seeded.habitRules).toHaveLength(6)
    expect(seeded.habitRules?.map((rule) => rule.title)).toEqual([
      '袜子乱丢',
      '鞋子乱放',
      '垃圾没进桶',
      '玩具没收',
      '桌面凌乱',
      '碗筷不收'
    ])
    const again = ensureHabitRules(seeded, T)
    expect(again.habitRules).toHaveLength(6)
    expect(again).toBe(seeded)
  })

  it('预设权重与默认扣章一致，默认阈值 3、修复窗口 12h', () => {
    for (const rule of createPresetRules(T)) {
      expect(rule.repeatThreshold).toBe(3)
      expect(rule.repairWindowHours).toBe(12)
      expect(rule.deductMedals).toBe(rule.weight)
      expect(rule.enabled).toBe(true)
    }
    expect(HABIT_PRESETS).toHaveLength(6)
  })

  it('设置缺失时按默认值兜底', () => {
    const data = makeData()
    expect(habitSettings(data)).toEqual(HABIT_DEFAULT_SETTINGS)
    expect(habitSettings({ ...data, settings: { ...data.settings, habit: undefined } }).dailyLimit).toBe(3)
  })
})

describe('记录创建', () => {
  it('多选孩子生成 N 条完全独立的记录，共用 batchId', () => {
    const result = recordHabits(makeData(), {
      childIds: ['c1', 'c2'],
      ruleId: 'habit_rule_shoes',
      location: '玄关',
      note: '两只鞋分别在门口和沙发边，长度会被截断到六十个字以内吧',
      at: T
    })
    expect(result.created).toHaveLength(2)
    expect(result.batchId).toBeTruthy()
    expect(result.created.every((item) => item.batchId === result.batchId)).toBe(true)
    expect(result.created.every((item) => item.status === 'pending_repair')).toBe(true)
    expect(result.created.every((item) => item.repairDeadline === '2026-12-05T22:00:00.000Z')).toBe(true)
    expect(result.created.map((item) => item.childId)).toEqual(['c1', 'c2'])
    expect(result.created.every((item) => item.location === '玄关')).toBe(true)
    expect(result.created.every((item) => (item.note ?? '').length <= 60)).toBe(true)

    // 一人修复不影响另一人，证明没有连坐
    const repaired = repairHabitByChild(result.data, result.created[0].id, T)
    const rows = repaired.data.habitObservations ?? []
    expect(rows.find((item) => item.childId === 'c1')?.status).toBe('repaired')
    expect(rows.find((item) => item.childId === 'c2')?.status).toBe('pending_repair')
  })

  it('单孩子不生成 batchId', () => {
    const result = recordHabits(makeData(), { childIds: ['c1'], ruleId: 'habit_rule_socks', at: T })
    expect(result.batchId).toBeUndefined()
    expect(result.created[0].batchId).toBeUndefined()
  })

  it('每人每天默认 3 条上限，超出的孩子被跳过', () => {
    let data = makeData()
    const stamps = ['2026-12-05T10:00:00.000Z', '2026-12-05T10:40:00.000Z', '2026-12-05T11:20:00.000Z']
    const used = ['habit_rule_socks', 'habit_rule_shoes', 'habit_rule_trash']
    used.forEach((ruleId, index) => {
      data = recordHabits(data, { childIds: ['c1'], ruleId, at: stamps[index] }).data
    })
    expect(habitDailyUsed(data, 'c1', '2026-12-05')).toBe(3)

    const blocked = recordHabits(data, { childIds: ['c1', 'c2'], ruleId: 'habit_rule_toys', at: stamps[2] })
    expect(blocked.created).toHaveLength(1)
    expect(blocked.created[0].childId).toBe('c2')
    expect(blocked.skipped).toEqual([{ childId: 'c1', reason: 'daily_limit' }])
  })

  it('每日上限可配置', () => {
    const data = makeData({
      settings: {
        ...makeData().settings,
        habit: { ...HABIT_DEFAULT_SETTINGS, dailyLimit: 1 }
      }
    })
    const first = recordHabits(data, { childIds: ['c1'], ruleId: 'habit_rule_socks', at: T })
    expect(first.created).toHaveLength(1)
    const second = recordHabits(first.data, { childIds: ['c1'], ruleId: 'habit_rule_shoes', at: T })
    expect(second.skipped).toEqual([{ childId: 'c1', reason: 'daily_limit' }])
  })

  it('同一孩子同一规则 30 分钟内重复记录自动合并', () => {
    const first = recordHabits(makeData(), { childIds: ['c1'], ruleId: 'habit_rule_socks', at: T })
    const dup = recordHabits(first.data, {
      childIds: ['c1'],
      ruleId: 'habit_rule_socks',
      at: '2026-12-05T10:20:00.000Z'
    })
    expect(dup.created).toHaveLength(0)
    expect(dup.skipped[0].reason).toBe('duplicate')

    const later = recordHabits(first.data, {
      childIds: ['c1'],
      ruleId: 'habit_rule_socks',
      at: '2026-12-05T11:00:00.000Z'
    })
    expect(later.created).toHaveLength(1)
  })

  it('未知孩子直接拒绝，不写脏数据', () => {
    const result = recordHabits(makeData(), { childIds: ['nobody'], ruleId: 'habit_rule_socks', at: T })
    expect(result.created).toHaveLength(0)
    expect(result.skipped).toEqual([{ childId: 'nobody', reason: 'unknown_child' }])
  })

  it('文明瞬间状态为 logged，不进修复流程也不占提醒额度', () => {
    const result = recordHabits(makeData(), {
      childIds: ['c1'],
      kind: 'civil',
      sceneId: 'tidy',
      title: '主动收拾',
      expectedAction: '把客厅收干净',
      at: T
    })
    expect(result.created[0].status).toBe('logged')
    expect(habitDailyUsed(result.data, 'c1')).toBe(0)
    expect(civilCount(result.data, 'c1')).toBe(1)
    expect(habitChecklist(result.data, 'c1', T)).toHaveLength(0)
  })
})

describe('撤销与免除', () => {
  it('30 分钟内可撤销，超时拒绝', () => {
    const data = record(makeData())
    const id = data.habitObservations![0].id
    const late = revokeHabit(data, id, '2026-12-05T10:31:00.000Z')
    expect(late.reason).toBe('outside_cooloff')

    const revoked = revokeHabit(data, id, '2026-12-05T10:10:00.000Z')
    expect(revoked.observation?.status).toBe('revoked')
    expect(habitDailyUsed(revoked.data, 'c1')).toBe(0)
  })

  it('整批撤销一次撤掉同批全部记录', () => {
    const result = recordHabits(makeData(), { childIds: ['c1', 'c2'], ruleId: 'habit_rule_trash', at: T })
    const batch = revokeHabitBatch(result.data, result.batchId!, '2026-12-05T10:05:00.000Z')
    expect(batch.revoked).toHaveLength(2)
    expect(batch.blocked).toHaveLength(0)
    expect(batch.data.habitObservations?.every((item) => item.status === 'revoked')).toBe(true)
  })

  it('已扣章的记录被免除时等额退回', () => {
    let data = makeData()
    for (const at of ['2026-12-05T02:00:00.000Z', '2026-12-05T03:00:00.000Z', '2026-12-05T04:00:00.000Z']) {
      data = record(data, { ruleId: 'habit_rule_trash', at })
    }
    const settled = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    const deducted = settled.data.habitObservations!.find((item) => item.status === 'expired_deducted')!
    expect(deducted.actualDeducted).toBe(2)

    const excused = excuseHabit(settled.data, deducted.id, '2026-12-05T21:00:00.000Z')
    expect(excused.observation?.status).toBe('excused')
    expect(excused.adjustment?.amount).toBe(2)
    expect(excused.adjustment?.kind).toBe('habit_refund')
    expect(excused.adjustment?.refundOf).toBe(deducted.deductionId)
  })
})

describe('扣章结算', () => {
  it('7 天内未达到重复阈值时只提醒不扣章', () => {
    const data = record(makeData())
    const settled = settleHabitObservations(data, '2026-12-05T23:00:00.000Z')
    expect(settled.outcomes).toHaveLength(1)
    expect(settled.outcomes[0]).toMatchObject({
      status: 'expired_no_deduct',
      deducted: 0,
      reason: 'below_threshold'
    })
    expect(settled.adjustments).toHaveLength(0)
    expect((settled.data.habitObservations ?? [])[0].status).toBe('expired_no_deduct')
  })

  it('未到期不结算', () => {
    const data = record(makeData())
    const settled = settleHabitObservations(data, '2026-12-05T21:00:00.000Z')
    expect(settled.outcomes).toHaveLength(0)
    expect(settled.data).toBe(data)
  })

  it('达到阈值后扣章，单规则 7 天最多扣 2 次', () => {
    let data = makeData()
    for (const at of ['2026-12-05T02:00:00.000Z', '2026-12-05T03:00:00.000Z', '2026-12-05T04:00:00.000Z']) {
      data = record(data, { ruleId: 'habit_rule_socks', at })
    }
    const settled = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    expect(settled.outcomes.map((item) => item.status)).toEqual([
      'expired_deducted',
      'expired_deducted',
      'expired_no_deduct'
    ])
    expect(settled.outcomes[2].reason).toBe('rule_capped')
    expect(settled.outcomes.reduce((sum, item) => sum + item.deducted, 0)).toBe(2)

    const adjustments = settled.data.medalAdjustments ?? []
    expect(adjustments).toHaveLength(2)
    expect(adjustments.every((item) => item.kind === 'habit')).toBe(true)
    expect(adjustments.every((item) => Math.abs(item.amount) === 1)).toBe(true)
    expect(adjustments[0].reason).toBe('习惯提醒·袜子乱丢')
  })

  it('重复结算不重复扣章（幂等）', () => {
    let data = makeData()
    for (const at of ['2026-12-05T02:00:00.000Z', '2026-12-05T03:00:00.000Z', '2026-12-05T04:00:00.000Z']) {
      data = record(data, { ruleId: 'habit_rule_socks', at })
    }
    const first = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    const second = settleHabitObservations(first.data, '2026-12-05T20:05:00.000Z')
    expect(second.outcomes).toHaveLength(0)
    expect(second.data.medalAdjustments).toHaveLength(2)
  })

  it('总量熔断：7 天内习惯扣章累计到 5 枚后停止扣减', () => {
    let data = makeData()
    const rules = ['habit_rule_socks', 'habit_rule_shoes', 'habit_rule_trash']
    const times = [
      '2026-12-03T02:00:00.000Z',
      '2026-12-03T03:00:00.000Z',
      '2026-12-03T04:00:00.000Z',
      '2026-12-04T02:00:00.000Z',
      '2026-12-04T03:00:00.000Z',
      '2026-12-04T04:00:00.000Z',
      '2026-12-05T02:00:00.000Z',
      '2026-12-05T03:00:00.000Z',
      '2026-12-05T04:00:00.000Z'
    ]
    // 三天、每天三条、三条规则轮着记，保证每条规则 7 天内都有 3 次
    times.forEach((at, index) => {
      data = record(data, { ruleId: rules[Math.floor(index / 3)], at })
    })
    const settled = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    const deducted = settled.outcomes.filter((item) => item.status === 'expired_deducted')
    expect(deducted).toHaveLength(5)
    expect(deducted.reduce((sum, item) => sum + item.deducted, 0)).toBe(5)
    expect(settled.outcomes.some((item) => item.reason === 'total_capped')).toBe(true)
  })

  it('余额不为负：不足时扣到 0 并记录实际扣减数', () => {
    let data = makeData({ awards: [] })
    for (const at of ['2026-12-05T02:00:00.000Z', '2026-12-05T03:00:00.000Z', '2026-12-05T04:00:00.000Z']) {
      data = record(data, { ruleId: 'habit_rule_socks', at })
    }
    const settled = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    const first = settled.data.habitObservations!.find((item) => item.status === 'expired_deducted')!
    expect(first.actualDeducted).toBe(0)
    expect(settled.adjustments).toHaveLength(0)
    expect(settled.outcomes[0].reason).toBe('no_balance')
    expect(habitNoBalanceLabel(first.status, first.actualDeducted)).toBe('超时·未扣章（余额不足）')
  })

  it('未扣章时补修不写退回、不占每周退回次数', () => {
    let data = makeData({ awards: [] })
    for (const at of ['2026-12-05T02:00:00.000Z', '2026-12-05T03:00:00.000Z', '2026-12-05T04:00:00.000Z']) {
      data = record(data, { ruleId: 'habit_rule_socks', at })
    }
    const settled = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    const first = settled.data.habitObservations!.find((item) => item.status === 'expired_deducted')!
    const refunded: AppData = {
      ...settled.data,
      medalAdjustments: Array.from({ length: 3 }, (_, index) => ({
        id: `refund_${index}`,
        childId: 'c1',
        amount: 1,
        reason: '补修退回·测试',
        at: '2026-12-05T21:00:00.000Z',
        by: 'system' as const,
        kind: 'habit_refund' as const
      }))
    }

    const result = repairExpiredHabit(refunded, first.id, '2026-12-06T10:00:00.000Z')
    expect(result.reason).toBeUndefined()
    expect(result.observation?.status).toBe('repaired')
    expect(result.adjustment).toBeUndefined()
    expect(
      result.data.medalAdjustments.filter((item) => item.kind === 'habit_refund')
    ).toHaveLength(3)
  })

  it('孩子的两条出口与待确认状态一律跳过结算', () => {
    let data = makeData()
    for (const at of ['2026-12-05T01:00:00.000Z', '2026-12-05T02:00:00.000Z', '2026-12-05T03:00:00.000Z']) {
      data = record(data, { ruleId: 'habit_rule_socks', at })
    }
    const ids = data.habitObservations!.map((item) => item.id)
    data = requestHabitHelp(data, ids[0], T).data
    data = disputeHabit(data, ids[1], T).data
    data = patchStatusToPendingConfirm(data, ids[2])

    const settled = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    expect(settled.outcomes).toHaveLength(0)
    expect(settled.data.medalAdjustments).toHaveLength(0)
  })

  it('模块关闭后不结算', () => {
    const data = record(makeData({
      settings: { ...makeData().settings, habit: { ...HABIT_DEFAULT_SETTINGS, enabled: false } }
    }))
    const settled = settleHabitObservations(data, '2026-12-05T23:00:00.000Z')
    expect(settled.outcomes).toHaveLength(0)
  })

  it('结算原因落库：次数没到门槛记 below_threshold，熔断记 rule_capped', () => {
    // 只有 1 条：次数没到门槛
    const single = settleHabitObservations(record(makeData()), '2026-12-05T23:00:00.000Z')
    expect(single.data.habitObservations![0].settleReason).toBe('below_threshold')

    // 同规则 3 条：前两条扣章（无 settleReason），第三条被熔断
    let data = makeData()
    for (const at of ['2026-12-05T02:00:00.000Z', '2026-12-05T03:00:00.000Z', '2026-12-05T04:00:00.000Z']) {
      data = record(data, { ruleId: 'habit_rule_socks', at })
    }
    const capped = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    const rows = capped.data.habitObservations ?? []
    expect(rows.filter((item) => item.status === 'expired_deducted').every((item) => !item.settleReason)).toBe(true)
    expect(rows.find((item) => item.status === 'expired_no_deduct')?.settleReason).toBe('rule_capped')
  })
})

describe('周报熔断口径', () => {
  it('次数没到门槛不显示保护，只统计 belowThreshold', () => {
    const data = record(makeData())
    const settled = settleHabitObservations(data, '2026-12-05T23:00:00.000Z')
    const report = habitWeekReport(settled.data, { childId: 'c1', at: '2026-12-05T23:30:00.000Z' })
    expect(report.expiredNoDeduct).toBe(1)
    expect(report.ruleCapped).toBe(false)
    expect(report.totalCapped).toBe(false)
    expect(report.noBalance).toBe(false)
    expect(report.belowThreshold).toBe(1)
  })

  it('单规则扣满 2 次后 ruleCapped 为真，belowThreshold 不掺水', () => {
    let data = makeData()
    for (const at of ['2026-12-05T02:00:00.000Z', '2026-12-05T03:00:00.000Z', '2026-12-05T04:00:00.000Z']) {
      data = record(data, { ruleId: 'habit_rule_socks', at })
    }
    const settled = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    const report = habitWeekReport(settled.data, { childId: 'c1', at: '2026-12-05T23:30:00.000Z' })
    expect(report.ruleCapped).toBe(true)
    expect(report.belowThreshold).toBe(0)
  })
})

function patchStatusToPendingConfirm(data: AppData, observationId: string): AppData {
  return {
    ...data,
    habitObservations: (data.habitObservations ?? []).map((item) =>
      item.id === observationId ? { ...item, status: 'pending_confirm' as const } : item
    )
  }
}

describe('修复闭环', () => {
  it('自证即通过默认开启：孩子点修好直接转 repaired', () => {
    const data = record(makeData())
    const id = data.habitObservations![0].id
    const result = repairHabitByChild(data, id, T)
    expect(result.observation?.status).toBe('repaired')
    expect(result.observation?.repairedBy).toBe('child')
  })

  it('关闭自证时转待确认，家长确认或否定都有出口', () => {
    const data = record(makeData({
      settings: { ...makeData().settings, habit: { ...HABIT_DEFAULT_SETTINGS, autoApproveProof: false } }
    }))
    const id = data.habitObservations![0].id
    const pending = repairHabitByChild(data, id, T)
    expect(pending.observation?.status).toBe('pending_confirm')

    const confirmed = confirmHabitRepair(pending.data, id, 'parent', T)
    expect(confirmed.observation?.status).toBe('repaired')

    const rejected = rejectHabitProof(pending.data, id, T)
    expect(rejected.observation?.status).toBe('pending_repair')
  })

  it('孩子点「这个我弄不了」暂停结算，家长处理后可转修复或免除', () => {
    const data = record(makeData())
    const id = data.habitObservations![0].id
    const helped = requestHabitHelp(data, id, T)
    expect(helped.observation?.status).toBe('pending_help')

    const settled = settleHabitObservations(helped.data, '2026-12-05T23:00:00.000Z')
    expect(settled.outcomes).toHaveLength(0)

    expect(confirmHabitRepair(helped.data, id, 'parent', T).observation?.status).toBe('repaired')
    expect(excuseHabit(helped.data, id, T).observation?.status).toBe('excused')
  })

  it('孩子「我觉得不是我的」：维持回待修复、免除结束、3 天未裁定自动免除', () => {
    const data = record(makeData())
    const id = data.habitObservations![0].id
    const disputed = disputeHabit(data, id, T)

    expect(resolveHabitDispute(disputed.data, id, 'keep', T).observation?.status).toBe('pending_repair')
    expect(resolveHabitDispute(disputed.data, id, 'excuse', T).observation?.status).toBe('excused')

    const notYet = autoExcuseStaleDisputes(disputed.data, '2026-12-07T10:00:00.000Z')
    expect(notYet.excused).toHaveLength(0)
    const auto = autoExcuseStaleDisputes(disputed.data, '2026-12-08T11:00:00.000Z')
    expect(auto.excused).toEqual([id])
    expect(auto.data.habitObservations![0].status).toBe('excused')
  })

  it('超时后 7 天内补修，等额退回；每周最多 3 次', () => {
    let data = makeData()
    for (const at of ['2026-12-05T02:00:00.000Z', '2026-12-05T03:00:00.000Z', '2026-12-05T04:00:00.000Z']) {
      data = record(data, { ruleId: 'habit_rule_socks', at })
    }
    const settled = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    const deducted = settled.outcomes.filter((item) => item.status === 'expired_deducted')
    expect(deducted).toHaveLength(2)

    let next = settled.data
    const first = repairExpiredHabit(next, deducted[0].observationId, '2026-12-06T08:00:00.000Z')
    expect(first.observation?.status).toBe('repaired')
    expect(first.adjustment?.amount).toBe(1)
    expect(first.adjustment?.reason).toBe('补修退回·袜子乱丢')
    next = first.data

    // 再补两次，第四次补修已超出每周 3 次上限
    for (let index = 0; index < 2; index += 1) {
      next = {
        ...next,
        medalAdjustments: [
          ...(next.medalAdjustments ?? []),
          {
            id: `fake_refund_${index}`,
            childId: 'c1',
            amount: 1,
            reason: '补修退回·测试',
            at: `2026-12-06T0${index + 2}:00:00.000Z`,
            by: 'system',
            kind: 'habit_refund' as const
          }
        ]
      }
    }
    const blocked = repairExpiredHabit(next, deducted[1].observationId, '2026-12-06T09:00:00.000Z')
    expect(blocked.reason).toBe('makeup_quota_exhausted')
  })

  it('超过 7 天的补修不再退回', () => {
    let data = makeData()
    for (const at of ['2026-12-05T02:00:00.000Z', '2026-12-05T03:00:00.000Z', '2026-12-05T04:00:00.000Z']) {
      data = record(data, { ruleId: 'habit_rule_socks', at })
    }
    const settled = settleHabitObservations(data, '2026-12-05T20:00:00.000Z')
    const target = settled.outcomes.find((item) => item.status === 'expired_deducted')!
    const result = repairExpiredHabit(settled.data, target.observationId, '2026-12-20T08:00:00.000Z')
    expect(result.reason).toBe('makeup_window_over')
    expect(result.data).toBe(settled.data)
  })
})
