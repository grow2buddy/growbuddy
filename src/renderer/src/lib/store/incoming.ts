import type { AppData, Checkin, LedgerEntry, MobileOp, WorkImage } from '@shared/types'
import { starEnergyBalance } from '@shared/starEnergy'
import { earnStudyStarEnergy } from '../starEnergyEarn'
import { spendStarEnergy } from '../starEnergyWallet'
import { applyMedalAdjustOp } from '@shared/sync/applyMedalAdjustOp'
import { applyRedemptionOp } from '@shared/sync/applyRedemptionOp'
import { applyPetAdoptOp, applyPetCareOp, resolvePetEvolveStage } from '@shared/sync/applyPetOp'
import { applyStudyHomeworkOp, applyStudyKnowledgeReviewOp } from '@shared/sync/applyStudyOp'
import {
  applyHabitCreateOp,
  applyHabitRevokeBatchOp,
  applyHabitRoomOp,
  applyHabitRuleToggleOp,
  applyHabitSignalOp
} from '@shared/sync/applyHabitOp'
import type { StudyHomework, StudyRating } from '@shared/study'
import type { HabitObservation } from '@shared/types'
import { LEDGER_NOTE_LIMIT } from '../constants'
import { nowISO, todayKey, uid } from '../date'
import { buildRewardTimer } from './helpers'
import { confirmEvolution } from '../pets/petDiary'

/** 单次宠物照顾消耗星能（方案 §6.3），与桌面 carePet 一致 */
const PET_CARE_STAR_COST = 1

export function incomingCheckin(data: AppData, payload: unknown): Checkin {
  const record = payload as Partial<Checkin> | null
  if (!record || typeof record.id !== 'string' || !record.id) {
    throw new Error('打卡记录缺少编号')
  }
  if (!record.childId || !data.children.some((child) => child.id === record.childId)) {
    throw new Error('找不到对应的孩子')
  }
  if (typeof record.activityId !== 'string' || !record.activityId) {
    throw new Error('打卡项目不存在')
  }
  if (!record.date || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
    throw new Error('打卡日期不正确')
  }
  const images = Array.isArray(record.images)
    ? record.images
        .filter((image): image is WorkImage => Boolean(image) && typeof image.path === 'string')
        .slice(0, 3)
        .map((image) => ({
          path: image.path,
          width: Math.max(0, Math.round(Number(image.width) || 0)),
          height: Math.max(0, Math.round(Number(image.height) || 0)),
          size: Math.max(0, Math.round(Number(image.size) || 0)),
          mime: typeof image.mime === 'string' && image.mime ? image.mime : 'image/jpeg'
        }))
    : undefined
  return {
    id: record.id,
    childId: record.childId,
    activityId: record.activityId,
    date: record.date,
    at: typeof record.at === 'string' ? record.at : nowISO(),
    by: record.by === 'parent' ? 'parent' : 'child',
    note: typeof record.note === 'string' ? record.note.slice(0, 100) : undefined,
    images: images && images.length > 0 ? images : undefined,
    shared: false
  }
}

export function incomingLedger(data: AppData, payload: unknown): LedgerEntry {
  const record = payload as Partial<LedgerEntry> | null
  if (!record || typeof record.id !== 'string' || !record.id) {
    throw new Error('账目记录缺少编号')
  }
  if (!record.childId || !data.children.some((child) => child.id === record.childId)) {
    throw new Error('找不到对应的孩子')
  }
  if (record.direction !== 'income' && record.direction !== 'expense') {
    throw new Error('收支方向不正确')
  }
  const amount = Math.round(Number(record.amount) || 0)
  if (amount <= 0) throw new Error('金额要大于 0 元')
  const date = typeof record.date === 'string' ? record.date : todayKey()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('记账日期不正确')
  const note = (typeof record.note === 'string' ? record.note.trim() : '').slice(0, LEDGER_NOTE_LIMIT)
  return {
    id: record.id,
    childId: record.childId,
    direction: record.direction,
    amount,
    note: note || '手机记账',
    date,
    at: typeof record.at === 'string' ? record.at : nowISO(),
    by: record.by === 'parent' ? 'parent' : 'child',
    activityId: typeof record.activityId === 'string' ? record.activityId : undefined,
    checkinId: typeof record.checkinId === 'string' ? record.checkinId : undefined
  }
}

