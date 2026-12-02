import type {
  EpicChapter,
  EpicPack,
  EpicStage,
  EpicStageRecord
} from '@shared/epic'
import type { HardwareAssist, HardwareDraft } from '@shared/hardware'
import type { AppData } from '@shared/types'
import { nowISO, uid } from '../date'

function confirmed(record: EpicStageRecord): boolean {
  return !record.tell || Boolean(record.tell.confirmedAt)
}

export function isHardwarePack(pack: EpicPack): boolean {
  return pack.track === 'physical'
}

export function hardwareMainStages(pack: EpicPack): EpicStage[] {
  return pack.stages.filter((stage) => !stage.optional && !stage.hardware?.oshw)
}

export function hardwareRequiredStageIds(pack: EpicPack): string[] {
  return hardwareMainStages(pack).map((stage) => stage.id)
}

export function hardwareOshwStageIds(pack: EpicPack): string[] {
  return pack.stages.filter((stage) => Boolean(stage.hardware?.oshw)).map((stage) => stage.id)
}

function firstTryStreak(records: EpicStageRecord[], mainIds: Set<string>): number {
  const ordered = records
    .filter((record) => confirmed(record) && mainIds.has(record.stageId))
    .sort((a, b) =>
      (a.tell?.confirmedAt ?? a.at).localeCompare(b.tell?.confirmedAt ?? b.at)
    )
  let streak = 0
  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    if (ordered[index].play.attempts !== 1) break
    streak += 1
  }
  return streak
}

export function hardwareStageUnlocked(
  pack: EpicPack,
  stage: EpicStage,
  completed: Set<string>,
  records: EpicStageRecord[] = []
): boolean {
  const rules = stage.prerequisites
  const requiredDone = hardwareRequiredStageIds(pack).filter((id) => completed.has(id)).length
  if (stage.hidden && requiredDone < (stage.unlockAfter ?? 0)) return false
  if (!(stage.requires ?? []).every((id) => completed.has(id))) return false
  if (!(rules?.all ?? []).every((id) => completed.has(id))) return false
  if (rules?.any?.length) {
    const count = rules.any.filter((id) => completed.has(id)).length
    if (count < Math.max(1, rules.anyMin ?? 1)) return false
  }
  if (rules?.minCompleted !== undefined && requiredDone < rules.minCompleted) return false
  if (rules?.firstTryStreak) {
    const streak = firstTryStreak(records, new Set(hardwareRequiredStageIds(pack)))
    if (streak < rules.firstTryStreak) return false
  }
  return true
}

export function hardwareAvailability(
  pack: EpicPack,
  completed: Set<string>,
  records: EpicStageRecord[] = []
): Map<string, boolean> {
  return new Map(
    pack.stages.map((stage) => [
      stage.id,
      hardwareStageUnlocked(pack, stage, completed, records)
    ])
  )
}

export function hardwareChapters(
  pack: EpicPack,
  completed: Set<string>,
  records: EpicStageRecord[] = []
): EpicChapter[] {
  const visible = new Set(
    pack.stages
      .filter((stage) => {
        if (!stage.hidden) return true
        return hardwareStageUnlocked(pack, stage, completed, records)
      })
      .map((stage) => stage.id)
  )
  return pack.chapters
    .map((chapter) => ({
      ...chapter,
      stageIds: chapter.stageIds.filter((id) => visible.has(id))
    }))
    .filter((chapter) => chapter.stageIds.length > 0)
}

export function hardwareIndependentCount(records: EpicStageRecord[]): number {
  return new Set(
    records
      .filter(
        (record) =>
          confirmed(record) && record.assist === 'independent' && !record.hw?.noHardware
      )
      .map((record) => record.stageId)
  ).size
}

export function hardwareDraftOf(
  data: AppData,
  childId: string,
  epicId: string,
  stageId: string
): HardwareDraft | undefined {
  return (data.hardwareDrafts ?? []).find(
    (draft) =>
      draft.childId === childId && draft.epicId === epicId && draft.stageId === stageId
  )
}

export function saveHardwareDraftInData(
  data: AppData,
  input: {
    childId: string
    epicId: string
    stageId: string
    assist: HardwareAssist
    mode?: HardwareDraft['mode']
    completedSteps?: number[]
    hintsUsed?: number
    attempts?: number
    safetyConfirmed?: boolean
    parentConfirmed?: boolean
    note?: string
    metrics?: HardwareDraft['metrics']
  }
): { data: AppData; draft: HardwareDraft } {
  const previous = hardwareDraftOf(data, input.childId, input.epicId, input.stageId)
  const draft: HardwareDraft = {
    id: previous?.id ?? uid('hwdraft'),
    childId: input.childId,
    epicId: input.epicId,
    stageId: input.stageId,
    assist: input.assist,
    mode: input.mode ?? previous?.mode ?? 'build',
    completedSteps: input.completedSteps ?? previous?.completedSteps ?? [],
    hintsUsed: Math.max(0, Math.floor(input.hintsUsed ?? previous?.hintsUsed ?? 0)),
    attempts: Math.max(0, Math.floor(input.attempts ?? previous?.attempts ?? 0)),
    safetyConfirmed: input.safetyConfirmed ?? previous?.safetyConfirmed ?? false,
    parentConfirmed: input.parentConfirmed ?? previous?.parentConfirmed ?? false,
    note: input.note ?? previous?.note,
    metrics: input.metrics ?? previous?.metrics,
    updatedAt: nowISO()
  }
  const drafts = data.hardwareDrafts ?? []
  return {
    draft,
    data: {
      ...data,
      hardwareDrafts: previous
        ? drafts.map((item) => (item.id === previous.id ? draft : item))
        : [...drafts, draft]
    }
  }
}

export function clearHardwareDraftInData(
  data: AppData,
  childId: string,
  epicId: string,
  stageId: string
): AppData {
  return {
    ...data,
    hardwareDrafts: (data.hardwareDrafts ?? []).filter(
      (draft) =>
        !(draft.childId === childId && draft.epicId === epicId && draft.stageId === stageId)
    )
  }
}
