import type { AppData, Child, GrowthMetric } from '../../shared/types'
import { childrenForChannel } from '../../shared/childChannels'
import { GROWTH_BUILTIN_METRICS } from '../../shared/growth'
import { habitMedalBalance } from '../../shared/habits'
import { buildChildProfile, slimProfile } from '../../shared/profile'
import type { TvGrowthAward, TvGrowthMetric, TvGrowthMoment, TvGrowthPayload } from '../../shared/tv'
import { dateKeyOf, streakOf } from '../tvcast/board'

const STAGE_LABELS: Record<string, string> = {
  lower: '小学低年级',
  middle: '小学中年级',
  upper: '小学高年级',
  junior: '初中'
}

export type TvMediaUrl = (scope: 'works' | 'recordings', name: string) => string

/** 电视端可用的孩子：把在电视上关掉展示的孩子排除掉 */
function tvChildrenOf(data: AppData): Child[] {
  return childrenForChannel(data.children, 'tv')
}

function resolveChild(data: AppData, childId: string | null): Child | undefined {
  const visible = tvChildrenOf(data)
  return (
    (childId ? visible.find((child) => child.id === childId) : undefined) ??
    visible.find((child) => child.id === data.activeChildId) ??
    visible[0]
  )
}

function metricValue(
  points: TvGrowthMetric['points'],
  unit: string
): { value: number; unit: string; date: string } | undefined {
  const last = points[points.length - 1]
  return last ? { value: last.value, unit, date: last.date } : undefined
}

/** 电视「成长看板」：指标曲线、最新统计、勋章墙与成长瞬间 */
export function buildGrowthPayload(
  data: AppData,
  childId: string | null,
  mediaUrl: TvMediaUrl
): TvGrowthPayload | null {
  const child = resolveChild(data, childId)
  if (!child) return null

  const definitions: GrowthMetric[] = [
    ...GROWTH_BUILTIN_METRICS,
    ...(data.growthMetrics ?? [])
  ]
  const measurements = (data.growthMeasurements ?? []).filter(
    (item) => item.childId === child.id
  )
  const metrics: TvGrowthMetric[] = definitions.map((definition) => ({
    id: definition.id,
    label: definition.label,
    unit: definition.unit,
    emoji: definition.emoji,
    ...(definition.lowerIsBetter ? { lowerIsBetter: true } : {}),
    points: measurements
      .filter((item) => item.metricId === definition.id)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-24)
      .map((item) => ({ date: item.date, value: item.value }))
  }))

  const metricOf = (id: string): TvGrowthMetric | undefined =>
    metrics.find((metric) => metric.id === id)

  const awards: TvGrowthAward[] = data.awards
    .filter((award) => award.childId === child.id)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((award) => {
      const rule = data.rules.find((item) => item.id === award.ruleId)
      return {
        id: award.id,
        name: rule?.name ?? '史诗勋章',
        emoji: rule?.emoji ?? '📜',
        tier: rule?.tier ?? 'bronze',
        level: award.level ?? 1,
        medals: award.medals ?? 1,
        date: award.date
      }
    })

  const moments: TvGrowthMoment[] = (data.growthMoments ?? [])
    .filter((moment) => moment.childId === child.id)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6)
    .map((moment) => ({
      id: moment.id,
      kind: moment.kind,
      title: moment.title,
      ...(moment.note ? { note: moment.note } : {}),
      date: moment.date,
      ...(moment.emoji ? { emoji: moment.emoji } : {}),
      images: (moment.images ?? [])
        .map((image) => image.path)
        .filter((path) => Boolean(path) && !path.startsWith('data:'))
        .slice(0, 2)
        .map((path) => mediaUrl('works', path))
    }))

  const height = metricValue(metricOf('height')?.points ?? [], 'cm')
  const weight = metricValue(metricOf('weight')?.points ?? [], 'kg')
  const visionLeft = metricValue(metricOf('vision_left')?.points ?? [], '度')
  const visionRight = metricValue(metricOf('vision_right')?.points ?? [], '度')
  const workCount = data.checkins.filter(
    (checkin) => checkin.childId === child.id && (checkin.images?.length ?? 0) > 0
  ).length
  const recordingCount = (data.recordings ?? []).filter(
    (recording) => recording.childId === child.id
  ).length

  const today = dateKeyOf(new Date())
  const profile = slimProfile(buildChildProfile(data, child.id, today))

  return {
    child: {
      id: child.id,
      name: child.name,
      avatar: child.avatar,
      color: child.color,
      stageLabel: STAGE_LABELS[child.stage ?? 'lower'] ?? '小学低年级'
    },
    children: tvChildrenOf(data).map((item) => ({
      id: item.id,
      name: item.name,
      avatar: item.avatar
    })),
    stats: {
      ...(height ? { height } : {}),
      ...(weight ? { weight } : {}),
      ...(visionLeft ? { visionLeft } : {}),
      ...(visionRight ? { visionRight } : {}),
      badgeBalance: habitMedalBalance(data, child.id),
      workCount,
      recordingCount,
      streak: streakOf(data, child.id, today)
    },
    metrics,
    awards,
    moments,
    profile
  }
}
