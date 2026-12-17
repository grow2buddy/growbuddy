import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite'
import type { AppData, Checkin, LedgerEntry, Recording } from '@shared/types'
import { DEFAULT_SETTINGS } from '@renderer/lib/seed'
import type { SqlDriver, SqlValue } from '@shared/db/driver'
import { COLLECTIONS, SCHEMA_STATEMENTS, ensureSchema } from '@shared/db/schema'
import { loadAppData, saveAppData } from '@shared/db/repository'

// vitest 的 vite 版本不认识 node:sqlite 内置模块，这里用 require 直接加载
const nodeRequire = createRequire(import.meta.url)
const { DatabaseSync } = nodeRequire('node:sqlite') as {
  DatabaseSync: new (path: string) => DatabaseSyncType
}

/** 用 Node 内置 node:sqlite 跑真实 SQL，避免依赖 Electron ABI 的 better-sqlite3 */
class NodeSqliteDriver implements SqlDriver {
  readonly db = new DatabaseSync(':memory:')

  async init(): Promise<void> {
    for (const statement of SCHEMA_STATEMENTS) this.db.exec(statement)
  }

  async all<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[]
  }

  async run(sql: string, params: SqlValue[] = []): Promise<void> {
    this.db.prepare(sql).run(...params)
  }

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    this.db.exec('BEGIN')
    try {
      const result = await work()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  async close(): Promise<void> {
    this.db.close()
  }

  count(sql: string): number {
    const rows = this.db.prepare(sql).all() as Array<{ count: number }>
    return Number(rows[0]?.count ?? 0)
  }
}

function makeCheckin(id: string, childId: string, activityId: string, date = '2026-01-05'): Checkin {
  return {
    id,
    childId,
    activityId,
    date,
    at: `${date}T12:00:00.000Z`,
    by: 'child',
    note: `记录 ${id}`,
    images: [{ path: `${id}.jpg`, width: 100, height: 80, size: 1024, mime: 'image/jpeg' }],
    shared: false
  }
}

function makeRecording(id: string, childId: string): Recording {
  return {
    id,
    childId,
    kind: 'work',
    activityId: 'act_draw',
    title: `录制 ${id}`,
    path: `${id}.mp4`,
    thumb: `${id}.jpg`,
    durationSec: 30,
    size: 2048,
    mime: 'video/mp4',
    date: '2026-01-05',
    at: '2026-01-05T12:00:00.000Z',
    by: 'child',
    shared: false
  }
}

function makeLedger(id: string, childId: string, note = '买铅笔'): LedgerEntry {  return {
    id,
    childId,
    direction: 'expense',
    amount: 1250,
    note,
    date: '2026-01-05',
    at: '2026-01-05T12:00:00.000Z',
    by: 'parent',
    activityId: 'ledger_expense',
    checkinId: 'k1'
  }
}

