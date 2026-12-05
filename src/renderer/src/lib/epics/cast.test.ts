import { describe, expect, it } from 'vitest'
import type { AppData } from '@shared/types'
import type { EpicStageRecord } from '@shared/epic'
import { DEFAULT_SETTINGS } from '../seed'
import { poetryPack } from './packs/poetry'
import { requiredStageIds, startEpicInData } from './progress'
import { epicCardsOf, epicCastSummary } from './cast'
import { todayKey } from '../date'

const CHILD_ID = 'child_1'

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 12,
    children: [
      {
        id: CHILD_ID,
        name: '小满',
        avatar: '🐻',
        color: 'sky',
        createdAt: '2026-01-01T00:00:00.000Z',
        stage: 'lower'
      }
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

function record(stageId: string, date: string, confirmed: boolean): EpicStageRecord {
  const stage = poetryPack.stages.find((item) => item.id === stageId)
  if (!stage) throw new Error(`missing stage ${stageId}`)
  return {
    id: `rec_${stageId}`,
    childId: CHILD_ID,
    epicId: poetryPack.id,
    stageId,
    stageTitle: stage.title,
    stageEmoji: stage.emoji,
    date,
    at: `${date}T19:00:00.000Z`,
    by: 'child',
    play: { template: stage.game.template, attempts: 1, durationMs: 1000 },
    tell: confirmed
      ? { requestedAt: `${date}T19:00:00.000Z`, confirmedAt: `${date}T20:00:00.000Z` }
      : { requestedAt: `${date}T19:00:00.000Z` }
  }
}

describe('epicCardsOf', () => {
  it('没有开营的史诗时返回空', () => {
    expect(epicCardsOf(makeData(), CHILD_ID)).toEqual([])
  })

  it('按学段统计必达关完成数、待确认关数与当前章节', () => {
    const required = requiredStageIds(poetryPack, 'lower')
    const today = todayKey()
    const data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    data.epicStageRecords = [record(required[0], today, true), record(required[1], today, false)]

    const cards = epicCardsOf(data, CHILD_ID)
    expect(cards).toHaveLength(1)
    const card = cards[0]
    expect(card.packId).toBe(poetryPack.id)
    expect(card.title).toBe(poetryPack.title)
    expect(card.done).toBe(1)
    expect(card.total).toBe(required.length)
    expect(card.pending).toBe(1)
    expect(card.todayDone).toBe(1)
    expect(card.finished).toBe(false)
    expect(card.chapter).toBeTruthy()
  })

  it('摘要按孩子 id 汇总，未开营的孩子不出现', () => {
    const data = startEpicInData(makeData(), CHILD_ID, poetryPack.id, 'lower')
    expect(Object.keys(epicCastSummary(data))).toEqual([CHILD_ID])
  })
})
