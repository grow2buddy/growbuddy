import type { AppData, BadgeAward } from '@shared/types'
import type {
  ChildStage,
  EpicChapter,
  EpicEnrollment,
  EpicPack,
  EpicPlayResult,
  EpicStage,
  EpicStageRecord,
  EpicTitle,
  EpicWork
} from '@shared/epic'
import { balanceOf } from '../badges'
import { nowISO, todayKey, uid } from '../date'
import { advanceEpicGoals } from '../goals'
import {
  hardwareAvailability,
  hardwareChapters,
  hardwareIndependentCount,
  hardwareRequiredStageIds,
  isHardwarePack
} from '../hardware/progress'

/** 史诗关卡首次通关奖励的勋章数 */
export const EPIC_STAGE_MEDALS = 1

/** 学段从低到高，用于推荐与筛选 */
export const STAGE_ORDER: ChildStage[] = ['lower', 'middle', 'upper', 'junior']

export const STAGE_LABELS: Record<ChildStage, string> = {
  lower: '小学低年级',
  middle: '小学中年级',
  upper: '小学高年级',
  junior: '初中'
}

export function stageById(pack: EpicPack): Map<string, EpicStage> {
  return new Map(pack.stages.map((stage) => [stage.id, stage]))
}

/** 游戏史诗按学段筛选；实物史诗所有孩子共用同一关卡池 */
export function stagesForBand(pack: EpicPack, band: ChildStage): EpicStage[] {
  if (isHardwarePack(pack)) return pack.stages
  return pack.stages.filter((stage) => stage.ageBands.includes(band))
}

export function chaptersForBand(
  pack: EpicPack,
  band: ChildStage,
  completed?: Set<string>,
  records: EpicStageRecord[] = []
): EpicChapter[] {
  if (isHardwarePack(pack)) return hardwareChapters(pack, completed ?? new Set(), records)
  const requiredDone = completed
    ? requiredStageIds(pack, band).filter((id) => completed.has(id)).length
    : 0
  const allowed = new Set(
    stagesForBand(pack, band)
      .filter((stage) => !stage.hidden || isHiddenUnlocked(stage, requiredDone))
      .map((stage) => stage.id)
  )
  return pack.chapters
    .map((chapter) => ({ ...chapter, stageIds: chapter.stageIds.filter((id) => allowed.has(id)) }))
    .filter((chapter) => chapter.stageIds.length > 0)
}

/** 隐藏关：完成足够多的必做关后才出现在地图上 */
export function isHiddenUnlocked(stage: EpicStage, requiredDone: number): boolean {
  if (!stage.hidden) return true
  return requiredDone >= (stage.unlockAfter ?? 0)
}

export function getEnrollment(
  data: AppData,
  childId: string,
  epicId: string
): EpicEnrollment | undefined {
  return (data.epicEnrollments ?? []).find(
    (item) => item.childId === childId && item.epicId === epicId
  )
}

export function recordsOf(
  data: AppData,
  childId: string,
  epicId: string
): EpicStageRecord[] {
  return (data.epicStageRecords ?? []).filter(
    (item) => item.childId === childId && item.epicId === epicId
  )
}

/** 有亲子任务但还没被家人点亮时，这一关不算完成 */
export function isStageConfirmed(record: EpicStageRecord): boolean {
  return !record.tell || Boolean(record.tell.confirmedAt)
}

/** 孩子已挑战、还在等家人点亮的关卡 */
export function pendingStageIds(
  data: AppData,
  childId: string,
  epicId: string
): Set<string> {
  return new Set(
    recordsOf(data, childId, epicId)
      .filter((item) => !isStageConfirmed(item))
      .map((item) => item.stageId)
  )
}

function confirmedStageIdsFrom(records: EpicStageRecord[]): Set<string> {
  return new Set(records.filter(isStageConfirmed).map((item) => item.stageId))
}

