import type { AppData, Checkin, Redemption, Reward, Timer } from '../types'
import {
  getRewardStock,
  isRewardSeasonBlocked,
  isRewardDayBlocked,
  isRewardSoldOut,
  redeemFrequencyBlock,
  redeemRestriction,
  redeemStock
} from '../rewards'
import { habitMedalBalance } from '../habits'
import { activityAppliesToChild } from '../activityScope'
import { currentStreak, syncAwards } from '../../renderer/src/lib/badges'
import { advanceBoundGoals } from '../../renderer/src/lib/goals'
import { applyCheckinGrowth } from '../../renderer/src/lib/pets/growth'
import { EXP_PER_CHECKIN } from '../../renderer/src/lib/pets/catalog'
import { buildTimer } from '../../renderer/src/lib/timer'
import { childActivityRestriction } from '../../renderer/src/lib/schedule'
import { dateKey, nowISO, uid } from '../../renderer/src/lib/date'

/**
 * 语音业务动作的执行层（M5）。
 *
 * 这里的每一条规则都不是新写的：打卡时段、勋章统计、目标推进、养成物升级、
 * 兑换库存与限次，全部复用界面侧同一份纯函数，避免「说一句话能办到、点一下办不到」
 * 这类只在语音侧出现的分叉。
 *
 * 只做纯数据变换：入参 AppData，出参新的 AppData + 要念给孩子听的话。
 * 落库与上报名单由调用方（main.ts）通过 store.mutate 完成。
 */

export type VoiceAction =
  | { type: 'checkin'; activity: string }
  | { type: 'query'; kind: 'today' | 'medals' | 'rewards' | 'timers' }
  | { type: 'redeem'; reward: string }
  | { type: 'timer'; minutes: number; title?: string }
  | { type: 'recite'; title: string }

export type VoiceEmotion = 'happy' | 'calm' | 'thinking'

export interface ActionResult {
  ok: boolean
  reply: string
  emotion: VoiceEmotion
  /** 有变更时返回新数据；查询类动作为 undefined */
  data?: AppData
  /** 审计用：动作类型与一句话结果 */
  summary: string
}

export interface ActionContext {
  /** 设备绑定的孩子；没有绑定时用 activeChildId */
  childId: string
  now?: Date
}

const MAX_TIMER_MINUTES = 120

function localDate(now: Date): string {
  return dateKey(now)
}

