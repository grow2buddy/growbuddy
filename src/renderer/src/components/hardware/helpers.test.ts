import { describe, expect, it } from 'vitest'
import type { EpicPack, EpicStage } from '@shared/epic'
import { clampWaterSeconds, prerequisiteSummary } from './helpers'

function stage(id: string, extra: Partial<EpicStage> = {}): EpicStage {
  return {
    id,
    chapterId: 'c',
    title: `关卡 ${id}`,
    emoji: '🔧',
    ageBands: ['lower'],
    kind: 'project',
    verify: 'build',
    primarySubject: 'cs',
    summary: id,
    game: { template: 'story', skin: 'code', taskCard: id, hints: [], data: {}, win: { type: 'storySeen' } },
    ...extra
  }
}

const pack: EpicPack = {
  id: 'hardware', formatVersion: 2, version: '1', title: '硬件', subtitle: '', emoji: '🔧', skin: 'code', track: 'physical',
  chapters: [],
  stages: [stage('a'), stage('b', { optional: true }), stage('c'), stage('target')],
  titles: []
}

describe('硬件现实动作输入', () => {
  it('浇水固定动作只产生主进程接受的 1–5 整数秒', () => {
    expect(clampWaterSeconds(0)).toBe(1)
    expect(clampWaterSeconds(2.6)).toBe(3)
    expect(clampWaterSeconds(10)).toBe(5)
    expect(clampWaterSeconds(Number.NaN)).toBe(1)
  })
})

describe('硬件前置说明', () => {
  it('同时说明 ALL 缺失与 ANY 数量要求', () => {
    const target = stage('target', { requires: ['a'], prerequisites: { any: ['b', 'c'], anyMin: 1 } })
    expect(prerequisiteSummary(pack, target, new Set())).toContain('先完成 关卡 a')
    expect(prerequisiteSummary(pack, target, new Set())).toContain('完成 1 关')
    expect(prerequisiteSummary(pack, target, new Set(['a', 'c']))).toBe('可以开始')
  })

  it('最少主线完成数不统计选做关', () => {
    const target = stage('target', { prerequisites: { minCompleted: 2 } })
    expect(prerequisiteSummary(pack, target, new Set(['a', 'b']))).toContain('现在 1 关')
    expect(prerequisiteSummary(pack, target, new Set(['a', 'c']))).toBe('可以开始')
  })
})
