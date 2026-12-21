import { describe, expect, it } from 'vitest'
import type { AppData } from '@shared/types'
import type { ChildStage, EpicStage } from '@shared/epic'
import { DEFAULT_SETTINGS } from '../seed'
import {
  availability,
  chaptersForBand,
  chapterViews,
  completedStageIds,
  completeStageInData,
  confirmTellInData,
  epicAwardRuleId,
  epicDone,
  epicMedalsEarned,
  getEnrollment,
  recordsOf,
  requiredStageIds,
  resetEpicInData,
  startEpicInData,
  STAGE_ORDER,
  stagesForBand,
  titleStates
} from './progress'
import { balanceOf } from '../badges'
import { poetryPack } from './packs/poetry'

const CHILD_ID = 'child_1'

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 12,
    children: [
      { id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-01-01T00:00:00.000Z', stage: 'lower' }
    ],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    settings: DEFAULT_SETTINGS,
    activeChildId: CHILD_ID,
    epicEnrollments: [],
    epicStageRecords: [],
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    ...overrides
  }
}

function stage(id: string): EpicStage {
  const found = poetryPack.stages.find((item) => item.id === id)
  if (!found) throw new Error(`missing stage ${id}`)
  return found
}

function completeStage(data: AppData, stageId: string, band: ChildStage = 'lower') {
  return completeStageInData(data, {
    childId: CHILD_ID,
    epicId: poetryPack.id,
    stage: stage(stageId),
    band,
    play: { template: stage(stageId).game.template, attempts: 1, durationMs: 1000 },
    pack: poetryPack
  })
}

function confirmStage(data: AppData, stageId: string) {
  const record = (data.epicStageRecords ?? []).find(
    (item) =>
      item.childId === CHILD_ID && item.epicId === poetryPack.id && item.stageId === stageId
  )
  if (!record) throw new Error(`missing record ${stageId}`)
  const result = confirmTellInData(data, record.id, poetryPack)
  if (!result) throw new Error(`cannot confirm ${stageId}`)
  return result
}

describe('学段与章节', () => {
  it('各学段的主线关数量与文档一致', () => {
    const expected: Record<ChildStage, number> = { lower: 9, middle: 16, upper: 23, junior: 23 }
    for (const band of STAGE_ORDER) {
      expect(requiredStageIds(poetryPack, band)).toHaveLength(expected[band])
    }
  })

  it('章节按学段过滤，支线关不会单独撑起一个章节', () => {
    // lower: open(2) + land(2) + home(home_1 ALL) + boss(boss_1 ALL)
    expect(chaptersForBand(poetryPack, 'lower').map((item) => item.id)).toEqual(['open', 'land', 'home', 'boss'])
    // middle: lower 基础 + home_2/3/4/5 + frontier_2 + song_1/3(MIDDLE_UP)，boss 是最后一章
    expect(chaptersForBand(poetryPack, 'middle').map((item) => item.id)).toEqual([
      'open',
      'land',
      'home',
      'frontier',
      'song',
      'boss'
    ])
    // upper: 全部 7 章
    expect(chaptersForBand(poetryPack, 'upper').map((item) => item.id)).toEqual([
      'open',
      'land',
      'home',
      'frontier',
      'song',
      'fusion',
      'boss'
    ])
    expect(chaptersForBand(poetryPack, 'junior')).toHaveLength(7)
  })

  it('每章的关卡都属于当前学段', () => {
    for (const band of STAGE_ORDER) {
      const allowed = new Set(stagesForBand(poetryPack, band).map((item) => item.id))
      for (const chapter of chaptersForBand(poetryPack, band)) {
        for (const id of chapter.stageIds) expect(allowed.has(id)).toBe(true)
      }
    }
  })
})