/** 去掉空格和标点后比较，容忍「跳绳！」「跳 绳」这类识别噪声 */
function normalizeName(value: string): string {
  return value.replace(/[\s，。！？、,.!?~～…"'“”‘’《》()（）]+/g, '')
}

function matchByName<T extends { name: string }>(items: readonly T[], wanted: string): T | null {
  const target = normalizeName(wanted)
  if (!target) return null
  const exact = items.find((item) => normalizeName(item.name) === target)
  if (exact) return exact
  const contained = items.filter((item) => {
    const name = normalizeName(item.name)
    return name.includes(target) || target.includes(name)
  })
  if (contained.length === 1) return contained[0] ?? null
  // 多个都能对上时取名字最接近的（长度差最小），宁可选错也不装作没听懂
  if (contained.length > 1) {
    return contained.sort(
      (a, b) => Math.abs(normalizeName(a.name).length - target.length) - Math.abs(normalizeName(b.name).length - target.length)
    )[0]!
  }
  return null
}

function childNameOf(data: AppData, childId: string): string {
  return data.children.find((child) => child.id === childId)?.name ?? '宝贝'
}

/** 今天还没打卡的项目（只算未归档、有周目标的） */
export function pendingActivities(data: AppData, childId: string, date: string): AppData['activities'] {
  const done = new Set(
    data.checkins.filter((item) => item.childId === childId && item.date === date).map((item) => item.activityId)
  )
  return (data.activities ?? []).filter(
    (item) =>
      !item.archived &&
      item.weeklyGoal > 0 &&
      !done.has(item.id) &&
      activityAppliesToChild(item, childId)
  )
}

function runningTimers(data: AppData, childId: string): Timer[] {
  return (data.timers ?? []).filter(
    (timer) => timer.status === 'running' && (timer.childId === null || timer.childId === childId)
  )
}

function minutesLeft(timer: Timer, now: Date): number {
  const end = Date.parse(timer.endsAt)
  if (!Number.isFinite(end)) return 0
  return Math.max(0, Math.ceil((end - now.getTime()) / 60_000))
}

function doCheckin(data: AppData, wanted: string, context: ActionContext): ActionResult {
  const now = context.now ?? new Date()
  const date = localDate(now)
  const childId = context.childId
  const name = childNameOf(data, childId)

  const restriction = childActivityRestriction(data.settings, now)
  if (restriction) {
    return { ok: false, reply: restriction, emotion: 'calm', summary: 'checkin.blocked' }
  }

  const activity = matchByName(
    (data.activities ?? []).filter(
      (item) => !item.archived && activityAppliesToChild(item, childId)
    ),
    wanted
  )
  if (!activity) {
    const pending = pendingActivities(data, childId, date)
    const list = pending.slice(0, 4).map((item) => item.name)
    return {
      ok: false,
      reply: list.length
        ? `我这儿没有「${wanted}」这个项目。今天还没打的有${list.join('、')}，你要打哪个？`
        : `我这儿没有「${wanted}」这个项目，要不要先跟爸爸妈妈确认一下？`,
      emotion: 'calm',
      summary: 'checkin.unknown-activity'
    }
  }

  const duplicate = data.checkins.some(
    (item) => item.childId === childId && item.activityId === activity.id && item.date === date
  )
  if (duplicate) {
    return {
      ok: false,
      reply: `「${activity.name}」今天已经打过卡啦，明天再来一次`,
      emotion: 'calm',
      summary: 'checkin.duplicate'
    }
  }

  const record: Checkin = {
    id: uid('chk'),
    childId,
    activityId: activity.id,
    date,
    at: nowISO(),
    by: 'child'
  }
  const withCheckin: AppData = { ...data, checkins: [...data.checkins, record] }
  const advanced = advanceBoundGoals(withCheckin, childId, activity.id, date)
  const synced = syncAwards({ ...withCheckin, goals: advanced.goals })
  let next = synced.data
  let leveledUp: string[] = []
  try {
    const growth = applyCheckinGrowth(next, childId, EXP_PER_CHECKIN, date)
    next = growth.data
    leveledUp = growth.leveledUp.map((pet) => pet.name)
  } catch {
    // 养成物结算失败不该挡住打卡（与界面侧一致）
  }

  const badgeNames = new Map((data.rules ?? []).map((rule) => [rule.id, rule.name]))
  const badges = Array.from(
    new Set(
      synced.newAwards
        .filter((award) => award.childId === childId)
        .map((award) => badgeNames.get(award.ruleId) ?? '')
    )
  ).filter(Boolean)
  const streak = currentStreak(next, childId)

  const parts = [`「${activity.name}」打卡成功！`]
  if (badges.length) parts.push(`还拿到了新勋章：${badges.join('、')}。`)
  if (leveledUp.length) parts.push(`${leveledUp.join('、')}升级啦！`)
  if (advanced.reachedNames.length) parts.push(`目标「${advanced.reachedNames.join('、')}」进度满啦，可以去标记完成。`)
  const left = pendingActivities(next, childId, date).length
  parts.push(left > 0 ? `今天还剩 ${left} 项，${name}继续加油！` : `今天的项目全打完啦，${name}真棒！`)
  if (streak >= 3) parts.push(`已经连续 ${streak} 天啦。`)

  return {
    ok: true,
    reply: parts.join(''),
    emotion: 'happy',
    data: next,
    summary: `checkin.ok:${activity.name}`
  }
}

function doQuery(data: AppData, kind: 'today' | 'medals' | 'rewards' | 'timers', context: ActionContext): ActionResult {
  const now = context.now ?? new Date()
  const date = localDate(now)
  const childId = context.childId
  const name = childNameOf(data, childId)

  if (kind === 'today') {
    const pending = pendingActivities(data, childId, date)
    const done = (data.activities ?? []).filter(
      (item) =>
        !item.archived &&
        activityAppliesToChild(item, childId) &&
        data.checkins.some((c) => c.childId === childId && c.activityId === item.id && c.date === date)
    )
    if (pending.length === 0) {
      return {
        ok: true,
        reply: done.length
          ? `今天的项目都打完啦，${name}今天一共打了 ${done.length} 项，真厉害。`
          : `今天还没有打卡记录，先从最简单的一项开始吧。`,
        emotion: 'happy',
        summary: 'query.today'
      }
    }
    const list = pending.slice(0, 4).map((item) => item.name)
    return {
      ok: true,
      reply: `今天还没打的有${list.join('、')}${pending.length > list.length ? ' 等' : ''}，一共 ${pending.length} 项。`,
      emotion: 'calm',
      summary: 'query.today'
    }
  }

  if (kind === 'medals') {
    const balance = habitMedalBalance(data, childId)
    const streak = currentStreak(data, childId)
    return {
      ok: true,
      reply: `${name}现在有 ${balance} 枚勋章${streak > 0 ? `，已经连续打卡 ${streak} 天` : ''}。`,
      emotion: 'calm',
      summary: 'query.medals'
    }
  }

  if (kind === 'rewards') {
    const rewards = (data.rewards ?? []).filter((item) => item.cost > 0)
    if (rewards.length === 0) {
      return { ok: true, reply: '奖励库里还没有可以兑换的东西，让爸爸妈妈加几个吧。', emotion: 'calm', summary: 'query.rewards' }
    }
    const balance = habitMedalBalance(data, childId)
    const affordable = rewards
      .filter((reward) => reward.cost <= balance && getRewardStock(reward, date) !== 0)
      .slice(0, 4)
      .map((reward) => `${reward.name} ${reward.cost} 枚`)
    return {
      ok: true,
      reply: affordable.length
        ? `你现在 ${balance} 枚勋章，能换的有${affordable.join('、')}。想换哪个？`
        : `你现在 ${balance} 枚勋章，还不够换东西，先多打几个卡吧。`,
      emotion: 'calm',
      summary: 'query.rewards'
    }
  }

  const timers = runningTimers(data, childId)
  if (timers.length === 0) {
    return { ok: true, reply: '现在没有在计时的事情。', emotion: 'calm', summary: 'query.timers' }
  }
  const list = timers.slice(0, 3).map((timer) => `${timer.title}还剩 ${minutesLeft(timer, now)} 分钟`)
  return { ok: true, reply: `${list.join('，')}。`, emotion: 'calm', summary: 'query.timers' }
}

function doRedeem(data: AppData, wanted: string, context: ActionContext): ActionResult {
  const now = context.now ?? new Date()
  const date = localDate(now)
  const childId = context.childId
  const name = childNameOf(data, childId)

  const restriction = redeemRestriction(data.settings, now)
  if (restriction) {
    return { ok: false, reply: restriction, emotion: 'calm', summary: 'redeem.blocked-time' }
  }

  const reward = matchByName((data.rewards ?? []).filter((item) => item.cost > 0), wanted)
  if (!reward) {
    return { ok: false, reply: `奖励库里没有「${wanted}」，要不要先问问我有什么能换？`, emotion: 'calm', summary: 'redeem.unknown' }
  }
  if (isRewardSeasonBlocked(reward, date) || isRewardDayBlocked(reward, data.settings, date)) {
    return { ok: false, reply: `「${reward.name}」现在这个时间不能换，换个别的吧`, emotion: 'calm', summary: 'redeem.blocked-day' }
  }
  if (isRewardSoldOut(reward, date)) {
    return { ok: false, reply: `「${reward.name}」已经兑完啦，下次早点来`, emotion: 'calm', summary: 'redeem.sold-out' }
  }
  const frequency = redeemFrequencyBlock(reward, data.redemptions ?? [], date, childId, data.settings)
  if (frequency) {
    return { ok: false, reply: frequency.message, emotion: 'calm', summary: 'redeem.frequency' }
  }
  const balance = habitMedalBalance(data, childId)
  if (balance < reward.cost) {
    return {
      ok: false,
      reply: `「${reward.name}」要 ${reward.cost} 枚勋章，你现在有 ${balance} 枚，还差 ${reward.cost - balance} 枚`,
      emotion: 'calm',
      summary: 'redeem.not-enough'
    }
  }

  const redemption: Redemption = {
    id: uid('rdm'),
    childId,
    reward: reward.name,
    cost: reward.cost,
    date,
    at: nowISO(),
    rewardId: reward.id,
    type: reward.type,
    device: reward.device,
    minutes: reward.minutes,
    gameId: reward.gameId,
    playMode: reward.playMode,
    plays: reward.plays
  }

  const rewards = redeemStock(data.rewards ?? [], reward.id, date)
  const next: AppData = {
    ...data,
    rewards,
    redemptions: [...(data.redemptions ?? []), redemption]
  }
  const stock = getRewardStock(rewards.find((item) => item.id === reward.id) ?? reward, date)

  return {
    ok: true,
    reply: `换好啦！「${reward.name}」用了 ${reward.cost} 枚勋章，还剩 ${habitMedalBalance(next, childId)} 枚${
      stock === null ? '' : `，这个今天还能换 ${stock} 次`
    }。${name}记得找爸爸妈妈领哦。`,
    emotion: 'happy',
    data: next,
    summary: `redeem.ok:${reward.name}`
  }
}

function doTimer(data: AppData, minutes: number, title: string | undefined, context: ActionContext): ActionResult {
  const now = context.now ?? new Date()
  const childId = context.childId
  const clamped = Math.max(1, Math.min(MAX_TIMER_MINUTES, Math.round(minutes)))
  const label = (title ?? '').trim() || '计时'
  const timer = buildTimer({
    title: label.slice(0, 12),
    emoji: '⏱️',
    minutes: clamped,
    childId,
    source: 'manual',
    createdBy: 'child',
    startedAt: now.getTime()
  })
  const next: AppData = { ...data, timers: [...(data.timers ?? []), timer] }
  return {
    ok: true,
    reply: `好，${label} ${clamped} 分钟，开始计时。到点我叫你。`,
    emotion: 'calm',
    data: next,
    summary: `timer.ok:${label}:${clamped}`
  }
}

/** 执行一条语音动作；不认识的类型直接当没听懂，不写库 */
export function applyVoiceAction(data: AppData, action: VoiceAction, context: ActionContext): ActionResult {
  switch (action.type) {
    case 'checkin':
      return doCheckin(data, action.activity, context)
    case 'query':
      return doQuery(data, action.kind, context)
    case 'redeem':
      return doRedeem(data, action.reward, context)
    case 'timer':
      return doTimer(data, action.minutes, action.title, context)
    case 'recite':
      return {
        ok: true,
        reply: `好，那你背《${action.title}》，背完松开按钮，我来听听。`,
        emotion: 'calm',
        summary: `recite.start:${action.title}`
      }
    default:
      return { ok: false, reply: '这个我还没学会，换个说法试试。', emotion: 'calm', summary: 'action.unknown' }
  }
}

/**
 * 识别纠错：儿童的吐字和麦克风距离让几个高频词老被听错。
 * 只改「不可能有别的意思」的固定搭配，不做泛化改写——
 * 把「肾脏」一律改成「勋章」会毁掉正常的身体问题，所以只在「多少/几枚」后面纠。
 */
const TRANSCRIPT_FIXES: Array<[RegExp, string]> = [
  [/(多少|几个|几枚|还有)(肾脏|胜脏|肾章|省脏|熏章|寻章|旬章|逊章)/g, '$1勋章'],
  [/(打)(咖|咔|卡)/g, '$1卡'],
  [/(兑|对)(换|环|欢)/g, '兑换'],
  [/(倒|到|道)(计时|记时)/g, '倒计时'],
  [/(亲|清)子阅读/g, '亲子阅读']
]

export function correctTranscript(text: string): string {
  let value = text ?? ''
  for (const [pattern, replacement] of TRANSCRIPT_FIXES) {
    value = value.replace(pattern, replacement)
  }
  return value
}

/** 给提示词看的一段现状摘要：模型据此决定要不要发动作 */
export function describeSituation(data: AppData, childId: string, now = new Date()): string {
  const date = localDate(now)
  const child = data.children.find((item) => item.id === childId)
  const name = childNameOf(data, childId)
  const pending = pendingActivities(data, childId, date)
  /* 刻意不放任何数字：模型看见「17 项」就会自己念，而它数不准，只能编。
   * 数量、余额一律由 query 动作查出来再说。 */
  const lines = [
    `孩子：${name}`,
    child?.grade
      ? `年级：${child.grade === 7 ? '初一' : child.grade === 8 ? '初二' : child.grade === 9 ? '初三' : `${child.grade}年级`}（出练习题、讲知识必须对齐这个年级，不许超纲）`
      : '年级：档案没填，出练习题先问一句几年级',
    `今天：${date}`,
    pending.length
      ? `还没打卡（具体几项别自己说，问就查）：${pending.slice(0, 6).map((item) => item.name).join('、')}`
      : '今天打卡全完成了'
  ]
  const activities = (data.activities ?? [])
    .filter((item) => !item.archived && activityAppliesToChild(item, childId))
    .slice(0, 10)
  if (activities.length) lines.push(`可打卡项目：${activities.map((item) => item.name).join('、')}`)
  const rewards: Reward[] = (data.rewards ?? []).filter((item) => item.cost > 0).slice(0, 8)
  if (rewards.length) lines.push(`可兑换奖励（只是名字，价码别自己报）：${rewards.map((item) => item.name).join('、')}`)
  const timers = runningTimers(data, childId)
  if (timers.length) lines.push(`正在计时：${timers.map((timer) => timer.title).join('、')}（剩多少分钟问就查）`)
  return lines.join('\n')
}
