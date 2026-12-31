import { describe, expect, it } from 'vitest'
import { purgeChildData } from './childPurge'
import type { AppData } from './types'

const A = 'child_a'
const B = 'child_b'

/** 用最小字段构造一份覆盖全部按 childId 归属集合的数据 */
function fixture(): AppData {
  return {
    schemaVersion: 2,
    children: [
      { id: A, name: '东东', grade: 6 } as AppData['children'][number],
      { id: B, name: '小提提', grade: 4 } as AppData['children'][number]
    ],
    activities: [],
    goals: [
      { id: 'goal_a', childId: A },
      { id: 'goal_b', childId: B }
    ] as AppData['goals'],
    checkins: [
      { id: 'chk_a', childId: A },
      { id: 'chk_b', childId: B }
    ] as AppData['checkins'],
    recordings: [{ id: 'rec_a', childId: A }, { id: 'rec_b', childId: B }] as AppData['recordings'],
    ledger: [{ id: 'led_a', childId: A }, { id: 'led_b', childId: B }] as AppData['ledger'],
    ledgerAllowances: [
      { id: 'allow_a', childId: A },
      { id: 'allow_b', childId: B }
    ] as AppData['ledgerAllowances'],
    rules: [
      { id: 'rule_goal_a', type: 'goalDone', goalId: 'goal_a' },
      { id: 'rule_goal_b', type: 'goalDone', goalId: 'goal_b' },
      { id: 'rule_total_1', type: 'totalCount' }
    ] as AppData['rules'],
    awards: [
      { id: 'awd_a', childId: A },
      { id: 'awd_b', childId: B }
    ] as AppData['awards'],
    rewards: [],
    redemptions: [{ id: 'red_a', childId: A }, { id: 'red_b', childId: B }] as AppData['redemptions'],
    timers: [{ id: 'tmr_a', childId: A }, { id: 'tmr_b', childId: B }] as AppData['timers'],
    timerPresets: [],
    medalAdjustments: [
      { id: 'med_a', childId: A },
      { id: 'med_b', childId: B }
    ] as AppData['medalAdjustments'],
    badgeRounds: [
      { id: 'rnd_a', childId: A },
      { id: 'rnd_b', childId: B }
    ] as AppData['badgeRounds'],
    epicEnrollments: [
      { id: 'enr_a', childId: A },
      { id: 'enr_b', childId: B }
    ] as AppData['epicEnrollments'],
    epicStageRecords: [
      { id: 'stg_a', childId: A },
      { id: 'stg_b', childId: B }
    ] as AppData['epicStageRecords'],
    hardwareDrafts: [
      { id: 'drf_a', childId: A },
      { id: 'drf_b', childId: B }
    ] as AppData['hardwareDrafts'],
    memories: [{ id: 'mem_a', childId: A }, { id: 'mem_b', childId: B }] as AppData['memories'],
    assistantTasks: [
      { id: 'tsk_a', childId: A },
      { id: 'tsk_family', childId: null },
      { id: 'tsk_b', childId: B }
    ] as AppData['assistantTasks'],
    taskRuns: [{ id: 'run_a', childId: A }, { id: 'run_b', childId: B }] as AppData['taskRuns'],
    insights: [{ id: 'ins_a', childId: A }, { id: 'ins_b', childId: B }] as AppData['insights'],
    growthMeasurements: [
      { id: 'gm_a', childId: A },
      { id: 'gm_b', childId: B }
    ] as AppData['growthMeasurements'],
    growthMoments: [
      { id: 'gmo_a', childId: A },
      { id: 'gmo_b', childId: B }
    ] as AppData['growthMoments'],
    studyHomework: [
      { id: 'hw_a', childId: A },
      { id: 'hw_b', childId: B }
    ] as AppData['studyHomework'],
    studyScores: [
      { id: 'sc_a', childId: A },
      { id: 'sc_b', childId: B }
    ] as AppData['studyScores'],
    studyKnowledge: [
      { id: 'kn_a', childId: A },
      { id: 'kn_b', childId: B }
    ] as AppData['studyKnowledge'],
    pets: [
      { id: 'pet_a', childId: A, speciesId: 'fox' },
      { id: 'pet_b', childId: B, speciesId: 'dog' }
    ] as AppData['pets'],
    fragmentStates: [
      { childId: A, owned: {} },
      { childId: B, owned: {} }
    ] as AppData['fragmentStates'],
    habitRules: [
      { id: 'hb_a', childId: A },
      { id: 'hb_family', childId: undefined },
      { id: 'hb_b', childId: B }
    ] as AppData['habitRules'],
    habitObservations: [
      { id: 'ho_a', childId: A },
      { id: 'ho_b', childId: B }
    ] as AppData['habitObservations'],
    settings: {} as AppData['settings'],
    activeChildId: A
  }
}

