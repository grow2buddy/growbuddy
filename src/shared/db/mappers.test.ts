import { describe, expect, it } from 'vitest'
import { COLLECTIONS } from './schema'
import { buildDeleteSql, buildUpsertSql, decodeRow, diffIds, encodeRow } from './mappers'

/** 与 types.ts 一一对应的列期望值：将来实体加字段却忘了加列，这里会失败 */
const EXPECTED_COLUMNS: Record<string, string[]> = {
  children: ['id', 'name', 'avatar', 'photo', 'color', 'createdAt', 'stage', 'birthday', 'grade', 'channels'],
  activities: [
    'id',
    'name',
    'emoji',
    'category',
    'type',
    'group',
    'weeklyGoal',
    'ledgerTrigger',
    'required',
    'requiredDays',
    'penalty',
    'requiredSince',
    'archived',
    'childIds'
  ],
  goals: [
    'id',
    'childId',
    'name',
    'description',
    'category',
    'startDate',
    'endDate',
    'target',
    'unit',
    'progress',
    'status',
    'milestones',
    'boundActivityId',
    'boundEpicId',
    'stepPerCheckin',
    'badgeRuleId',
    'createdAt',
    'updatedAt',
    'completedAt',
    'abandonedAt',
    'history'
  ],
  checkins: ['id', 'childId', 'activityId', 'date', 'at', 'by', 'note', 'minutes', 'images', 'shared', 'sharedAt', 'repair'],
  recordings: [
    'id',
    'childId',
    'kind',
    'activityId',
    'epicId',
    'stageId',
    'title',
    'path',
    'thumb',
    'durationSec',
    'size',
    'mime',
    'date',
    'at',
    'by',
    'shared',
    'sharedAt'
  ],
  ledger: [
    'id',
    'childId',
    'direction',
    'amount',
    'note',
    'date',
    'at',
    'by',
    'activityId',
    'checkinId',
    'allowanceId',
    'walletId',
    'category'
  ],
  ledgerAllowances: [
    'id',
    'childId',
    'enabled',
    'period',
    'amount',
    'requireStreak',
    'minRecords',
    'startDate',
    'lastSettledPeriod',
    'lastEntryId',
    'walletId',
    'updatedAt'
  ],
  wallets: ['id', 'childId', 'name', 'emoji', 'color', 'isDefault', 'archived', 'sort', 'createdAt', 'updatedAt', 'archivedAt'],
  transfers: ['id', 'fromWalletId', 'toWalletId', 'fromChildId', 'toChildId', 'amount', 'note', 'date', 'at', 'status', 'by', 'createdAt', 'voidedAt', 'voidedBy'],
  rules: [
    'id',
    'name',
    'emoji',
    'description',
    'type',
    'threshold',
    'activityId',
    'group',
    'goalId',
    'repeat',
    'levels',
    'tier',
    'enabled'
  ],
  awards: ['id', 'childId', 'ruleId', 'date', 'at', 'period', 'level', 'medals'],
  fragmentStates: [
    'childId',
    'themeId',
    'owned',
    'pity',
    'energyDate',
    'energyEarned',
    'energySpent',
    'generic',
    'trialThemeId',
    'trialUntil',
    'trialCooldownUntil',
    'parentPreviewThemeId',
    'parentPreviewUntil',
    'termMode'
  ],
  starEnergyStates: [
    'childId',
    'starEnergy',
    'starEnergyDate',
    'starEnergyEarnedToday',
    'starEnergyEarnedByKind'
  ],
  starEnergyLogs: ['id', 'childId', 'direction', 'sourceKind', 'sourceId', 'amount', 'date', 'at', 'relatedLogId'],
  rewards: ['id', 'name', 'emoji', 'type', 'cost', 'starCost', 'device', 'minutes', 'gameId', 'playMode', 'plays', 'category', 'stock', 'stockLimit', 'stockReset', 'stockPeriod', 'allowedMonths', 'allowedDays', 'archived'],
  redemptions: [
    'id',
    'childId',
    'reward',
    'cost',
    'starCost',
    'note',
    'date',
    'at',
    'rewardId',
    'type',
    'device',
    'minutes',
    'gameId',
    'playMode',
    'plays',
    'playsUsed',
    'used',
    'usedAt',
    'speciesId'
  ],
  timers: [
    'id',
    'childId',
    'title',
    'emoji',
    'minutes',
    'startedAt',
    'endsAt',
    'status',
    'source',
    'createdBy',
    'action',
    'device',
    'redemptionId',
    'warnedAt',
    'endedAt',
    'actionResult',
    'actionError'
  ],
  timerPresets: ['id', 'title', 'emoji', 'minutes', 'action'],
  habitRules: [
    'id',
    'childId',
    'sceneId',
    'icon',
    'title',
    'expectedAction',
    'weight',
    'repeatThreshold',
    'deductMedals',
    'repairWindowHours',
    'enabled',
    'sort',
    'createdAt',
    'updatedAt'
  ],
  habitObservations: [
    'id',
    'childId',
    'ruleId',
    'batchId',
    'kind',
    'sceneId',
    'title',
    'expectedAction',
    'weight',
    'at',
    'date',
    'location',
    'note',
    'photoName',
    'status',
    'repairDeadline',
    'repairedAt',
    'repairedBy',
    'deductionId',
    'actualDeducted',
    'settleReason',
    'childVisible',
    'source',
    'clientOpId',
    'createdAt',
    'updatedAt'
  ],
  medalAdjustments: ['id', 'childId', 'amount', 'reason', 'at', 'by', 'activityId', 'date', 'kind', 'refundOf', 'occurredAt', 'sourceId', 'ruleId'],
  badgeRounds: ['id', 'childId', 'ruleId', 'round', 'baseline', 'at'],
  epicEnrollments: [
    'id',
    'childId',
    'epicId',
    'stageBand',
    'startedAt',
    'completedAt',
    'titles',
    'collectibles'
  ],
  epicStageRecords: [
    'id',
    'childId',
    'epicId',
    'stageId',
    'stageTitle',
    'stageEmoji',
    'date',
    'at',
    'by',
    'play',
    'work',
    'tell',
    'recite'
  ],
  reciteAttempts: [
    'id',
    'childId',
    'epicId',
    'stageId',
    'stageTitle',
    'poemTitle',
    'date',
    'at',
    'score',
    'accuracy',
    'fluency',
    'completion',
    'pass',
    'passScore',
    'attempts',
    'missCount',
    'misses',
    'missDetails',
    'recordingId',
    'provider',
    'source',
    'createdAt'
  ],
  hardwareEvents: ['id', 'deviceId', 'type', 'at', 'payload'],
  hardwareDrafts: [
    'id', 'childId', 'epicId', 'stageId', 'assist', 'mode', 'completedSteps',
    'hintsUsed', 'attempts', 'safetyConfirmed', 'parentConfirmed', 'note', 'metrics', 'updatedAt'
  ],
  memories: [
    'id',
    'childId',
    'kind',
    'content',
    'tags',
    'confidence',
    'source',
    'evidence',
    'pinned',
    'status',
    'createdAt',
    'updatedAt',
    'lastSeenAt'
  ],
  assistantTasks: [
    'id',
    'childId',
    'title',
    'description',
    'kind',
    'status',
    'schedule',
    'steps',
    'source',
    'tags',
    'sourceInsightId',
    'createdAt',
    'updatedAt',
    'lastRunAt',
    'doneAt'
  ],
  taskRuns: ['id', 'taskId', 'childId', 'date', 'at', 'status', 'note'],
  insights: [
    'id',
    'childId',
    'kind',
    'audience',
    'title',
    'content',
    'data',
    'refId',
    'adoptedTaskId',
    'date',
    'at',
    'read',
    'dismissed',
    'model'
  ],
  growthMetrics: ['id', 'label', 'unit', 'emoji', 'lowerIsBetter', 'sort'],
  growthMeasurements: ['id', 'childId', 'metricId', 'value', 'date', 'at', 'by', 'note', 'images'],
  growthMoments: [
    'id',
    'childId',
    'kind',
    'title',
    'note',
    'content',
    'date',
    'at',
    'by',
    'emoji',
    'tags',
    'images'
  ],
  pets: ['id', 'childId', 'speciesId', 'name', 'stageIndex', 'exp', 'mood', 'lastCareDate', 'careToday', 'createdAt', 'redemptionId', 'celebratedStage', 'lastCareOpId', 'careOpIds'],
  petMemories: ['id', 'childId', 'petId', 'speciesId', 'type', 'at', 'title', 'text', 'stageIndex', 'locationId', 'themeId', 'chapterId', 'imageKey', 'source'],
  petDex: ['id', 'childId', 'speciesId', 'maxStage'],
  petAdventures: ['childId', 'settledDate', 'settledCheckins', 'progress', 'totalPostcards', 'updatedAt'],
  chapterClaims: ['id', 'childId', 'themeId', 'chapterId', 'unlockedDate', 'claimedAt', 'rewardVersion', 'reward', 'createdAt'],
  dayExemptions: ['id', 'childId', 'startDate', 'endDate', 'kind', 'scope', 'note', 'createdBy', 'createdAt', 'backfill'],
  voiceHeard: ['childId', 'keys'],
  studyHomework: [
    'id',
    'childId',
    'stage',
    'subject',
    'title',
    'content',
    'assignedImages',
    'date',
    'dueDate',
    'status',
    'completedAt',
    'completedNote',
    'completedImages',
    'teacherImages',
    'teacherNote',
    'teacherGrade',
    'knowledgePoints',
    'at',
    'by',
    'createdAt',
    'updatedAt'
  ],
  studyScores: [
    'id',
    'childId',
    'stage',
    'subject',
    'examName',
    'date',
    'score',
    'fullScore',
    'rank',
    'classSize',
    'images',
    'knowledgePoints',
    'note',
    'at',
    'by',
    'createdAt',
    'updatedAt'
  ],
  studyKnowledge: [
    'id',
    'childId',
    'subject',
    'name',
    'due',
    'stability',
    'difficulty',
    'elapsedDays',
    'scheduledDays',
    'reps',
    'lapses',
    'state',
    'lastReview',
    'createdAt',
    'updatedAt'
  ]
}