describe('关卡解锁', () => {
  it('开局只放行第一关', () => {
    const open = availability(poetryPack, 'lower', new Set())
    expect(open.get('poem_open_1')).toBe(true)
    expect(open.get('poem_open_2')).toBe(false)
    expect(open.get('poem_land_1')).toBe(false)
  })

  it('同一章内按顺序解锁，上一章清空后才开下一章', () => {
    // open_1 完成后 open_2 解锁
    const partial = availability(poetryPack, 'lower', new Set(['poem_open_1']))
    expect(partial.get('poem_open_2')).toBe(true)
    expect(partial.get('poem_land_1')).toBe(false)

    // open 全完成后 land 章解锁
    const afterOpen = availability(poetryPack, 'lower', new Set(['poem_open_1', 'poem_open_2']))
    expect(afterOpen.get('poem_land_1')).toBe(true)
    expect(afterOpen.get('poem_home_1')).toBe(false) // home 要等 land 完成

    // land 全完成后 home 章解锁
    const afterLand = availability(
      poetryPack,
      'lower',
      new Set(['poem_open_1', 'poem_open_2', 'poem_land_1', 'poem_land_2', 'poem_land_3', 'poem_land_4'])
    )
    expect(afterLand.get('poem_home_1')).toBe(true)
  })

  it('支线关看 requires，且不阻塞主线', () => {
    const partial = availability(poetryPack, 'middle', new Set(['poem_open_1']))
    expect(partial.get('poem_open_2')).toBe(true)
    // opt_draw requires land_1，此时 land 还没解锁所以 opt_draw 不开
    expect(partial.get('poem_opt_draw')).toBe(false)

    // open 完成后 land 章解锁
    const afterOpen = availability(poetryPack, 'middle', new Set(['poem_open_1', 'poem_open_2']))
    expect(afterOpen.get('poem_land_1')).toBe(true)
    expect(afterOpen.get('poem_home_1')).toBe(false) // home 要等 land 完成

    // land_1 完成后 opt_draw 解锁
    const afterLand1 = availability(poetryPack, 'middle', new Set(['poem_open_1', 'poem_open_2', 'poem_land_1']))
    expect(afterLand1.get('poem_opt_draw')).toBe(true)
    expect(afterLand1.get('poem_land_2')).toBe(true)
  })

  it('章节视图统计必做关的完成数', () => {
    const views = chapterViews(poetryPack, 'lower', new Set(['poem_open_1', 'poem_open_2']))
    expect(views[0].done).toBe(2)
    expect(views[0].total).toBe(2)
    expect(views[0].unlocked).toBe(true)
    expect(views[1].unlocked).toBe(true) // land 章已解锁（open 完成）
    expect(views[1].done).toBe(0)
    expect(views[1].total).toBe(4)
  })
})

describe('称号', () => {
  it('按学段筛掉当前学段走不到的称号', () => {
    // lower 能完成 open(2)+land(2)+home_1(1)+boss_1(1)=6 关，全部章节都能通
    expect(titleStates(poetryPack, 'lower', new Set()).map((item) => item.title.id)).toEqual([
      'poem_title_1',
      'poem_title_2',
      'poem_title_3',
      'poem_title_4',
      'poem_title_6'
    ])
    // middle 多 home_2/3 + song_1，但 frontier/song_2/fusion/boss_2 进不去
    expect(titleStates(poetryPack, 'middle', new Set()).map((item) => item.title.id)).toEqual([
      'poem_title_1',
      'poem_title_2',
      'poem_title_3',
      'poem_title_4',
      'poem_title_6'
    ])
    // upper 进全部 6 个称号
    expect(titleStates(poetryPack, 'upper', new Set())).toHaveLength(6)
  })

  it('完成两关点亮「初入诗门」', () => {
    const states = titleStates(poetryPack, 'lower', new Set(['poem_open_1', 'poem_open_2']))
    const first = states.find((item) => item.title.id === 'poem_title_1')
    expect(first?.unlocked).toBe(true)
    expect(first?.current).toBe(2)
    const second = states.find((item) => item.title.id === 'poem_title_2')
    expect(second?.unlocked).toBe(false)
    expect(second?.current).toBe(2)
    expect(second?.target).toBe(5)
  })

  it('走完山水卷点亮「山水行者」', () => {
    const completed = new Set([
      'poem_open_1',
      'poem_open_2',
      'poem_land_1',
      'poem_land_2',
      'poem_land_3',
      'poem_land_4'
    ])
    const states = titleStates(poetryPack, 'middle', completed)
    expect(states.find((item) => item.title.id === 'poem_title_3')?.unlocked).toBe(true)
  })

  it('走完思乡渡点亮「思乡人」', () => {
    const completed = new Set(['poem_open_1', 'poem_open_2', 'poem_home_1'])
    const states = titleStates(poetryPack, 'lower', completed)
    expect(states.find((item) => item.title.id === 'poem_title_4')?.unlocked).toBe(true)
  })

  it('走完融合章点亮「山河画师」', () => {
    const states = titleStates(
      poetryPack,
      'upper',
      new Set(['poem_fusion_1', 'poem_fusion_2', 'poem_fusion_3'])
    )
    expect(states.find((item) => item.title.id === 'poem_title_5')?.unlocked).toBe(true)
  })
})

