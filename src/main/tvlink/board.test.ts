import { describe, expect, it } from 'vitest'
import type { AppData } from '../../shared/types'
import type { TvEpicCard } from '../../shared/tv'
import { buildBoardPayload } from './board'

const CHILD = 'c1'
const today = new Date()
const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
  today.getDate()
).padStart(2, '0')}`

function makeData(over: Partial<AppData> = {}): AppData {
  return {
    children: [
      { id: CHILD, name: '小星', avatar: '🦊', color: '#ff9f43', stage: 'lower', createdAt: '2026-01-01' }
    ],
    activities: [{ id: 'a1', name: '刷牙', emoji: '🪥', required: true }],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    studyHomework: [
      {
        id: 'h1',
        childId: CHILD,
        subject: '数学',
        title: '口算 20 题',
        date: todayKey,
        status: 'assigned'
      }
    ],
    ...over
  } as unknown as AppData
}

const EPIC: TvEpicCard[] = [
  {
    packId: 'p1',
    title: '上下五千年',
    emoji: '⚔️',
    done: 12,
    total: 18,
    chapter: '第三章 秦汉',
    pending: 1
  }
]

describe('buildBoardPayload 孩子卡片的学习与史诗摘要', () => {
  it('把孩子今日作业进度带进看板，电视卡片才有「学习情况」可显示', () => {
    const payload = buildBoardPayload(makeData(), today, 'tv')
    const child = payload.children[0]
    expect(child.study).toMatchObject({ total: 1, done: 0, subject: '数学', status: 'assigned' })
  })

  it('传入史诗摘要时按孩子挂到 epic 上，未传则保持为空', () => {
    const withEpic = buildBoardPayload(makeData(), today, 'tv', { [CHILD]: EPIC })
    expect(withEpic.children[0].epic?.[0]).toMatchObject({
      done: 12,
      total: 18,
      chapter: '第三章 秦汉',
      pending: 1
    })

    const withoutEpic = buildBoardPayload(makeData(), today, 'tv')
    expect(withoutEpic.children[0].epic).toBeUndefined()
  })
})