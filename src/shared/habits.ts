/**
 * 习惯提醒（家庭公约 → 随手记录 → 限期修复 → 未修才结算扣章）
 *
 * 全部为纯函数：输入 AppData，返回新的 AppData 与本次产生的副作用（勋章调整），
 * 由调用方（家长中心 / 主进程结算任务）负责落库。幂等靠 observation.status 保证：
 * 已结算过的记录不会被重复结算，也不会重复扣章。
 */
import { localDayKey, nowISO, todayKey, uid } from './date'
import type {
  AppData,
  HabitObservation,
  HabitObservationStatus,
  HabitRule,
  HabitSettleReason,
  HabitSettings,
  HabitWeight,
  MedalAdjustment
} from './types'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** 余额不足时实际扣减为 0：家长端、孩子端统一显示这句，避免与周报「扣章 0」矛盾 */
export const HABIT_NO_BALANCE_LABEL = '超时·未扣章（余额不足）'

export function habitNoBalanceLabel(
  status: HabitObservationStatus,
  actualDeducted?: number
): string | null {
  return status === 'expired_deducted' && (actualDeducted ?? 0) <= 0
    ? HABIT_NO_BALANCE_LABEL
    : null
}

export const HABIT_LIMITS = {
  /** 记录后多久内可撤销（含整批） */
  cooloffMinutes: 30,
  /** 同一孩子 + 同一规则在该窗口内重复记录自动合并 */
  mergeMinutes: 30,
  /** 重复计数与熔断统计窗口 */
  repeatWindowDays: 7,
  /** 单条规则 7 天内最多扣几次 */
  singleRuleDeductCap: 2,
  /** 单个孩子 7 天内习惯扣章总量上限（枚） */
  totalDeductCap: 5,
  /** 每周补修退回次数上限 */
  makeupRefundWeeklyCap: 3,
  /** 超时后仍可补修并退回的窗口 */
  makeupWindowDays: 7,
  /** 孩子"我觉得不是我的"未裁定多久后自动免除 */
  autoExcuseDisputeHours: 72,
  /** 文明瞬间里程碑：累计 N 次颁铜章 */
  civilMilestoneCount: 20
} as const

export const HABIT_DEFAULT_SETTINGS: HabitSettings = {
  enabled: true,
  dailyLimit: 3,
  civilDailyLimit: 9,
  autoApproveProof: true,
  photoRetentionDays: 7,
  showPhotoToChild: true,
  rooms: []
}

export interface HabitPresetSeed {
  id: string
  sceneId: string
  icon: string
  title: string
  expectedAction: string
  weight: HabitWeight
  deductMedals: number
  sort: number
}

/** 6 条开箱即用公约；id 固定，便于多端同步与后续升级不重复插入 */
export const HABIT_PRESETS: HabitPresetSeed[] = [
  {
    id: 'habit_rule_socks',
    sceneId: 'socks',
    icon: '🧦',
    title: '袜子乱丢',
    expectedAction: '把袜子放进脏衣篮',
    weight: 1,
    deductMedals: 1,
    sort: 0
  },
  {
    id: 'habit_rule_shoes',
    sceneId: 'shoes',
    icon: '👟',
    title: '鞋子乱放',
    expectedAction: '把鞋摆回鞋架',
    weight: 1,
    deductMedals: 1,
    sort: 1
  },
  {
    id: 'habit_rule_trash',
    sceneId: 'trash',
    icon: '🗑️',
    title: '垃圾没进桶',
    expectedAction: '捡起来丢进垃圾桶',
    weight: 2,
    deductMedals: 2,
    sort: 2
  },
  {
    id: 'habit_rule_toys',
    sceneId: 'toys',
    icon: '🧸',
    title: '玩具没收',
    expectedAction: '收进玩具箱',
    weight: 1,
    deductMedals: 1,
    sort: 3
  },
  {
    id: 'habit_rule_desk',
    sceneId: 'desk',
    icon: '📚',
    title: '桌面凌乱',
    expectedAction: '清空桌面，只留学习用品',
    weight: 2,
    deductMedals: 2,
    sort: 4
  },
  {
    id: 'habit_rule_dishes',
    sceneId: 'dishes',
    icon: '🍚',
    title: '碗筷不收',
    expectedAction: '把碗放进水槽',
    weight: 1,
    deductMedals: 1,
    sort: 5
  }
]

/** 位置标签默认 6 个，可在设置里增删 */
export const HABIT_LOCATIONS = ['玄关', '客厅', '卧室', '书桌', '卫生间', '厨房'] as const

/** 家庭空间上限：太多 chips 会把弹窗撑长，12 个足够覆盖普通家庭 */
export const HABIT_ROOM_LIMIT = 12
/** 单个空间名长度上限 */
export const HABIT_ROOM_NAME_LIMIT = 12

/**
 * 归一化「家庭空间」清单：去空、去首尾空格、去重、限长、限个数。
 * 电脑端设置、米家导入、手机端回写都走这一份，避免多端口径漂移。
 */
export function normalizeHabitRooms(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  const rooms: string[] = []
  for (const item of input) {
    const name = String(item ?? '')
      .trim()
      .slice(0, HABIT_ROOM_NAME_LIMIT)
    if (!name) continue
    if (rooms.includes(name)) continue
    rooms.push(name)
    if (rooms.length >= HABIT_ROOM_LIMIT) break
  }
  return rooms
}