export function completedStageIds(
  data: AppData,
  childId: string,
  epicId: string
): Set<string> {
  return confirmedStageIdsFrom(recordsOf(data, childId, epicId))
}

/** 史诗勋章使用独立规则 id，避免与家长配置的勋章规则冲突 */
export function epicAwardRuleId(epicId: string, stageId: string): string {
  return `epic:${epicId}:${stageId}`
}

export function epicAwardRulePrefix(epicId: string): string {
  return `epic:${epicId}:`
}

/** 某部史诗累计产出的勋章数 */
export function epicMedalsEarned(data: AppData, childId: string, epicId: string): number {
  const prefix = epicAwardRulePrefix(epicId)
  return (data.awards ?? [])
    .filter((award) => award.childId === childId && award.ruleId.startsWith(prefix))
    .reduce((sum, award) => sum + (award.medals ?? 1), 0)
}

/**
 * 解锁状态：同一章内按顺序解锁，上一章必做关全清才开启下一章。
 * 支线关跟随所在章与前序要求，不阻塞后续关卡。
 */
export function availability(
  pack: EpicPack,
  band: ChildStage,
  completed: Set<string>,
  records: EpicStageRecord[] = []
): Map<string, boolean> {
  if (isHardwarePack(pack)) return hardwareAvailability(pack, completed, records)
  const map = new Map<string, boolean>()
  const chapters = chaptersForBand(pack, band, completed)
  const byId = stageById(pack)
  const requiredDone = requiredStageIds(pack, band).filter((id) => completed.has(id)).length
  let prevChapterDone = true
  for (const chapter of chapters) {
    const stages = chapter.stageIds
      .map((id) => byId.get(id))
      .filter((stage): stage is EpicStage => Boolean(stage))
    const reachable = prevChapterDone
    let open = prevChapterDone
    for (const stage of stages) {
      if (stage.hidden) {
        const requiresMet = (stage.requires ?? []).every((id) => completed.has(id))
        map.set(stage.id, isHiddenUnlocked(stage, requiredDone) && requiresMet)
        continue
      }
      if (stage.optional) {
        const requiresMet = (stage.requires ?? []).every((id) => completed.has(id))
        map.set(stage.id, reachable && requiresMet)
        continue
      }
      map.set(stage.id, open)
      if (open && !completed.has(stage.id)) open = false
    }
    prevChapterDone =
      prevChapterDone && stages.filter((stage) => !stage.optional).every((stage) => completed.has(stage.id))
  }
  return map
}

export interface ChapterView {
  chapter: EpicChapter
  stages: EpicStage[]
  done: number
  total: number
  unlocked: boolean
}

export function chapterViews(
  pack: EpicPack,
  band: ChildStage,
  completed: Set<string>,
  records: EpicStageRecord[] = []
): ChapterView[] {
  const byId = stageById(pack)
  const open = availability(pack, band, completed, records)
  return chaptersForBand(pack, band, completed, records).map((chapter) => {
    const stages = chapter.stageIds
      .map((id) => byId.get(id))
      .filter((stage): stage is EpicStage => Boolean(stage))
    const required = stages.filter((stage) => !stage.optional)
    return {
      chapter,
      stages,
      done: required.filter((stage) => completed.has(stage.id)).length,
      total: required.length,
      unlocked: stages.some((stage) => open.get(stage.id))
    }
  })
}

export function chapterDone(chapter: EpicChapter, pack: EpicPack, completed: Set<string>): boolean {
  const byId = stageById(pack)
  const required = chapter.stageIds
    .map((id) => byId.get(id))
    .filter((stage): stage is EpicStage => stage !== undefined && !stage.optional)
  return required.length > 0 && required.every((stage) => completed.has(stage.id))
}

export function requiredStageIds(pack: EpicPack, band: ChildStage): string[] {
  if (isHardwarePack(pack)) return hardwareRequiredStageIds(pack)
  return stagesForBand(pack, band)
    .filter((stage) => !stage.optional)
    .map((stage) => stage.id)
}

