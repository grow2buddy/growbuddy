import { SCHEMA_VERSION } from '@shared/db/schema'
import { describe, expect, it } from 'vitest'
import type { AppData, ChapterClaim, LedgerEntry, Pet, Reward, Timer } from '@shared/types'
import { DEFAULT_SETTINGS } from './seed'
import { normalizeData } from './storage'

function baseData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 9,
    children: [],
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
    activeChildId: null,
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    ...overrides
  }
}

describe('normalizeData - rewards 字段', () => {
  it('为缺少 category 的旧奖励按成本推导分类', () => {
    const data = baseData({
      rewards: [
        { id: 'r1', name: '小奖', emoji: '🎁', type: 'item', cost: 2 } as Reward,
        { id: 'r2', name: '中奖', emoji: '🎈', type: 'item', cost: 6 } as Reward,
        { id: 'r3', name: '大奖', emoji: '🏆', type: 'item', cost: 12 } as Reward
      ]
    })
    const normalized = normalizeData(data)
    expect(normalized.rewards[0].category).toBe('small')
    expect(normalized.rewards[1].category).toBe('medium')
    expect(normalized.rewards[2].category).toBe('large')
  })

  it('保留奖励已有的 category，不被成本推导覆盖', () => {
    const data = baseData({
      rewards: [
        { id: 'r1', name: '自定义', emoji: '🎁', type: 'item', cost: 1, category: 'large' } as Reward
      ]
    })
    const normalized = normalizeData(data)
    expect(normalized.rewards[0].category).toBe('large')
  })

  it('stock 缺省时补为 null（不限量）', () => {
    const data = baseData({
      rewards: [{ id: 'r1', name: '不限量', emoji: '🎁', type: 'item', cost: 3 } as Reward]
    })
    const normalized = normalizeData(data)
    expect(normalized.rewards[0].stock).toBeNull()
  })

  it('保留显式的 stock 值（包括 0）', () => {
    const data = baseData({
      rewards: [
        { id: 'r1', name: '有库存', emoji: '🎁', type: 'item', cost: 3, stock: 5 } as Reward,
        { id: 'r2', name: '已兑完', emoji: '🎁', type: 'item', cost: 3, stock: 0 } as Reward,
        { id: 'r3', name: '不限量', emoji: '🎁', type: 'item', cost: 3, stock: null } as Reward
      ]
    })
    const normalized = normalizeData(data)
    expect(normalized.rewards[0].stock).toBe(5)
    expect(normalized.rewards[1].stock).toBe(0)
    expect(normalized.rewards[2].stock).toBeNull()
  })

  it('starCost 缺省/非法回落为 0，正整数保留', () => {
    const data = baseData({
      rewards: [
        { id: 'r1', name: '纯勋章', emoji: '🎁', type: 'item', cost: 3 } as Reward,
        { id: 'r2', name: '混合', emoji: '🎈', type: 'item', cost: 6, starCost: 20 } as Reward,
        { id: 'r3', name: '非法', emoji: '🏆', type: 'item', cost: 2, starCost: -3 } as Reward
      ],
      redemptions: [
        { id: 'd1', childId: 'c1', reward: '纯勋章', cost: 3, date: '2026-12-20', at: '2026-12-20T10:00:00.000Z' },
        { id: 'd2', childId: 'c1', reward: '混合', cost: 6, starCost: 20, date: '2026-12-20', at: '2026-12-20T10:01:00.000Z' }
      ] as unknown as AppData['redemptions']
    })
    const normalized = normalizeData(data)
    expect(normalized.rewards[0].starCost).toBe(0)
    expect(normalized.rewards[1].starCost).toBe(20)
    expect(normalized.rewards[2].starCost).toBe(0)
    expect(normalized.redemptions[0].starCost).toBe(0)
    expect(normalized.redemptions[1].starCost).toBe(20)
  })

  it('旧数据里的冰淇淋成本提升到 2 枚', () => {
    const data = baseData({
      schemaVersion: 10,
      rewards: [
        { id: 'reward_icecream', name: '一根冰淇淋', emoji: '🍦', type: 'item', cost: 1, category: 'small' } as Reward
      ]
    })
    const normalized = normalizeData(data)
    expect(normalized.rewards[0].cost).toBe(2)
    expect(normalized.rewards[0].category).toBe('small')
  })

  it('rewards 缺省时使用默认奖励库', () => {
    const data = baseData({ rewards: undefined })
    const normalized = normalizeData(data)
    expect(normalized.rewards.length).toBeGreaterThan(0)
    // 默认奖励应全部带有 category 与 stock 字段
    for (const reward of normalized.rewards) {
      expect(reward.category).toBeDefined()
      expect(reward.stock).toBeDefined()
    }
  })

  it('不丢失奖励原有字段', () => {
    const reward: Reward = {
      id: 'r_screen',
      name: '看电视',
      emoji: '📺',
      type: 'screen',
      cost: 3,
      device: '电视',
      minutes: 20
    }
    const data = baseData({ rewards: [reward] })
    const normalized = normalizeData(data)
    const out = normalized.rewards[0]
    expect(out.device).toBe('电视')
    expect(out.minutes).toBe(20)
    expect(out.type).toBe('screen')
    expect(out.category).toBe('small')
    expect(out.stock).toBeNull()
  })
})