function makeData(): AppData {
  return {
    schemaVersion: 10,
    children: [
      { id: 'c1', name: '宝宝', avatar: '🐣', color: '#ff8800', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'c2', name: '二宝', avatar: '🐥', color: '#0088ff', createdAt: '2026-01-02T00:00:00.000Z' }
    ],
    activities: [
      {
        id: 'act_read',
        name: '亲子阅读',
        emoji: '📚',
        category: 'reading',
        type: 'behavior',
        group: 'code',
        weeklyGoal: 5,
        ledgerTrigger: 'expense',
        archived: false
      },
      {
        id: 'act_draw',
        name: '画画',
        emoji: '🎨',
        category: 'create',
        type: 'work',
        group: 'art',
        weeklyGoal: 3,
        archived: true
      }
    ],
    goals: [
      {
        id: 'g1',
        childId: 'c1',
        name: '读完 10 本书',
        category: 'reading',
        startDate: '2026-01-01',
        endDate: '2026-12-31',
        target: 10,
        unit: '本',
        progress: 4,
        status: 'active',
        milestones: [{ id: 'm1', title: '过半', at: 5 }],
        stepPerCheckin: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-02-01T00:00:00.000Z',
        history: [{ id: 'h1', at: 4, date: '2026-01-05', amount: 4, by: 'checkin' }]
      }
    ],
    checkins: [makeCheckin('k1', 'c1', 'act_read'), makeCheckin('k2', 'c2', 'act_draw', '2026-01-06')],
    recordings: [makeRecording('rec1', 'c1'), makeRecording('rec2', 'c2')],
    ledger: [makeLedger('l1', 'c1'), makeLedger('l2', 'c2', '买橡皮')],
    ledgerAllowances: [],
    rules: [
      {
        id: 'r1',
        name: '阅读达人',
        emoji: '🏅',
        description: '累计阅读',
        type: 'activity',
        threshold: 1,
        activityId: 'act_read',
        group: 'code',
        goalId: 'g1',
        repeat: 'weekly',
        levels: [1, 3, 7, 15],
        tier: 'gold',
        enabled: true
      }
    ],
    awards: [
      { id: 'w1', childId: 'c1', ruleId: 'r1', date: '2026-01-05', at: '2026-01-05T12:00:00.000Z', period: '2026-01-05', level: 2, medals: 3 }
    ],
    rewards: [
      {
        id: 'v1',
        name: '看动画片',
        emoji: '📺',
        type: 'screen',
        cost: 5,
        device: '电视',
        minutes: 30,
        category: 'medium',
        stock: null,
        archived: false
      }
    ],
    redemptions: [
      {
        id: 'd1',
        childId: 'c1',
        reward: '看动画片',
        cost: 5,
        note: '周末兑换',
        date: '2026-01-05',
        at: '2026-01-05T12:00:00.000Z',
        rewardId: 'v1',
        type: 'screen',
        device: '电视',
        minutes: 30,
        used: true,
        usedAt: '2026-01-05T13:00:00.000Z'
      }
    ],
    timers: [
      {
        id: 't1',
        childId: null,
        title: '看电视',
        emoji: '📺',
        minutes: 30,
        startedAt: '2026-01-05T12:00:00.000Z',
        endsAt: '2026-01-05T12:30:00.000Z',
        status: 'finished',
        source: 'reward',
        createdBy: 'parent',
        action: 'turnOffTv',
        device: '电视',
        redemptionId: 'd1',
        warnedAt: '2026-01-05T12:25:00.000Z',
        endedAt: '2026-01-05T12:30:00.000Z',
        actionResult: 'ok'
      }
    ],
    timerPresets: [{ id: 'p1', title: '刷牙', emoji: '🪥', minutes: 3, action: 'none' }],
    medalAdjustments: [
      { id: 'ma1', childId: 'c1', amount: -2, reason: '超时未关电视', at: '2026-01-05T12:00:00.000Z', by: 'parent' }
    ],
    badgeRounds: [
      { id: 'br1', childId: 'c1', ruleId: 'r1', round: 2, baseline: 120, at: '2026-01-05T12:00:00.000Z' }
    ],
    settings: DEFAULT_SETTINGS,
    activeChildId: 'c1',
    epicEnrollments: [],
    epicStageRecords: [],
    hardwareEvents: [],
    hardwareDrafts: [],
    hardwareAiUsage: { date: '', count: 0 },
    hardwareAiAudit: [],
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    growthMetrics: [],
    growthMeasurements: [
      {
        id: 'gm1',
        childId: 'c1',
        metricId: 'height',
        value: 133,
        date: '2026-01-05',
        at: '2026-01-05T09:00:00.000Z',
        by: 'parent'
      }
    ],
    growthMoments: [
      {
        id: 'ge1',
        childId: 'c1',
        kind: 'first',
        title: '第一次自己系鞋带',
        date: '2026-01-05',
        at: '2026-01-05T20:00:00.000Z',
        by: 'parent',
        emoji: '👟'
      }
    ],
    studyHomework: [
      {
        id: 'hw1',
        childId: 'c1',
        stage: 'lower',
        subject: '数学',
        title: '口算第 12 页',
        content: '完成 1–20 题',
        date: '2026-01-05',
        status: 'done',
        completedAt: '2026-01-05T19:00:00.000Z',
        completedImages: [
          { path: 'hw1.jpg', width: 400, height: 300, size: 2048, mime: 'image/jpeg' }
        ],
        knowledgePoints: ['两位数进位'],
        at: '2026-01-05T18:00:00.000Z',
        by: 'child',
        createdAt: '2026-01-05T18:00:00.000Z',
        updatedAt: '2026-01-05T19:00:00.000Z'
      }
    ],
    studyScores: [
      {
        id: 'sc1',
        childId: 'c1',
        stage: 'lower',
        subject: '语文',
        examName: '期中考试',
        date: '2026-01-05',
        score: 92,
        fullScore: 100,
        rank: 3,
        classSize: 42,
        knowledgePoints: ['阅读理解'],
        at: '2026-01-05T20:00:00.000Z',
        by: 'parent',
        createdAt: '2026-01-05T20:00:00.000Z',
        updatedAt: '2026-01-05T20:00:00.000Z'
      }
    ],
    studyKnowledge: [
      {
        id: 'know1',
        childId: 'c1',
        subject: '数学',
        name: '两位数进位',
        due: '2026-01-08T00:00:00.000Z',
        stability: 2.3,
        difficulty: 2.1,
        elapsedDays: 0,
        scheduledDays: 3,
        reps: 1,
        lapses: 0,
        state: 2,
        lastReview: '2026-01-05T19:00:00.000Z',
        createdAt: '2026-01-05T19:00:00.000Z',
        updatedAt: '2026-01-05T19:00:00.000Z'
      }
    ],
    pets: [
      {
        id: 'pet1',
        childId: 'c1',
        speciesId: 'cat',
        name: '咪咪',
        stageIndex: 1,
        exp: 60,
        mood: 90,
        lastCareDate: '2026-01-05',
        careToday: 1,
        createdAt: '2026-01-01T00:00:00.000Z',
        redemptionId: 'redemption1',
        celebratedStage: 1
      }
    ],
    petMemories: [
      {
        id: 'memory1',
        childId: 'c1',
        petId: 'pet1',
        speciesId: 'cat',
        type: 'evolve',
        at: '2026-01-05T20:00:00.000Z',
        title: '咪咪 · 少年',
        text: '长大了一点。',
        stageIndex: 1,
        source: 'system'
      }
    ],
    petDex: [
      { childId: 'c1', speciesId: 'cat', maxStage: 1 }
    ],
    petAdventures: [
      {
        childId: 'c1',
        settledDate: '2026-01-05',
        settledCheckins: 3,
        progress: 4,
        totalPostcards: 1,
        updatedAt: '2026-01-05T20:00:00.000Z'
      }
    ],
    habitRules: [
      {
        id: 'habit_rule_socks',
        sceneId: 'socks',
        icon: '🧦',
        title: '袜子乱丢',
        expectedAction: '把袜子放进脏衣篮',
        weight: 1,
        repeatThreshold: 3,
        deductMedals: 1,
        repairWindowHours: 12,
        enabled: true,
        sort: 0,
        createdAt: '2026-01-05T00:00:00.000Z',
        updatedAt: '2026-01-05T00:00:00.000Z'
      },
      {
        id: 'habit_rule_trash',
        childId: 'c2',
        sceneId: 'trash',
        icon: '🗑️',
        title: '垃圾没进桶',
        expectedAction: '捡起来丢进垃圾桶',
        weight: 2,
        repeatThreshold: 2,
        deductMedals: 2,
        repairWindowHours: 24,
        enabled: false,
        sort: 1,
        createdAt: '2026-01-05T00:00:00.000Z',
        updatedAt: '2026-01-05T00:00:00.000Z'
      }
    ],
    habitObservations: [
      {
        id: 'habit_1',
        childId: 'c1',
        ruleId: 'habit_rule_socks',
        batchId: 'habatch_1',
        kind: 'reminder',
        sceneId: 'socks',
        title: '袜子乱丢',
        expectedAction: '把袜子放进脏衣篮',
        weight: 1,
        at: '2026-01-05T08:00:00.000Z',
        date: '2026-01-05',
        location: '玄关',
        note: '两只袜子分别在沙发和门口',
        photoName: 'habits/20260105.jpg',
        status: 'expired_deducted',
        repairDeadline: '2026-01-05T20:00:00.000Z',
        repairedAt: '2026-01-06T09:00:00.000Z',
        repairedBy: 'child',
        deductionId: 'ma2',
        actualDeducted: 1,
        childVisible: true,
        source: 'mobile',
        clientOpId: 'op_habit_1',
        createdAt: '2026-01-05T08:00:00.000Z',
        updatedAt: '2026-01-06T09:00:00.000Z'
      },
      {
        id: 'habit_2',
        childId: 'c2',
        ruleId: 'habit_rule_trash',
        kind: 'reminder',
        sceneId: 'trash',
        title: '垃圾没进桶',
        expectedAction: '捡起来丢进垃圾桶',
        weight: 2,
        at: '2026-01-05T09:00:00.000Z',
        date: '2026-01-05',
        status: 'pending_repair',
        repairDeadline: '2026-01-06T09:00:00.000Z',
        childVisible: false,
        source: 'tablet',
        createdAt: '2026-01-05T09:00:00.000Z',
        updatedAt: '2026-01-05T09:00:00.000Z'
      }
    ]
  }
}

