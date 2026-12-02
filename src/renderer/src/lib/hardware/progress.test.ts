import { describe, expect, it } from 'vitest'
import type { AppData } from '@shared/types'
import type { EpicPack, EpicStage, EpicStageRecord } from '@shared/epic'
import type { HardwareTutorial } from '@shared/hardware'
import { createEmptyData } from '../seed'
import {
  clearHardwareDraftInData,
  hardwareAvailability,
  hardwareChapters,
  hardwareDraftOf,
  hardwareIndependentCount,
  hardwareMainStages,
  hardwareOshwStageIds,
  saveHardwareDraftInData
} from './progress'
import {
  completeStageInData,
  confirmTellInData,
  getEnrollment,
  startEpicInData,
  titleStates
} from '../epics/progress'

function tutorial(oshw?: HardwareTutorial['oshw']): HardwareTutorial {
  return {
    version: '2026-12-02',
    board: 'esp32-devkit-v1',
    durationMin: 40,
    safety: 'low',
    parts: [],
    wires: [],
    steps: [{ title: '断电', detail: '拔下 USB' }],
    code: { entry: 'hw/L01/main.py', files: [] },
    codeExplain: { runSteps: ['上传'], segments: [], errors: [] },
    oshw,
    phenomenon: ['灯亮'],
    troubleshoot: [],
    evidence: { photos: 1 },
    extension: [],
    noHardwarePath: '画接线图'
  }
}

function stage(id: string, patch: Partial<EpicStage> = {}): EpicStage {
  return {
    id,
    chapterId: 'main',
    title: id,
    emoji: '🔧',
    ageBands: ['lower', 'middle', 'upper', 'junior'],
    kind: 'project',
    verify: 'build',
    primarySubject: 'cs',
    summary: id,
    game: {
      template: 'story',
      skin: 'hardware',
      taskCard: id,
      hints: [],
      data: {},
      win: { type: 'storySeen' }
    },
    hardware: tutorial(),
    ...patch
  }
}

const stages = [
  stage('s1'),
  stage('s2', { prerequisites: { all: ['s1'] } }),
  stage('s3', { prerequisites: { any: ['s2', 'opt'], anyMin: 1 } }),
  stage('s4', { prerequisites: { any: ['s1', 's2', 's3'], anyMin: 2, minCompleted: 2 } }),
  stage('opt', { optional: true, requires: ['s1'] }),
  stage('secret', {
    optional: true,
    hidden: true,
    prerequisites: { firstTryStreak: 2 }
  }),
  stage('b1', {
    optional: true,
    chapterId: 'oshw',
    hardware: tutorial({
      eda: 'lceda',
      deliverable: 'schematic',
      files: ['README.md'],
      license: 'CERN-OHL-P-2.0',
      publishChecklist: []
    })
  })
]

const pack: EpicPack = {
  id: 'hardware',
  formatVersion: 2,
  version: '1.0.0',
  title: '智能硬件',
  subtitle: '测试',
  emoji: '🔧',
  skin: 'hardware',
  track: 'physical',
  chapters: [
    { id: 'main', title: '主线', emoji: '🔧', summary: '', stageIds: stages.filter((s) => s.chapterId === 'main').map((s) => s.id) },
    { id: 'oshw', title: '开源', emoji: '📐', summary: '', stageIds: ['b1'] }
  ],
  stages,
  titles: [
    { id: 'independent', name: '独立发明家', emoji: '🏅', description: '', condition: { type: 'independentCount', value: 1 } },
    { id: 'two', name: '双灯', emoji: '💡', description: '', condition: { type: 'stageSet', stageIds: ['s1', 's2'] } }
  ]
}

function data(): AppData {
  return { ...createEmptyData(), children: [{ id: 'c1', name: '小星', avatar: '🦊', color: 'mint', createdAt: '2026-01-01T00:00:00.000Z' }], activeChildId: 'c1' }
}

