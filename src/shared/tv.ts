export interface TvBoardItem {
  emoji: string
  name: string
  done: boolean
}

export interface TvBoardAward {
  emoji: string
  name: string
}

export interface TvBoardGoal {
  name: string
  progress: number
  target: number
  unit: string
}

export interface TvBoardChild {
  id?: string
  name: string
  avatar: string
  color: string
  stageLabel: string
  done: number
  total: number
  percent: number
  streak: number
  weekCount: number
  lastCheckinLabel: string
  items: TvBoardItem[]
  awards: TvBoardAward[]
  goals: TvBoardGoal[]
}

export interface TvBoardTimer {
  emoji: string
  title: string
  childName: string
  minutes: number
  endsAtLabel: string
  endsAt?: string
}

export interface TvBoardPayload {
  now: string
  dateLabel: string
  weekdayLabel: string
  children: TvBoardChild[]
  timers: TvBoardTimer[]
  totalChildren: number
}

export interface TvGrowthMetricPoint {
  date: string
  value: number
}

export interface TvGrowthMetric {
  id: string
  label: string
  unit: string
  emoji: string
  lowerIsBetter?: boolean
  points: TvGrowthMetricPoint[]
}

export interface TvGrowthAward {
  id: string
  name: string
  emoji: string
  tier: string
  level: number
  date: string
}

export interface TvGrowthMoment {
  id: string
  kind: string
  title: string
  note?: string
  date: string
  emoji?: string
  images: string[]
}

export interface TvGrowthPayload {
  child: {
    id: string
    name: string
    avatar: string
    color: string
    stageLabel: string
  }
  children: { id: string; name: string; avatar: string }[]
  stats: {
    height?: { value: number; unit: string; date: string }
    weight?: { value: number; unit: string; date: string }
    visionLeft?: { value: number; unit: string; date: string }
    visionRight?: { value: number; unit: string; date: string }
    badgeCount: number
    workCount: number
    recordingCount: number
    streak: number
  }
  metrics: TvGrowthMetric[]
  awards: TvGrowthAward[]
  moments: TvGrowthMoment[]
}

export interface TvGalleryWork {
  id: string
  title: string
  note?: string
  date: string
  shared: boolean
  images: string[]
}

export interface TvGalleryRecording {
  id: string
  title: string
  date: string
  durationSec: number
  video: string
  thumb?: string
}

export interface TvGalleryPayload {
  children: { id: string; name: string; avatar: string }[]
  works: TvGalleryWork[]
  recordings: TvGalleryRecording[]
}

export interface TvEpicPendingItem {
  recordId: string
  childId: string
  childName: string
  stageTitle: string
  stageEmoji: string
  date: string
  requestedAt: string
}

export interface TvEpicPendingPayload {
  requirePin: boolean
  children: { id: string; name: string; avatar: string }[]
  items: TvEpicPendingItem[]
}

export interface TvMediaFileInfo {
  title: string
  date: string
  kind: 'image' | 'video'
  url: string
}

/** 是否为家庭局域网常用的私有 IPv4（10/8、172.16/12、192.168/16） */
export function isPrivateIPv4(value: string): boolean {
  const parts = value.split('.')
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part))) return false
  const octets = parts.map(Number)
  if (octets.some((octet) => octet < 0 || octet > 255)) return false
  const [first, second] = octets
  if (first === 10) return true
  if (first === 172 && second >= 16 && second <= 31) return true
  return first === 192 && second === 168
}
