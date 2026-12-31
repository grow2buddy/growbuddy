import type { SqlDriver } from './driver'

/** 单张实体表的列定义。列名与 AppData 里的字段名保持一致，减少映射出错 */
export interface TableSpec {
  /** 数据库表名 */
  name: string
  /** 列清单，顺序即 encodeRow 的参数顺序 */
  columns: string[]
  /** 需要 JSON 序列化的列 */
  jsonColumns: string[]
  /** 以 0/1 存储的布尔列 */
  boolColumns: string[]
}

export interface CollectionSpec {
  /** AppData 里对应的集合字段名 */
  key: string
  spec: TableSpec
}

/** 集合类表：每张表对应 AppData 的一个数组字段 */
export const COLLECTIONS: CollectionSpec[] = [
  {
    key: 'children',
    spec: {
      name: 'children',
      columns: [
        'id',
        'name',
        'avatar',
        'photo',
        'color',
        'createdAt',
        'stage',
        'birthday',
        'grade',
        'channels'
      ],
      jsonColumns: ['channels'],
      boolColumns: []
    }
  },
  {
    key: 'activities',
    spec: {
      name: 'activities',
      columns: [
        'id', 'name', 'emoji', 'category', 'type', 'group', 'weeklyGoal', 'ledgerTrigger',
        'required', 'requiredDays', 'penalty', 'requiredSince', 'archived', 'childIds'
      ],
      jsonColumns: ['childIds'],
      boolColumns: ['required', 'archived']
    }
  },
  {
    key: 'goals',
    spec: {
      name: 'goals',
      columns: [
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
      jsonColumns: ['milestones', 'history'],
      boolColumns: []
    }
  },
  {
    key: 'checkins',
    spec: {
      name: 'checkins',
      columns: ['id', 'childId', 'activityId', 'date', 'at', 'by', 'note', 'minutes', 'images', 'shared', 'sharedAt', 'repair'],
      jsonColumns: ['images'],
      boolColumns: ['shared', 'repair']
    }
  },
  {
    key: 'recordings',
    spec: {
      name: 'recordings',
      columns: [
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
      jsonColumns: [],
      boolColumns: ['shared']
    }
  },
  {
    key: 'ledger',
    spec: {
      name: 'ledger',
      columns: [
        'id', 'childId', 'direction', 'amount', 'note', 'date', 'at', 'by', 'activityId',
        'checkinId', 'allowanceId', 'walletId', 'category'
      ],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'ledgerAllowances',
    spec: {
      name: 'ledger_allowances',
      columns: [
        'id', 'childId', 'enabled', 'period', 'amount', 'requireStreak', 'minRecords', 'startDate',
        'lastSettledPeriod', 'lastEntryId', 'walletId', 'updatedAt'
      ],
      jsonColumns: [],
      boolColumns: ['enabled', 'requireStreak']
    }
  },
  {
    key: 'wallets',
    spec: {
      name: 'wallets',
      columns: [
        'id', 'childId', 'name', 'emoji', 'color', 'isDefault', 'archived', 'sort',
        'createdAt', 'updatedAt', 'archivedAt'
      ],
      jsonColumns: [],
      boolColumns: ['isDefault', 'archived']
    }
  },
  {
    key: 'transfers',
    spec: {
      name: 'transfers',
      columns: [
        'id', 'fromWalletId', 'toWalletId', 'fromChildId', 'toChildId', 'amount', 'note',
        'date', 'at', 'status', 'by', 'createdAt', 'voidedAt', 'voidedBy'
      ],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'rules',
    spec: {
      name: 'rules',
      columns: [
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
      jsonColumns: ['levels'],
      boolColumns: ['enabled']
    }
  },
  {
    key: 'awards',
    spec: {
      name: 'awards',
      columns: ['id', 'childId', 'ruleId', 'date', 'at', 'period', 'level', 'medals'],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'badgeRounds',
    spec: {
      name: 'badge_rounds',
      columns: ['id', 'childId', 'ruleId', 'round', 'baseline', 'at'],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'rewards',
    spec: {
      name: 'rewards',
      columns: [
        'id', 'name', 'emoji', 'type', 'cost', 'starCost', 'device', 'minutes', 'gameId', 'playMode',
        'plays', 'category', 'stock', 'stockLimit', 'stockReset', 'stockPeriod',
        'allowedMonths', 'allowedDays', 'archived'
      ],
      jsonColumns: ['allowedMonths'],
      boolColumns: ['archived']
    }
  },
  {
    key: 'redemptions',
    spec: {
      name: 'redemptions',
      columns: [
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
      jsonColumns: [],
      boolColumns: ['used']
    }
  },
  {
    key: 'pets',
    spec: {
      name: 'pets',
      columns: [
        'id',
        'childId',
        'speciesId',
        'name',
        'stageIndex',
        'exp',
        'mood',
        'lastCareDate',
        'careToday',
        'createdAt',
        'redemptionId',
        'celebratedStage',
        'lastCareOpId',
        'careOpIds'
      ],
      jsonColumns: ['careOpIds'],
      boolColumns: []
    }
  },
  {
    key: 'petMemories',
    spec: {
      name: 'pet_memories',
      columns: [
        'id',
        'childId',
        'petId',
        'speciesId',
        'type',
        'at',
        'title',
        'text',
        'stageIndex',
        'locationId',
        'themeId',
        'chapterId',
        'imageKey',
        'source'
      ],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'petDex',
    spec: {
      name: 'pet_dex',
      // PetDexEntry 业务主键是 childId+speciesId；仓储层使用合成 id 作为单行主键。
      columns: ['id', 'childId', 'speciesId', 'maxStage'],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'petAdventures',
    spec: {
      name: 'pet_adventures',
      columns: [
        'childId',
        'settledDate',
        'settledCheckins',
        'progress',
        'totalPostcards',
        'updatedAt'
      ],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'chapterClaims',
    spec: {
      name: 'chapter_claims',
      columns: [
        'id',
        'childId',
        'themeId',
        'chapterId',
        'unlockedDate',
        'claimedAt',
        'rewardVersion',
        'reward',
        'createdAt'
      ],
      jsonColumns: ['reward'],
      boolColumns: []
    }
  },
  {
    key: 'voiceHeard',
    // 声音图鉴的收集进度：每个孩子一行，已听台词以 `role|textHash` 存成 JSON 数组。
    // 没有 id 列，主键直接用 childId（与 fragment_states 同一套写法）。
    spec: {
      name: 'voice_heard',
      columns: ['childId', 'keys'],
      jsonColumns: ['keys'],
      boolColumns: []
    }
  },
  {
    key: 'dayExemptions',
    // 外出 / 生病等计划性缺勤：一行一段区间，结算与连续天数都按区间判定
    spec: {
      name: 'day_exemptions',
      columns: [
        'id',
        'childId',
        'startDate',
        'endDate',
        'kind',
        'scope',
        'note',
        'createdBy',
        'createdAt',
        'backfill'
      ],
      jsonColumns: [],
      boolColumns: ['backfill']
    }
  },
  {
    key: 'timers',
    spec: {
      name: 'timers',
      columns: [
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
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'timerPresets',
    spec: {
      name: 'timer_presets',
      columns: ['id', 'title', 'emoji', 'minutes', 'action'],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'medalAdjustments',
    spec: {
      name: 'medal_adjustments',
      columns: ['id', 'childId', 'amount', 'reason', 'at', 'by', 'activityId', 'date', 'kind', 'refundOf', 'occurredAt', 'sourceId', 'ruleId'],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'epicEnrollments',
    spec: {
      name: 'epic_enrollments',
      columns: ['id', 'childId', 'epicId', 'stageBand', 'startedAt', 'completedAt', 'titles', 'collectibles'],
      jsonColumns: ['titles', 'collectibles'],
      boolColumns: []
    }
  },
  {
    key: 'epicStageRecords',
    spec: {
      name: 'epic_stage_records',
      columns: [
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
      jsonColumns: ['play', 'work', 'tell', 'recite'],
      boolColumns: []
    }
  },
  {
    key: 'reciteAttempts',
    spec: {
      name: 'recite_attempts',
      columns: [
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
      jsonColumns: ['misses', 'missDetails'],
      boolColumns: ['pass']
    }
  },
  {
    key: 'hardwareEvents',
    spec: {
      name: 'hw_events',
      columns: ['id', 'deviceId', 'type', 'at', 'payload'],
      jsonColumns: ['payload'],
      boolColumns: []
    }
  },
  {
    key: 'hardwareDrafts',
    spec: {
      name: 'hw_drafts',
      columns: [
        'id', 'childId', 'epicId', 'stageId', 'assist', 'mode', 'completedSteps',
        'hintsUsed', 'attempts', 'safetyConfirmed', 'parentConfirmed', 'note', 'metrics', 'updatedAt'
      ],
      jsonColumns: ['completedSteps', 'metrics'],
      boolColumns: ['safetyConfirmed', 'parentConfirmed']
    }
  },
  {
    key: 'memories',
    spec: {
      name: 'memories',
      columns: [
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
      jsonColumns: ['tags', 'evidence'],
      boolColumns: ['pinned']
    }
  },
  {
    key: 'assistantTasks',
    spec: {
      name: 'assistant_tasks',
      columns: [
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
      jsonColumns: ['schedule', 'steps', 'tags'],
      boolColumns: []
    }
  },
  {
    key: 'taskRuns',
    spec: {
      name: 'task_runs',
      columns: ['id', 'taskId', 'childId', 'date', 'at', 'status', 'note'],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'insights',
    spec: {
      name: 'insights',
      columns: [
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
      jsonColumns: ['data'],
      boolColumns: ['read', 'dismissed']
    }
  },
  {
    key: 'growthMetrics',
    spec: {
      name: 'growth_metrics',
      columns: ['id', 'label', 'unit', 'emoji', 'lowerIsBetter', 'sort'],
      jsonColumns: [],
      boolColumns: ['lowerIsBetter']
    }
  },
  {
    key: 'growthMeasurements',
    spec: {
      name: 'growth_measurements',
      columns: ['id', 'childId', 'metricId', 'value', 'date', 'at', 'by', 'note', 'images'],
      jsonColumns: ['images'],
      boolColumns: []
    }
  },
  {
    key: 'growthMoments',
    spec: {
      name: 'growth_moments',
      columns: [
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
      jsonColumns: ['tags', 'images'],
      boolColumns: []
    }
  },
  {
    key: 'studyHomework',
    spec: {
      name: 'study_homework',
      columns: [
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
      jsonColumns: ['assignedImages', 'completedImages', 'teacherImages', 'knowledgePoints'],
      boolColumns: []
    }
  },
  {
    key: 'studyScores',
    spec: {
      name: 'study_scores',
      columns: [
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
      jsonColumns: ['images', 'knowledgePoints'],
      boolColumns: []
    }
  },
  {
    key: 'studyKnowledge',
    spec: {
      name: 'study_knowledge',
      columns: [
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
      ],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'habitRules',
    spec: {
      name: 'habit_rules',
      columns: [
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
      jsonColumns: [],
      boolColumns: ['enabled']
    }
  },
  {
    key: 'fragmentStates',
    spec: {
      name: 'fragment_states',
      columns: ['childId', 'themeId', 'owned', 'pity', 'energyDate', 'energyEarned', 'energySpent', 'generic', 'trialThemeId', 'trialUntil', 'trialCooldownUntil', 'parentPreviewThemeId', 'parentPreviewUntil', 'termMode'],
      jsonColumns: ['owned', 'pity'],
      boolColumns: []
    }
  },
  {
    key: 'starEnergyStates',
    // 星能余额：每个孩子一行，按分类的当日产出计数存成 JSON 对象。
    // 没有 id 列，主键直接用 childId（与 fragment_states / voice_heard 同一套写法）。
    spec: {
      name: 'star_energy_states',
      columns: ['childId', 'starEnergy', 'starEnergyDate', 'starEnergyEarnedToday', 'starEnergyEarnedByKind'],
      jsonColumns: ['starEnergyEarnedByKind'],
      boolColumns: []
    }
  },
  {
    key: 'starEnergyLogs',
    spec: {
      name: 'star_energy_logs',
      columns: ['id', 'childId', 'direction', 'sourceKind', 'sourceId', 'amount', 'date', 'at', 'relatedLogId'],
      jsonColumns: [],
      boolColumns: []
    }
  },
  {
    key: 'habitObservations',
    spec: {
      name: 'habit_observations',
      columns: [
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
      jsonColumns: [],
      boolColumns: ['childVisible']
    }
  }
]

/** 所有标识符统一加双引号，避免 group / repeat / by 等关键字冲突 */
export const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS "meta" ("key" TEXT PRIMARY KEY, "value" TEXT)`,
  `CREATE TABLE IF NOT EXISTS "settings" ("id" INTEGER PRIMARY KEY CHECK ("id" = 1), "data" TEXT)`,
  `CREATE TABLE IF NOT EXISTS "children" (
    "id" TEXT PRIMARY KEY, "name" TEXT, "avatar" TEXT, "photo" TEXT, "color" TEXT,
    "createdAt" TEXT, "stage" TEXT, "birthday" TEXT, "grade" INTEGER, "channels" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "activities" (
    "id" TEXT PRIMARY KEY, "name" TEXT, "emoji" TEXT, "category" TEXT, "type" TEXT,
    "group" TEXT, "weeklyGoal" INTEGER, "ledgerTrigger" TEXT, "required" INTEGER,
    "requiredDays" TEXT, "penalty" INTEGER, "requiredSince" TEXT, "archived" INTEGER,
    "childIds" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "goals" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "name" TEXT, "description" TEXT,
    "category" TEXT, "startDate" TEXT, "endDate" TEXT, "target" INTEGER, "unit" TEXT,
    "progress" INTEGER, "status" TEXT, "milestones" TEXT, "boundActivityId" TEXT, "boundEpicId" TEXT,
    "stepPerCheckin" INTEGER,
    "badgeRuleId" TEXT, "createdAt" TEXT, "updatedAt" TEXT, "completedAt" TEXT,
    "abandonedAt" TEXT, "history" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "checkins" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "activityId" TEXT, "date" TEXT, "at" TEXT,
    "by" TEXT, "note" TEXT, "minutes" INTEGER, "images" TEXT, "shared" INTEGER, "sharedAt" TEXT, "repair" INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS "recordings" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "kind" TEXT, "activityId" TEXT, "epicId" TEXT,
    "stageId" TEXT, "title" TEXT, "path" TEXT, "thumb" TEXT, "durationSec" INTEGER,
    "size" INTEGER, "mime" TEXT, "date" TEXT, "at" TEXT, "by" TEXT, "shared" INTEGER,
    "sharedAt" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "ledger" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "direction" TEXT, "amount" INTEGER, "note" TEXT,
    "date" TEXT, "at" TEXT, "by" TEXT, "activityId" TEXT, "checkinId" TEXT, "allowanceId" TEXT,
    "walletId" TEXT, "category" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "ledger_allowances" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "enabled" INTEGER, "period" TEXT, "amount" INTEGER,
    "requireStreak" INTEGER, "minRecords" INTEGER, "startDate" TEXT, "lastSettledPeriod" TEXT, "lastEntryId" TEXT,
    "walletId" TEXT, "updatedAt" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "wallets" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "name" TEXT, "emoji" TEXT, "color" TEXT,
    "isDefault" INTEGER, "archived" INTEGER, "sort" INTEGER, "createdAt" TEXT,
    "updatedAt" TEXT, "archivedAt" TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS "idx_wallets_child_archived" ON "wallets" ("childId", "archived", "sort")`,
  `CREATE TABLE IF NOT EXISTS "transfers" (
    "id" TEXT PRIMARY KEY, "fromWalletId" TEXT, "toWalletId" TEXT, "fromChildId" TEXT,
    "toChildId" TEXT, "amount" INTEGER, "note" TEXT, "date" TEXT, "at" TEXT, "status" TEXT,
    "by" TEXT, "createdAt" TEXT, "voidedAt" TEXT, "voidedBy" TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS "idx_transfers_from_date" ON "transfers" ("fromWalletId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_transfers_to_date" ON "transfers" ("toWalletId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_transfers_status_date" ON "transfers" ("status", "date")`,
  `CREATE TABLE IF NOT EXISTS "rules" (
    "id" TEXT PRIMARY KEY, "name" TEXT, "emoji" TEXT, "description" TEXT, "type" TEXT,
    "threshold" INTEGER, "activityId" TEXT, "group" TEXT, "goalId" TEXT, "repeat" TEXT,
    "levels" TEXT, "tier" TEXT, "enabled" INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS "awards" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "ruleId" TEXT, "date" TEXT, "at" TEXT,
    "period" TEXT, "level" INTEGER, "medals" INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS "badge_rounds" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "ruleId" TEXT, "round" INTEGER,
    "baseline" INTEGER, "at" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "rewards" (
    "id" TEXT PRIMARY KEY, "name" TEXT, "emoji" TEXT, "type" TEXT, "cost" INTEGER,
    "starCost" INTEGER, "device" TEXT, "minutes" INTEGER, "gameId" TEXT, "playMode" TEXT, "plays" INTEGER,
    "category" TEXT, "stock" INTEGER, "stockLimit" INTEGER, "stockReset" TEXT,
    "stockPeriod" TEXT, "allowedMonths" TEXT, "allowedDays" TEXT, "archived" INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS "redemptions" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "reward" TEXT, "cost" INTEGER, "starCost" INTEGER, "note" TEXT,
    "date" TEXT, "at" TEXT, "rewardId" TEXT, "type" TEXT, "device" TEXT, "minutes" INTEGER,
    "gameId" TEXT, "playMode" TEXT, "plays" INTEGER, "playsUsed" INTEGER,
    "used" INTEGER, "usedAt" TEXT, "speciesId" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "pets" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "speciesId" TEXT, "name" TEXT,
    "stageIndex" INTEGER, "exp" INTEGER, "mood" INTEGER, "lastCareDate" TEXT,
    "careToday" INTEGER, "createdAt" TEXT, "redemptionId" TEXT, "celebratedStage" INTEGER,
    "lastCareOpId" TEXT, "careOpIds" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "pet_memories" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "petId" TEXT, "speciesId" TEXT,
    "type" TEXT, "at" TEXT, "title" TEXT, "text" TEXT, "stageIndex" INTEGER,
    "locationId" TEXT, "themeId" TEXT, "chapterId" TEXT, "imageKey" TEXT, "source" TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS "idx_pet_memories_child_at" ON "pet_memories" ("childId", "at")`,
  `CREATE TABLE IF NOT EXISTS "pet_dex" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "speciesId" TEXT, "maxStage" INTEGER
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "idx_pet_dex_child_species"
    ON "pet_dex" ("childId", "speciesId")`,
  `CREATE TABLE IF NOT EXISTS "pet_adventures" (
    "childId" TEXT PRIMARY KEY, "settledDate" TEXT, "settledCheckins" INTEGER,
    "progress" INTEGER, "totalPostcards" INTEGER, "updatedAt" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "chapter_claims" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "themeId" TEXT, "chapterId" TEXT,
    "unlockedDate" TEXT, "claimedAt" TEXT, "rewardVersion" TEXT, "reward" TEXT,
    "createdAt" TEXT
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "idx_chapter_claims_child_theme_chapter"
    ON "chapter_claims" ("childId", "themeId", "chapterId")`,
  `CREATE INDEX IF NOT EXISTS "idx_chapter_claims_child_theme"
    ON "chapter_claims" ("childId", "themeId")`,
  `CREATE TABLE IF NOT EXISTS "day_exemptions" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "startDate" TEXT, "endDate" TEXT,
    "kind" TEXT, "scope" TEXT, "note" TEXT, "createdBy" TEXT, "createdAt" TEXT,
    "backfill" INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS "idx_day_exemptions_child_start"
    ON "day_exemptions" ("childId", "startDate")`,
  `CREATE TABLE IF NOT EXISTS "timers" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "title" TEXT, "emoji" TEXT, "minutes" INTEGER,
    "startedAt" TEXT, "endsAt" TEXT, "status" TEXT, "source" TEXT, "createdBy" TEXT,
    "action" TEXT, "device" TEXT, "redemptionId" TEXT, "warnedAt" TEXT, "endedAt" TEXT,
    "actionResult" TEXT, "actionError" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "timer_presets" (
    "id" TEXT PRIMARY KEY, "title" TEXT, "emoji" TEXT, "minutes" INTEGER, "action" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "medal_adjustments" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "amount" INTEGER, "reason" TEXT, "at" TEXT,
    "by" TEXT, "activityId" TEXT, "date" TEXT, "kind" TEXT, "refundOf" TEXT,
    "occurredAt" TEXT, "sourceId" TEXT, "ruleId" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "epic_enrollments" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "epicId" TEXT, "stageBand" TEXT,
    "startedAt" TEXT, "completedAt" TEXT, "titles" TEXT, "collectibles" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "epic_stage_records" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "epicId" TEXT, "stageId" TEXT,
    "stageTitle" TEXT, "stageEmoji" TEXT, "date" TEXT, "at" TEXT, "by" TEXT,
    "play" TEXT, "work" TEXT, "tell" TEXT, "recite" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "hw_events" (
    "id" TEXT PRIMARY KEY, "deviceId" TEXT, "type" TEXT, "at" TEXT, "payload" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "hw_drafts" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "epicId" TEXT, "stageId" TEXT,
    "assist" TEXT, "mode" TEXT, "completedSteps" TEXT, "hintsUsed" INTEGER,
    "attempts" INTEGER, "safetyConfirmed" INTEGER, "parentConfirmed" INTEGER,
    "note" TEXT, "metrics" TEXT, "updatedAt" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "memories" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "kind" TEXT, "content" TEXT, "tags" TEXT,
    "confidence" REAL, "source" TEXT, "evidence" TEXT, "pinned" INTEGER, "status" TEXT,
    "createdAt" TEXT, "updatedAt" TEXT, "lastSeenAt" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "assistant_tasks" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "title" TEXT, "description" TEXT, "kind" TEXT,
    "status" TEXT, "schedule" TEXT, "steps" TEXT, "source" TEXT, "tags" TEXT,
    "sourceInsightId" TEXT, "createdAt" TEXT, "updatedAt" TEXT, "lastRunAt" TEXT, "doneAt" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "task_runs" (
    "id" TEXT PRIMARY KEY, "taskId" TEXT, "childId" TEXT, "date" TEXT, "at" TEXT,
    "status" TEXT, "note" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "insights" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "kind" TEXT, "audience" TEXT, "title" TEXT,
    "content" TEXT, "data" TEXT, "refId" TEXT, "adoptedTaskId" TEXT, "date" TEXT, "at" TEXT,
    "read" INTEGER, "dismissed" INTEGER, "model" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "growth_metrics" (
    "id" TEXT PRIMARY KEY, "label" TEXT, "unit" TEXT, "emoji" TEXT,
    "lowerIsBetter" INTEGER, "sort" INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS "growth_measurements" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "metricId" TEXT, "value" REAL, "date" TEXT,
    "at" TEXT, "by" TEXT, "note" TEXT, "images" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "growth_moments" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "kind" TEXT, "title" TEXT, "note" TEXT,
    "content" TEXT, "date" TEXT, "at" TEXT, "by" TEXT, "emoji" TEXT, "tags" TEXT,
    "images" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "study_homework" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "stage" TEXT, "subject" TEXT, "title" TEXT,
    "content" TEXT, "assignedImages" TEXT, "date" TEXT, "dueDate" TEXT, "status" TEXT,
    "completedAt" TEXT, "completedNote" TEXT, "completedImages" TEXT, "teacherImages" TEXT,
    "teacherNote" TEXT, "teacherGrade" TEXT, "knowledgePoints" TEXT, "at" TEXT, "by" TEXT,
    "createdAt" TEXT, "updatedAt" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "study_scores" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "stage" TEXT, "subject" TEXT, "examName" TEXT,
    "date" TEXT, "score" REAL, "fullScore" REAL, "rank" INTEGER, "classSize" INTEGER,
    "images" TEXT, "knowledgePoints" TEXT, "note" TEXT, "at" TEXT, "by" TEXT,
    "createdAt" TEXT, "updatedAt" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "study_knowledge" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "subject" TEXT, "name" TEXT, "due" TEXT,
    "stability" REAL, "difficulty" REAL, "elapsedDays" INTEGER, "scheduledDays" INTEGER,
    "reps" INTEGER, "lapses" INTEGER, "state" INTEGER, "lastReview" TEXT,
    "createdAt" TEXT, "updatedAt" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "token_usage" (
    "id" TEXT PRIMARY KEY, "at" TEXT, "providerId" TEXT, "model" TEXT,
    "inputTokens" INTEGER, "outputTokens" INTEGER, "totalTokens" INTEGER
  )`,
  `CREATE TABLE IF NOT EXISTS "recite_attempts" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "epicId" TEXT, "stageId" TEXT, "stageTitle" TEXT,
    "poemTitle" TEXT, "date" TEXT, "at" TEXT, "score" REAL, "accuracy" REAL, "fluency" REAL,
    "completion" REAL, "pass" INTEGER, "passScore" INTEGER, "attempts" INTEGER, "missCount" INTEGER,
    "misses" TEXT, "missDetails" TEXT, "recordingId" TEXT, "provider" TEXT, "source" TEXT,
    "createdAt" TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS "idx_recite_attempts_child_date" ON "recite_attempts" ("childId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_recite_attempts_child_stage" ON "recite_attempts" ("childId", "stageId")`,
  `CREATE INDEX IF NOT EXISTS "idx_recite_attempts_recording" ON "recite_attempts" ("recordingId")`,
  `CREATE INDEX IF NOT EXISTS "idx_checkins_child_date" ON "checkins" ("childId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_checkins_activity" ON "checkins" ("activityId")`,
  `CREATE INDEX IF NOT EXISTS "idx_recordings_child_date" ON "recordings" ("childId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_ledger_child_date" ON "ledger" ("childId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_ledger_allowances_child" ON "ledger_allowances" ("childId")`,
  `CREATE INDEX IF NOT EXISTS "idx_awards_child_rule" ON "awards" ("childId", "ruleId")`,
  `CREATE INDEX IF NOT EXISTS "idx_badge_rounds_child_rule" ON "badge_rounds" ("childId", "ruleId")`,
  `CREATE INDEX IF NOT EXISTS "idx_redemptions_child" ON "redemptions" ("childId")`,
  `CREATE INDEX IF NOT EXISTS "idx_goals_child_status" ON "goals" ("childId", "status")`,
  `CREATE INDEX IF NOT EXISTS "idx_timers_status" ON "timers" ("status")`,
  `CREATE INDEX IF NOT EXISTS "idx_epic_records_child_epic" ON "epic_stage_records" ("childId", "epicId")`,
  `CREATE INDEX IF NOT EXISTS "idx_hw_events_at" ON "hw_events" ("at")`,
  `CREATE INDEX IF NOT EXISTS "idx_hw_drafts_child_stage" ON "hw_drafts" ("childId", "epicId", "stageId")`,
  `CREATE INDEX IF NOT EXISTS "idx_memories_child_status" ON "memories" ("childId", "status")`,
  `CREATE INDEX IF NOT EXISTS "idx_assistant_tasks_child_status" ON "assistant_tasks" ("childId", "status")`,
  `CREATE INDEX IF NOT EXISTS "idx_task_runs_task_date" ON "task_runs" ("taskId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_insights_child_date" ON "insights" ("childId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_growth_measurements_child_metric_date" ON "growth_measurements" ("childId", "metricId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_growth_moments_child_date" ON "growth_moments" ("childId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_study_homework_child_date" ON "study_homework" ("childId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_study_homework_child_subject" ON "study_homework" ("childId", "subject")`,
  `CREATE INDEX IF NOT EXISTS "idx_study_scores_child_date" ON "study_scores" ("childId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_study_scores_child_subject" ON "study_scores" ("childId", "subject")`,
  `CREATE INDEX IF NOT EXISTS "idx_study_knowledge_child_subject" ON "study_knowledge" ("childId", "subject")`,
  `CREATE INDEX IF NOT EXISTS "idx_study_knowledge_child_due" ON "study_knowledge" ("childId", "due")`,
  `CREATE INDEX IF NOT EXISTS "idx_token_usage_at" ON "token_usage" ("at")`,
  `CREATE TABLE IF NOT EXISTS "habit_rules" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "sceneId" TEXT, "icon" TEXT, "title" TEXT,
    "expectedAction" TEXT, "weight" INTEGER, "repeatThreshold" INTEGER,
    "deductMedals" INTEGER, "repairWindowHours" INTEGER, "enabled" INTEGER,
    "sort" INTEGER, "createdAt" TEXT, "updatedAt" TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS "idx_habit_rules_child_sort" ON "habit_rules" ("childId", "sort")`,
  `CREATE TABLE IF NOT EXISTS "fragment_states" (
    "childId" TEXT PRIMARY KEY, "themeId" TEXT, "owned" TEXT, "pity" TEXT,
    "energyDate" TEXT, "energyEarned" INTEGER, "energySpent" INTEGER, "generic" INTEGER,
    "trialThemeId" TEXT, "trialUntil" INTEGER, "trialCooldownUntil" INTEGER,
    "parentPreviewThemeId" TEXT, "parentPreviewUntil" INTEGER, "termMode" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "star_energy_states" (
    "childId" TEXT PRIMARY KEY, "starEnergy" INTEGER, "starEnergyDate" TEXT,
    "starEnergyEarnedToday" INTEGER, "starEnergyEarnedByKind" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "star_energy_logs" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "direction" TEXT, "sourceKind" TEXT,
    "sourceId" TEXT, "amount" INTEGER, "date" TEXT, "at" TEXT, "relatedLogId" TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS "idx_star_energy_logs_child_date" ON "star_energy_logs" ("childId", "date")`,
  `CREATE TABLE IF NOT EXISTS "voice_heard" (
    "childId" TEXT PRIMARY KEY, "keys" TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS "habit_observations" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "ruleId" TEXT, "batchId" TEXT, "kind" TEXT,
    "sceneId" TEXT, "title" TEXT, "expectedAction" TEXT, "weight" INTEGER, "at" TEXT,
    "date" TEXT, "location" TEXT, "note" TEXT, "photoName" TEXT, "status" TEXT,
    "repairDeadline" TEXT, "repairedAt" TEXT, "repairedBy" TEXT, "deductionId" TEXT,
    "actualDeducted" INTEGER, "settleReason" TEXT, "childVisible" INTEGER, "source" TEXT, "clientOpId" TEXT,
    "createdAt" TEXT, "updatedAt" TEXT
  )`,
  `CREATE INDEX IF NOT EXISTS "idx_habit_obs_child_date" ON "habit_observations" ("childId", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_habit_obs_child_kind_date" ON "habit_observations" ("childId", "kind", "date")`,
  `CREATE INDEX IF NOT EXISTS "idx_habit_obs_status_deadline" ON "habit_observations" ("status", "repairDeadline")`,
  `CREATE INDEX IF NOT EXISTS "idx_habit_obs_rule_at" ON "habit_observations" ("ruleId", "at")`,
  `CREATE INDEX IF NOT EXISTS "idx_habit_obs_batch" ON "habit_observations" ("batchId")`
]

/** 给已存在的表补列：老库升级时 CREATE TABLE IF NOT EXISTS 不会加列，用 PRAGMA 判断后再 ALTER */
export async function ensureColumn(
  driver: SqlDriver,
  table: string,
  column: string,
  type: string
): Promise<void> {
  const rows = await driver.all<{ name: string }>(`PRAGMA table_info("${table}")`)
  if (rows.some((row) => row.name === column)) return
  await driver.run(`ALTER TABLE "${table}" ADD COLUMN "${column}" ${type}`)
}

/** 当前 schema 版本：v34 加外出/请假豁免与多钱包，v35 给打卡项目加适用孩子 */
export const SCHEMA_VERSION = 35

/** 钱包余额推导（SQL 口径，与 shared/wallets.ts 的 walletBalance 一致） */
function balanceSql(walletRef: string): string {
  return `(
    (SELECT COALESCE(SUM(CASE WHEN "direction" = 'income' THEN "amount" ELSE -"amount" END), 0)
       FROM "ledger" WHERE "walletId" = ${walletRef})
    + (SELECT COALESCE(SUM(CASE WHEN "fromWalletId" = ${walletRef} THEN -"amount"
                                WHEN "toWalletId" = ${walletRef} THEN "amount" ELSE 0 END), 0)
         FROM "transfers"
        WHERE "status" = 'active'
          AND ("fromWalletId" = ${walletRef} OR "toWalletId" = ${walletRef}))
  )`
}

/**
 * v1.23 钱包迁移与约束。
 *
 * 兼容老库：先补列、再幂等回填默认钱包与 walletId、最后建触发器。
 * 触发器负责 DB 层兜底：余额为负、超过 10 个活跃钱包、默认钱包被删/归档、
 * 转账改金额/改来源、删除转账等都在 SQLite 内直接 ABORT。
 */
export async function ensureWalletSchema(driver: SqlDriver): Promise<void> {
  const now = new Date().toISOString()
  // 索引依赖 walletId 列，必须在 ensureColumn 之后创建（老库建表语句里没有这一列）
  await driver.run(
    `CREATE INDEX IF NOT EXISTS "idx_ledger_wallet_date" ON "ledger" ("walletId", "date")`
  )
  await driver.run(
    `CREATE INDEX IF NOT EXISTS "idx_ledger_allowances_wallet" ON "ledger_allowances" ("walletId")`
  )
  await driver.run(
    `INSERT OR IGNORE INTO "wallets"
      ("id", "childId", "name", "emoji", "color", "isDefault", "archived", "sort", "createdAt", "updatedAt", "archivedAt")
     SELECT 'wallet_default_' || "id", "id", '默认钱包', '👛', 'mint', 1, 0, 0, COALESCE("createdAt", ?), ?, NULL
       FROM "children" WHERE "id" IS NOT NULL AND "id" <> ''`,
    [now, now]
  )
  // 每个孩子有且只有一个默认钱包，且默认钱包不可归档
  await driver.run(
    `UPDATE "wallets"
        SET "isDefault" = CASE WHEN "id" = 'wallet_default_' || "childId" THEN 1 ELSE 0 END,
            "archived" = CASE WHEN "id" = 'wallet_default_' || "childId" THEN 0 ELSE "archived" END`
  )
  // 老账目 / 零花钱规则回填到默认钱包；指向未知钱包的脏数据也一并回填
  await driver.run(
    `UPDATE "ledger"
        SET "walletId" = 'wallet_default_' || "childId"
      WHERE ("walletId" IS NULL OR "walletId" = ''
             OR NOT EXISTS (SELECT 1 FROM "wallets" WHERE "id" = "ledger"."walletId" AND "childId" = "ledger"."childId"))
        AND EXISTS (SELECT 1 FROM "children" WHERE "id" = "ledger"."childId")`
  )
  await driver.run(
    `UPDATE "ledger" SET "category" = 'other'
      WHERE "category" IS NULL OR "category" = ''
        OR ("direction" = 'income' AND "category" NOT IN ('allowance', 'gift', 'chore', 'study', 'other'))
        OR ("direction" = 'expense' AND "category" NOT IN ('snack', 'toy', 'book', 'game', 'donation', 'other'))`
  )
  await driver.run(
    `UPDATE "ledger_allowances"
        SET "walletId" = 'wallet_default_' || "childId"
      WHERE ("walletId" IS NULL OR "walletId" = ''
             OR NOT EXISTS (SELECT 1 FROM "wallets" WHERE "id" = "ledger_allowances"."walletId" AND "childId" = "ledger_allowances"."childId"))
        AND EXISTS (SELECT 1 FROM "children" WHERE "id" = "ledger_allowances"."childId")`
  )

  const triggers = [
    // ---- ledger ----
    `CREATE TRIGGER IF NOT EXISTS "trg_ledger_amount_insert"
      BEFORE INSERT ON "ledger"
      WHEN NEW."amount" IS NULL OR NEW."amount" <= 0 OR NEW."direction" NOT IN ('income', 'expense')
      BEGIN SELECT RAISE(ABORT, 'ledger_amount_invalid'); END`,
    `CREATE TRIGGER IF NOT EXISTS "trg_ledger_wallet_insert"
      BEFORE INSERT ON "ledger"
      WHEN NEW."walletId" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "wallets" WHERE "id" = NEW."walletId" AND "childId" = NEW."childId"
      )
      BEGIN SELECT RAISE(ABORT, 'ledger_wallet_invalid'); END`,
    `CREATE TRIGGER IF NOT EXISTS "trg_ledger_no_negative_insert"
      BEFORE INSERT ON "ledger"
      WHEN NOT EXISTS (SELECT 1 FROM "ledger" WHERE "id" = NEW."id")
        AND NEW."direction" = 'expense' AND NEW."walletId" IS NOT NULL
        AND ${balanceSql('NEW."walletId"')} - NEW."amount" < 0
      BEGIN SELECT RAISE(ABORT, 'wallet_negative_balance'); END`,
    `CREATE TRIGGER IF NOT EXISTS "trg_ledger_no_negative_update"
      BEFORE UPDATE OF "amount", "direction", "walletId" ON "ledger"
      WHEN COALESCE(OLD."walletId", '') <> ''
        AND (
          NEW."amount" IS NOT OLD."amount"
          OR NEW."direction" IS NOT OLD."direction"
          OR NEW."walletId" IS NOT OLD."walletId"
        )
        AND ((
        NEW."direction" = 'expense' AND NEW."walletId" IS NOT NULL
        AND ${balanceSql('NEW."walletId"')}
            - CASE WHEN OLD."walletId" = NEW."walletId"
                   THEN CASE WHEN OLD."direction" = 'income' THEN OLD."amount" ELSE -OLD."amount" END
                   ELSE 0 END
            - NEW."amount" < 0
      ) OR (
        OLD."direction" = 'income' AND OLD."walletId" IS NOT NULL AND OLD."walletId" <> NEW."walletId"
        AND ${balanceSql('OLD."walletId"')} - OLD."amount" < 0
      ))
      BEGIN SELECT RAISE(ABORT, 'wallet_negative_balance'); END`,
    // ---- ledger_allowances ----
    `CREATE TRIGGER IF NOT EXISTS "trg_allowance_wallet_insert"
      BEFORE INSERT ON "ledger_allowances"
      WHEN NEW."walletId" IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM "wallets" WHERE "id" = NEW."walletId" AND "childId" = NEW."childId"
      )
      BEGIN SELECT RAISE(ABORT, 'allowance_wallet_invalid'); END`,
    // ---- wallets ----
    `CREATE TRIGGER IF NOT EXISTS "trg_wallets_cap_insert"
      BEFORE INSERT ON "wallets"
      WHEN NOT EXISTS (SELECT 1 FROM "wallets" WHERE "id" = NEW."id")
        AND COALESCE(NEW."archived", 0) = 0 AND (
        SELECT COUNT(*) FROM "wallets" WHERE "childId" = NEW."childId" AND COALESCE("archived", 0) = 0
      ) >= 10
      BEGIN SELECT RAISE(ABORT, 'wallet_cap_reached'); END`,
    `CREATE TRIGGER IF NOT EXISTS "trg_wallets_cap_restore"
      BEFORE UPDATE OF "archived" ON "wallets"
      WHEN COALESCE(OLD."archived", 0) = 1 AND COALESCE(NEW."archived", 0) = 0 AND (
        SELECT COUNT(*) FROM "wallets"
         WHERE "childId" = NEW."childId" AND COALESCE("archived", 0) = 0 AND "id" <> NEW."id"
      ) >= 10
      BEGIN SELECT RAISE(ABORT, 'wallet_cap_reached'); END`,
    `CREATE TRIGGER IF NOT EXISTS "trg_wallets_default_protect"
      BEFORE UPDATE ON "wallets"
      WHEN (OLD."isDefault" = 1 AND (NEW."isDefault" <> 1 OR COALESCE(NEW."archived", 0) <> 0))
        OR NEW."id" <> OLD."id" OR NEW."childId" <> OLD."childId"
      BEGIN SELECT RAISE(ABORT, 'wallet_default_protected'); END`,
    `CREATE TRIGGER IF NOT EXISTS "trg_wallets_default_delete"
      BEFORE DELETE ON "wallets"
      WHEN OLD."isDefault" = 1
      BEGIN SELECT RAISE(ABORT, 'wallet_default_protected'); END`,
    `CREATE TRIGGER IF NOT EXISTS "trg_wallets_archive_nonzero"
      BEFORE UPDATE OF "archived" ON "wallets"
      WHEN COALESCE(OLD."archived", 0) = 0 AND COALESCE(NEW."archived", 0) = 1
        AND COALESCE(NEW."isDefault", 0) = 0
        AND ${balanceSql('NEW."id"')} <> 0
      BEGIN SELECT RAISE(ABORT, 'wallet_not_empty'); END`,
    // ---- transfers ----
    `CREATE TRIGGER IF NOT EXISTS "trg_transfers_insert"
      BEFORE INSERT ON "transfers"
      WHEN NOT EXISTS (SELECT 1 FROM "transfers" WHERE "id" = NEW."id")
        AND (NEW."amount" IS NULL OR NEW."amount" <= 0
        OR NEW."fromWalletId" = NEW."toWalletId"
        OR NEW."status" <> 'active' OR NEW."by" <> 'parent'
        OR NOT EXISTS (SELECT 1 FROM "wallets" WHERE "id" = NEW."fromWalletId" AND "childId" = NEW."fromChildId" AND COALESCE("archived", 0) = 0)
        OR NOT EXISTS (SELECT 1 FROM "wallets" WHERE "id" = NEW."toWalletId" AND "childId" = NEW."toChildId" AND COALESCE("archived", 0) = 0)
        OR ${balanceSql('NEW."fromWalletId"')} < NEW."amount")
      BEGIN SELECT RAISE(ABORT, 'transfer_invalid'); END`,
    `CREATE TRIGGER IF NOT EXISTS "trg_transfers_immutable"
      BEFORE UPDATE ON "transfers"
      WHEN NEW."id" <> OLD."id" OR NEW."fromWalletId" <> OLD."fromWalletId"
        OR NEW."toWalletId" <> OLD."toWalletId" OR NEW."fromChildId" <> OLD."fromChildId"
        OR NEW."toChildId" <> OLD."toChildId" OR NEW."amount" <> OLD."amount"
        OR NEW."status" NOT IN ('active', 'voided')
        OR (OLD."status" = 'voided' AND NEW."status" <> 'voided')
      BEGIN SELECT RAISE(ABORT, 'transfer_immutable'); END`,
    `CREATE TRIGGER IF NOT EXISTS "trg_transfers_no_delete"
      BEFORE DELETE ON "transfers"
      BEGIN SELECT RAISE(ABORT, 'transfer_not_deletable'); END`
  ]
  for (const statement of triggers) await driver.run(statement)
}

/** upsert / delete 依赖的唯一键列：绝大多数表是 id，fragment_states 以 childId 作主键 */
export function primaryKeyOf(spec: TableSpec): string {
  return spec.columns.includes('id') ? 'id' : 'childId'
}

/** 从建表语句里取出指定表的 DDL，供重建表时复用同一份定义 */
function createTableDdl(table: string): string | null {
  const prefix = `CREATE TABLE IF NOT EXISTS "${table}"`
  return SCHEMA_STATEMENTS.find((statement) => statement.startsWith(prefix)) ?? null
}

/**
 * 修复缺少主键 / 主键不匹配的老表（GB-001）。
 *
 * `CREATE TABLE IF NOT EXISTS` 不会改动已存在的表：如果某张表在旧版本里被建成
 * 没有 PRIMARY KEY 的形态，`INSERT ... ON CONFLICT("id")` 会在 prepare 阶段直接抛
 * 「ON CONFLICT clause does not match any PRIMARY KEY or UNIQUE constraint」，
 * 导致整份数据都写不进库。这里按建表语句重建该表，并把老数据按行序灌回去
 * （主键冲突时保留最后一条），使 upsert 重新可用。
 *
 * 单张表修不动时不抛错（抛错会被上层当成坏库隔离，反而丢数据），
 * 只在 failed 里报备，让写入路径继续走兜底快照。
 */
export async function ensurePrimaryKeys(
  driver: SqlDriver
): Promise<{ rebuilt: string[]; failed: string[] }> {
  const rebuilt: string[] = []
  const failed: string[] = []
  for (const { spec } of COLLECTIONS) {
    const expected = primaryKeyOf(spec)
    try {
      const info = await driver.all<{ name: string; pk: number }>(
        `PRAGMA table_info("${spec.name}")`
      )
      if (info.length === 0) continue
      const pkColumns = info.filter((column) => Number(column.pk) > 0).map((column) => column.name)
      if (pkColumns.length === 1 && pkColumns[0] === expected) continue

      const ddl = createTableDdl(spec.name)
      if (!ddl) continue

      const legacy = `${spec.name}__legacy`
      const pkColumn = `"${expected}"`
      await driver.transaction(async () => {
        await driver.run(`DROP TABLE IF EXISTS "${legacy}"`)
        await driver.run(`ALTER TABLE "${spec.name}" RENAME TO "${legacy}"`)
        await driver.run(ddl)
        const legacyColumns = (
          await driver.all<{ name: string; pk: number }>(`PRAGMA table_info("${legacy}")`)
        )
        const shared = spec.columns.filter((column) =>
          legacyColumns.some((item) => item.name === column)
        )
        if (shared.length > 0) {
          const columnList = shared.map((column) => `"${column}"`).join(', ')
          // 有主键列时按 rowid 顺序灌入，重复主键保留最后一条；
          // 老表若是 WITHOUT ROWID 或主键列缺失，退回无序搬运，保证数据不丢
          const hasPkColumn = shared.includes(expected)
          const orderBy = hasPkColumn ? ' ORDER BY rowid' : ''
          const insert = `INSERT OR REPLACE INTO "${spec.name}" (${columnList}) SELECT ${columnList} FROM "${legacy}"`
          try {
            await driver.run(`${insert}${orderBy}`)
          } catch {
            await driver.run(insert)
          }
        }
        // 主键列全为 NULL 的脏行无法参与 upsert，重建时直接丢弃并在下方报备
        await driver.run(`DELETE FROM "${spec.name}" WHERE ${pkColumn} IS NULL`)
        await driver.run(`DROP TABLE "${legacy}"`)
      })
      rebuilt.push(spec.name)
    } catch {
      failed.push(spec.name)
    }
  }
  return { rebuilt, failed }
}

/** 钱包迁移结果：供主进程写一条 migrate 事务日志（只记计数，不逐行） */
export interface WalletMigrationInfo {
  fromVersion: number
  toVersion: number
  counts: { wallets: number; ledger: number; ledgerAllowances: number }
}

export interface EnsureSchemaResult {
  rebuilt: string[]
  failed: string[]
  walletMigration?: WalletMigrationInfo
}

/** 按顺序执行建表语句，可重复执行；返回本次被重建/修复失败的表（正常启动都为空） */
export async function ensureSchema(driver: SqlDriver): Promise<EnsureSchemaResult> {
  for (const statement of SCHEMA_STATEMENTS) {
    await driver.run(statement)
  }
  // 迁移门控只看「库内已有版本」，补列/回填本身永远执行，避免版本号异常时漏迁移
  const versionRows = await driver.all<{ value?: string }>(
    `SELECT "value" FROM "meta" WHERE "key" = 'schemaVersion'`
  )
  const fromVersion = Number(versionRows[0]?.value ?? 0)
  // v12：孩子新增学段字段（老库补列）
  await ensureColumn(driver, 'children', 'stage', 'TEXT')
  // v13：史诗通关记录新增亲子任务（讲给家人听）
  await ensureColumn(driver, 'epic_stage_records', 'tell', 'TEXT')
  // v19：史诗通关记录新增脱稿背诵语音评测结果
  await ensureColumn(driver, 'epic_stage_records', 'recite', 'TEXT')
  // v14：奖励新增周期库存与兑换时间限制
  await ensureColumn(driver, 'rewards', 'stockLimit', 'INTEGER')
  await ensureColumn(driver, 'rewards', 'stockReset', 'TEXT')
  await ensureColumn(driver, 'rewards', 'stockPeriod', 'TEXT')
  await ensureColumn(driver, 'rewards', 'allowedMonths', 'TEXT')
  await ensureColumn(driver, 'rewards', 'allowedDays', 'TEXT')
  // v15：打卡项目支持必打卡与漏打扣减
  await ensureColumn(driver, 'activities', 'required', 'INTEGER')
  await ensureColumn(driver, 'activities', 'requiredDays', 'TEXT')
  await ensureColumn(driver, 'activities', 'penalty', 'INTEGER')
  await ensureColumn(driver, 'activities', 'requiredSince', 'TEXT')
  await ensureColumn(driver, 'medal_adjustments', 'activityId', 'TEXT')
  await ensureColumn(driver, 'medal_adjustments', 'date', 'TEXT')
  await ensureColumn(driver, 'medal_adjustments', 'kind', 'TEXT')
  await ensureColumn(driver, 'medal_adjustments', 'refundOf', 'TEXT')
  await ensureColumn(driver, 'medal_adjustments', 'occurredAt', 'TEXT')
  await ensureColumn(driver, 'medal_adjustments', 'sourceId', 'TEXT')
  await ensureColumn(driver, 'medal_adjustments', 'ruleId', 'TEXT')
  // v18：记账本支持零花钱自动发放
  await ensureColumn(driver, 'ledger', 'allowanceId', 'TEXT')
  // v19：孩子档案支持人脸照片
  await ensureColumn(driver, 'children', 'photo', 'TEXT')
  // v21：奖励支持内置游戏，兑换记录记录游戏与局数进度
  await ensureColumn(driver, 'rewards', 'gameId', 'TEXT')
  await ensureColumn(driver, 'rewards', 'playMode', 'TEXT')
  await ensureColumn(driver, 'rewards', 'plays', 'INTEGER')
  await ensureColumn(driver, 'redemptions', 'gameId', 'TEXT')
  await ensureColumn(driver, 'redemptions', 'playMode', 'TEXT')
  await ensureColumn(driver, 'redemptions', 'plays', 'INTEGER')
  await ensureColumn(driver, 'redemptions', 'playsUsed', 'INTEGER')
  // v22：养成物兑换记录关联种类 id；pets 为新表，由 CREATE TABLE IF NOT EXISTS 自动建立
  await ensureColumn(driver, 'redemptions', 'speciesId', 'TEXT')
  // 萌宠第一期：记录已播放进化仪式的阶段；新表由 CREATE TABLE IF NOT EXISTS 建立
  await ensureColumn(driver, 'pets', 'celebratedStage', 'INTEGER')
  // 手机端照顾操作幂等键：同一 op 重放只结算一次
  await ensureColumn(driver, 'pets', 'lastCareOpId', 'TEXT')
  // 手机端照顾 op 的有界已应用集合：乱序重放（A→B→A）也只结算一次
  await ensureColumn(driver, 'pets', 'careOpIds', 'TEXT')
  // 章节奖励纪念：老库 pet_memories 补主题/章节关联列；chapter_claims 为新表
  await ensureColumn(driver, 'pet_memories', 'themeId', 'TEXT')
  await ensureColumn(driver, 'pet_memories', 'chapterId', 'TEXT')
  // v23：作业与学习（新表由 CREATE TABLE IF NOT EXISTS 建立）
  // v24：孩子补充生日与年级，学习板块据此自动匹配学科
  await ensureColumn(driver, 'children', 'birthday', 'TEXT')
  await ensureColumn(driver, 'children', 'grade', 'INTEGER')
  // v25：硬件事件、教程草稿新表由 CREATE TABLE IF NOT EXISTS 建立；旧记录字段保存在原 JSON 列
  // v26：打卡记录支持勋章补签标记（只修连续天数，不计入真实打卡统计）
  await ensureColumn(driver, 'checkins', 'repair', 'INTEGER')
  // v27：建议与任务互相挂接，形成「建议→采纳→完成」闭环追溯
  await ensureColumn(driver, 'assistant_tasks', 'sourceInsightId', 'TEXT')
  await ensureColumn(driver, 'insights', 'adoptedTaskId', 'TEXT')
  // v28：孩子支持按端控制展示（手机平板 / 电视 / 投屏 / 电脑），老库补列后缺省视为全开
  await ensureColumn(driver, 'children', 'channels', 'TEXT')
  // v29：桌面作业钟按「今天累计多少分钟」上报，打卡记录带上分钟数
  await ensureColumn(driver, 'checkins', 'minutes', 'INTEGER')
  // v30：零花钱达标口径从「整周每天记账」改为「本周期记满 N 次」，N 默认 2
  await ensureColumn(driver, 'ledger_allowances', 'minRecords', 'INTEGER')
  // v31：目标可绑定史诗（诗词通关自动推进）；背诵评测逐次留痕（recite_attempts 为新表）
  await ensureColumn(driver, 'goals', 'boundEpicId', 'TEXT')
  // v32：习惯超时记录保存结算判定原因，周报据此区分「次数没到门槛」与「熔断保护」
  await ensureColumn(driver, 'habit_observations', 'settleReason', 'TEXT')
  // 星能体系（数据 schema v32）：奖励 / 兑换支持星能价格与成交快照（缺省按 0 处理）
  await ensureColumn(driver, 'rewards', 'starCost', 'INTEGER')
  await ensureColumn(driver, 'redemptions', 'starCost', 'INTEGER')
  // v33：多钱包一期，ledger 补钱包与分类、零花钱规则补发放钱包
  await ensureColumn(driver, 'ledger', 'walletId', 'TEXT')
  await ensureColumn(driver, 'ledger', 'category', 'TEXT')
  await ensureColumn(driver, 'ledger_allowances', 'walletId', 'TEXT')
  // v34：外出 / 生病等计划性缺勤（day_exemptions 为新表，由 CREATE TABLE IF NOT EXISTS 建立）
  // 回填默认钱包与老账目 walletId，并在 DB 层建立余额/上限/转账保护触发器
  await ensureWalletSchema(driver)
  // v35：打卡项目可限定适用孩子（childIds 为 JSON 数组；空 = 全家共用）
  await ensureColumn(driver, 'activities', 'childIds', 'TEXT')
  if (fromVersion > 0 && fromVersion < SCHEMA_VERSION) {
    await driver.run(`UPDATE "meta" SET "value" = ? WHERE "key" = 'schemaVersion'`, [
      String(SCHEMA_VERSION)
    ])
  }

  // 老库可能存在没有主键的表（建表语句变更前的遗留），重建后才能继续用 upsert 写入
  const repaired = await ensurePrimaryKeys(driver)
  if (repaired.rebuilt.length > 0) {
    // 重建时老表连同索引/触发器一起被删除，这里重新执行建表/建索引语句并补回钱包触发器
    for (const statement of SCHEMA_STATEMENTS) {
      await driver.run(statement)
    }
    await ensureWalletSchema(driver)
  }

  let walletMigration: WalletMigrationInfo | undefined
  if (fromVersion > 0 && fromVersion < SCHEMA_VERSION) {
    const count = async (table: string): Promise<number> => {
      const rows = await driver.all<{ count: number }>(`SELECT COUNT(*) AS "count" FROM "${table}"`)
      return Number(rows[0]?.count ?? 0)
    }
    walletMigration = {
      fromVersion,
      toVersion: SCHEMA_VERSION,
      counts: {
        wallets: await count('wallets'),
        ledger: await count('ledger'),
        ledgerAllowances: await count('ledger_allowances')
      }
    }
  }
  return { ...repaired, walletMigration }
}