export function epicDone(pack: EpicPack, band: ChildStage, completed: Set<string>): boolean {
  const required = requiredStageIds(pack, band)
  return required.length > 0 && required.every((id) => completed.has(id))
}

export interface TitleState {
  title: EpicTitle
  unlocked: boolean
  current: number
  target: number
}

/** 称号进度：解锁状态写进勋章墙，未解锁显示剪影与进度 */
export function titleStates(
  pack: EpicPack,
  band: ChildStage,
  completed: Set<string>,
  records: EpicStageRecord[] = []
): TitleState[] {
  const byId = stageById(pack)
  const done = epicDone(pack, band, completed)
  // 带上 completed：隐藏章节（支线）解锁后它的称号才该出现，否则永远算不出来
  const chapterIds = new Set(chaptersForBand(pack, band, completed, records).map((chapter) => chapter.id))
  const fusionIds = stagesForBand(pack, band)
    .filter((stage) => stage.kind === 'fusion')
    .map((stage) => stage.id)
  const titles = pack.titles.filter((title) => {
    const condition = title.condition
    if (condition.type === 'chapterDone') return chapterIds.has(condition.chapterId)
    if (condition.type === 'fusionDone') return fusionIds.length > 0
    return true
  })
  return titles.map((title) => {
    const condition = title.condition
    if (condition.type === 'stageCount') {
      const currentCount = isHardwarePack(pack)
        ? requiredStageIds(pack, band).filter((id) => completed.has(id)).length
        : completed.size
      return {
        title,
        unlocked: currentCount >= condition.value,
        current: Math.min(currentCount, condition.value),
        target: condition.value
      }
    }
    if (condition.type === 'independentCount') {
      const current = hardwareIndependentCount(records)
      return {
        title,
        unlocked: current >= condition.value,
        current: Math.min(current, condition.value),
        target: condition.value
      }
    }
    if (condition.type === 'stageSet') {
      const current = condition.stageIds.filter((id) => completed.has(id)).length
      return {
        title,
        unlocked: current === condition.stageIds.length,
        current,
        target: condition.stageIds.length
      }
    }
    if (condition.type === 'chapterDone') {
      const chapter = pack.chapters.find((item) => item.id === condition.chapterId)
      const bandStages = stagesForBand(pack, band)
      const required = chapter
        ? bandStages.filter((stage) => stage.chapterId === chapter.id && !stage.optional)
        : []
      const doneCount = required.filter((stage) => completed.has(stage.id)).length
      return {
        title,
        unlocked: required.length > 0 && doneCount === required.length,
        current: doneCount,
        target: required.length
      }
    }
    if (condition.type === 'fusionDone') {
      const doneCount = fusionIds.filter((id) => completed.has(id)).length
      return {
        title,
        unlocked: fusionIds.length > 0 && doneCount === fusionIds.length,
        current: doneCount,
        target: fusionIds.length
      }
    }
    const required = requiredStageIds(pack, band)
    const doneCount = required.filter((id) => completed.has(id)).length
    return { title, unlocked: done, current: doneCount, target: required.length }
  })
}

/** 开营：写入学段快照，已开营则原样返回 */
export function startEpicInData(
  data: AppData,
  childId: string,
  epicId: string,
  band: ChildStage
): AppData {
  if (getEnrollment(data, childId, epicId)) return data
  const enrollment: EpicEnrollment = {
    id: uid('epic'),
    childId,
    epicId,
    stageBand: band,
    startedAt: nowISO(),
    titles: [],
    collectibles: []
  }
  return { ...data, epicEnrollments: [...(data.epicEnrollments ?? []), enrollment] }
}

export interface CompleteStageInput {
  childId: string
  epicId: string
  stage: EpicStage
  band: ChildStage
  play: EpicPlayResult
  work?: EpicWork
  assist?: EpicStageRecord['assist']
  hw?: EpicStageRecord['hw']
  /** 脱稿背诵的语音评测结果（默认自动测评） */
  recite?: EpicStageRecord['recite']
  by?: 'child' | 'parent'
  pack: EpicPack
}

