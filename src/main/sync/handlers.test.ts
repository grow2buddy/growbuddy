import { describe, expect, it } from 'vitest'
import type { AppData } from '../../shared/types'
import { APP_VERSION } from '../../shared/version'
import { voiceGalleryTotal } from '../../shared/voice'
import { createSyncHandlers } from './handlers'

function emptyData(): AppData {
  return {
    children: [],
    activities: [],
    goals: [],
    rules: [],
    rewards: [],
    settings: {
      checkin: { enabled: false, weekdayStart: '18:00' },
      redeem: { enabled: false, weekdayStart: '18:00', weekdayEnd: '21:00' },
      epic: { showPinyin: true, speakRate: 1 },
      display: { holidays: [] }
    },
    activeChildId: null,
    checkins: [],
    ledger: [],
    ledgerAllowances: [],
    awards: [],
    redemptions: [],
    medalAdjustments: [],
    timers: [],
    studyHomework: [],
    studyScores: [],
    studyKnowledge: [],
    insights: [],
    habitRules: [],
    habitObservations: [],
    pets: [],
    petDex: [],
    petMemories: [],
    petAdventures: [],
    voiceHeard: []
  } as unknown as AppData
}

describe('sync manifest · 两端版本识别', () => {
  it('清单带电脑端版本与声音图鉴总数，供手机提示以电脑为准', () => {
    const handlers = createSyncHandlers({
      getData: () => emptyData(),
      applyOps: async () => []
    })
    const result = handlers.manifest()
    const manifest = (result.body as { manifest: Record<string, unknown> }).manifest
    expect(result.status).toBe(200)
    expect(manifest.desktopVersion).toBe(APP_VERSION)
    expect(manifest.voiceTotal).toBe(voiceGalleryTotal())
  })
})