describe('开营与通关记录', () => {
  it('开营写入一次学段快照，重复开营不改变数据', () => {
    const started = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'middle')
    const enrollment = getEnrollment(started, CHILD_ID, poetryPack.id)
    expect(enrollment?.stageBand).toBe('middle')
    expect(startEpicInData(started, CHILD_ID, poetryPack.id, 'upper')).toBe(started)
  })

  it('通关后待家人确认，确认后才写入完成与收集品', () => {
    const started = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const result = completeStage(started, 'poem_open_1')
    expect(result.pendingTell).toBe(true)
    expect(result.medals).toBe(0)
    expect(completedStageIds(result.data, CHILD_ID, poetryPack.id).has('poem_open_1')).toBe(false)
    expect(getEnrollment(result.data, CHILD_ID, poetryPack.id)?.collectibles).not.toContain(
      'poem_yong_e'
    )

    const confirmed = confirmStage(result.data, 'poem_open_1')
    expect(completedStageIds(confirmed.data, CHILD_ID, poetryPack.id).has('poem_open_1')).toBe(true)
    expect(getEnrollment(confirmed.data, CHILD_ID, poetryPack.id)?.collectibles).toContain(
      'poem_yong_e'
    )
    expect(confirmed.data.epicStageRecords?.[0].stageId).toBe('poem_open_1')
  })

  it('重复通关只更新记录，不重复记收集品', () => {
    let data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    data = completeStage(data, 'poem_open_1').data
    data = confirmStage(data, 'poem_open_1').data
    const again = completeStage(data, 'poem_open_1')
    const enrollment = getEnrollment(again.data, CHILD_ID, poetryPack.id)
    expect(again.pendingTell).toBe(false)
    expect(again.data.epicStageRecords).toHaveLength(1)
    expect(enrollment?.collectibles.filter((id) => id === 'poem_yong_e')).toHaveLength(1)
    expect(again.newTitles).toHaveLength(0)
  })

  it('确认第二关时返回新称号', () => {
    let data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const first = completeStage(data, 'poem_open_1')
    expect(first.newTitles).toHaveLength(0)
    const firstConfirm = confirmStage(first.data, 'poem_open_1')
    expect(firstConfirm.newTitles.map((title) => title.id)).not.toContain('poem_title_1')
    data = firstConfirm.data
    data = completeStage(data, 'poem_open_2').data
    const secondConfirm = confirmStage(data, 'poem_open_2')
    expect(secondConfirm.newTitles.map((title) => title.id)).toContain('poem_title_1')
  })

  it('低年级确认全部关卡后判定整首史诗完成', () => {
    let data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const ids = requiredStageIds(poetryPack, 'lower')
    for (const id of ids.slice(0, -1)) {
      const played = completeStage(data, id)
      data = confirmStage(played.data, id).data
    }
    expect(epicDone(poetryPack, 'lower', completedStageIds(data, CHILD_ID, poetryPack.id))).toBe(false)
    const finalPlayed = completeStage(data, ids[ids.length - 1])
    expect(finalPlayed.epicJustDone).toBe(false)
    const final = confirmStage(finalPlayed.data, ids[ids.length - 1])
    expect(final.epicJustDone).toBe(true)
    expect(final.newTitles.map((title) => title.id)).toContain('poem_title_6')
    const enrollment = getEnrollment(final.data, CHILD_ID, poetryPack.id)
    expect(enrollment?.completedAt).toBeTruthy()
  })
})