/** 发放史诗关卡勋章；已有同一关的奖励时不重复发放 */
function awardEpicStage(
  data: AppData,
  childId: string,
  epicId: string,
  stageId: string,
  at: string
): { awards: BadgeAward[]; medals: number } {
  const awards = data.awards ?? []
  const ruleId = epicAwardRuleId(epicId, stageId)
  if (awards.some((award) => award.childId === childId && award.ruleId === ruleId)) {
    return { awards, medals: 0 }
  }
  return {
    awards: [
      ...awards,
      {
        id: uid('award'),
        childId,
        ruleId,
        date: todayKey(),
        at,
        level: 1,
        medals: EPIC_STAGE_MEDALS
      }
    ],
    medals: EPIC_STAGE_MEDALS
  }
}

/**
 * 只把「已确认」的关卡计入称号、收集品与整部史诗完成度。
 * newlyConfirmed 是本次刚刚被确认的关卡，用来补收集品并判断是否首次完成史诗。
 */
function syncEnrollment(
  data: AppData,
  childId: string,
  epicId: string,
  pack: EpicPack,
  band: ChildStage,
  records: EpicStageRecord[],
  newlyConfirmed?: EpicStage
): { data: AppData; newTitles: EpicTitle[]; epicJustDone: boolean } {
  const confirmed = confirmedStageIdsFrom(records)
  const before = new Set(
    [...confirmed].filter((stageId) => stageId !== newlyConfirmed?.id)
  )
  const wasDone = epicDone(pack, band, before)
  const enrollment: EpicEnrollment =
    getEnrollment(data, childId, epicId) ?? {
      id: uid('epic'),
      childId,
      epicId,
      stageBand: band,
      startedAt: nowISO(),
      titles: [],
      collectibles: []
    }

  const states = titleStates(pack, band, confirmed, records)
  const unlocked = states.filter((state) => state.unlocked).map((state) => state.title)
  const titleIds = new Set([...(enrollment.titles ?? []), ...unlocked.map((title) => title.id)])
  const collectibles = new Set([...(enrollment.collectibles ?? [])])
  if (newlyConfirmed?.collectibleId) collectibles.add(newlyConfirmed.collectibleId)
  const done = epicDone(pack, band, confirmed)
  if (done) collectibles.add(`${epicId}_complete`)

  const justDone = !wasDone && done
  const nextEnrollment: EpicEnrollment = {
    ...enrollment,
    titles: [...titleIds],
    collectibles: [...collectibles],
    completedAt: enrollment.completedAt ?? (justDone ? nowISO() : undefined)
  }
  const enrollments = (data.epicEnrollments ?? []).some(
    (item) => item.id === nextEnrollment.id
  )
    ? (data.epicEnrollments ?? []).map((item) =>
        item.id === nextEnrollment.id ? nextEnrollment : item
      )
    : [...(data.epicEnrollments ?? []), nextEnrollment]

  return {
    data: { ...data, epicEnrollments: enrollments },
    newTitles: unlocked.filter((title) => !(enrollment.titles ?? []).includes(title.id)),
    epicJustDone: justDone
  }
}

/**
 * 记录孩子完成挑战：有亲子任务时先进入「待家人确认」，确认后才算完成并发放勋章。
 * 家长补记（by === 'parent'）没有亲子任务，直接完成并发勋章。
 * 重复通关只更新记录，不重复给收集品与勋章。
 */