describe('硬件专属进度', () => {
  it('24关式主线与B轨道分开统计', () => {
    expect(hardwareMainStages(pack).map((item) => item.id)).toEqual(['s1', 's2', 's3', 's4'])
    expect(hardwareOshwStageIds(pack)).toEqual(['b1'])
  })

  it('支持ALL、ANY、anyMin与最少主线完成数', () => {
    expect(hardwareAvailability(pack, new Set()).get('s1')).toBe(true)
    expect(hardwareAvailability(pack, new Set(['s1'])).get('s2')).toBe(true)
    expect(hardwareAvailability(pack, new Set(['s1'])).get('s3')).toBe(false)
    expect(hardwareAvailability(pack, new Set(['s1', 'opt'])).get('s3')).toBe(true)
    expect(hardwareAvailability(pack, new Set(['s1', 's2'])).get('s4')).toBe(true)
    expect(hardwareAvailability(pack, new Set(['s1'])).get('s4')).toBe(false)
  })

  it('隐藏彩蛋要最近两关都一次通过', () => {
    const records: EpicStageRecord[] = [
      { id: 'r1', childId: 'c1', epicId: 'hardware', stageId: 's1', stageTitle: 's1', stageEmoji: '🔧', date: '2026-01-01', at: '2026-01-01T01:00:00Z', by: 'child', play: { template: 'story', attempts: 1, durationMs: 1 } },
      { id: 'r2', childId: 'c1', epicId: 'hardware', stageId: 's2', stageTitle: 's2', stageEmoji: '🔧', date: '2026-01-02', at: '2026-01-02T01:00:00Z', by: 'child', play: { template: 'story', attempts: 1, durationMs: 1 } }
    ]
    expect(hardwareAvailability(pack, new Set(['s1', 's2']), records).get('secret')).toBe(true)
    expect(hardwareChapters(pack, new Set(['s1', 's2']), records)[0].stageIds).toContain('secret')
    records[1].play.attempts = 2
    expect(hardwareAvailability(pack, new Set(['s1', 's2']), records).get('secret')).toBe(false)
  })

  it('草稿可续做并在提交后清除', () => {
    const started = data()
    const saved = saveHardwareDraftInData(started, {
      childId: 'c1', epicId: 'hardware', stageId: 's1', assist: 'together',
      completedSteps: [0], hintsUsed: 2, attempts: 1, safetyConfirmed: true
    })
    expect(hardwareDraftOf(saved.data, 'c1', 'hardware', 's1')?.completedSteps).toEqual([0])
    const resumed = saveHardwareDraftInData(saved.data, {
      childId: 'c1', epicId: 'hardware', stageId: 's1', assist: 'independent', completedSteps: [0, 1]
    })
    expect(resumed.draft.hintsUsed).toBe(2)
    expect(resumed.data.hardwareDrafts).toHaveLength(1)
    expect(clearHardwareDraftInData(resumed.data, 'c1', 'hardware', 's1').hardwareDrafts).toEqual([])
  })

  it('无硬件图纸作品不计入独立发明家', () => {
    const records: EpicStageRecord[] = [{
      id: 'r1', childId: 'c1', epicId: 'hardware', stageId: 's1', stageTitle: 's1', stageEmoji: '🔧',
      date: '2026-01-01', at: '2026-01-01T01:00:00Z', by: 'child',
      play: { template: 'story', attempts: 1, durationMs: 1 },
      assist: 'independent', hw: { noHardware: true }
    }]
    expect(hardwareIndependentCount(records)).toBe(0)
  })

  it('协助档位随记录保存，家人点亮后才解锁独立称号', () => {
    let current = startEpicInData(data(), 'c1', 'hardware', 'junior')
    const target = stages[0]
    const played = completeStageInData(current, {
      childId: 'c1', epicId: 'hardware', stage: target, band: 'junior', pack,
      play: { template: 'story', attempts: 1, durationMs: 100 }, assist: 'independent',
      work: { data: [{ label: '亮度', value: 1 }] }
    })
    const record = played.data.epicStageRecords?.[0]
    expect(record?.assist).toBe('independent')
    expect(hardwareIndependentCount(played.data.epicStageRecords ?? [])).toBe(0)
    expect(titleStates(pack, 'junior', new Set(), played.data.epicStageRecords ?? [])[0].unlocked).toBe(false)
    current = confirmTellInData(played.data, record!.id, pack)!.data
    expect(hardwareIndependentCount(current.epicStageRecords ?? [])).toBe(1)
    expect(getEnrollment(current, 'c1', 'hardware')?.titles).toContain('independent')
  })
})