describe('normalizeData - 语音合成配置', () => {
  it('自定义语音链与语音包经过归一化、序列化重启后仍然保留', () => {
    const data = baseData({
      settings: {
        ...DEFAULT_SETTINGS,
        voice: {
          tts: {
            chain: ['cache', 'sherpa', 'cloud'],
            speed: 1.2,
            modelId: 'zh-huayan-medium',
            modelManifestUrl: 'https://example.com/tts/manifest.json'
          }
        }
      }
    })
    const normalized = normalizeData(data)
    expect(normalized.settings.voice?.tts).toMatchObject({
      chain: ['cache', 'sherpa', 'cloud'],
      speed: 1.2,
      modelId: 'zh-huayan-medium',
      modelManifestUrl: 'https://example.com/tts/manifest.json'
    })

    // 模拟落盘后重启读取：JSON 往返一次再归一化，配置不能丢
    const restarted = normalizeData(JSON.parse(JSON.stringify(normalized)) as AppData)
    expect(restarted.settings.voice?.tts).toMatchObject({
      chain: ['cache', 'sherpa', 'cloud'],
      speed: 1.2,
      modelId: 'zh-huayan-medium',
      modelManifestUrl: 'https://example.com/tts/manifest.json'
    })
  })

  it('非法引擎被丢掉并回落默认链，voice 整块不能变 undefined', () => {
    const data = baseData({
      settings: {
        ...DEFAULT_SETTINGS,
        voice: { tts: { chain: ['edge'], speed: 99 } }
      } as unknown as AppData['settings']
    })
    const normalized = normalizeData(data)
    expect(normalized.settings.voice).toBeDefined()
    expect(normalized.settings.voice?.tts?.chain).toEqual([
      'cache',
      'cloud',
      'sherpa',
      'system-sapi'
    ])
    expect(normalized.settings.voice?.tts?.speed).toBe(1)
  })
})

