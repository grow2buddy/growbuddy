import { describe, expect, it } from 'vitest'
import type { AppData } from '../types'
import { buildChildDigestInput, buildChildProfileContext, childStageText, gradeLabel } from './context'

function data(grade?: number): AppData {
  return {
    children: [
      { id: 'c1', name: '小满', avatar: '🐻', color: 'sky', grade, createdAt: '2026-01-01' }
    ],
    activities: [],
    checkins: [],
    goals: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    memories: [],
    insights: [],
    taskRuns: [],
    assistantTasks: [],
    timerPresets: [],
    medalAdjustments: [],
    starEnergyStates: [],
    starEnergyLogs: [],
    activeChildId: 'c1'
  } as unknown as AppData
}

describe('孩子档案年级进上下文', () => {
  it('档案填了年级：上下文带具体年级，出练习题才能对齐', () => {
    const digest = buildChildDigestInput(data(3), 'c1', '2026-12-23')
    expect(digest.contextText).toContain('三年级')
    const profile = buildChildProfileContext(data(3), 'c1')
    expect(profile.text).toContain('三年级')
  })

  it('档案没填年级：退回学段并标注未填', () => {
    const digest = buildChildDigestInput(data(), 'c1', '2026-12-23')
    expect(digest.contextText).toContain('档案未填具体年级')
  })

  it('年级文案：小学用数字，初中用初一/初二/初三', () => {
    expect(gradeLabel(2)).toBe('二年级')
    expect(gradeLabel(7)).toBe('初一')
    expect(childStageText({ grade: 4, stage: 'middle' })).toBe('四年级·小学中年级')
    expect(childStageText({ stage: 'junior' })).toBe('初中')
  })
})