/** 把新空间并进现有清单（已存在不重复、超出上限就丢弃；返回新清单，没变化返回 null） */
export function addHabitRoom(rooms: string[] | undefined, name: string): string[] | null {
  const previous = normalizeHabitRooms(rooms)
  const next = normalizeHabitRooms([...previous, name])
  const changed = next.length !== previous.length || next.some((item, i) => item !== previous[i])
  return changed ? next : null
}

/** 记录弹窗用：家庭空间优先，没有时退回默认 6 个常用位置 */
export function habitLocationOptions(settings: HabitSettings): string[] {
  const rooms = normalizeHabitRooms(settings.rooms)
  if (rooms.length === 0) return [...HABIT_LOCATIONS]
  const list = [...rooms]
  for (const item of HABIT_LOCATIONS) if (!list.includes(item)) list.push(item)
  return list
}

export function habitSettings(data: AppData): HabitSettings {
  return { ...HABIT_DEFAULT_SETTINGS, ...(data.settings?.habit ?? {}) }
}

/** 视觉与行为上都终态的状态：不再参与结算与修复 */
const CLOSED_STATUS: HabitObservationStatus[] = [
  'repaired',
  'revoked',
  'excused',
  'expired_deducted',
  'expired_no_deduct',
  'logged'
]

export function isClosedHabitStatus(status: HabitObservationStatus): boolean {
  return CLOSED_STATUS.includes(status)
}

/** 结算只处理 pending_repair：pending_help / disputed / pending_confirm 一律跳过，宁可漏扣不可错扣 */
function isSettleable(observation: HabitObservation): boolean {
  return observation.kind === 'reminder' && observation.status === 'pending_repair'
}

export function habitRuleKey(observation: Pick<HabitObservation, 'ruleId' | 'sceneId'>): string {
  return observation.ruleId ? `rule:${observation.ruleId}` : `scene:${observation.sceneId}`
}

/** 6 条预设公约实体，开箱即用 */
export function createPresetRules(at = nowISO()): HabitRule[] {
  return HABIT_PRESETS.map((preset) => ({
    id: preset.id,
    sceneId: preset.sceneId,
    icon: preset.icon,
    title: preset.title,
    expectedAction: preset.expectedAction,
    weight: preset.weight,
    repeatThreshold: 3,
    deductMedals: preset.deductMedals,
    repairWindowHours: 12,
    enabled: true,
    sort: preset.sort,
    createdAt: at,
    updatedAt: at
  }))
}

/** 补齐预设公约（已存在同 id 的跳过，保证多端同步幂等） */
export function ensureHabitRules(data: AppData, at = nowISO()): AppData {
  const existing = data.habitRules ?? []
  const existingIds = new Set(existing.map((rule) => rule.id))
  const missing = createPresetRules(at).filter((rule) => !existingIds.has(rule.id))
  if (missing.length === 0) return data
  return { ...data, habitRules: [...existing, ...missing] }
}

function ruleOf(data: AppData, ruleId?: string): HabitRule | undefined {
  if (!ruleId) return undefined
  return (data.habitRules ?? []).find((rule) => rule.id === ruleId)
}

/** 某孩子适用的规则 id（家庭共用 + 本人专属） */
export function childRuleIds(data: AppData, childId: string): string[] {
  return (data.habitRules ?? [])
    .filter((rule) => !rule.childId || rule.childId === childId)
    .map((rule) => rule.id)
}

/**
 * 勋章余额：累计获得 + 勋章调整 − 已兑换。
 * 与 renderer/lib/badges.ts 的 balanceOf 保持同一公式。
 * 入参拆成三个数组，便于手机端 SyncParts 等子集结构直接复用。
 */
export function medalBalanceOf(
  awards: readonly AppData['awards'][number][],
  adjustments: readonly AppData['medalAdjustments'][number][],
  redemptions: readonly AppData['redemptions'][number][],
  childId: string
): number {
  const earned = awards
    .filter((award) => award.childId === childId)
    .reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const adjusted = adjustments
    .filter((item) => item.childId === childId)
    .reduce((sum, item) => sum + item.amount, 0)
  const spent = redemptions
    .filter((record) => record.childId === childId)
    .reduce((sum, record) => sum + record.cost, 0)
  return earned + adjusted - spent
}

/** 勋章余额：与 renderer/lib/badges.ts 的 balanceOf 保持同一公式 */
export function habitMedalBalance(data: AppData, childId: string): number {
  return medalBalanceOf(data.awards ?? [], data.medalAdjustments ?? [], data.redemptions ?? [], childId)
}

function shiftIso(iso: string, ms: number): string {
  return new Date(new Date(iso).getTime() + ms).toISOString()
}

/**
 * 只依赖记录数组的入参：电脑端传 AppData，手机 / 平板传 SyncParts.habits 的薄包装即可，
 * 避免两端各写一份统计口径。
 */
export type HabitObservationSource = Pick<AppData, 'habitObservations'>