export function completeStageInData(
  data: AppData,
  input: CompleteStageInput
): {
  data: AppData
  newTitles: EpicTitle[]
  epicJustDone: boolean
  medals: number
  pendingTell: boolean
} {
  const { childId, epicId, stage, band, play, work, pack } = input
  const records = recordsOf(data, childId, epicId)
  const previous = records.find((item) => item.stageId === stage.id)
  const at = nowISO()
  // 服务端已经按当次 passScore、错字、完整度给出最终结论，客户端不再按 90 分重判。
  const recitePassed = input.recite?.pass === true
  // 打字关由机器判分：打到最后一个字符就算过关，不需要家长再点一次「点亮」
  // 疑难字工坊同理：字拼齐了就是过关，不用家长确认
  // 一封信的抄写 / 自由写也由机器判：写完就是写完；
  // 装信封那一关要交作品，留给家长看一眼成品再点确认
  const verifyPassed =
    stage.game.template === 'typeText' ||
    stage.game.template === 'charWorkshop' ||
    (stage.game.template === 'letterWrite' && stage.verify !== 'gameWork')
  const autoKind: 'recite' | 'verify' | null = recitePassed
    ? 'recite'
    : verifyPassed
      ? 'verify'
      : null
  const alreadyConfirmed = Boolean(previous?.tell?.confirmedAt)
  const autoConfirm = autoKind !== null && !alreadyConfirmed

  const record: EpicStageRecord = {
    id: previous?.id ?? uid('epicrec'),
    childId,
    epicId,
    stageId: stage.id,
    stageTitle: stage.title,
    stageEmoji: stage.emoji,
    date: todayKey(),
    at,
    by: input.by ?? 'child',
    play,
    work,
    assist: input.assist ?? previous?.assist,
    hw: input.hw ?? previous?.hw,
    recite: input.recite ?? previous?.recite,
    // 重玩已确认的关卡时保留原确认状态，不把已点亮的关卡重新变成待确认；
    // 背诵过关则直接点亮，家长包办点亮的批次不会再拖到几周之后。
    tell: previous
      ? autoConfirm
        ? {
            requestedAt: previous.tell?.requestedAt ?? at,
            confirmedAt: at,
            auto: autoKind as 'recite' | 'verify'
          }
        : previous.tell
      : input.by === 'parent'
        ? undefined
        : autoConfirm
          ? { requestedAt: at, confirmedAt: at, auto: autoKind as 'recite' | 'verify' }
          : { requestedAt: at }
  }
  const allRecords = data.epicStageRecords ?? []
  const nextEpicRecords = previous
    ? records.map((item) => (item.id === previous.id ? record : item))
    : [...records, record]
  const nextRecords = previous
    ? allRecords.map((item) => (item.id === previous.id ? record : item))
    : [...allRecords, record]

  // 只有家长补记、背诵过关自动点亮、或已经点亮过的关卡才是「确认完成」，
  // 才计入进度与收集品
  const newlyConfirmed =
    (!previous && input.by === 'parent') || autoConfirm ? stage : undefined
  const progress = syncEnrollment(
    data,
    childId,
    epicId,
    pack,
    band,
    nextEpicRecords,
    newlyConfirmed
  )
  const medal = newlyConfirmed
    ? awardEpicStage(progress.data, childId, epicId, stage.id, at)
    : { awards: progress.data.awards ?? [], medals: 0 }
  // 背诵类目标（boundEpicId='poetry'）靠通关推进，不再只认打卡
  const confirmedData =
    newlyConfirmed && epicId === 'poetry'
      ? (() => {
          const advanced = advanceEpicGoals(progress.data, childId, epicId, todayKey())
          return { ...progress.data, goals: advanced.goals }
        })()
      : progress.data

  return {
    data: {
      ...confirmedData,
      epicStageRecords: nextRecords,
      awards: medal.awards
    },
    newTitles: progress.newTitles,
    epicJustDone: progress.epicJustDone,
    medals: medal.medals,
    pendingTell: Boolean(record.tell && !record.tell.confirmedAt)
  }
}

export interface TellConfirmResult {
  data: AppData
  newTitles: EpicTitle[]
  epicJustDone: boolean
  medals: number
}