describe('讲给家人听', () => {
  it('孩子通关后生成待点亮的亲子任务，且暂不计为完成', () => {
    const started = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const result = completeStage(started, 'poem_open_1')
    const record = result.data.epicStageRecords?.[0]
    expect(record?.tell?.requestedAt).toBeTruthy()
    expect(record?.tell?.confirmedAt).toBeUndefined()
    expect(result.pendingTell).toBe(true)
    expect(completedStageIds(result.data, CHILD_ID, poetryPack.id).has('poem_open_1')).toBe(false)
  })

  it('家长补记不生成亲子任务，直接完成并发勋章', () => {
    const started = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const result = completeStageInData(started, {
      childId: CHILD_ID,
      epicId: poetryPack.id,
      stage: stage('poem_open_1'),
      band: 'lower',
      play: { template: 'assemble', attempts: 1, durationMs: 1000 },
      by: 'parent',
      pack: poetryPack
    })
    expect(result.data.epicStageRecords?.[0].tell).toBeUndefined()
    expect(result.pendingTell).toBe(false)
    expect(result.medals).toBe(1)
    expect(completedStageIds(result.data, CHILD_ID, poetryPack.id).has('poem_open_1')).toBe(true)
  })

  it('点亮后写入确认时间，重复点亮返回 null', () => {
    const started = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const done = completeStage(started, 'poem_open_1').data
    const record = done.epicStageRecords?.[0]
    if (!record) throw new Error('missing record')

    const confirmed = confirmTellInData(done, record.id, poetryPack)
    const target = confirmed?.data.epicStageRecords?.[0]
    expect(target?.tell?.requestedAt).toBe(record.tell?.requestedAt)
    expect(target?.tell?.confirmedAt).toBeTruthy()
    expect(confirmTellInData(confirmed!.data, record.id, poetryPack)).toBeNull()
  })

  it('重复通关保留已点亮的亲子任务', () => {
    let data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    data = completeStage(data, 'poem_open_1').data
    data = confirmStage(data, 'poem_open_1').data
    const again = completeStage(data, 'poem_open_1').data
    expect(again.epicStageRecords?.[0].tell?.confirmedAt).toBeTruthy()
    expect(completedStageIds(again, CHILD_ID, poetryPack.id).has('poem_open_1')).toBe(true)
  })
})

describe('史诗勋章', () => {
  it('家人确认后才发 1 枚勋章，重复通关不再发放', () => {
    let data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const first = completeStage(data, 'poem_open_1')
    expect(first.medals).toBe(0)
    expect(epicMedalsEarned(first.data, CHILD_ID, poetryPack.id)).toBe(0)

    const confirmed = confirmStage(first.data, 'poem_open_1')
    expect(confirmed.medals).toBe(1)
    expect(epicMedalsEarned(confirmed.data, CHILD_ID, poetryPack.id)).toBe(1)
    expect(confirmed.data.awards.map((award) => award.ruleId)).toContain(
      epicAwardRuleId(poetryPack.id, 'poem_open_1')
    )

    data = confirmed.data
    const again = completeStage(data, 'poem_open_1')
    expect(again.medals).toBe(0)
    expect(epicMedalsEarned(again.data, CHILD_ID, poetryPack.id)).toBe(1)
    expect(again.data.awards).toHaveLength(1)
  })

  it('史诗勋章计入勋章余额', () => {
    let data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    for (const id of ['poem_open_1', 'poem_open_2']) {
      data = completeStage(data, id).data
      data = confirmStage(data, id).data
    }
    expect(balanceOf(data, CHILD_ID).earned).toBe(2)
    expect(balanceOf(data, CHILD_ID).balance).toBe(2)
  })
})