describe('normalizeData - 记账本', () => {
  it('旧数据只补记账勋章，不再补打卡项目', () => {
    const normalized = normalizeData(baseData())
    expect(normalized.activities.some((item) => item.id === 'act_ledger_income')).toBe(false)
    expect(normalized.activities.some((item) => item.id === 'act_ledger_expense')).toBe(false)
    expect(normalized.rules.some((rule) => rule.type === 'ledgerCount')).toBe(true)
    expect(normalized.rules.some((rule) => rule.type === 'ledgerStreak')).toBe(true)
    expect(normalized.schemaVersion).toBe(SCHEMA_VERSION)
    expect(normalized.ledger).toEqual([])
  })

  it('保留合法账目并过滤非法记录', () => {
    const valid: LedgerEntry = {
      id: 'l1',
      childId: 'c1',
      direction: 'income',
      amount: 500,
      note: '  零花钱  ',
      date: '2026-11-16',
      at: '2026-11-16T08:00:00.000Z',
      by: 'child'
    }
    const normalized = normalizeData(
      baseData({
        ledger: [
          valid,
          { ...valid, id: 'l2', amount: 0 },
          { ...valid, id: 'l3', direction: 'other' },
          { ...valid, id: 'l4', date: '11/16' },
          { ...valid, id: 'l5', note: '   ' }
        ] as unknown as LedgerEntry[]
      })
    )
    expect(normalized.ledger).toHaveLength(1)
    expect(normalized.ledger[0].note).toBe('零花钱')
    expect(normalized.ledger[0].amount).toBe(500)
  })

  it('老数据的「记一笔收入 / 支出」项目迁移时归档，历史原样保留', () => {
    const normalized = normalizeData(
      baseData({
        schemaVersion: 29,
        activities: [
          {
            id: 'act_ledger_income',
            name: '我的记收入',
            emoji: '💰',
            category: 'habit',
            type: 'behavior',
            weeklyGoal: 1,
            ledgerTrigger: 'income'
          }
        ]
      })
    )
    const matched = normalized.activities.filter((item) => item.id === 'act_ledger_income')
    expect(matched).toHaveLength(1)
    expect(matched[0].name).toBe('我的记收入')
    expect(matched[0].archived).toBe(true)
  })

  it('归一化说明长度、金额、记录人与关联 id', () => {
    const normalized = normalizeData(
      baseData({
        ledger: [
          {
            id: 'l1',
            childId: 'c1',
            direction: 'expense',
            amount: 1000.7,
            note: `  ${'零花钱'.repeat(20)}  `,
            date: '2026-11-16',
            by: 'parent',
            activityId: 'act_ledger_expense',
            checkinId: 'checkin_1'
          } as LedgerEntry
        ]
      })
    )
    const entry = normalized.ledger[0]
    expect(entry.note).toHaveLength(40)
    expect(entry.note.startsWith('零花钱')).toBe(true)
    expect(entry.amount).toBe(1001)
    expect(entry.by).toBe('parent')
    expect(entry.at).toBe('2026-11-16T00:00:00.000Z')
    expect(entry.activityId).toBe('act_ledger_expense')
    expect(entry.checkinId).toBe('checkin_1')
  })

  it('金额超过上限时封顶，非法记录人回退为孩子', () => {
    const normalized = normalizeData(
      baseData({
        ledger: [
          {
            id: 'l1',
            childId: 'c1',
            direction: 'income',
            amount: 9_999_999,
            note: '大额',
            date: '2026-11-16',
            at: '2026-11-16T08:00:00.000Z',
            by: 'other',
            activityId: 123,
            checkinId: 456
          } as unknown as LedgerEntry
        ]
      })
    )
    expect(normalized.ledger[0].amount).toBe(999999)
    expect(normalized.ledger[0].by).toBe('child')
    expect(normalized.ledger[0].activityId).toBeUndefined()
    expect(normalized.ledger[0].checkinId).toBeUndefined()
  })

  it('旧版本迁移时保留已有账目', () => {
    const existing: LedgerEntry = {
      id: 'legacy',
      childId: 'c1',
      direction: 'income',
      amount: 300,
      note: '迁移前的账',
      date: '2026-11-15',
      at: '2026-11-15T08:00:00.000Z',
      by: 'child'
    }
    const normalized = normalizeData(baseData({ schemaVersion: 9, ledger: [existing] }))
    expect(normalized.ledger).toHaveLength(1)
    expect(normalized.ledger[0].id).toBe('legacy')
    expect(normalized.activities.some((item) => item.id === 'act_ledger_expense')).toBe(false)
  })

  it('ledger 缺失或非数组时返回空数组', () => {
    expect(normalizeData(baseData({ ledger: undefined })).ledger).toEqual([])
    expect(
      normalizeData(baseData({ ledger: 'oops' as unknown as LedgerEntry[] })).ledger
    ).toEqual([])
  })

  it('保留合法的 ledgerTrigger，丢弃非法值', () => {
    const normalized = normalizeData(
      baseData({
        activities: [
          {
            id: 'act_custom_income',
            name: '自定义收入',
            emoji: '💰',
            category: 'habit',
            type: 'behavior',
            weeklyGoal: 1,
            ledgerTrigger: 'income'
          },
          {
            id: 'act_custom_bad',
            name: '非法方向',
            emoji: '❓',
            category: 'habit',
            type: 'behavior',
            weeklyGoal: 1,
            ledgerTrigger: 'other'
          } as unknown as AppData['activities'][number]
        ]
      })
    )
    expect(normalized.activities.find((item) => item.id === 'act_custom_income')?.ledgerTrigger).toBe(
      'income'
    )
    expect(
      normalized.activities.find((item) => item.id === 'act_custom_bad')?.ledgerTrigger
    ).toBeUndefined()
  })

  it('重复归一化不会重复追加内置项目与规则', () => {
    const once = normalizeData(baseData())
    const twice = normalizeData(once)
    expect(twice.activities.filter((item) => item.id === 'act_ledger_income')).toHaveLength(0)
    expect(twice.activities.filter((item) => item.id === 'act_ledger_expense')).toHaveLength(0)
    expect(twice.rules.filter((rule) => rule.type === 'ledgerCount')).toHaveLength(
      once.rules.filter((rule) => rule.type === 'ledgerCount').length
    )
    expect(twice.rules.filter((rule) => rule.type === 'ledgerStreak')).toHaveLength(
      once.rules.filter((rule) => rule.type === 'ledgerStreak').length
    )
  })
})