/**
 * 记录属于哪一天：一律按本地时区算，不看库里那个 date 字段。
 * 早期版本把 date 写成 `at.slice(0, 10)`（UTC），北京时间 0–8 点记的会落到前一天，
 * 于是「今日」查不到、周报（按 at 算）却看得到。读的时候统一兜一次。
 */
export function habitObservationDay(
  observation: Pick<HabitObservation, 'at' | 'date'>
): string {
  return localDayKey(observation.at) || observation.date
}

/** 该孩子当天已用掉几条提醒额度（撤销与免除不占额度） */
export function habitDailyUsed(
  data: HabitObservationSource,
  childId: string,
  date = todayKey(),
  kind: HabitObservation['kind'] = 'reminder'
): number {
  return (data.habitObservations ?? []).filter(
    (observation) =>
      observation.childId === childId &&
      habitObservationDay(observation) === date &&
      observation.kind === kind &&
      observation.status !== 'revoked'
  ).length
}

export interface HabitRecordInput {
  /** 支持多选：一次记多个孩子，每个孩子各生成一条完全独立的记录 */
  childIds: string[]
  /** reminder=提醒（默认），civil=文明瞬间 */
  kind?: HabitObservation['kind']
  /** 传规则 id 时以规则为准确认文案与阈值；否则按传入的场景快照建临时记录 */
  ruleId?: string
  sceneId?: string
  title?: string
  expectedAction?: string
  weight?: HabitWeight
  location?: string
  note?: string
  photoName?: string
  source?: HabitObservation['source']
  /** 手机端离线队列幂等键，同批各行共用 */
  clientOpId?: string
  /** 孩子端可见，默认取 true；家长先观察时可传 false */
  childVisible?: boolean
  /** 记录时间，默认当前 */
  at?: string
  /** 固定批次号，主要给测试用；不传时多选自动生成 */
  batchId?: string
  /** 固定 id 生成器，主要给测试用 */
  idFactory?: (seed: number) => string
}

export interface HabitRecordSkip {
  childId: string
  reason: 'unknown_child' | 'daily_limit' | 'duplicate'
}

export interface HabitRecordResult {
  data: AppData
  created: HabitObservation[]
  skipped: HabitRecordSkip[]
  /** 本次记录实际使用的批次号（多人时才有） */
  batchId?: string
}

/**
 * 单条记录构造：桌面端与手机端共用，保证两端字段完全一致。
 * 手机端只有 SyncParts 没有完整 AppData，直接调这个函数再入离线队列。
 */
export function buildHabitObservation(input: {
  id?: string
  childId: string
  rule?: HabitRule
  kind?: HabitObservation['kind']
  sceneId?: string
  title?: string
  expectedAction?: string
  weight?: HabitWeight
  at?: string
  location?: string
  note?: string
  photoName?: string
  batchId?: string
  childVisible?: boolean
  source?: HabitObservation['source']
  clientOpId?: string
  windowHours?: number
}): HabitObservation {
  const at = input.at ?? nowISO()
  const kind: HabitObservation['kind'] = input.kind === 'civil' ? 'civil' : 'reminder'
  const rule = input.rule
  const isCivil = kind === 'civil'
  const windowHours = input.windowHours ?? rule?.repairWindowHours ?? 12
  return {
    id: input.id ?? uid('habit'),
    childId: input.childId,
    ruleId: rule?.id,
    batchId: input.batchId,
    kind,
    sceneId: rule?.sceneId ?? input.sceneId ?? 'custom',
    title: rule?.title ?? (input.title?.trim() || '不文明行为'),
    expectedAction: rule?.expectedAction ?? (input.expectedAction?.trim() || '收拾好'),
    weight: rule?.weight ?? input.weight ?? 1,
    at,
    date: localDayKey(at),
    location: input.location,
    note: input.note?.slice(0, 60),
    photoName: input.photoName,
    status: isCivil ? 'logged' : 'pending_repair',
    repairDeadline: isCivil ? at : shiftIso(at, windowHours * HOUR),
    repairedAt: isCivil ? at : undefined,
    repairedBy: isCivil ? 'parent' : undefined,
    childVisible: input.childVisible ?? true,
    source: input.source,
    clientOpId: input.clientOpId,
    createdAt: at,
    updatedAt: at
  }
}

/**
 * 创建习惯记录。多选孩子 = 创建便利，不是"共同负责"：
 * 每个孩子一条记录、各自超时、各自结算，batchId 只用于整批撤销与重复提示。
 */
