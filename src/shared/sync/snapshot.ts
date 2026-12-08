import type { AppData } from '../types'
import { habitSettings, isClosedHabitStatus } from '../habits'
import type {
  SyncManifest,
  SyncMeta,
  SyncPartName,
  SyncParts,
  SyncPartPayload
} from './types'
import { SYNC_PART_NAMES } from './types'

const DAY_MS = 24 * 60 * 60 * 1000
const CHECKIN_DAYS = 60
const LEDGER_DAYS = 90
const AWARD_DAYS = 183

function dateKeyBefore(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString().slice(0, 10)
}

function isoBefore(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString()
}

/** FNV-1a 32 位哈希，稳定、够短，用于分区 ETag */
export function hashText(text: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return `${(hash >>> 0).toString(16)}-${text.length.toString(36)}`
}

export function hashValue(value: unknown): string {
  return hashText(JSON.stringify(value))
}

function buildMeta(data: AppData): SyncMeta {
  return {
    children: data.children ?? [],
    activities: data.activities ?? [],
    goals: data.goals ?? [],
    rules: data.rules ?? [],
    rewards: data.rewards ?? [],
    settings: {
      checkin: data.settings.checkin,
      redeem: data.settings.redeem,
      epic: data.settings.epic,
      display: { holidays: data.settings.display?.holidays ?? [] }
    },
    hasParentPin: Boolean(data.settings.parentPin),
    activeChildId: data.activeChildId
  }
}

export function buildPart(data: AppData, name: SyncPartName): SyncPartPayload {
  if (name === 'meta') return buildMeta(data)
  if (name === 'checkins') {
    const since = dateKeyBefore(CHECKIN_DAYS)
    return (data.checkins ?? []).filter((item) => item.date >= since)
  }
  if (name === 'ledger') {
    const since = dateKeyBefore(LEDGER_DAYS)
    return {
      entries: (data.ledger ?? []).filter((item) => item.date >= since),
      allowances: data.ledgerAllowances ?? []
    }
  }
  if (name === 'awards') {
    const since = dateKeyBefore(AWARD_DAYS)
    return (data.awards ?? []).filter((item) => item.date >= since)
  }
  if (name === 'redemptions') {
    const since = dateKeyBefore(AWARD_DAYS)
    return (data.redemptions ?? []).filter((item) => item.date >= since)
  }
  if (name === 'timers') {
    const since = isoBefore(2)
    return (data.timers ?? [])
      .filter(
        (timer) =>
          timer.status === 'running' || (!!timer.endedAt && timer.endedAt >= since)
      )
      .sort((a, b) => a.endsAt.localeCompare(b.endsAt))
  }
  if (name === 'study') {
    const homeworkSince = dateKeyBefore(180)
    const scoreSince = dateKeyBefore(365)
    const reviewSince = isoBefore(365)
    return {
      homework: (data.studyHomework ?? []).filter((item) => item.date >= homeworkSince),
      scores: (data.studyScores ?? []).filter((item) => item.date >= scoreSince),
      knowledge: data.studyKnowledge ?? [],
      // 只下发作业点评/解读，且隐藏过的不再出现在手机端
      insights: (data.insights ?? [])
        .filter(
          (item) =>
            (item.kind === 'studyReview' || item.kind === 'studyBrief') &&
            !item.dismissed &&
            (!item.at || item.at >= reviewSince)
        )
        .sort((a, b) => a.at.localeCompare(b.at))
        .slice(-200)
    }
  }
  if (name === 'habits') {
    const since = isoBefore(30)
    return {
      rules: data.habitRules ?? [],
      settings: habitSettings(data),
      observations: (data.habitObservations ?? [])
        .filter((item) => item.at >= since || !isClosedHabitStatus(item.status))
        .sort((a, b) => b.at.localeCompare(a.at))
    }
  }
  const since = isoBefore(AWARD_DAYS)
  return (data.medalAdjustments ?? []).filter((item) => !item.at || item.at >= since)
}

export function buildManifest(data: AppData): SyncManifest {
  const parts = {} as Record<SyncPartName, string>
  for (const name of SYNC_PART_NAMES) {
    parts[name] = hashValue(buildPart(data, name))
  }
  return {
    rev: hashValue(parts),
    generatedAt: new Date().toISOString(),
    parts
  }
}

export function buildAllParts(data: AppData): SyncParts {
  return {
    meta: buildPart(data, 'meta') as SyncParts['meta'],
    checkins: buildPart(data, 'checkins') as SyncParts['checkins'],
    ledger: buildPart(data, 'ledger') as SyncParts['ledger'],
    awards: buildPart(data, 'awards') as SyncParts['awards'],
    redemptions: buildPart(data, 'redemptions') as SyncParts['redemptions'],
    medalAdjustments: buildPart(data, 'medalAdjustments') as SyncParts['medalAdjustments'],
    timers: buildPart(data, 'timers') as SyncParts['timers'],
    study: buildPart(data, 'study') as SyncParts['study'],
    habits: buildPart(data, 'habits') as SyncParts['habits']
  }
}