describe('文明瞬间勋章规则', () => {
  it('旧数据补齐文明小标兵勋章，且只补一次', () => {
    const once = normalizeData(baseData())
    const twice = normalizeData(once)
    expect(once.rules.filter((rule) => rule.id === 'rule_habit_civil_20')).toHaveLength(1)
    expect(twice.rules.filter((rule) => rule.id === 'rule_habit_civil_20')).toHaveLength(1)
    expect(once.rules.find((rule) => rule.id === 'rule_habit_civil_20')?.type).toBe('habitCivil')
  })
})

describe('数据库读回后的归一化', () => {  it('数据库省略的 NULL 字段被还原，数据不丢字段', () => {
    const now = new Date()
    const endedAt = new Date(now.getTime() - 60_000).toISOString()
    const startedAt = new Date(now.getTime() - 31 * 60_000).toISOString()
    const decoded = baseData({
      rewards: [{ id: 'r1', name: '不限量', emoji: '🎁', type: 'item', cost: 3 } as Reward],
      timers: [
        {
          id: 't1',
          title: '看电视',
          emoji: '📺',
          minutes: 30,
          startedAt,
          endsAt: endedAt,
          status: 'finished',
          source: 'reward',
          createdBy: 'parent',
          action: 'none',
          endedAt
        } as Timer
      ]
    })

    const normalized = normalizeData(decoded)
    expect(normalized.rewards[0].stock).toBeNull()
    expect(normalized.timers[0].childId).toBeNull()
    expect(normalized.timers[0].title).toBe('看电视')
  })
})