export function recordHabits(data: AppData, input: HabitRecordInput): HabitRecordResult {
  const settings = habitSettings(data)
  const at = input.at ?? nowISO()
  const date = localDayKey(at)
  const rule = ruleOf(data, input.ruleId)
  const sceneId = rule?.sceneId ?? input.sceneId ?? 'custom'
  const title = rule?.title ?? (input.title?.trim() || '不文明行为')
  const expectedAction = rule?.expectedAction ?? (input.expectedAction?.trim() || '收拾好')
  const weight = rule?.weight ?? input.weight ?? 1
  const windowHours = rule?.repairWindowHours ?? 12
  const childIds = [...new Set(input.childIds)]
  const kind: HabitObservation['kind'] = input.kind === 'civil' ? 'civil' : 'reminder'
  const knownChildren = new Set((data.children ?? []).map((child) => child.id))
  const skipped: HabitRecordSkip[] = []
  const created: HabitObservation[] = []
  const batchId = input.batchId ?? (childIds.length > 1 ? uid('habatch') : undefined)
  const limit = kind === 'civil' ? settings.civilDailyLimit : settings.dailyLimit

  let nextData: AppData = data
  let seed = 0
  for (const childId of childIds) {
    if (!knownChildren.has(childId)) {
      skipped.push({ childId, reason: 'unknown_child' })
      continue
    }
    if (habitDailyUsed(nextData, childId, date, kind) >= limit) {
      skipped.push({ childId, reason: 'daily_limit' })
      continue
    }
    // 防连点：同一孩子 + 同一规则在 30 分钟内重复记录直接合并
    const mergeSince = shiftIso(at, -HABIT_LIMITS.mergeMinutes * MINUTE)
    const duplicated = (nextData.habitObservations ?? []).some(
      (observation) =>
        observation.childId === childId &&
        observation.kind === kind &&
        habitRuleKey(observation) === habitRuleKey({ ruleId: input.ruleId, sceneId }) &&
        observation.at >= mergeSince &&
        observation.status !== 'revoked'
    )
    if (duplicated) {
      skipped.push({ childId, reason: 'duplicate' })
      continue
    }
    seed += 1
    const observation = buildHabitObservation({
      id: input.idFactory ? input.idFactory(seed) : undefined,
      childId,
      rule,
      kind,
      sceneId,
      title,
      expectedAction,
      weight,
      at,
      location: input.location,
      note: input.note,
      photoName: input.photoName,
      batchId,
      childVisible: input.childVisible,
      source: input.source,
      clientOpId: input.clientOpId,
      windowHours
    })
    created.push(observation)
    nextData = {
      ...nextData,
      habitObservations: [...(nextData.habitObservations ?? []), observation]
    }
  }

  return { data: nextData, created, skipped, batchId }
}

function patchObservation(
  data: AppData,
  observation: HabitObservation,
  patch: Partial<HabitObservation>
): AppData {
  const next: HabitObservation = { ...observation, ...patch, updatedAt: patch.updatedAt ?? nowISO() }
  return {
    ...data,
    habitObservations: (data.habitObservations ?? []).map((item) =>
      item.id === observation.id ? next : item
    )
  }
}

function minutesSince(at: string, now: string): number {
  return (new Date(now).getTime() - new Date(at).getTime()) / MINUTE
}

function deductionAdjustment(
  observation: HabitObservation,
  amount: number,
  at: string,
  prefix: string
): MedalAdjustment {
  return {
    id: uid('adjust'),
    childId: observation.childId,
    amount,
    reason: `${prefix}·${observation.title}`,
    at,
    by: 'system',
    date: observation.date,
    kind: amount < 0 ? 'habit' : 'habit_refund',
    habitObservationId: observation.id,
    ...(amount >= 0 && observation.deductionId ? { refundOf: observation.deductionId } : {})
  }
}

export interface HabitActionResult {
  data: AppData
  /** 本次改动的记录（用于 UI 提示与乐观更新） */
  observation?: HabitObservation
  /** 本次产生的勋章调整（扣减为负、退回为正） */
  adjustment?: MedalAdjustment
  /** 未能执行的原因 */
  reason?:
    | 'not_found'
    | 'invalid_status'
    | 'outside_cooloff'
    | 'makeup_window_over'
    | 'makeup_quota_exhausted'
}

/** 孩子点「我修好了」；自证即通过关闭时转待确认 */
export function repairHabitByChild(
  data: AppData,
  observationId: string,
  at = nowISO()
): HabitActionResult {
  const observation = (data.habitObservations ?? []).find((item) => item.id === observationId)
  if (!observation) return { data, reason: 'not_found' }
  if (!isSettleable(observation)) return { data, reason: 'invalid_status' }
  const settings = habitSettings(data)
  const status: HabitObservationStatus = settings.autoApproveProof ? 'repaired' : 'pending_confirm'
  const next = patchObservation(data, observation, {
    status,
    repairedAt: at,
    repairedBy: 'child'
  })
  return { data: next, observation: { ...observation, status, repairedAt: at, repairedBy: 'child' } }
}

/**
 * 手机端乐观更新：只算"孩子自证修复"这一步的字段变化，不依赖完整 AppData。
 * 与 repairHabitByChild 保持同一口径（含自证即通过开关）。
 */
export function childRepairPatch(
  observation: HabitObservation,
  at: string,
  autoApprove: boolean
): HabitObservation | null {
  if (!isSettleable(observation)) return null
  return {
    ...observation,
    status: autoApprove ? 'repaired' : 'pending_confirm',
    repairedAt: at,
    repairedBy: 'child',
    updatedAt: at
  }
}