const fullEntities: Record<string, Record<string, unknown>> = {
  children: { id: 'c1', name: '宝宝', avatar: '🐣', color: '#ff8800', createdAt: '2026-01-01T00:00:00.000Z', stage: 'middle', birthday: '2018-09-01', grade: 3 },
  activities: {
    id: 'a1',
    name: '亲子阅读',
    emoji: '📚',
    category: 'reading',
    type: 'work',
    group: 'art',
    weeklyGoal: 5,
    ledgerTrigger: 'expense',
    archived: true
  },
  goals: {
    id: 'g1',
    childId: 'c1',
    name: '读完 10 本书',
    description: '慢慢来',
    category: 'reading',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    target: 10,
    unit: '本',
    progress: 3,
    status: 'active',
    milestones: [{ id: 'm1', title: '一半', at: 5 }],
    boundActivityId: 'a1',
    stepPerCheckin: 2,
    badgeRuleId: 'r9',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-02-01T00:00:00.000Z',
    completedAt: '2026-03-01T00:00:00.000Z',
    abandonedAt: '2026-04-01T00:00:00.000Z',
    history: [
      { id: 'h1', at: 3, date: '2026-01-05', amount: 3, note: '连续三天', by: 'checkin' }
    ]
  },
  checkins: {
    id: 'k1',
    childId: 'c1',
    activityId: 'a1',
    date: '2026-01-05',
    at: '2026-01-05T12:00:00.000Z',
    by: 'child',
    note: '画了一只小猫',
    images: [
      { path: 'works/1.jpg', width: 100, height: 80, size: 1024, mime: 'image/jpeg' },
      { path: 'works/2.jpg', width: 100, height: 80, size: 2048, mime: 'image/jpeg' },
      { path: 'works/3.jpg', width: 100, height: 80, size: 3072, mime: 'image/jpeg' }
    ],
    shared: true,
    sharedAt: '2026-01-05T13:00:00.000Z',
    repair: true
  },
  recordings: {
    id: 'rec1',
    childId: 'c1',
    kind: 'epic',
    activityId: 'a1',
    epicId: 'poetry',
    stageId: 'poem_open_3',
    title: '闯关录制 · 我的第一张诗笺',
    path: 'rec1.mp4',
    thumb: 'rec1.jpg',
    durationSec: 95,
    size: 2048000,
    mime: 'video/mp4',
    date: '2026-01-06',
    at: '2026-01-06T12:00:00.000Z',
    by: 'child',
    shared: true,
    sharedAt: '2026-01-06T13:00:00.000Z'
  },
  ledger: {
    id: 'l1',
    childId: 'c1',
    direction: 'expense',
    amount: 1250,
    note: '买铅笔',
    date: '2026-01-05',
    at: '2026-01-05T12:00:00.000Z',
    by: 'parent',
    activityId: 'a1',
    checkinId: 'k1',
    allowanceId: 'allowance1',
    walletId: 'wallet_default_c1',
    category: 'book'
  },
  ledgerAllowances: {
    id: 'allowance1',
    childId: 'c1',
    enabled: true,
    period: 'weekly',
    amount: 1000,
    requireStreak: true,
    minRecords: 2,
    startDate: '2026-01-05',
    walletId: 'wallet_default_c1',
    lastSettledPeriod: '2026-01-05',
    lastEntryId: 'l1',
    updatedAt: '2026-01-05T12:00:00.000Z'
  },
  wallets: {
    id: 'wallet_default_c1',
    childId: 'c1',
    name: '默认钱包',
    emoji: '👛',
    color: 'mint',
    isDefault: true,
    archived: false,
    sort: 0,
    createdAt: '2026-01-05T12:00:00.000Z',
    updatedAt: '2026-01-05T12:00:00.000Z',
    archivedAt: null
  },
  transfers: {
    id: 'transfer1',
    fromWalletId: 'wallet_default_c1',
    toWalletId: 'wallet_save_c1',
    fromChildId: 'c1',
    toChildId: 'c1',
    amount: 200,
    note: '存起来',
    date: '2026-01-06',
    at: '2026-01-06T12:00:00.000Z',
    status: 'active',
    by: 'parent',
    createdAt: '2026-01-06T12:00:00.000Z',
    voidedAt: null,
    voidedBy: null
  },
  rules: {
    id: 'r1',
    name: '阅读达人',
    emoji: '🏅',
    description: '累计阅读',
    type: 'activity',
    threshold: 1,
    activityId: 'a1',
    group: 'code',
    goalId: 'g1',
    repeat: 'weekly',
    levels: [1, 3, 7, 15],
    tier: 'gold',
    enabled: true
  },
  awards: {
    id: 'w1',
    childId: 'c1',
    ruleId: 'r1',
    date: '2026-01-05',
    at: '2026-01-05T12:00:00.000Z',
    period: '2026-01-05',
    level: 2,
    medals: 3
  },
  fragmentStates: {
    childId: 'c1',
    themeId: 'block-world',
    owned: { 'block-world': ['fw-0', 'fw-1'] },
    pity: { 'block-world': 3 },
    energyDate: '2026-01-05',
    energyEarned: 5,
    energySpent: 2,
    generic: 1,
    trialThemeId: '',
    trialUntil: 0,
    trialCooldownUntil: 0,
    parentPreviewThemeId: '',
    parentPreviewUntil: 0,
    termMode: 'default'
  },
  starEnergyStates: {
    childId: 'c1',
    starEnergy: 9,
    starEnergyDate: '2026-12-20',
    starEnergyEarnedToday: 3,
    starEnergyEarnedByKind: { studyHomework: 2, studyKnowledge: 1, studyScores: 0, reciteAttempts: 0 }
  },
  starEnergyLogs: {
    id: 'sl1',
    childId: 'c1',
    direction: 'earn',
    sourceKind: 'studyHomework',
    sourceId: 'hw1',
    amount: 1,
    date: '2026-12-20',
    at: '2026-12-20T10:00:00.000Z'
  },
  rewards: {
    id: 'v1',
    name: '看动画片',
    emoji: '📺',
    type: 'screen',
    cost: 5,
    starCost: 2,
    device: '电视',
    minutes: 30,
    category: 'medium',
    stock: 3,
    stockLimit: 5,
    stockReset: 'weekly',
    stockPeriod: '2026-01-05',
    allowedMonths: [6, 7, 8],
    allowedDays: 'rest',
    archived: true
  },
  redemptions: {
    id: 'd1',
    childId: 'c1',
    reward: '看动画片',
    cost: 5,
    starCost: 20,
    note: '周末兑换',
    date: '2026-01-05',
    at: '2026-01-05T12:00:00.000Z',
    rewardId: 'v1',
    type: 'screen',
    device: '电视',
    minutes: 30,
    used: true,
    usedAt: '2026-01-05T13:00:00.000Z',
    speciesId: 'cat'
  },
  timers: {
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
    actionResult: 'ok',
    actionError: ''
  },
  timerPresets: { id: 'p1', title: '刷牙', emoji: '🪥', minutes: 3, action: 'none' },
  medalAdjustments: {
    id: 'ma1',
    childId: 'c1',
    amount: -2,
    reason: '超时未关电视',
    at: '2026-01-05T12:00:00.000Z',
    by: 'parent'
  },
  badgeRounds: {
    id: 'br1',
    childId: 'c1',
    ruleId: 'rule_tpl_bed',
    round: 2,
    baseline: 120,
    at: '2026-01-06T12:00:00.000Z'
  },
  epicEnrollments: {
    id: 'ee1',
    childId: 'c1',
    epicId: 'poetry',
    stageBand: 'middle',
    startedAt: '2026-01-06T12:00:00.000Z',
    completedAt: '2026-01-20T12:00:00.000Z',
    titles: ['poem_title_1', 'poem_title_2'],
    collectibles: ['poem_yueguang', 'poetry_complete']
  },
  epicStageRecords: {
    id: 'er1',
    childId: 'c1',
    epicId: 'poetry',
    stageId: 'poem_open_3',
    stageTitle: '我的第一张诗笺',
    stageEmoji: '🎨',
    date: '2026-01-06',
    at: '2026-01-06T12:00:00.000Z',
    by: 'child',
    play: { template: 'puzzleArt', attempts: 2, durationMs: 45000, stats: { strokes: 18 } },
    work: {
      note: '我画的鹅',
      images: [{ path: 'works/epic.png', width: 400, height: 300, size: 2048, mime: 'image/png' }]
    },
    tell: { requestedAt: '2026-01-06T12:05:00.000Z', confirmedAt: '2026-01-06T18:00:00.000Z' }
  },
  hardwareEvents: {
    id: 'hwe1',
    deviceId: 'esp32-1',
    type: 'climate',
    at: '2026-01-06T12:00:00.000Z',
    payload: { temperature: 23.5, humidity: 48 }
  },
  hardwareDrafts: {
    id: 'hwd1',
    childId: 'c1',
    epicId: 'hardware',
    stageId: 'hw_light_1',
    assist: 'hint',
    mode: 'build',
    completedSteps: [0, 1],
    hintsUsed: 1,
    attempts: 1,
    safetyConfirmed: true,
    parentConfirmed: false,
    note: '已经接好 LED',
    metrics: [{ label: '亮度', value: 0.5 }],
    updatedAt: '2026-01-06T12:00:00.000Z'
  },
  memories: {
    id: 'mem1',
    childId: 'c1',
    kind: 'preference',
    content: '喜欢在晚饭后读绘本',
    tags: ['阅读', '晚间'],
    confidence: 0.85,
    source: 'digest',
    evidence: ['连续 5 天 19:40 打卡阅读'],
    pinned: true,
    status: 'active',
    createdAt: '2026-01-06T12:00:00.000Z',
    updatedAt: '2026-01-06T12:00:00.000Z',
    lastSeenAt: '2026-01-06T12:00:00.000Z'
  },
  assistantTasks: {
    id: 'task1',
    childId: 'c1',
    title: '睡前整理书桌',
    description: '每天睡前把桌面收拾干净',
    kind: 'family',
    status: 'active',
    schedule: { type: 'daily', time: '20:30' },
    steps: [{ id: 'step1', title: '收好铅笔', done: false }],
    source: 'parent',
    tags: ['习惯'],
    createdAt: '2026-01-06T12:00:00.000Z',
    updatedAt: '2026-01-06T12:00:00.000Z',
    lastRunAt: null,
    doneAt: null
  },
  taskRuns: {
    id: 'run1',
    taskId: 'task1',
    childId: 'c1',
    date: '2026-01-06',
    at: '2026-01-06T20:35:00.000Z',
    status: 'done',
    note: '主动完成'
  },
  insights: {
    id: 'ins1',
    childId: 'c1',
    kind: 'habitSummary',
    audience: 'parent',
    title: '本周阅读很稳定',
    content: '本周阅读 5 次，比上周多 2 次。',
    data: { highlights: ['阅读稳定'] },
    refId: null,
    date: '2026-01-06',
    at: '2026-01-06T20:30:00.000Z',
    read: false,
    dismissed: false,
    model: 'deepseek-chat'
  },
  growthMetrics: {
    id: 'grow_metric_1',
    label: '头围',
    unit: 'cm',
    emoji: '📐',
    lowerIsBetter: false,
    sort: 10
  },
  growthMeasurements: {
    id: 'grow_m1',
    childId: 'c1',
    metricId: 'height',
    value: 133.5,
    date: '2026-01-06',
    at: '2026-01-06T09:00:00.000Z',
    by: 'parent',
    note: '学校体检',
    images: [{ path: 'works/report.jpg', width: 400, height: 300, size: 2048, mime: 'image/jpeg' }]
  },
  growthMoments: {
    id: 'grow_e1',
    childId: 'c1',
    kind: 'essay',
    title: '我的妈妈',
    note: '语言生动',
    content: '妈妈像一棵大树。',
    date: '2026-01-06',
    at: '2026-01-06T20:00:00.000Z',
    by: 'parent',
    emoji: '✍️',
    tags: ['作文'],
    images: [{ path: 'works/essay.jpg', width: 400, height: 300, size: 2048, mime: 'image/jpeg' }]
  },
  pets: {
    id: 'pet1',
    childId: 'c1',
    speciesId: 'cat',
    name: '咪咪',
    stageIndex: 1,
    exp: 3,
    mood: 85,
    lastCareDate: '2026-01-06',
    careToday: 1,
    createdAt: '2026-01-05T00:00:00.000Z',
    redemptionId: 'd1',
    celebratedStage: 1,
    lastCareOpId: 'op-care-1'
  },
  petMemories: {
    id: 'memory1',
    childId: 'c1',
    petId: 'pet1',
    speciesId: 'cat',
    type: 'evolve',
    at: '2026-01-06T20:00:00.000Z',
    title: '咪咪 · 少年',
    text: '长大了一点。',
    stageIndex: 1,
    locationId: null,
    themeId: null,
    chapterId: null,
    imageKey: null,
    source: 'system'
  },
  petDex: {
    id: 'c1::cat',
    childId: 'c1',
    speciesId: 'cat',
    maxStage: 1
  },
  petAdventures: {
    childId: 'c1',
    settledDate: '2026-01-06',
    settledCheckins: 3,
    progress: 4,
    totalPostcards: 1,
    updatedAt: '2026-01-06T20:00:00.000Z'
  },
  chapterClaims: {
    id: 'c1::pet-garden::sprout',
    childId: 'c1',
    themeId: 'pet-garden',
    chapterId: 'sprout',
    unlockedDate: '2026-01-03',
    claimedAt: '2026-01-03T20:00:00.000Z',
    rewardVersion: 'v1',
    reward: { medals: 0, memoryId: 'chapter-memory-1' },
    createdAt: '2026-01-03T20:00:00.000Z'
  },
  voiceHeard: {
    childId: 'c1',
    keys: ['sprout|ab12cd34ef56', 'dog|654321fedcba']
  },
  dayExemptions: {
    id: 'exempt_1',
    childId: 'c1',
    startDate: '2026-01-24',
    endDate: '2026-01-26',
    kind: 'trip',
    scope: 'required',
    note: '去外婆家',
    createdBy: 'parent',
    createdAt: '2026-01-23T12:00:00.000Z',
    backfill: false
  },
  studyHomework: {
    id: 'hw1',
    childId: 'c1',
    stage: 'middle',
    subject: '数学',
    title: '口算第 12 页',
    content: '完成 1–20 题',
    assignedImages: [
      { path: 'works/hw1.jpg', width: 400, height: 300, size: 2048, mime: 'image/jpeg' }
    ],
    date: '2026-01-06',
    dueDate: '2026-01-07',
    status: 'reviewed',
    completedAt: '2026-01-06T20:00:00.000Z',
    completedNote: '最后两题有点难',
    completedImages: [
      { path: 'works/hw2.jpg', width: 400, height: 300, size: 2048, mime: 'image/jpeg' }
    ],
    teacherImages: [
      { path: 'works/hw3.jpg', width: 400, height: 300, size: 2048, mime: 'image/jpeg' }
    ],
    teacherNote: '进位还要细心',
    teacherGrade: 'good',
    knowledgePoints: ['两位数进位'],
    at: '2026-01-06T18:00:00.000Z',
    by: 'child',
    createdAt: '2026-01-06T18:00:00.000Z',
    updatedAt: '2026-01-06T20:00:00.000Z'
  },
  studyScores: {
    id: 'score1',
    childId: 'c1',
    stage: 'middle',
    subject: '语文',
    examName: '期中考试',
    date: '2026-01-06',
    score: 92,
    fullScore: 100,
    rank: 3,
    classSize: 42,
    images: [{ path: 'works/score.jpg', width: 400, height: 300, size: 2048, mime: 'image/jpeg' }],
    knowledgePoints: ['阅读理解'],
    note: '作文结构可以更清楚',
    at: '2026-01-06T20:00:00.000Z',
    by: 'parent',
    createdAt: '2026-01-06T20:00:00.000Z',
    updatedAt: '2026-01-06T20:00:00.000Z'
  },
  studyKnowledge: {
    id: 'know1',
    childId: 'c1',
    subject: '数学',
    name: '两位数进位',
    due: '2026-01-10T00:00:00.000Z',
    stability: 2.3065,
    difficulty: 2.1181,
    elapsedDays: 0,
    scheduledDays: 3,
    reps: 1,
    lapses: 0,
    state: 2,
    lastReview: '2026-01-07T00:00:00.000Z',
    createdAt: '2026-01-06T00:00:00.000Z',
    updatedAt: '2026-01-07T00:00:00.000Z'
  },
  habitRules: {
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
    createdAt: '2026-01-06T00:00:00.000Z',
    updatedAt: '2026-01-06T00:00:00.000Z'
  },
  habitObservations: {
    id: 'habit_1',
    childId: 'c1',
    ruleId: 'habit_rule_socks',
    batchId: 'habatch_1',
    kind: 'reminder',
    sceneId: 'socks',
    title: '袜子乱丢',
    expectedAction: '把袜子放进脏衣篮',
    weight: 1,
    at: '2026-01-06T12:00:00.000Z',
    date: '2026-01-06',
    location: '玄关',
    note: '两只袜子分别在沙发和门口',
    photoName: 'habits/20260106.jpg',
    status: 'expired_deducted',
    repairDeadline: '2026-01-07T00:00:00.000Z',
    repairedAt: '2026-01-07T02:00:00.000Z',
    repairedBy: 'child',
    deductionId: 'adjust_1',
    actualDeducted: 1,
    childVisible: true,
    source: 'mobile',
    clientOpId: 'op_1',
    createdAt: '2026-01-06T12:00:00.000Z',
    updatedAt: '2026-01-07T02:00:00.000Z'
  },
  reciteAttempts: {
    id: 'recite_1',
    childId: 'c1',
    epicId: 'poetry',
    stageId: 'poem_g1_001',
    stageTitle: '咏鹅',
    poemTitle: '咏鹅',
    date: '2026-01-06',
    at: '2026-01-06T20:00:00.000Z',
    score: 92,
    accuracy: 94,
    fluency: 0.88,
    completion: 1,
    pass: true,
    passScore: 90,
    attempts: 2,
    missCount: 0,
    misses: [],
    missDetails: [],
    recordingId: 'rec_1',
    provider: 'tencent-soe',
    source: 'desktop',
    createdAt: '2026-01-06T20:00:00.000Z'
  }
}