describe('史诗打卡数据归一化', () => {
  it('旧数据的史诗设置与孩子学段补默认值', () => {
    const data = baseData({
      schemaVersion: 11,
      children: [{ id: 'c1', name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-01-01T00:00:00.000Z' }],
      settings: { ...DEFAULT_SETTINGS, epic: undefined } as unknown as AppData['settings']
    })
    const normalized = normalizeData(data)
    expect(normalized.settings.epic).toEqual(DEFAULT_SETTINGS.epic)
    expect(normalized.children[0].stage).toBe('lower')
    expect(normalized.epicEnrollments).toEqual([])
    expect(normalized.epicStageRecords).toEqual([])
  })

  it('保留孩子已有学段与史诗设置', () => {
    const data = baseData({
      children: [
        {
          id: 'c1',
          name: '小山',
          avatar: '🦊',
          color: 'mint',
          createdAt: '2026-01-01T00:00:00.000Z',
          stage: 'middle'
        }
      ],
      settings: { ...DEFAULT_SETTINGS, epic: { showPinyin: false, speakRate: 1.1 } }
    })
    const normalized = normalizeData(data)
    expect(normalized.children[0].stage).toBe('middle')
    expect(normalized.settings.epic).toEqual({ showPinyin: false, speakRate: 1.1, autoCast: true })
  })

  it('过滤掉缺少关键字段的史诗开营与通关记录', () => {
    const data = baseData({
      epicEnrollments: [
        { id: 'e1', childId: 'c1', epicId: 'poetry' },
        { id: 'bad', childId: 'c1' }
      ] as unknown as AppData['epicEnrollments'],
      epicStageRecords: [
        {
          id: 'r1',
          childId: 'c1',
          epicId: 'poetry',
          stageId: 'poem_open_1',
          stageTitle: '拼出第一句',
          stageEmoji: '🌕',
          play: { template: 'assemble', attempts: 1, durationMs: 1000 }
        },
        { id: 'bad', childId: 'c1', epicId: 'poetry' }
      ] as unknown as AppData['epicStageRecords']
    })
    const normalized = normalizeData(data)
    expect(normalized.epicEnrollments).toHaveLength(1)
    expect(normalized.epicEnrollments?.[0].stageBand).toBe('lower')
    expect(normalized.epicEnrollments?.[0].titles).toEqual([])
    expect(normalized.epicStageRecords).toHaveLength(1)
    expect(normalized.epicStageRecords?.[0].by).toBe('child')
    expect(normalized.epicStageRecords?.[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('归一化亲子任务的请求与点亮时间，非法值丢弃', () => {
    const play = { template: 'assemble', attempts: 1, durationMs: 1000 }
    const base = {
      childId: 'c1',
      epicId: 'poetry',
      stageId: 'poem_open_1',
      stageTitle: '咏鹅',
      stageEmoji: '🦢',
      play
    }
    const data = baseData({
      epicStageRecords: [
        {
          ...base,
          id: 'r1',
          tell: { requestedAt: '2026-01-01T00:00:00.000Z', confirmedAt: '2026-01-02T00:00:00.000Z' }
        },
        { ...base, id: 'r2', stageId: 'poem_open_2', tell: { foo: 1 } }
      ] as unknown as AppData['epicStageRecords']
    })
    const normalized = normalizeData(data)
    expect(normalized.epicStageRecords?.[0].tell).toEqual({
      requestedAt: '2026-01-01T00:00:00.000Z',
      confirmedAt: '2026-01-02T00:00:00.000Z'
    })
    expect(normalized.epicStageRecords?.[1].tell).toBeUndefined()
  })
})

describe('normalizeData - 孩子端打卡时段', () => {
  it('旧数据缺少 checkin 设置时补默认工作日 18:00', () => {
    const legacySettings: Partial<AppData['settings']> = { ...DEFAULT_SETTINGS }
    delete legacySettings.checkin
    const normalized = normalizeData(
      baseData({ settings: legacySettings as AppData['settings'] })
    )
    expect(normalized.settings.checkin).toEqual({
      enabled: true,
      weekdayStart: '18:00',
      repair: { enabled: true, medals: 3, maxDays: 3 }
    })
  })

  it('保留家长已有的开关与开放时间', () => {
    const normalized = normalizeData(
      baseData({
        settings: {
          ...DEFAULT_SETTINGS,
          checkin: { enabled: false, weekdayStart: '20:00' }
        }
      })
    )
    expect(normalized.settings.checkin).toEqual({
      enabled: false,
      weekdayStart: '20:00',
      repair: { enabled: true, medals: 3, maxDays: 3 }
    })
  })

  it('保留家长改过的补签配置，并把异常数字夹回合理范围', () => {
    const normalized = normalizeData(
      baseData({
        settings: {
          ...DEFAULT_SETTINGS,
          checkin: {
            enabled: true,
            weekdayStart: '19:00',
            repair: { enabled: false, medals: 0, maxDays: 99 }
          }
        }
      })
    )
    expect(normalized.settings.checkin.repair).toEqual({
      enabled: false,
      medals: 1,
      maxDays: 7
    })
  })
})

describe('normalizeData - 投屏开关电视', () => {
  it('旧数据缺少电源设置时补默认自动开关机', () => {
    const legacySettings: Partial<AppData['settings']> = { ...DEFAULT_SETTINGS }
    legacySettings.tvCast = {
      enabled: true,
      times: ['19:00'],
      durationMinutes: 30,
      refreshSeconds: 30,
      rendererId: 'tv',
      rendererName: '客厅电视',
      rendererHost: '192.168.1.2',
      rendererLocation: 'http://192.168.1.2/desc.xml',
      rendererControlUrl: 'http://192.168.1.2/control'
    } as AppData['settings']['tvCast']
    const normalized = normalizeData(
      baseData({ settings: legacySettings as AppData['settings'] })
    )
    expect(normalized.settings.tvCast.powerOn).toBe('auto')
    expect(normalized.settings.tvCast.powerOff).toBe('auto')
    expect(normalized.settings.tvCast.powerOnSceneId).toBe('')
    expect(normalized.settings.tvCast.powerOffSceneId).toBe('')
  })

  it('保留家长配置的米家场景，非法电源方式回退为自动', () => {
    const normalized = normalizeData(
      baseData({
        settings: {
          ...DEFAULT_SETTINGS,
          tvCast: {
            ...DEFAULT_SETTINGS.tvCast,
            powerOn: 'bad' as unknown as AppData['settings']['tvCast']['powerOn'],
            powerOnSceneId: '1001',
            powerOnSceneName: '打开电视',
            powerOff: 'scene',
            powerOffSceneId: '1002',
            powerOffSceneName: '关闭电视'
          }
        }
      })
    )
    expect(normalized.settings.tvCast.powerOn).toBe('auto')
    expect(normalized.settings.tvCast.powerOnSceneId).toBe('1001')
    expect(normalized.settings.tvCast.powerOnSceneName).toBe('打开电视')
    expect(normalized.settings.tvCast.powerOff).toBe('scene')
    expect(normalized.settings.tvCast.powerOffSceneId).toBe('1002')
    expect(normalized.settings.tvCast.powerOffSceneName).toBe('关闭电视')
  })
})

describe('normalizeData - v25 智能硬件', () => {
  it('旧数据补默认关闭的家庭桥与AI限额，不改动原有设置', () => {
    const legacySettings = { ...DEFAULT_SETTINGS } as Partial<AppData['settings']>
    delete legacySettings.hardware
    const normalized = normalizeData(baseData({ settings: legacySettings as AppData['settings'] }))
    expect(normalized.schemaVersion).toBe(SCHEMA_VERSION)
    expect(normalized.settings.hardware?.bridgeEnabled).toBe(false)
    expect(normalized.settings.hardware?.port).toBe(8787)
    expect(normalized.settings.hardware?.ai.dailyLimit).toBe(20)
    expect(normalized.settings.epic).toEqual(DEFAULT_SETTINGS.epic)
  })

  it('草稿、设备与AI用量可读回，硬件事件最多保留200条', () => {
    const events = Array.from({ length: 205 }, (_, index) => ({
      id: `e${index}`,
      deviceId: 'esp32',
      type: 'climate' as const,
      at: new Date(index * 1000).toISOString(),
      payload: { temperature: index }
    }))
    const normalized = normalizeData(baseData({
      hardwareEvents: events,
      hardwareDrafts: [{
        id: 'd1', childId: 'c1', epicId: 'hardware', stageId: 'hw_light_1',
        assist: 'hint', mode: 'build', completedSteps: [0, 1], hintsUsed: 1,
        attempts: 1, safetyConfirmed: true, parentConfirmed: false, updatedAt: '2026-01-01T00:00:00Z'
      }],
      hardwareAiUsage: { date: '2026-12-02', count: 3 }
    }))
    expect(normalized.hardwareEvents).toHaveLength(200)
    expect(normalized.hardwareEvents?.[0].id).toBe('e5')
    expect(normalized.hardwareDrafts?.[0].completedSteps).toEqual([0, 1])
    expect(normalized.hardwareAiUsage).toEqual({ date: '2026-12-02', count: 3 })
  })
})

describe('normalizeData - v28 养成曲线拉长迁移', () => {
  function legacyPet(over: Partial<Pet>): Pet {
    return {
      id: 'p1',
      childId: 'c1',
      speciesId: 'fox',
      name: '小狐狸',
      stageIndex: 2,
      exp: 20,
      mood: 80,
      careToday: 0,
      createdAt: '2026-11-01T00:00:00.000Z',
      ...over
    }
  }

  it('旧版本已成年宠物映射到新曲线成年阶段且不降级', () => {
    const normalized = normalizeData(
      baseData({ schemaVersion: 27, pets: [legacyPet({})] })
    )
    expect(normalized.schemaVersion).toBe(SCHEMA_VERSION)
    expect(normalized.pets?.[0]?.exp).toBe(250)
    expect(normalized.pets?.[0]?.stageIndex).toBe(3)
  })

  it('旧植物经验与阶段同步映射', () => {
    const normalized = normalizeData(
      baseData({
        schemaVersion: 27,
        pets: [legacyPet({ speciesId: 'cabbage', exp: 30, stageIndex: 3 })]
      })
    )
    expect(normalized.pets?.[0]?.exp).toBe(260)
    expect(normalized.pets?.[0]?.stageIndex).toBe(3)
  })

  it('已经是 v28 的数据不重复迁移', () => {
    const normalized = normalizeData(
      baseData({
        schemaVersion: 28,
        pets: [legacyPet({ exp: 320, stageIndex: 3 })]
      })
    )
    expect(normalized.pets?.[0]?.exp).toBe(320)
    expect(normalized.pets?.[0]?.stageIndex).toBe(3)
  })

  it('v28 升级到 v29：旧宠不补弹历史进化，并由现有宠物初始化图鉴', () => {
    const normalized = normalizeData(
      baseData({
        schemaVersion: 28,
        pets: [legacyPet({ exp: 320, stageIndex: 3 })]
      })
    )
    expect(normalized.schemaVersion).toBe(SCHEMA_VERSION)
    expect(normalized.pets?.[0]?.celebratedStage).toBe(3)
    expect(normalized.petDex).toContainEqual({ childId: 'c1', speciesId: 'fox', maxStage: 3 })
    expect(normalized.petMemories).toEqual([])
    expect(normalized.petAdventures).toEqual([])
  })
})

describe('normalizeData - 章节奖励', () => {
  it('保留章节纪念的主题关联字段', () => {
    const normalized = normalizeData(baseData({
      petMemories: [{
        id: 'm1',
        childId: 'c1',
        type: 'chapter',
        at: '2026-10-04T12:00:00.000Z',
        title: '第一颗种子',
        text: '发芽了',
        themeId: 'pet-garden',
        chapterId: 'sprout'
      }]
    }))

    expect(normalized.petMemories?.[0]).toMatchObject({
      id: 'm1',
      type: 'chapter',
      themeId: 'pet-garden',
      chapterId: 'sprout'
    })
  })

  it('章节领取记录按稳定 id 去重并清洗奖励快照', () => {
    const claim = {
      childId: 'c1',
      themeId: 'pet-garden',
      chapterId: 'grow',
      unlockedDate: '2026-10-31',
      claimedAt: '2026-10-31T12:00:00.000Z',
      rewardVersion: 'v1',
      reward: { medals: 3, memoryId: 'm1', medalAdjustmentId: 'a1' }
    }
    const normalized = normalizeData(baseData({
      chapterClaims: [
        claim,
        { ...claim, id: 'duplicate-id' },
        { childId: 'c1', themeId: 'pet-garden' }
      ] as unknown as ChapterClaim[]
    }))

    expect(normalized.chapterClaims).toHaveLength(1)
    expect(normalized.chapterClaims?.[0]).toMatchObject({
      id: 'c1::pet-garden::grow',
      unlockedDate: '2026-10-31',
      rewardVersion: 'v1',
      reward: { medals: 3, memoryId: 'm1', medalAdjustmentId: 'a1' }
    })
  })
})

describe('normalizeData - v31 背诵目标绑定与成绩留痕', () => {
  function stageRecord(
    stageId: string,
    date: string,
    confirmed: boolean,
    childId = 'c1'
  ): Record<string, unknown> {
    return {
      id: `rec_${childId}_${stageId}`,
      childId,
      epicId: 'poetry',
      stageId,
      stageTitle: stageId,
      stageEmoji: '📜',
      date,
      at: `${date}T10:00:00.000Z`,
      by: 'child',
      play: { template: 'assemble', attempts: 1, durationMs: 1000 },
      tell: confirmed
        ? { requestedAt: `${date}T10:00:00.000Z`, confirmedAt: `${date}T11:00:00.000Z` }
        : { requestedAt: `${date}T10:00:00.000Z` }
    }
  }

  function goal(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      id: 'goal_poem',
      childId: 'c1',
      name: '背诵 30 首古诗',
      category: 'reading',
      startDate: '2026-11-16',
      endDate: '2027-02-14',
      target: 30,
      unit: '首',
      progress: 0,
      status: 'active',
      milestones: [],
      history: [],
      createdAt: '2026-11-16T00:00:00.000Z',
      updatedAt: '2026-11-16T00:00:00.000Z',
      ...overrides
    }
  }

  it('背诵类目标自动绑定 poetry，并按已确认的通关回填进度', () => {
    const normalized = normalizeData(
      baseData({
        schemaVersion: 30,
        goals: [goal()] as unknown as AppData['goals'],
        epicStageRecords: [
          stageRecord('poem_g1_001', '2026-11-17', true),
          stageRecord('poem_g1_002', '2026-12-06', true),
          stageRecord('poem_g1_003', '2026-12-07', false)
        ] as unknown as AppData['epicStageRecords']
      })
    )
    const target = normalized.goals[0]
    expect(target.boundEpicId).toBe('poetry')
    expect(target.progress).toBe(2)
    expect(target.history.at(-1)?.note).toBe('按历史背诵记录补记')
    expect(target.status).toBe('active')
  })

  it('回填封顶到目标总量，周期外与别的孩子的记录不算', () => {
    const normalized = normalizeData(
      baseData({
        schemaVersion: 30,
        goals: [goal({ target: 1 })] as unknown as AppData['goals'],
        epicStageRecords: [
          stageRecord('poem_g1_001', '2026-11-17', true),
          stageRecord('poem_g1_002', '2026-11-18', true),
          stageRecord('poem_g1_003', '2025-10-01', true),
          stageRecord('poem_g1_004', '2026-11-19', true, 'c2')
        ] as unknown as AppData['epicStageRecords']
      })
    )
    expect(normalized.goals[0].progress).toBe(1)
  })

  it('阅读类目标不会被误绑，已显式绑定的保持原样', () => {
    const normalized = normalizeData(
      baseData({
        schemaVersion: 30,
        goals: [
          goal({ id: 'g_read', name: '读完 6 本书' }),
          goal({ id: 'g_other', name: '背完古诗', boundEpicId: 'english' })
        ] as unknown as AppData['goals']
      })
    )
    expect(normalized.goals[0].boundEpicId).toBeUndefined()
    expect(normalized.goals[1].boundEpicId).toBe('english')
  })

  it('成绩留痕过滤非法项，按时间排序且只留最近 1000 条', () => {
    const raw = Array.from({ length: 1005 }, (_, index) => ({
      id: `a${index}`,
      childId: 'c1',
      epicId: 'poetry',
      stageId: 'poem_g1_001',
      stageTitle: '咏鹅',
      poemTitle: '咏鹅',
      date: '2026-12-01',
      at: `2026-12-01T00:${String(index % 60).padStart(2, '0')}:00.000Z`,
      score: 90,
      accuracy: 92,
      fluency: 0.9,
      completion: 1,
      pass: true,
      passScore: 90,
      attempts: 1,
      missCount: 0,
      misses: [],
      missDetails: [],
      provider: 'tencent-soe',
      source: 'desktop',
      createdAt: '2026-12-01T00:00:00.000Z'
    }))
    const normalized = normalizeData(
      baseData({
        schemaVersion: 30,
        reciteAttempts: [...raw, { id: 'bad' }] as unknown as AppData['reciteAttempts']
      })
    )
    expect(normalized.reciteAttempts).toHaveLength(1000)
    expect(normalized.reciteAttempts?.some((item) => item.id === 'bad')).toBe(false)
    expect(normalized.reciteAttempts?.every((item) => item.pass)).toBe(true)
  })
})

describe('normalizeData - v32 旧货币清零与星能基线', () => {
  const child = { id: 'c1', name: '小满', avatar: '🐣', color: 'mint', createdAt: '2026-12-20T00:00:00.000Z' }

  it('旧阳光与通用碎片清零丢弃，owned 与当前装备主题保留', () => {
    const normalized = normalizeData(
      baseData({
        schemaVersion: 31,
        children: [child],
        fragmentStates: [
          {
            childId: 'c1',
            owned: { 'block-world': ['bw_1'] },
            energyDate: '2026-12-20',
            energyEarned: 12,
            energySpent: 4,
            pity: 2,
            generic: 7,
            themeId: 'block-world'
          }
        ] as unknown as AppData['fragmentStates']
      })
    )
    const state = normalized.fragmentStates![0]
    expect(state.energyEarned).toBe(0)
    expect(state.energySpent).toBe(0)
    expect(state.generic).toBe(0)
    expect(state.owned).toEqual({ 'block-world': ['bw_1'] })
    expect(state.themeId).toBe('block-world')
  })

  it('星能状态与流水按孩子隔离规范化，缺省为空', () => {
    const normalized = normalizeData(baseData({ schemaVersion: 31, children: [child] }))
    expect(normalized.starEnergyStates).toEqual([])
    expect(normalized.starEnergyLogs).toEqual([])
  })

  it('星能流水过滤非法项并保留合法成交记录', () => {
    const normalized = normalizeData(
      baseData({
        schemaVersion: 31,
        children: [child],
        starEnergyLogs: [
          {
            id: 'sl1',
            childId: 'c1',
            direction: 'earn',
            sourceKind: 'studyHomework',
            sourceId: 'hw1',
            amount: 1,
            date: '2026-12-20',
            at: '2026-12-20T10:00:00.000Z'
          },
          { id: 'bad' }
        ] as unknown as AppData['starEnergyLogs']
      })
    )
    expect(normalized.starEnergyLogs).toHaveLength(1)
    expect(normalized.starEnergyLogs![0].sourceId).toBe('hw1')  })

  it('孩子端 AI 伙伴聊天历史按孩子分组，非法角色被过滤', () => {
    const normalized = normalizeData(
      baseData({
        schemaVersion: 31,
        children: [child],
        buddyChatMessagesByChild: {
          c1: [
            { id: 'm1', role: 'user', content: '今天读了书', at: '2026-12-20T10:00:00.000Z' },
            { id: 'm2', role: 'assistant', content: '真棒！', at: '2026-12-20T10:01:00.000Z' },
            { id: 'm3', role: 'system', content: '不应保留' }
          ],
          c2: [{ id: 'm4', role: 'assistant', content: '另一孩子' }]
        } as unknown as AppData['buddyChatMessagesByChild']
      })
    )
    expect(normalized.buddyChatMessagesByChild?.c1).toHaveLength(2)
    expect(normalized.buddyChatMessagesByChild?.c2).toHaveLength(1)
  })
})
