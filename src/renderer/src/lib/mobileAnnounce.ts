import type { AppData, BadgeAward, BadgeRule, MiAnnounceInput } from '@shared/types'
import { activityAppliesToChild } from '@shared/activityScope'
import { todayKey } from './date'

/**
 * 手机 / 平板推送的打卡可能因为电脑端没开而延后送达。
 * 超过这个时长只补数据、不再补播报——半夜补一句「早上打卡成功」只会吓到人。
 */
export const MOBILE_ANNOUNCE_WINDOW_MS = 10 * 60 * 1000

export interface MobileCheckinAnnounceInput {
  /** 本批操作合并前的数据 */
  before: AppData
  /** 本批操作合并后的数据 */
  after: AppData
  /** 本批合并后新发的勋章，用于「勋章加播」 */
  newAwards?: BadgeAward[]
  now?: number
  today?: string
}

function ruleNames(awards: BadgeAward[], rules: BadgeRule[]): string[] {
  const seen = new Set<string>()
  const names: string[] = []
  for (const award of awards) {
    if (seen.has(award.ruleId)) continue
    const rule = rules.find((item) => item.id === award.ruleId)
    if (!rule) continue
    seen.add(award.ruleId)
    names.push(rule.name)
  }
  return names
}

function joinActivities(names: string[]): string {
  if (names.length === 1) return names[0]
  if (names.length <= 3) return names.join('、')
  return `${names.slice(0, 3).join('、')}等 ${names.length} 项`
}

/**
 * 把一批手机端操作新增的打卡转成小爱播报参数。
 *
 * 只看「合并前后多了哪些打卡」，所以记一笔自动完成的项目、作品打卡都能覆盖；
 * 规则与电脑端一致：只播报孩子本人的打卡，按孩子合并成一条
 * （一次连点多个项目不会连播好几段），并带上当天完成数与新勋章。
 */
export function mobileCheckinAnnouncements(
  input: MobileCheckinAnnounceInput
): MiAnnounceInput[] {
  const { before, after } = input
  const now = input.now ?? Date.now()
  const today = input.today ?? todayKey()
  const newAwards = input.newAwards ?? []

  const known = new Set(before.checkins.map((item) => item.id))
  const byChild = new Map<string, string[]>()

  for (const record of after.checkins) {
    if (known.has(record.id)) continue
    // 家长代打卡不播报，避免家长在手机上补记时音箱反复念
    if (record.by === 'parent') continue
    if (record.date !== today) continue
    const at = record.at ? Date.parse(record.at) : Number.NaN
    if (Number.isFinite(at) && now - at > MOBILE_ANNOUNCE_WINDOW_MS) continue
    if (!after.children.some((child) => child.id === record.childId)) continue

    const activity = after.activities.find((item) => item.id === record.activityId)
    if (!activity) continue
    const names = byChild.get(record.childId) ?? []
    if (!names.includes(activity.name)) names.push(activity.name)
    byChild.set(record.childId, names)
  }

  const announcements: MiAnnounceInput[] = []

  for (const child of after.children) {
    const names = byChild.get(child.id)
    if (!names || names.length === 0) continue
    // 播报里的「第几项」按这个孩子看得见的项目数算
    const totalCount = after.activities.filter(
      (item) => !item.archived && activityAppliesToChild(item, child.id)
    ).length
    const doneCount = new Set(
      after.checkins
        .filter((item) => item.childId === child.id && item.date === today)
        .map((item) => item.activityId)
    ).size
    announcements.push({
      kind: 'checkin',
      childName: child.name,
      activityName: joinActivities(names),
      doneCount,
      totalCount,
      badges: ruleNames(
        newAwards.filter((award) => award.childId === child.id),
        after.rules
      )
    })
  }

  return announcements
}