/** 电脑端接收手机推送：按 id 幂等合并打卡与账目 */
export function applyIncomingOp(
  data: AppData,
  op: MobileOp
): { data: AppData; changed: boolean; duplicate: boolean } {
  if (op.kind === 'checkin.create') {
    const record = incomingCheckin(data, op.payload)
    if (data.checkins.some((item) => item.id === record.id)) {
      return { data, changed: false, duplicate: true }
    }
    return { data: { ...data, checkins: [...data.checkins, record] }, changed: true, duplicate: false }
  }
  if (op.kind === 'ledger.create') {
    const record = incomingLedger(data, op.payload)
    if (data.ledger.some((item) => item.id === record.id)) {
      return { data, changed: false, duplicate: true }
    }
    return { data: { ...data, ledger: [...data.ledger, record] }, changed: true, duplicate: false }
  }
  if (op.kind === 'checkin.delete') {
    const id = (op.payload as { id?: string })?.id
    if (!id) throw new Error('缺少打卡编号')
    if (!data.checkins.some((item) => item.id === id)) {
      return { data, changed: false, duplicate: true }
    }
    return {
      data: { ...data, checkins: data.checkins.filter((item) => item.id !== id) },
      changed: true,
      duplicate: false
    }
  }
  if (op.kind === 'ledger.delete') {
    const id = (op.payload as { id?: string })?.id
    if (!id) throw new Error('缺少账目编号')
    const exists = data.ledger.some((item) => item.id === id)
    const linkedCheckinId = data.ledger.find((item) => item.id === id)?.checkinId
    if (!exists) return { data, changed: false, duplicate: true }
    return {
      data: {
        ...data,
        ledger: data.ledger.filter((item) => item.id !== id),
        checkins: linkedCheckinId
          ? data.checkins.filter((item) => item.id !== linkedCheckinId)
          : data.checkins
      },
      changed: true,
      duplicate: false
    }
  }
  if (op.kind === 'redemption.create') {
    const outcome = applyRedemptionOp(data, op.payload, {
      today: todayKey(),
      nowISO: nowISO(),
      now: new Date()
    })
    if (!outcome.ok) throw new Error(outcome.error)
    if (outcome.duplicate) return { data, changed: false, duplicate: true }
    const { record, rewards, redemptions, startTimer } = outcome.applied
    let nextData: AppData = {
      ...data,
      rewards,
      redemptions,
      // 屏幕时间兑换立即开始计时：和桌面端「立即开始」走同一条计时器链路，
      // 计时会随 timers 分区同步回手机 / 平板
      timers: startTimer
        ? [...(data.timers ?? []), buildRewardTimer(record, data.settings)]
        : data.timers
    }
    // 混合 / 纯星能奖励：按奖励库 starCost 在桌面裁决扣款，余额不足整体拒绝。
    const starCost = Math.round(Number(record.starCost) || 0)
    if (starCost > 0) {
      const spent = spendStarEnergy(nextData, {
        childId: record.childId,
        sourceKind: 'reward',
        sourceId: record.id,
        amount: starCost
      })
      if (!spent.ok) throw new Error('星能不足，兑换未完成')
      nextData = spent.data
    }
    return { data: nextData, changed: true, duplicate: false }
  }
  if (op.kind === 'medal.adjust') {
    const outcome = applyMedalAdjustOp(
      {
        children: data.children,
        awards: data.awards,
        medalAdjustments: data.medalAdjustments,
        redemptions: data.redemptions
      },
      op.payload,
      { nowISO: nowISO() }
    )
    if (!outcome.ok) throw new Error(outcome.error)
    if (outcome.duplicate) return { data, changed: false, duplicate: true }
    return {
      data: { ...data, medalAdjustments: [...data.medalAdjustments, outcome.record] },
      changed: true,
      duplicate: false
    }
  }
  if (op.kind === 'study.homework.upsert') {
    const record = op.payload as StudyHomework
    const outcome = applyStudyHomeworkOp(data, record)
    if (outcome.duplicate) return outcome
    // 完成留档（status=done）发星能；家长批阅 reviewed 不重复发奖。
    // earn helper 内部按 (childId, kind, sourceId) 幂等，重试 / 乱序重放不重复发。
    if (record.status === 'done') {
      const earnedDay = (record.completedAt ?? '').slice(0, 10) || todayKey()
      const earned = earnStudyStarEnergy(outcome.data, {
        childId: record.childId,
        kind: 'studyHomework',
        sourceId: record.id,
        today: earnedDay,
        at: record.completedAt
      })
      return { ...outcome, data: earned.data }
    }
    return outcome
  }
  if (op.kind === 'study.knowledge.review') {
    const payload = op.payload as {
      childId?: string
      subject?: string
      name?: string
      rating?: StudyRating
      at?: string
    }
    const outcome = applyStudyKnowledgeReviewOp(data, payload)
    if (outcome.duplicate) return outcome
    // 评级 good/easy 视为复习通过；again/hard 不计星能
    if (payload.childId && (payload.rating === 'good' || payload.rating === 'easy')) {
      const at = payload.at ?? nowISO()
      const earnedDay = at.slice(0, 10) || todayKey()
      const cardId = outcome.cardId ?? ''
      const earned = earnStudyStarEnergy(outcome.data, {
        childId: payload.childId,
        kind: 'studyKnowledge',
        sourceId: `${cardId}:${at}`,
        today: earnedDay,
        at
      })
      return { ...outcome, data: earned.data }
    }
    return outcome
  }
  if (op.kind === 'habit.create') {
    return applyHabitCreateOp(data, op.payload as HabitObservation)
  }
  if (op.kind === 'habit.room') {
    return applyHabitRoomOp(data, op.payload as { name?: string })
  }
  if (op.kind === 'habit.rule.toggle') {
    return applyHabitRuleToggleOp(data, op.payload as { id?: string; enabled?: boolean })
  }
  if (op.kind === 'habit.revoke') {
    const payload = op.payload as { id?: string; batchId?: string; at?: string }
    if (payload?.batchId) return applyHabitRevokeBatchOp(data, payload)
    return applyHabitSignalOp(data, op.kind, payload)
  }
  if (
    op.kind === 'habit.repair' ||
    op.kind === 'habit.help' ||
    op.kind === 'habit.retry' ||
    op.kind === 'habit.confirm' ||
    op.kind === 'habit.dispute' ||
    op.kind === 'habit.excuse'
  ) {
    return applyHabitSignalOp(data, op.kind, op.payload as { id?: string; at?: string })
  }
  if (op.kind === 'pet.adopt') {
    const outcome = applyPetAdoptOp(
      {
        children: data.children,
        pets: data.pets ?? [],
        redemptions: data.redemptions,
        awards: data.awards,
        medalAdjustments: data.medalAdjustments
      },
      op.payload,
      { today: todayKey(), nowISO: nowISO() }
    )
    if (!outcome.ok) throw new Error(outcome.error)
    if (outcome.duplicate) return { data, changed: false, duplicate: true }
    return {
      data: {
        ...data,
        pets: [...(data.pets ?? []), outcome.pet],
        redemptions: [...data.redemptions, outcome.redemption]
      },
      changed: true,
      duplicate: false
    }
  }
  if (op.kind === 'pet.care') {
    const outcome = applyPetCareOp(
      { pets: data.pets ?? [] },
      op.payload,
      { today: todayKey(), nowISO: nowISO(), opId: op.id }
    )
    if (!outcome.ok) throw new Error(outcome.error)
    if (outcome.duplicate) return { data, changed: false, duplicate: true }
    let nextData: AppData = {
      ...data,
      pets: (data.pets ?? []).map((pet) => (pet.id === outcome.pet.id ? outcome.pet : pet))
    }
    // 实际照顾到（未到当日上限）才扣星能；到上限被接受但不计次数，不扣款。
    if (outcome.cared) {
      const pet = (nextData.pets ?? []).find((item) => item.id === outcome.pet.id)
      const childId = pet?.childId
      if (!childId) throw new Error('这只养成物已经不在啦')
      if (starEnergyBalance(nextData.starEnergyStates ?? [], childId) < PET_CARE_STAR_COST) {
        throw new Error(`星能不够啦，攒够 ${PET_CARE_STAR_COST} ⭐ 再来照顾它吧`)
      }
      const spent = spendStarEnergy(nextData, {
        childId,
        sourceKind: 'petCare',
        sourceId: op.id,
        amount: PET_CARE_STAR_COST
      })
      if (!spent.ok) throw new Error('星能不足，照顾未完成')
      nextData = spent.data
    }
    return { data: nextData, changed: true, duplicate: false }
  }
  if (op.kind === 'pet.evolve') {
    const payload = op.payload as { petId?: string; stageIndex?: number }
    if (!payload?.petId) {
      throw new Error('进化记录不完整')
    }
    const pet = (data.pets ?? []).find((item) => item.id === payload.petId)
    if (!pet) {
      throw new Error('这只养成物已经不在啦')
    }
    // 和离线重放 merge.ts 同一份规则：非法阶段拒绝，超出经验可达阶段夹紧，
    // 不能让旧客户端把 pet_dex.maxStage 永久抬高
    const resolved = resolvePetEvolveStage(pet, payload.stageIndex)
    if (!resolved.ok) throw new Error(resolved.error)
    const next = confirmEvolution(data, {
      petId: pet.id,
      stageIndex: resolved.stageIndex,
      at: nowISO(),
      makeId: () => uid('memory')
    })
    if (next === data) return { data, changed: false, duplicate: true }
    return { data: next, changed: true, duplicate: false }
  }
  if (op.kind === 'voice.heard') {
    const payload = op.payload as { childId?: string; keys?: string[] }
    const childId = payload?.childId
    if (!childId || !data.children.some((child) => child.id === childId)) {
      throw new Error('找不到对应的孩子')
    }
    const keys = (payload.keys ?? []).filter((key) => typeof key === 'string' && key)
    if (keys.length === 0) return { data, changed: false, duplicate: true }
    const rows = data.voiceHeard ?? []
    const index = rows.findIndex((row) => row.childId === childId)
    const existing = index >= 0 ? rows[index].keys : []
    const merged = [...new Set([...existing, ...keys])].slice(-4000)
    if (merged.length === existing.length) return { data, changed: false, duplicate: true }
    const row = { childId, keys: merged }
    return {
      data: {
        ...data,
        voiceHeard: index >= 0 ? rows.map((item, i) => (i === index ? row : item)) : [...rows, row]
      },
      changed: true,
      duplicate: false
    }
  }
  throw new Error('不支持的操作类型')
}