function specOf(key: string) {
  const found = COLLECTIONS.find((collection) => collection.key === key)
  if (!found) throw new Error(`missing table ${key}`)
  return found.spec
}

describe('表结构', () => {
  it('每张表的列与实体字段一一对应', () => {
    for (const { key, spec } of COLLECTIONS) {
      expect(spec.columns, key).toEqual(EXPECTED_COLUMNS[key])
    }
  })

  it('所有集合都有对应的实体样本', () => {
    expect(Object.keys(fullEntities).sort()).toEqual(COLLECTIONS.map((item) => item.key).sort())
  })
})

describe('encodeRow / decodeRow', () => {
  // NULL 列读回时会被省略，null 语义由 normalizeData 还原（如 timer.childId / reward.stock）
  const withoutNulls = (entity: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(Object.entries(entity).filter(([, value]) => value !== null))

  it.each(COLLECTIONS.map((item) => item.key))('%s 全字段往返一致', (key) => {
    const spec = specOf(key)
    const entity = fullEntities[key]
    const encoded = encodeRow(spec, entity)
    expect(encoded).toHaveLength(spec.columns.length)
    const row = Object.fromEntries(spec.columns.map((column, index) => [column, encoded[index]]))
    expect(decodeRow(spec, row)).toEqual(withoutNulls(entity))
  })

  it('JSON 列序列化后可以还原嵌套结构', () => {
    const spec = specOf('goals')
    const encoded = encodeRow(spec, fullEntities.goals)
    const milestones = encoded[spec.columns.indexOf('milestones')]
    expect(typeof milestones).toBe('string')
    expect(JSON.parse(String(milestones))).toEqual(fullEntities.goals.milestones)
  })

  it('布尔列 false 不会被当成缺省值丢掉', () => {
    const spec = specOf('checkins')
    const encoded = encodeRow(spec, { ...fullEntities.checkins, shared: false })
    expect(encoded[spec.columns.indexOf('shared')]).toBe(0)
    const decoded = decodeRow(spec, {
      id: 'k1',
      childId: 'c1',
      activityId: 'a1',
      date: '2026-01-05',
      at: '2026-01-05T12:00:00.000Z',
      by: 'child',
      shared: 0
    })
    expect(decoded.shared).toBe(false)
  })

  it('缺省字段编码为 NULL，读回时省略', () => {
    const spec = specOf('checkins')
    const encoded = encodeRow(spec, { id: 'k2', childId: 'c1', activityId: 'a1', date: '2026-01-06', at: 'x', by: 'child' })
    expect(encoded[spec.columns.indexOf('images')]).toBeNull()
    expect(encoded[spec.columns.indexOf('shared')]).toBeNull()
    const decoded = decodeRow(spec, Object.fromEntries(spec.columns.map((column, index) => [column, encoded[index]])))
    expect(decoded).not.toHaveProperty('images')
    expect(decoded).not.toHaveProperty('shared')
    expect(decoded).not.toHaveProperty('note')
  })

  it('rewards.stock: null（不限量）与 0（已兑完）可区分', () => {
    const spec = specOf('rewards')
    const unlimited = encodeRow(spec, { ...fullEntities.rewards, stock: null })
    const soldOut = encodeRow(spec, { ...fullEntities.rewards, stock: 0 })
    const index = spec.columns.indexOf('stock')
    expect(unlimited[index]).toBeNull()
    expect(soldOut[index]).toBe(0)
    expect(decodeRow(spec, { id: 'v1', stock: 0 })).toMatchObject({ stock: 0 })
    expect(decodeRow(spec, { id: 'v1', stock: null })).not.toHaveProperty('stock')
  })

  it('关键字列名（group/repeat/by/type/action）正常读写', () => {
    for (const key of ['activities', 'rules', 'ledger', 'redemptions', 'timers']) {
      const spec = specOf(key)
      const entity = fullEntities[key]
      const encoded = encodeRow(spec, entity)
      const row = Object.fromEntries(spec.columns.map((column, index) => [column, encoded[index]]))
      expect(decodeRow(spec, row)).toEqual(withoutNulls(entity))
    }
  })

  it('损坏的 JSON 列不会抛错', () => {
    const spec = specOf('checkins')
    const decoded = decodeRow(spec, { id: 'k1', images: '{not json' })
    expect(decoded.images).toBeUndefined()
  })
})

describe('SQL 生成', () => {
  it('buildUpsertSql 占位符数量与列数一致，更新集合不含 id', () => {
    const spec = specOf('checkins')
    const sql = buildUpsertSql(spec)
    expect(sql.startsWith('INSERT INTO "checkins" ("id"')).toBe(true)
    expect(sql.match(/\?/g)).toHaveLength(spec.columns.length)
    expect(sql).toContain('ON CONFLICT("id") DO UPDATE SET')
    expect(sql).not.toContain('"id" = excluded."id"')
    expect(sql).toContain('"images" = excluded."images"')
  })

  it('buildDeleteSql 按数量生成占位符，0 条时返回 null', () => {
    const spec = specOf('ledger')
    expect(buildDeleteSql(spec, 3)).toBe('DELETE FROM "ledger" WHERE "id" IN (?, ?, ?)')
    expect(buildDeleteSql(spec, 0)).toBeNull()
  })
})

describe('diffIds', () => {
  it('区分新增、删除与交集', () => {
    expect(diffIds(['a', 'b', 'c'], ['b', 'c', 'd'])).toEqual({ deletes: ['a'], upserts: ['d'] })
  })

  it('空集合不产生变更', () => {
    expect(diffIds([], [])).toEqual({ deletes: [], upserts: [] })
    expect(diffIds([], ['a'])).toEqual({ deletes: [], upserts: ['a'] })
    expect(diffIds(['a'], [])).toEqual({ deletes: ['a'], upserts: [] })
  })

  it('重复 id 去重', () => {
    expect(diffIds([], ['a', 'a', 'b'])).toEqual({ deletes: [], upserts: ['a', 'b'] })
    expect(diffIds(['a', 'a'], [])).toEqual({ deletes: ['a'], upserts: [] })
  })
})