describe('史诗重置', () => {
  it('只清空目标史诗的进度与勋章', () => {
    let data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    data = completeStage(data, 'poem_open_1').data
    data = confirmStage(data, 'poem_open_1').data
    data = completeStageInData(data, {
      childId: CHILD_ID,
      epicId: 'other_epic',
      stage: { ...stage('poem_open_1'), id: 'other_stage', title: '另一部史诗的关卡' },
      band: 'lower',
      play: { template: 'assemble', attempts: 1, durationMs: 1000 },
      by: 'parent',
      pack: poetryPack
    }).data
    data = {
      ...data,
      awards: [
        ...data.awards,
        {
          id: 'award_normal',
          childId: CHILD_ID,
          ruleId: 'rule_normal',
          date: '2026-11-17',
          at: '2026-11-17T08:00:00.000Z',
          medals: 3
        }
      ]
    }

    const result = resetEpicInData(data, CHILD_ID, poetryPack.id)
    expect(result).toBeTruthy()
    expect(result?.stages).toBe(1)
    expect(result?.medals).toBe(1)
    expect(getEnrollment(result!.data, CHILD_ID, poetryPack.id)).toBeUndefined()
    expect(recordsOf(result!.data, CHILD_ID, poetryPack.id)).toHaveLength(0)
    expect(epicMedalsEarned(result!.data, CHILD_ID, poetryPack.id)).toBe(0)
    expect(recordsOf(result!.data, CHILD_ID, 'other_epic')).toHaveLength(1)
    expect(result!.data.awards.some((award) => award.id === 'award_normal')).toBe(true)
    expect(
      result!.data.awards.some(
        (award) => award.ruleId === epicAwardRuleId('other_epic', 'other_stage')
      )
    ).toBe(true)
  })

  it('没有进度时返回 null', () => {
    expect(resetEpicInData(makeData(), CHILD_ID, poetryPack.id)).toBeNull()
  })

  it('收回勋章后余额为负时补一条调整记录把余额补回 0', () => {
    let data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    for (const id of ['poem_open_1', 'poem_open_2', 'poem_land_1']) {
      data = completeStage(data, id).data
      data = confirmStage(data, id).data
    }
    data = {
      ...data,
      redemptions: [
        {
          id: 'redeem_1',
          childId: CHILD_ID,
          reward: '一次小奖励',
          cost: 3,
          date: '2026-11-17',
          at: '2026-11-17T08:00:00.000Z'
        }
      ]
    }
    expect(balanceOf(data, CHILD_ID).balance).toBe(0)

    const result = resetEpicInData(data, CHILD_ID, poetryPack.id)
    expect(result).toBeTruthy()
    expect(result?.medals).toBe(3)
    expect(result?.data.medalAdjustments).toHaveLength(1)
    expect(result?.data.medalAdjustments[0].amount).toBe(3)
    expect(balanceOf(result!.data, CHILD_ID).balance).toBe(0)
  })
})

/** 构造一次脱稿背诵评测结果 */
function reciteRecord(
  score: number,
  pass: boolean,
  passScore = 90
): NonNullable<import('@shared/epic').EpicStageRecord['recite']> {
  return {
    at: new Date().toISOString(),
    score,
    accuracy: score,
    fluency: 0.9,
    completion: 1,
    pass,
    passScore,
    provider: 'tencent-soe',
    attempts: 1,
    misses: [],
    missDetails: []
  }
}

function reciteStage(data: AppData, stageId: string, score: number, pass: boolean, passScore = 90) {
  return completeStageInData(data, {
    childId: CHILD_ID,
    epicId: poetryPack.id,
    stage: stage(stageId),
    band: 'lower',
    play: { template: stage(stageId).game.template, attempts: 1, durationMs: 1000 },
    recite: reciteRecord(score, pass, passScore),
    pack: poetryPack
  })
}

