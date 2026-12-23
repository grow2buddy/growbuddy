import type { AppData } from '../types'
import { childrenForChannel } from '../childChannels'
import { habitSettings, isClosedHabitStatus } from '../habits'
import { walletBalance, walletBalancesOf } from '../wallets'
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

/** 手机/平板端可见的孩子 id；孩子在该端关掉展示后，相关记录也不再下发 */
function phoneChildIds(data: AppData): Set<string> {
  return new Set(childrenForChannel(data.children ?? [], 'phone').map((child) => child.id))
}

/** 记录级过滤：没有孩子档案的历史数据一律放行，避免老库同步成空 */
function phoneVisible(data: AppData): (childId: string) => boolean {
  const children = data.children ?? []
  if (children.length === 0) return () => true
  const visible = phoneChildIds(data)
  return (childId) => visible.has(childId)
}

function buildMeta(data: AppData): SyncMeta {
  return {
    children: childrenForChannel(data.children ?? [], 'phone'),
    activities: data.activities ?? [],
    goals: data.goals ?? [],
    rules: data.rules ?? [],
    rewards: data.rewards ?? [],
    settings: {
      checkin: data.settings.checkin,
      redeem: data.settings.redeem,
      epic: data.settings.epic,
      display: { holidays: data.settings.display?.holidays ?? [] },
      sprout: data.settings.sprout
    },
    hasParentPin: Boolean(data.settings.parentPin),
    activeChildId: data.activeChildId
  }
}

export function buildPart(data: AppData, name: SyncPartName): SyncPartPayload {
  if (name === 'meta') return buildMeta(data)
  if (name === 'checkins') {
    const since = dateKeyBefore(CHECKIN_DAYS)
    const visible = phoneVisible(data)
    return (data.checkins ?? []).filter((item) => item.date >= since && visible(item.childId))
  }
  if (name === 'ledger') {
    const since = dateKeyBefore(LEDGER_DAYS)
    const visible = phoneVisible(data)
    const wallets = (data.wallets ?? []).filter((item) => !item.archived && visible(item.childId))
    return {
      entries: (data.ledger ?? []).filter((item) => item.date >= since && visible(item.childId)),
      allowances: (data.ledgerAllowances ?? []).filter((item) => visible(item.childId)),
      // 手机端只读钱包/余额/图表；归档钱包不下发，避免占比被 0 值撑开
      wallets,
      // 余额按桌面全量数据推导，不受上面 90 天裁剪影响
      walletSummary: childrenForChannel(data.children ?? [], 'phone').map((child) => {
        const balances: Record<string, number> = {}
        for (const row of walletBalancesOf(data, child.id)) {
          balances[row.wallet.id] = walletBalance(data, row.wallet.id)
        }
        return {
          childId: child.id,
          total: Object.values(balances).reduce((sum, value) => sum + value, 0),
          balances
        }
      })
    }
  }
  if (name === 'awards') {
    const since = dateKeyBefore(AWARD_DAYS)
    const visible = phoneVisible(data)
    return (data.awards ?? []).filter((item) => item.date >= since && visible(item.childId))
  }
  if (name === 'redemptions') {
    const since = dateKeyBefore(AWARD_DAYS)
    const visible = phoneVisible(data)
    return (data.redemptions ?? []).filter((item) => item.date >= since && visible(item.childId))
  }
  if (name === 'timers') {
    const since = isoBefore(2)
    const visible = phoneVisible(data)
    return (data.timers ?? [])
      .filter((timer) => !timer.childId || visible(timer.childId))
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
    const visible = phoneVisible(data)
    return {
      homework: (data.studyHomework ?? []).filter(
        (item) => item.date >= homeworkSince && visible(item.childId)
      ),
      scores: (data.studyScores ?? []).filter(
        (item) => item.date >= scoreSince && visible(item.childId)
      ),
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
        .filter((item) => phoneVisible(data)(item.childId))
        .filter((item) => item.at >= since || !isClosedHabitStatus(item.status))
        .sort((a, b) => b.at.localeCompare(a.at))
    }
  }
  if (name === 'pets') {
    const visible = phoneVisible(data)
    return {
      pets: (data.pets ?? []).filter((item) => visible(item.childId)),
      petDex: (data.petDex ?? []).filter((item) => visible(item.childId)),
      // 手机端只读展示纪念册，下发最近 50 条即可（桌面仍保留全量）
      petMemories: (data.petMemories ?? [])
        .filter((item) => visible(item.childId))
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 50),
      petAdventures: (data.petAdventures ?? []).filter((item) => visible(item.childId))
    }
  }
  if (name === 'voice') {
    const visible = phoneVisible(data)
    return {
      heard: (data.voiceHeard ?? []).filter((item) => visible(item.childId))
    }
  }
  if (name === 'starEnergy') {
    const visible = phoneVisible(data)
    return {
      states: (data.starEnergyStates ?? []).filter((item) => visible(item.childId)),
      logs: (data.starEnergyLogs ?? []).filter((item) => visible(item.childId))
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
    habits: buildPart(data, 'habits') as SyncParts['habits'],
    pets: buildPart(data, 'pets') as SyncParts['pets'],
    voice: buildPart(data, 'voice') as SyncParts['voice'],
    starEnergy: buildPart(data, 'starEnergy') as SyncParts['starEnergy']
  }
}