/** 超时之后仍可补修：7 天内修好，写一条等额退回；每周最多 3 次 */
export function repairExpiredHabit(
  data: AppData,
  observationId: string,
  at = nowISO()
): HabitActionResult {
  const observation = (data.habitObservations ?? []).find((item) => item.id === observationId)
  if (!observation) return { data, reason: 'not_found' }
  if (observation.status !== 'expired_deducted') return { data, reason: 'invalid_status' }
  const deadline = new Date(observation.repairDeadline).getTime()
  if (new Date(at).getTime() - deadline > HABIT_LIMITS.makeupWindowDays * DAY) {
    return { data, reason: 'makeup_window_over' }
  }
  const refundAmount = Math.abs(observation.actualDeducted ?? 0)
  // 余额不足未扣章时无需退回，也不占用每周补修退回次数
  if (refundAmount > 0) {
    const windowStart = shiftIso(at, -HABIT_LIMITS.makeupWindowDays * DAY)
    const makeupCount = (data.medalAdjustments ?? []).filter(
      (item) =>
        item.childId === observation.childId && item.kind === 'habit_refund' && item.at >= windowStart
    ).length
    if (makeupCount >= HABIT_LIMITS.makeupRefundWeeklyCap) {
      return { data, reason: 'makeup_quota_exhausted' }
    }
  }
  let next = patchObservation(data, observation, {
    status: 'repaired',
    repairedAt: at,
    repairedBy: 'child'
  })
  let adjustment: MedalAdjustment | undefined
  if (refundAmount > 0) {
    adjustment = deductionAdjustment(observation, refundAmount, at, '补修退回')
    next = { ...next, medalAdjustments: [...(next.medalAdjustments ?? []), adjustment] }
  }
  const observationNext: HabitObservation = {
    ...observation,
    status: 'repaired',
    repairedAt: at,
    repairedBy: 'child'
  }
  return { data: next, observation: observationNext, adjustment }
}

/** 家长确认修好（pending_confirm / pending_help 都走这里） */
export function confirmHabitRepair(
  data: AppData,
  observationId: string,
  by: 'parent' | 'child' = 'parent',
  at = nowISO()
): HabitActionResult {
  const observation = (data.habitObservations ?? []).find((item) => item.id === observationId)
  if (!observation) return { data, reason: 'not_found' }
  if (observation.status !== 'pending_confirm' && observation.status !== 'pending_help') {
    return { data, reason: 'invalid_status' }
  }
  const next = patchObservation(data, observation, {
    status: 'repaired',
    repairedAt: at,
    repairedBy: by
  })
  return { data: next, observation: { ...observation, status: 'repaired' } }
}

/** 家长否定自证，退回待修复 */
export function rejectHabitProof(
  data: AppData,
  observationId: string,
  at = nowISO()
): HabitActionResult {
  const observation = (data.habitObservations ?? []).find((item) => item.id === observationId)
  if (!observation) return { data, reason: 'not_found' }
  if (observation.status !== 'pending_confirm') return { data, reason: 'invalid_status' }
  const next = patchObservation(data, observation, {
    status: 'pending_repair',
    repairedAt: undefined,
    repairedBy: undefined,
    updatedAt: at
  })
  return { data: next, observation: { ...observation, status: 'pending_repair' } }
}

/** 孩子「这个我弄不了」：暂停结算，等家长一起处理 */
export function requestHabitHelp(
  data: AppData,
  observationId: string,
  at = nowISO()
): HabitActionResult {
  const observation = (data.habitObservations ?? []).find((item) => item.id === observationId)
  if (!observation) return { data, reason: 'not_found' }
  if (!isSettleable(observation)) return { data, reason: 'invalid_status' }
  const next = patchObservation(data, observation, { status: 'pending_help', updatedAt: at })
  return { data: next, observation: { ...observation, status: 'pending_help' } }
}

/** 孩子「我再试试」：从等家长一起弄退回待收拾，结算口径不变 */
export function retryHabit(
  data: AppData,
  observationId: string,
  at = nowISO()
): HabitActionResult {
  const observation = (data.habitObservations ?? []).find((item) => item.id === observationId)
  if (!observation) return { data, reason: 'not_found' }
  if (observation.status !== 'pending_help') return { data, reason: 'invalid_status' }
  const next = patchObservation(data, observation, {
    status: 'pending_repair',
    repairedAt: undefined,
    repairedBy: undefined,
    updatedAt: at
  })
  return { data: next, observation: { ...observation, status: 'pending_repair' } }
}

/** 孩子「我觉得不是我的」：家长裁定，3 天未裁定自动免除 */
export function disputeHabit(
  data: AppData,
  observationId: string,
  at = nowISO()
): HabitActionResult {
  const observation = (data.habitObservations ?? []).find((item) => item.id === observationId)
  if (!observation) return { data, reason: 'not_found' }
  if (!isSettleable(observation)) return { data, reason: 'invalid_status' }
  const next = patchObservation(data, observation, { status: 'disputed', updatedAt: at })
  return { data: next, observation: { ...observation, status: 'disputed' } }
}

export function resolveHabitDispute(
  data: AppData,
  observationId: string,
  decision: 'keep' | 'excuse',
  at = nowISO()
): HabitActionResult {
  const observation = (data.habitObservations ?? []).find((item) => item.id === observationId)
  if (!observation) return { data, reason: 'not_found' }
  if (observation.status !== 'disputed') return { data, reason: 'invalid_status' }
  if (decision === 'keep') {
    const next = patchObservation(data, observation, {
      status: 'pending_repair',
      updatedAt: at
    })
    return { data: next, observation: { ...observation, status: 'pending_repair' } }
  }
  return excuseHabit(data, observationId, at)
}