async function freshDriver(): Promise<NodeSqliteDriver> {
  const driver = new NodeSqliteDriver()
  await driver.init()
  return driver
}

/** NULL 列读回时被省略（如 timer.childId / reward.stock），null 语义由 normalizeData 还原 */
function withoutNulls<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => withoutNulls(item)) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== null)
        .map(([key, item]) => [key, withoutNulls(item)])
    ) as T
  }
  return value
}

function expectedRoundTrip(data: AppData): AppData {
  const expected: Record<string, unknown> = { ...data }
  for (const { key } of COLLECTIONS) {
    // 读库路径对空集合固定返回 []，缺省集合在期望侧同样归一化为空数组
    expected[key] = withoutNulls((data as unknown as Record<string, unknown>)[key]) ?? []
  }
  return expected as unknown as AppData
}

describe('repository', () => {
  it('空库返回 null，交给渲染层写入种子数据', async () => {
    const driver = await freshDriver()
    expect(await loadAppData(driver)).toBeNull()
  })

  it('全量保存后读回与输入一致', async () => {
    const driver = await freshDriver()
    const data = makeData()
    await saveAppData(driver, data)
    expect(await loadAppData(driver)).toEqual(expectedRoundTrip(data))
  })

  it('增量同步：删除、更新、新增都只影响对应行', async () => {
    const driver = await freshDriver()
    const data = makeData()
    await saveAppData(driver, data)

    const next: AppData = {
      ...data,
      checkins: [data.checkins[0]],
      ledger: [data.ledger[0], { ...data.ledger[1], note: '买橡皮擦' }],
      awards: [
        ...data.awards,
        { id: 'w2', childId: 'c2', ruleId: 'r1', date: '2026-01-06', at: '2026-01-06T12:00:00.000Z' }
      ]
    }
    await saveAppData(driver, next)

    expect(await loadAppData(driver)).toEqual(expectedRoundTrip(next))
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "checkins"')).toBe(1)
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "ledger"')).toBe(2)
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "awards"')).toBe(2)
  })

  it('petDex 用 childId::speciesId 复合主键更新和删除', async () => {
    const driver = await freshDriver()
    const data = makeData()
    await saveAppData(driver, data)

    await saveAppData(driver, {
      ...data,
      petDex: [{ childId: 'c1', speciesId: 'cat', maxStage: 3 }]
    })
    let loaded = await loadAppData(driver)
    expect(loaded?.petDex).toEqual([
      { childId: 'c1', speciesId: 'cat', maxStage: 3 }
    ])
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "pet_dex"')).toBe(1)

    await saveAppData(driver, { ...data, petDex: [] })
    loaded = await loadAppData(driver)
    expect(loaded?.petDex).toEqual([])
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "pet_dex"')).toBe(0)
  })

  it('章节领取记录、奖励 JSON 和章节纪念可真实 SQL 往返', async () => {
    const driver = await freshDriver()
    const data = makeData()
    const claim = {
      id: 'c1::pet-garden::grow',
      childId: 'c1',
      themeId: 'pet-garden',
      chapterId: 'grow',
      unlockedDate: '2026-10-31',
      claimedAt: '2026-10-31T12:00:00.000Z',
      rewardVersion: 'pet-garden-chapter-v1',
      reward: { medals: 3, memoryId: 'chapter-memory-1', medalAdjustmentId: 'chapter-medal-1' },
      createdAt: '2026-10-31T12:00:00.000Z'
    }
    const memory = {
      id: 'chapter-memory-1',
      childId: 'c1',
      type: 'chapter' as const,
      at: '2026-10-31T12:00:00.000Z',
      title: '慢慢发芽的 30 天',
      text: '30 天的小坚持。',
      themeId: 'pet-garden',
      chapterId: 'grow',
      source: 'system' as const
    }

    await saveAppData(driver, {
      ...data,
      chapterClaims: [claim],
      petMemories: [...(data.petMemories ?? []), memory]
    })

    const loaded = await loadAppData(driver)
    expect(loaded?.chapterClaims).toEqual([claim])
    expect(loaded?.petMemories).toContainEqual(expect.objectContaining({
      id: 'chapter-memory-1',
      type: 'chapter',
      themeId: 'pet-garden',
      chapterId: 'grow'
    }))

    await expect(
      driver.run(
        `INSERT INTO "chapter_claims"
         ("id","childId","themeId","chapterId","claimedAt","rewardVersion","reward","createdAt")
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          'duplicate-id',
          'c1',
          'pet-garden',
          'grow',
          '2026-11-01T12:00:00.000Z',
          'v1',
          JSON.stringify({}),
          '2026-11-01T12:00:00.000Z'
        ]
      )
    ).rejects.toThrow()
  })

  it('settings 始终只有一行', async () => {
    const driver = await freshDriver()
    const data = makeData()
    await saveAppData(driver, data)
    await saveAppData(driver, { ...data, settings: { ...data.settings, parentPin: '9999' } })
    await saveAppData(driver, { ...data, settings: { ...data.settings, parentPin: '1234' } })
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "settings"')).toBe(1)
    expect((await loadAppData(driver))?.settings.parentPin).toBe('1234')
  })

  it('宽松导入旧数据：缺字段与旧 schemaVersion 也能写入', async () => {
    const driver = await freshDriver()
    const legacy = {
      schemaVersion: 3,
      children: [{ id: 'c1', name: '旧宝宝', avatar: '🐣', color: '#fff', createdAt: '2024-01-01' }],
      activities: [{ id: 'act_read', name: '亲子阅读', emoji: '📚', weeklyGoal: 5 }],
      checkins: [{ id: 'k1', childId: 'c1', activityId: 'act_read', date: '2024-01-01', at: '2024-01-01T00:00:00.000Z', by: 'child' }],
      settings: {},
      activeChildId: 'c1'
    } as unknown as AppData

    await saveAppData(driver, legacy)
    const loaded = await loadAppData(driver)
    expect(loaded?.schemaVersion).toBe(3)
    expect(loaded?.checkins).toHaveLength(1)
    expect(loaded?.checkins[0].images).toBeUndefined()
    expect(loaded?.rewards).toEqual([])
  })

  it('事务原子性：中途失败时库保持上一次的数据', async () => {
    const driver = await freshDriver()
    const data = makeData()
    await saveAppData(driver, data)

    let calls = 0
    const faulty: SqlDriver = {
      init: () => driver.init(),
      all: (sql, params) => driver.all(sql, params),
      run: async (sql, params) => {
        calls += 1
        if (calls > 4) throw new Error('模拟写入失败')
        return driver.run(sql, params)
      },
      transaction: (work) => driver.transaction(work),
      close: () => driver.close()
    }

    const broken: AppData = { ...data, children: [...data.children, { id: 'c3', name: '三宝', avatar: '🐤', color: '#000', createdAt: '2026-01-03' }] }
    await expect(saveAppData(faulty, broken)).rejects.toThrow('模拟写入失败')
    expect(await loadAppData(driver)).toEqual(expectedRoundTrip(data))
  })

  it('补签标记能落库并原样读回', async () => {
    const driver = await freshDriver()
    const data = makeData()
    const repaired: AppData = {
      ...data,
      checkins: [{ ...data.checkins[0], repair: true }]
    }
    await saveAppData(driver, repaired)
    expect((await loadAppData(driver))?.checkins[0].repair).toBe(true)
  })

  it('旧库缺 repair 列时会自动补上', async () => {
    const driver = await freshDriver()
    driver.db.exec(`
      DROP TABLE checkins;
      CREATE TABLE checkins (
        id TEXT PRIMARY KEY, childId TEXT, activityId TEXT, date TEXT, at TEXT,
        by TEXT, note TEXT, images TEXT, shared INTEGER, sharedAt TEXT
      )
    `)
    const before = await driver.all<{ name: string }>('PRAGMA table_info("checkins")')
    expect(before.some((column) => column.name === 'repair')).toBe(false)

    await ensureSchema(driver)
    const after = await driver.all<{ name: string }>('PRAGMA table_info("checkins")')
    expect(after.some((column) => column.name === 'repair')).toBe(true)
  })

  it('旧宠物纪念库自动补章节关联列并建立领取表', async () => {
    const driver = await freshDriver()
    driver.db.exec(`
      DROP TABLE pet_memories;
      DROP TABLE chapter_claims;
      CREATE TABLE pet_memories (
        id TEXT PRIMARY KEY, childId TEXT, petId TEXT, speciesId TEXT,
        type TEXT, at TEXT, title TEXT, text TEXT, stageIndex INTEGER,
        locationId TEXT, imageKey TEXT, source TEXT
      )
    `)

    await ensureSchema(driver)

    const memoryColumns = await driver.all<{ name: string }>('PRAGMA table_info("pet_memories")')
    expect(memoryColumns.some((column) => column.name === 'themeId')).toBe(true)
    expect(memoryColumns.some((column) => column.name === 'chapterId')).toBe(true)

    const claimColumns = await driver.all<{ name: string }>('PRAGMA table_info("chapter_claims")')
    expect(claimColumns.map((column) => column.name)).toEqual(
      expect.arrayContaining(['id', 'childId', 'themeId', 'chapterId', 'reward'])
    )
  })

  it('批量数据：1200 条打卡与 600 条记账在分块删除下保持正确且不慢', async () => {
    const driver = await freshDriver()
    const data = makeData()
    const batch: AppData = {
      ...data,
      checkins: Array.from({ length: 1200 }, (_, index) =>
        makeCheckin(`k${index}`, 'c1', 'act_read', '2026-01-05')
      ),
      ledger: Array.from({ length: 600 }, (_, index) => makeLedger(`l${index}`, 'c1'))
    }

    const startedAt = Date.now()
    await saveAppData(driver, batch)
    const pruned: AppData = { ...batch, checkins: batch.checkins.slice(0, 600) }
    await saveAppData(driver, pruned)
    const elapsed = Date.now() - startedAt

    expect(driver.count('SELECT COUNT(*) AS "count" FROM "checkins"')).toBe(600)
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "ledger"')).toBe(600)
    expect(elapsed).toBeLessThan(1500)
    expect((await loadAppData(driver))?.checkins).toHaveLength(600)
  })

  it('切换 activeChildId 只更新 meta，不新增行', async () => {
    const driver = await freshDriver()
    const data = makeData()
    await saveAppData(driver, data)
    await saveAppData(driver, { ...data, activeChildId: 'c2' })
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "meta" WHERE "key" = \'activeChildId\'')).toBe(1)
    expect((await loadAppData(driver))?.activeChildId).toBe('c2')
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "children"')).toBe(2)
  })

  it('习惯提醒：公约、多选批次与扣章关联都能落库并原样读回', async () => {
    const driver = await freshDriver()
    const data = makeData()
    await saveAppData(driver, data)

    const loaded = await loadAppData(driver)
    expect(loaded?.habitRules).toHaveLength(2)
    expect(loaded?.habitObservations).toHaveLength(2)
    const socks = loaded?.habitRules?.find((rule) => rule.id === 'habit_rule_socks')
    expect(socks?.enabled).toBe(true)
    const trash = loaded?.habitRules?.find((rule) => rule.id === 'habit_rule_trash')
    expect(trash?.enabled).toBe(false)
    expect(trash?.childId).toBe('c2')

    const deducted = loaded?.habitObservations?.find((item) => item.id === 'habit_1')
    expect(deducted?.status).toBe('expired_deducted')
    expect(deducted?.actualDeducted).toBe(1)
    expect(deducted?.deductionId).toBe('ma2')
    expect(deducted?.batchId).toBe('habatch_1')
    expect(deducted?.childVisible).toBe(true)
    expect(deducted?.clientOpId).toBe('op_habit_1')

    const pending = loaded?.habitObservations?.find((item) => item.id === 'habit_2')
    expect(pending?.status).toBe('pending_repair')
    expect(pending?.childVisible).toBe(false)
    expect(pending?.photoName).toBeUndefined()
  })

  it('习惯提醒：撤销只改状态，删除才减行', async () => {
    const driver = await freshDriver()
    const data = makeData()
    await saveAppData(driver, data)

    const revoked: AppData = {
      ...data,
      habitObservations: data.habitObservations!.map((item) =>
        item.id === 'habit_2' ? { ...item, status: 'revoked' as const, updatedAt: '2026-01-05T09:20:00.000Z' } : item
      )
    }
    await saveAppData(driver, revoked)
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "habit_observations"')).toBe(2)
    const reread = await loadAppData(driver)
    expect(reread?.habitObservations?.find((item) => item.id === 'habit_2')?.status).toBe('revoked')

    const removed: AppData = {
      ...revoked,
      habitObservations: revoked.habitObservations!.filter((item) => item.id !== 'habit_2')
    }
    await saveAppData(driver, removed)
    expect(driver.count('SELECT COUNT(*) AS "count" FROM "habit_observations"')).toBe(1)
  })

  it('旧库缺习惯提醒表时会自动建表', async () => {
    const driver = await freshDriver()
    driver.db.exec('DROP TABLE habit_observations; DROP TABLE habit_rules')
    await ensureSchema(driver)
    const tables = await driver.all<{ name: string }>(
      'SELECT "name" FROM "sqlite_master" WHERE "type" = \'table\' AND "name" IN (\'habit_rules\', \'habit_observations\')'
    )
    expect(tables.map((table) => table.name).sort()).toEqual(['habit_observations', 'habit_rules'])
    expect(await loadAppData(driver)).toBeNull()
  })
})