describe('背诵过关自动点亮', () => {
  it('90 分以上且无错字：当场计入完成、发勋章，不再等家长确认', () => {
    const started = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const result = reciteStage(started, 'poem_open_1', 93, true)
    const record = result.data.epicStageRecords?.[0]
    expect(result.pendingTell).toBe(false)
    expect(record?.tell?.confirmedAt).toBeTruthy()
    expect(record?.tell?.auto).toBe('recite')
    expect(result.medals).toBe(1)
    expect(completedStageIds(result.data, CHILD_ID, poetryPack.id).has('poem_open_1')).toBe(true)
  })

  it('刚好 90 分也算过关', () => {
    const started = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const result = reciteStage(started, 'poem_open_1', 90, true)
    expect(result.pendingTell).toBe(false)
  })

  it('自定义 80 分过关线时，85 分直接完成，不再被客户端 90 分拦截', () => {
    const started = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const result = reciteStage(started, 'poem_open_1', 85, true, 80)
    expect(result.pendingTell).toBe(false)
    expect(result.medals).toBe(1)
  })

  it('服务端明确未过关时，高分也不能自动完成', () => {
    const started = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const result = reciteStage(started, 'poem_open_1', 96, false)
    expect(result.pendingTell).toBe(true)
    expect(result.medals).toBe(0)
  })

  it('没过关仍然等家人点亮，且不计完成', () => {
    const started = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    const result = reciteStage(started, 'poem_open_1', 86, false)
    expect(result.pendingTell).toBe(true)
    expect(result.medals).toBe(0)
    expect(completedStageIds(result.data, CHILD_ID, poetryPack.id).has('poem_open_1')).toBe(false)
  })

  it('先没背好，重玩时背到 90 分，补点亮并补发勋章', () => {
    let data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    data = completeStage(data, 'poem_open_1').data
    expect(completedStageIds(data, CHILD_ID, poetryPack.id).has('poem_open_1')).toBe(false)

    const retry = reciteStage(data, 'poem_open_1', 95, true)
    expect(retry.pendingTell).toBe(false)
    expect(retry.medals).toBe(1)
    expect(retry.data.epicStageRecords?.[0].tell?.auto).toBe('recite')
    expect(completedStageIds(retry.data, CHILD_ID, poetryPack.id).has('poem_open_1')).toBe(true)
  })

  it('已点亮的关卡重玩不会再发一次勋章', () => {
    let data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    data = reciteStage(data, 'poem_open_1', 93, true).data
    const again = reciteStage(data, 'poem_open_1', 96, true)
    expect(again.medals).toBe(0)
    expect(again.data.epicStageRecords?.[0].tell?.confirmedAt).toBeTruthy()
  })
})

describe('背诵类目标随通关推进', () => {
  function poetryGoal(overrides: Partial<import('@shared/types').Goal> = {}) {
    return {
      id: 'goal_poem',
      childId: CHILD_ID,
      name: '背诵 30 首古诗',
      category: 'reading' as const,
      startDate: '2020-01-01',
      endDate: '2030-12-31',
      target: 30,
      unit: '首',
      progress: 0,
      status: 'active' as const,
      boundEpicId: 'poetry',
      milestones: [],
      history: [],
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z',
      ...overrides
    }
  }

  it('背诵过关时目标 +1，并记录推进来源', () => {
    const started = startEpicInData(
      makeData({ goals: [poetryGoal()] }),
      CHILD_ID,
      poetryPack.id,
      'lower'
    )
    const result = reciteStage(started, 'poem_open_1', 94, true)
    const goal = result.data.goals[0]
    expect(goal.progress).toBe(1)
    expect(goal.history.at(-1)?.note).toBe('背诵通关')
    expect(goal.status).toBe('active')
  })

  it('封顶到目标总量，不自动判定完成', () => {
    const started = startEpicInData(
      makeData({ goals: [poetryGoal({ target: 1, progress: 0 })] }),
      CHILD_ID,
      poetryPack.id,
      'lower'
    )
    const first = reciteStage(started, 'poem_open_1', 94, true)
    expect(first.data.goals[0].progress).toBe(1)
    expect(first.data.goals[0].status).toBe('active')

    const second = reciteStage(first.data, 'poem_open_2', 94, true)
    expect(second.data.goals[0].progress).toBe(1)
  })

  it('家长确认也能推进；未绑定 poetry 的目标不受影响', () => {
    const other = poetryGoal({ id: 'goal_read', name: '读完 6 本书', boundEpicId: undefined })
    const started = startEpicInData(
      makeData({ goals: [poetryGoal(), other] }),
      CHILD_ID,
      poetryPack.id,
      'lower'
    )
    const done = completeStage(started, 'poem_open_1').data
    expect(done.goals[0].progress).toBe(0)
    const confirmed = confirmStage(done, 'poem_open_1')
    expect(confirmed.data.goals[0].progress).toBe(1)
    expect(confirmed.data.goals[1].progress).toBe(0)
  })
})