/** 家长「这次不算」：状态转免除，若已扣过章则等额退回 */
export function excuseHabit(
  data: AppData,
  observationId: string,
  at = nowISO()
): HabitActionResult {
  const observation = (data.habitObservations ?? []).find((item) => item.id === observationId)
  if (!observation) return { data, reason: 'not_found' }
  if (
    observation.status === 'revoked' ||
    observation.status === 'excused' ||
    observation.status === 'logged'
  ) {
    return { data, reason: 'invalid_status' }
  }
  const refundAmount =
    observation.status === 'expired_deducted' ? Math.abs(observation.actualDeducted ?? 0) : 0
  let next = patchObservation(data, observation, { status: 'excused', updatedAt: at })
  let adjustment: MedalAdjustment | undefined
  if (refundAmount > 0) {
    adjustment = deductionAdjustment(observation, refundAmount, at, '免除退回')
    next = { ...next, medalAdjustments: [...(next.medalAdjustments ?? []), adjustment] }
  }
  return {
    data: next,
    observation: { ...observation, status: 'excused' },
    adjustment
  }
}

/**
 * 冷静期撤销：记录后 30 分钟内可撤，状态转 revoked，不计入任何统计。
 * 已结算的记录也允许撤销，但会写一条退回，避免"撤了记录、章却扣着"。
 */
export function revokeHabit(
  data: AppData,
  observationId: string,
  at = nowISO()
): HabitActionResult {
  const observation = (data.habitObservations ?? []).find((item) => item.id === observationId)
  if (!observation) return { data, reason: 'not_found' }
  if (observation.status === 'revoked') return { data, reason: 'invalid_status' }
  const settled = observation.status === 'expired_deducted'
  if (!settled && minutesSince(observation.at, at) > HABIT_LIMITS.cooloffMinutes) {
    return { data, reason: 'outside_cooloff' }
  }
  const refundAmount = settled ? Math.abs(observation.actualDeducted ?? 0) : 0
  let next = patchObservation(data, observation, {
    status: 'revoked',
    updatedAt: at
  })
  let adjustment: MedalAdjustment | undefined
  if (refundAmount > 0) {
    adjustment = deductionAdjustment(observation, refundAmount, at, '撤销退回')
    next = { ...next, medalAdjustments: [...(next.medalAdjustments ?? []), adjustment] }
  }
  return { data: next, observation: { ...observation, status: 'revoked' }, adjustment }
}

/** 整批撤销：一次多选生成的全部记录，仍受 30 分钟冷静期约束 */
export function revokeHabitBatch(
  data: AppData,
  batchId: string,
  at = nowISO()
): { data: AppData; revoked: HabitObservation[]; adjustments: MedalAdjustment[]; blocked: string[] } {
  let next = data
  const revoked: HabitObservation[] = []
  const adjustments: MedalAdjustment[] = []
  const blocked: string[] = []
  for (const observation of (data.habitObservations ?? []).filter((item) => item.batchId === batchId)) {
    const result = revokeHabit(next, observation.id, at)
    if (result.reason) {
      blocked.push(observation.id)
      continue
    }
    next = result.data
    if (result.observation) revoked.push(result.observation)
    if (result.adjustment) adjustments.push(result.adjustment)
  }
  return { data: next, revoked, adjustments, blocked }
}

export interface HabitSettleOutcome {
  observationId: string
  childId: string
  status: HabitObservationStatus
  /** 实际扣减勋章数，0 表示未扣 */
  deducted: number
  /** 未扣原因：次数未到阈值 / 单规则熔断 / 总量熔断 / 余额不足 */
  reason?: HabitSettleReason
}

export interface HabitSettleResult {
  data: AppData
  outcomes: HabitSettleOutcome[]
  adjustments: MedalAdjustment[]
}

/**
 * 到期结算：按 PRD 8.4 判定。只处理 pending_repair 的提醒记录，
 * 其余状态（含 pending_help / disputed / pending_confirm）一律跳过。
 */