/**
 * 家长点亮「讲给家人听」：这一关此刻才算完成，补发勋章并更新称号、收集品与史诗进度。
 * 记录不存在、没有亲子任务或已经点亮时返回 null。
 */
export function confirmTellInData(
  data: AppData,
  recordId: string,
  pack: EpicPack
): TellConfirmResult | null {
  const records = data.epicStageRecords ?? []
  const target = records.find((item) => item.id === recordId)
  if (!target || !target.tell || target.tell.confirmedAt) return null

  const at = nowISO()
  const confirmedRecords = records.map((item) =>
    item.id === recordId
      ? {
          ...item,
          tell: { requestedAt: item.tell?.requestedAt ?? at, confirmedAt: at }
        }
      : item
  )
  const epicRecords = confirmedRecords.filter(
    (item) => item.childId === target.childId && item.epicId === target.epicId
  )
  const stage = stageById(pack).get(target.stageId)
  const band =
    getEnrollment(data, target.childId, target.epicId)?.stageBand ??
    stage?.ageBands[0] ??
    'lower'
  const progress = syncEnrollment(
    data,
    target.childId,
    target.epicId,
    pack,
    band,
    epicRecords,
    stage
  )
  const medal = stage
    ? awardEpicStage(progress.data, target.childId, target.epicId, stage.id, at)
    : { awards: progress.data.awards ?? [], medals: 0 }
  // 家长点亮同样是「确认完成」，绑定该史诗的目标也要推进
  const confirmedData =
    target.epicId === 'poetry'
      ? (() => {
          const advanced = advanceEpicGoals(progress.data, target.childId, target.epicId, todayKey())
          return { ...progress.data, goals: advanced.goals }
        })()
      : progress.data

  return {
    data: {
      ...confirmedData,
      epicStageRecords: confirmedRecords,
      awards: medal.awards
    },
    newTitles: progress.newTitles,
    epicJustDone: progress.epicJustDone,
    medals: medal.medals
  }
}

export interface EpicResetResult {
  data: AppData
  /** 清空的通关关卡数 */
  stages: number
  /** 收回的史诗勋章数 */
  medals: number
}

/**
 * 家长重置一部史诗：清空该孩子的开营记录、关卡记录与亲子任务，并收回该史诗产出的勋章。
 * 其他史诗、普通勋章与家长手动调整都保留；若收回后余额为负，用调整记录把余额补回 0。
 */
export function resetEpicInData(
  data: AppData,
  childId: string,
  epicId: string
): EpicResetResult | null {
  const records = recordsOf(data, childId, epicId)
  const enrollment = getEnrollment(data, childId, epicId)
  const prefix = epicAwardRulePrefix(epicId)
  const awards = (data.awards ?? []).filter(
    (award) => award.childId === childId && award.ruleId.startsWith(prefix)
  )
  if (!enrollment && records.length === 0 && awards.length === 0) return null

  const medals = awards.reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const next: AppData = {
    ...data,
    epicEnrollments: (data.epicEnrollments ?? []).filter(
      (item) => !(item.childId === childId && item.epicId === epicId)
    ),
    epicStageRecords: (data.epicStageRecords ?? []).filter(
      (item) => !(item.childId === childId && item.epicId === epicId)
    ),
    hardwareDrafts: (data.hardwareDrafts ?? []).filter(
      (item) => !(item.childId === childId && item.epicId === epicId)
    ),
    awards: (data.awards ?? []).filter(
      (award) => !(award.childId === childId && award.ruleId.startsWith(prefix))
    )
  }

  const { balance } = balanceOf(next, childId)
  if (balance >= 0) return { data: next, stages: records.length, medals }

  const at = nowISO()
  return {
    data: {
      ...next,
      medalAdjustments: [
        ...(next.medalAdjustments ?? []),
        {
          id: uid('adjust'),
          childId,
          amount: -balance,
          reason: '重置史诗进度，勋章余额回正',
          at,
          by: 'parent' as const
        }
      ]
    },
    stages: records.length,
    medals
  }
}