describe('purgeChildData', () => {
  it('清掉目标孩子名下的全部集合数据', () => {
    const rest = purgeChildData(fixture(), A)

    expect(rest.children.map((c) => c.id)).toEqual([B])
    expect(rest.goals.map((g) => g.id)).toEqual(['goal_b'])
    expect(rest.checkins.map((c) => c.id)).toEqual(['chk_b'])
    expect(rest.recordings?.map((r) => r.id)).toEqual(['rec_b'])
    expect(rest.ledger.map((l) => l.id)).toEqual(['led_b'])
    expect(rest.ledgerAllowances?.map((l) => l.id)).toEqual(['allow_b'])
    expect(rest.awards.map((a) => a.id)).toEqual(['awd_b'])
    expect(rest.redemptions.map((r) => r.id)).toEqual(['red_b'])
    expect(rest.timers.map((t) => t.id)).toEqual(['tmr_b'])
    expect(rest.medalAdjustments.map((m) => m.id)).toEqual(['med_b'])
    expect(rest.badgeRounds?.map((b) => b.id)).toEqual(['rnd_b'])
    expect(rest.epicEnrollments?.map((e) => e.id)).toEqual(['enr_b'])
    expect(rest.epicStageRecords?.map((e) => e.id)).toEqual(['stg_b'])
    expect(rest.hardwareDrafts?.map((h) => h.id)).toEqual(['drf_b'])
    expect(rest.memories.map((m) => m.id)).toEqual(['mem_b'])
    expect(rest.taskRuns.map((t) => t.id)).toEqual(['run_b'])
    expect(rest.insights.map((i) => i.id)).toEqual(['ins_b'])
    expect(rest.growthMeasurements?.map((g) => g.id)).toEqual(['gm_b'])
    expect(rest.growthMoments?.map((g) => g.id)).toEqual(['gmo_b'])
    expect(rest.studyHomework?.map((h) => h.id)).toEqual(['hw_b'])
    expect(rest.studyScores?.map((s) => s.id)).toEqual(['sc_b'])
    expect(rest.studyKnowledge?.map((k) => k.id)).toEqual(['kn_b'])
  })

  it('GB-007：养成物、碎片、习惯、零花钱规则、勋章轮次、硬件草稿一并清理', () => {
    const rest = purgeChildData(fixture(), A)

    expect(rest.pets?.map((p) => p.id)).toEqual(['pet_b'])
    expect(rest.fragmentStates?.map((s) => s.childId)).toEqual([B])
    expect(rest.habitObservations?.map((h) => h.id)).toEqual(['ho_b'])
    expect(rest.badgeRounds?.map((b) => b.id)).toEqual(['rnd_b'])
    expect(rest.hardwareDrafts?.map((h) => h.id)).toEqual(['drf_b'])
  })

  it('保留家庭共用数据：childId 为空的习惯规则与助手任务', () => {
    const rest = purgeChildData(fixture(), A)

    expect(rest.habitRules?.map((r) => r.id)).toEqual(['hb_family', 'hb_b'])
    expect(rest.assistantTasks.map((t) => t.id)).toEqual(['tsk_family', 'tsk_b'])
  })

  it('删除目标孩子的「目标达成」勋章规则，保留公共规则与其他孩子的规则', () => {
    const rest = purgeChildData(fixture(), A)

    expect(rest.rules.map((r) => r.id)).toEqual(['rule_goal_b', 'rule_total_1'])
  })

  it('被删孩子是当前孩子时，切到剩下的第一个孩子；否则不变', () => {
    expect(purgeChildData(fixture(), A).activeChildId).toBe(B)
    expect(purgeChildData(fixture(), B).activeChildId).toBe(A)
  })

  it('删到没有孩子时 activeChildId 置空，且不修改传入对象', () => {
    const data = fixture()
    const rest = purgeChildData(data, A)
    const last = purgeChildData(rest, B)

    expect(last.activeChildId).toBeNull()
    expect(last.children).toEqual([])
    // 原对象保持不变
    expect(data.children).toHaveLength(2)
    expect(data.pets).toHaveLength(2)
  })

  it('删档后把该孩子从打卡项目的适用范围里摘掉，摘空了回归全家共用', () => {
    const data = fixture()
    data.activities = [
      { id: 'act_only_a', childIds: [A] },
      { id: 'act_ab', childIds: [A, B] },
      { id: 'act_only_b', childIds: [B] },
      { id: 'act_family' }
    ] as AppData['activities']
    const rest = purgeChildData(data, A)
    const byId = Object.fromEntries((rest.activities ?? []).map((item) => [item.id, item]))

    expect(byId.act_only_a.childIds).toBeUndefined()
    expect(byId.act_ab.childIds).toEqual([B])
    expect(byId.act_only_b.childIds).toEqual([B])
    expect(byId.act_family.childIds).toBeUndefined()
    // 原对象不被改动
    expect(data.activities[0].childIds).toEqual([A])
  })
})