export function settleHabitObservations(data: AppData, at = nowISO()): HabitSettleResult {
  const settings = habitSettings(data)
  if (!settings.enabled) return { data, outcomes: [], adjustments: [] }
  let next = data
  const outcomes: HabitSettleOutcome[] = []
  const adjustments: MedalAdjustment[] = []
  const windowStart = shiftIso(at, -HABIT_LIMITS.repeatWindowDays * DAY)

  const due = (data.habitObservations ?? []).filter(
    (observation) => isSettleable(observation) && observation.repairDeadline <= at
  )

  for (const observation of due) {
    const rule = ruleOf(next, observation.ruleId)
    const threshold = Math.max(1, Math.min(9, rule?.repeatThreshold ?? 3))
    const key = habitRuleKey(observation)

    // count = 该孩子 + 该规则 最近 7 天内的记录数（撤销与免除不算）
    const count = (next.habitObservations ?? []).filter(
      (item) =>
        item.childId === observation.childId &&
        item.kind === 'reminder' &&
        habitRuleKey(item) === key &&
        item.at >= windowStart &&
        item.status !== 'revoked' &&
        item.status !== 'excused' &&
        item.status !== 'logged'
    ).length

    if (count < threshold) {
      next = patchObservation(next, observation, {
        status: 'expired_no_deduct',
        settleReason: 'below_threshold',
        updatedAt: at
      })
      outcomes.push({
        observationId: observation.id,
        childId: observation.childId,
        status: 'expired_no_deduct',
        deducted: 0,
        reason: 'below_threshold'
      })
      continue
    }

    // 单规则熔断：该规则 7 天内已扣次数 ≥ 2
    const ruleDeducted = (next.habitObservations ?? []).filter(
      (item) =>
        item.childId === observation.childId &&
        item.kind === 'reminder' &&
        habitRuleKey(item) === key &&
        item.status === 'expired_deducted' &&
        item.at >= windowStart
    ).length
    if (ruleDeducted >= HABIT_LIMITS.singleRuleDeductCap) {
      next = patchObservation(next, observation, {
        status: 'expired_no_deduct',
        settleReason: 'rule_capped',
        updatedAt: at
      })
      outcomes.push({
        observationId: observation.id,
        childId: observation.childId,
        status: 'expired_no_deduct',
        deducted: 0,
        reason: 'rule_capped'
      })
      continue
    }

    // 总量熔断：该孩子 7 天内习惯扣章累计 ≥ 5 枚
    const totalDeducted = (next.habitObservations ?? []).filter(
      (item) =>
        item.childId === observation.childId &&
        item.kind === 'reminder' &&
        item.status === 'expired_deducted' &&
        item.at >= windowStart
    ).reduce((sum, item) => sum + Math.abs(item.actualDeducted ?? 0), 0)
    if (totalDeducted >= HABIT_LIMITS.totalDeductCap) {
      next = patchObservation(next, observation, {
        status: 'expired_no_deduct',
        settleReason: 'total_capped',
        updatedAt: at
      })
      outcomes.push({
        observationId: observation.id,
        childId: observation.childId,
        status: 'expired_no_deduct',
        deducted: 0,
        reason: 'total_capped'
      })
      continue
    }

    const want = Math.max(1, Math.min(99, rule?.deductMedals ?? observation.weight))
    const balance = Math.max(0, habitMedalBalance(next, observation.childId))
    // 余额不足时扣到 0：状态仍记已扣，只是实际扣减数为 0（PRD 8.4）
    if (balance <= 0) {
      next = patchObservation(next, observation, {
        status: 'expired_deducted',
        actualDeducted: 0,
        settleReason: 'no_balance',
        updatedAt: at
      })
      outcomes.push({
        observationId: observation.id,
        childId: observation.childId,
        status: 'expired_deducted',
        deducted: 0,
        reason: 'no_balance'
      })
      continue
    }
    // 总量上限也要兜住单次扣减，避免 4 → 6 这类越界
    const allowedByCap = HABIT_LIMITS.totalDeductCap - totalDeducted
    const actual = Math.min(want, allowedByCap, balance)
    if (actual <= 0) {
      next = patchObservation(next, observation, {
        status: 'expired_no_deduct',
        settleReason: 'total_capped',
        updatedAt: at
      })
      outcomes.push({
        observationId: observation.id,
        childId: observation.childId,
        status: 'expired_no_deduct',
        deducted: 0,
        reason: 'total_capped'
      })
      continue
    }
    const adjustment = deductionAdjustment(observation, -actual, at, '习惯提醒')
    next = patchObservation(next, observation, {
      status: 'expired_deducted',
      actualDeducted: actual,
      deductionId: adjustment?.id,
      updatedAt: at
    })
    if (adjustment) {
      adjustments.push(adjustment)
      next = { ...next, medalAdjustments: [...(next.medalAdjustments ?? []), adjustment] }
    }
    outcomes.push({
      observationId: observation.id,
      childId: observation.childId,
      status: 'expired_deducted',
      deducted: actual
    })
  }

  return { data: next, outcomes, adjustments }
}

/** 孩子的"我觉得不是我的"超过 3 天未裁定，自动免除 */
export function autoExcuseStaleDisputes(
  data: AppData,
  at = nowISO()
): { data: AppData; excused: string[] } {
  let next = data
  const excused: string[] = []
  for (const observation of data.habitObservations ?? []) {
    if (observation.status !== 'disputed') continue
    if (new Date(at).getTime() - new Date(observation.at).getTime() < HABIT_LIMITS.autoExcuseDisputeHours * HOUR) {
      continue
    }
    const result = excuseHabit(next, observation.id, at)
    if (result.reason) continue
    next = result.data
    excused.push(observation.id)
  }
  return { data: next, excused }
}

export interface HabitWeekReport {
  childId: string | 'all'
  from: string
  to: string
  /** 提醒记录数（含撤销与免除，便于家长自查冲动记录） */
  total: number
  pending: number
  repaired: number
  expiredDeducted: number
  expiredNoDeduct: number
  revoked: number
  excused: number
  /** 孩子出口单独统计：协同处理与孩子异议 */
  needsHelp: number
  disputed: number
  /** 本周实际扣掉的勋章总数 */
  deducted: number
  civil: number
  /** 修复率 = repaired / (repaired + expired_*) */
  repairRate: number
  topScenes: Array<{ sceneId: string; title: string; count: number }>
  /** 真熔断：单条规则 7 天扣满 2 次后停止扣章 */
  ruleCapped: boolean
  /** 真熔断：该孩子 7 天习惯扣章累计满 5 枚后停止扣章 */
  totalCapped: boolean
  /** 勋章余额不足，超时也扣不出章 */
  noBalance: boolean
  /** 超时但因 7 天内次数没到门槛而未扣章的条数（不算保护，仅作说明） */
  belowThreshold: number
}

export function habitWeekReport(
  data: HabitObservationSource,
  options: { childId?: string; at?: string; days?: number } = {}
): HabitWeekReport {
  const at = options.at ?? nowISO()
  const days = options.days ?? 7
  const from = shiftIso(at, -days * DAY)
  const childId = options.childId ?? 'all'
  const rows = (data.habitObservations ?? []).filter(
    (observation) => observation.at >= from && (childId === 'all' || observation.childId === childId)
  )
  const reminders = rows.filter((row) => row.kind === 'reminder')
  const repaired = reminders.filter((row) => row.status === 'repaired').length
  const expiredDeducted = reminders.filter((row) => row.status === 'expired_deducted').length
  const expiredNoDeduct = reminders.filter((row) => row.status === 'expired_no_deduct').length
  const settled = repaired + expiredDeducted + expiredNoDeduct
  const sceneMap = new Map<string, { title: string; count: number }>()
  for (const row of reminders) {
    const entry = sceneMap.get(row.sceneId) ?? { title: row.title, count: 0 }
    entry.count += 1
    sceneMap.set(row.sceneId, entry)
  }
  const topScenes = [...sceneMap.entries()]
    .map(([sceneId, value]) => ({ sceneId, title: value.title, count: value.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
  return {
    childId,
    from,
    to: at,
    total: reminders.length,
    pending: reminders.filter((row) => row.status === 'pending_repair').length,
    repaired,
    expiredDeducted,
    expiredNoDeduct,
    revoked: reminders.filter((row) => row.status === 'revoked').length,
    excused: reminders.filter((row) => row.status === 'excused').length,
    needsHelp: reminders.filter((row) => row.status === 'pending_help').length,
    disputed: reminders.filter((row) => row.status === 'disputed').length,
    deducted: reminders
      .filter((row) => row.status === 'expired_deducted')
      .reduce((sum, row) => sum + Math.abs(row.actualDeducted ?? 0), 0),
    civil: rows.filter((row) => row.kind === 'civil').length,
    repairRate: settled === 0 ? 0 : repaired / settled,
    topScenes,
    // 只有真熔断/余额不足才算"已触发保护"；次数没到门槛的 below_threshold 不在此列
    ruleCapped: reminders.some(
      (row) => row.status === 'expired_no_deduct' && row.settleReason === 'rule_capped'
    ),
    totalCapped: reminders.some(
      (row) => row.status === 'expired_no_deduct' && row.settleReason === 'total_capped'
    ),
    noBalance: reminders.some(
      (row) => row.status === 'expired_deducted' && row.settleReason === 'no_balance'
    ),
    belowThreshold: reminders.filter(
      (row) => row.status === 'expired_no_deduct' && row.settleReason === 'below_threshold'
    ).length
  }
}

/** 孩子端"习惯小清单"：只给本人可见的待修复项，按最晚期限排序 */
export function habitChecklist(
  data: AppData,
  childId: string,
  at = nowISO()
): HabitObservation[] {
  return (data.habitObservations ?? [])
    .filter(
      (observation) =>
        observation.childId === childId &&
        observation.kind === 'reminder' &&
        observation.childVisible !== false &&
        observation.status === 'pending_repair' &&
        observation.repairDeadline > at
    )
    .sort((a, b) => a.repairDeadline.localeCompare(b.repairDeadline))
}

/** 今日汇总卡：今日记录 N 条 / 待修复 M 项 */
export function habitTodaySummary(
  data: HabitObservationSource,
  date = todayKey()
): { recorded: number; pending: number; civil: number } {
  const rows = (data.habitObservations ?? []).filter(
    (observation) => habitObservationDay(observation) === date
  )
  return {
    recorded: rows.filter((row) => row.kind === 'reminder' && row.status !== 'revoked').length,
    pending: (data.habitObservations ?? []).filter(
      (row) => row.kind === 'reminder' && row.status === 'pending_repair'
    ).length,
    civil: rows.filter((row) => row.kind === 'civil').length
  }
}

/** 文明瞬间累计次数，用于里程碑勋章判定 */
export function civilCount(data: HabitObservationSource, childId: string): number {
  return (data.habitObservations ?? []).filter(
    (observation) => observation.childId === childId && observation.kind === 'civil'
  ).length
}

/** 某孩子当前可用的公约规则（家庭共用 + 本人专属，已启用的） */
export function rulesForChild(data: AppData, childId: string): HabitRule[] {
  return (data.habitRules ?? [])
    .filter((rule) => rule.enabled && (!rule.childId || rule.childId === childId))
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.createdAt.localeCompare(b.createdAt))
}

/** 供 UI 判断某个孩子的 chip 是否可点 */
export function habitCanRecord(data: AppData, childId: string, date = todayKey()): boolean {
  const settings = habitSettings(data)
  return settings.enabled && habitDailyUsed(data, childId, date) < settings.dailyLimit
}
