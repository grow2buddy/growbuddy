import type { Checkin, HabitObservation, LedgerEntry, MobileOp } from '../types'
import type { StudyHomework, StudyRating } from '../study'
import { HABIT_DEFAULT_SETTINGS, HABIT_LIMITS, addHabitRoom, childRepairPatch, isClosedHabitStatus } from '../habits'
import { reviewKnowledgeCard } from '../study-logic'
import { findEquivalentCard } from '../study-knowledge'
import { nowISO, todayKey } from '../date'
import { applyRedemptionOp } from './applyRedemptionOp'
import { applyMedalAdjustOp } from './applyMedalAdjustOp'
import { applyPetAdoptOp, applyPetCareOp, resolvePetEvolveStage } from './applyPetOp'
import type { SyncParts } from './types'

function defaultParts(): SyncParts {
  return {
    meta: {
      children: [],
      activities: [],
      goals: [],
      rules: [],
      rewards: [],
      settings: {
        checkin: { enabled: false, weekdayStart: '18:00' },
        redeem: { enabled: false, weekdayStart: '18:00', weekdayEnd: '21:00' },
        epic: {
          showPinyin: true,
          speakRate: 1
        },
        display: { holidays: [] }
      },
      hasParentPin: false,
      activeChildId: null
    },
    checkins: [],
    ledger: { entries: [], allowances: [], wallets: [], walletSummary: [] },
    awards: [],
    redemptions: [],
    medalAdjustments: [],
    timers: [],
    study: { homework: [], scores: [], knowledge: [], insights: [] },
    habits: { rules: [], observations: [], settings: HABIT_DEFAULT_SETTINGS },
    pets: { pets: [], petDex: [], petMemories: [], petAdventures: [] },
    voice: { heard: [] },
    starEnergy: { states: [], logs: [] }
  }
}

export function emptyParts(): SyncParts {
  return defaultParts()
}

function replayOp(parts: SyncParts, op: MobileOp): SyncParts {
  if (op.kind === 'checkin.create') {
    const record = op.payload as Checkin
    if (!record?.id || parts.checkins.some((item) => item.id === record.id)) return parts
    return { ...parts, checkins: [...parts.checkins, record] }
  }
  if (op.kind === 'checkin.delete') {
    const id = (op.payload as { id?: string }).id
    if (!id) return parts
    return { ...parts, checkins: parts.checkins.filter((item) => item.id !== id) }
  }
  if (op.kind === 'ledger.create') {
    const record = op.payload as LedgerEntry
    if (!record?.id || parts.ledger.entries.some((item) => item.id === record.id)) return parts
    // 手机端只读钱包：即使 payload 伪造 walletId 也不接受，桌面落库时归入默认钱包
    const { walletId: _ignoredWalletId, ...rest } = record
    return {
      ...parts,
      ledger: { ...parts.ledger, entries: [...parts.ledger.entries, rest as LedgerEntry] }
    }
  }
  if (op.kind === 'ledger.delete') {
    const id = (op.payload as { id?: string }).id
    if (!id) return parts
    return {
      ...parts,
      ledger: {
        ...parts.ledger,
        entries: parts.ledger.entries.filter((item) => item.id !== id)
      }
    }
  }
  if (op.kind === 'redemption.create') {
    const outcome = applyRedemptionOp(
      {
        children: parts.meta.children,
        rewards: parts.meta.rewards,
        redemptions: parts.redemptions,
        awards: parts.awards,
        medalAdjustments: parts.medalAdjustments,
        timers: parts.timers,
        settings: parts.meta.settings
      },
      op.payload,
      { today: todayKey(), nowISO: nowISO() }
    )
    if (!outcome.ok || outcome.duplicate) return parts
    return {
      ...parts,
      redemptions: outcome.applied.redemptions,
      meta: { ...parts.meta, rewards: outcome.applied.rewards }
    }
  }
  if (op.kind === 'medal.adjust') {
    const outcome = applyMedalAdjustOp(
      {
        children: parts.meta.children,
        awards: parts.awards,
        medalAdjustments: parts.medalAdjustments,
        redemptions: parts.redemptions
      },
      op.payload,
      { nowISO: nowISO() }
    )
    if (!outcome.ok || outcome.duplicate) return parts
    return { ...parts, medalAdjustments: [...parts.medalAdjustments, outcome.record] }
  }
  if (op.kind === 'study.homework.upsert') {
    const record = op.payload as StudyHomework
    if (!record?.id) return parts
    const homework = parts.study.homework.some((item) => item.id === record.id)
      ? parts.study.homework.map((item) => (item.id === record.id ? record : item))
      : [...parts.study.homework, record]
    return { ...parts, study: { ...parts.study, homework } }
  }
  if (op.kind === 'study.knowledge.review') {
    const payload = op.payload as {
      childId?: string
      subject?: string
      name?: string
      rating?: StudyRating
      at?: string
    }
    if (!payload.childId || !payload.subject || !payload.name || !payload.rating) return parts
    const existing = findEquivalentCard(parts.study.knowledge, {
      childId: payload.childId,
      subject: payload.subject,
      name: payload.name
    })
    // 与桌面端 applyStudyOp 保持一致：同一复习事件（at 相同或更早）已应用则跳过，避免 pending 期间重放重复累计 reps
    if (existing && payload.at && existing.updatedAt >= payload.at) return parts
    const card = reviewKnowledgeCard({
      existing,
      childId: payload.childId,
      subject: payload.subject,
      name: existing?.name ?? payload.name,
      rating: payload.rating
    })
    const knowledge = existing
      ? parts.study.knowledge.map((item) => (item.id === existing.id ? card : item))
      : [...parts.study.knowledge, card]
    return { ...parts, study: { ...parts.study, knowledge } }
  }
  if (op.kind === 'habit.room') {
    const rooms = addHabitRoom(parts.habits.settings.rooms, String((op.payload as { name?: string })?.name ?? ''))
    if (!rooms) return parts
    return { ...parts, habits: { ...parts.habits, settings: { ...parts.habits.settings, rooms } } }
  }
  if (op.kind === 'habit.create') {
    const record = op.payload as HabitObservation
    if (!record?.id) return parts
    if (parts.habits.observations.some((item) => item.id === record.id)) return parts
    return {
      ...parts,
      habits: { ...parts.habits, observations: [record, ...parts.habits.observations] }
    }
  }
  if (op.kind === 'habit.revoke') {
    const payload = op.payload as { id?: string; batchId?: string; at?: string }
    const at = payload?.at ?? new Date().toISOString()
    const revocable = (item: HabitObservation): boolean => {
      if (isClosedHabitStatus(item.status) || item.status === 'repaired') return false
      if (item.status === 'expired_deducted') return true
      return new Date(at).getTime() - new Date(item.at).getTime() <= HABIT_LIMITS.cooloffMinutes * 60000
    }
    // 整批撤销：一次多选创建的 N 条一起回滚，本地先按批次整体置为已撤销
    if (payload?.batchId) {
      const targets = parts.habits.observations.filter(
        (item) => item.batchId === payload.batchId && revocable(item)
      )
      if (targets.length === 0) return parts
      const ids = new Set(targets.map((item) => item.id))
      return {
        ...parts,
        habits: {
          ...parts.habits,
          observations: parts.habits.observations.map((item) =>
            ids.has(item.id) ? { ...item, status: 'revoked', updatedAt: at } : item
          )
        }
      }
    }
  }
  if (op.kind === 'habit.rule.toggle') {
    const payload = op.payload as { id?: string; enabled?: boolean }
    const id = payload?.id
    if (!id) return parts
    const enabled = payload.enabled !== false
    const rules = parts.habits.rules
    if (!rules.some((item) => item.id === id && item.enabled !== enabled)) return parts
    return {
      ...parts,
      habits: {
        ...parts.habits,
        rules: rules.map((item) =>
          item.id === id ? { ...item, enabled, updatedAt: new Date().toISOString() } : item
        )
      }
    }
  }
  if (
    op.kind === 'habit.repair' ||
    op.kind === 'habit.help' ||
    op.kind === 'habit.retry' ||
    op.kind === 'habit.confirm' ||
    op.kind === 'habit.dispute' ||
    op.kind === 'habit.revoke' ||
    op.kind === 'habit.excuse'
  ) {
    const payload = op.payload as { id?: string; at?: string; autoApprove?: boolean }
    const id = payload?.id
    if (!id) return parts
    const existing = parts.habits.observations.find((item) => item.id === id)
    if (!existing) return parts
    const at = payload.at ?? new Date().toISOString()
    let patched: HabitObservation | null = null
    if (op.kind === 'habit.repair') {
      patched = childRepairPatch(existing, at, payload.autoApprove !== false)
    } else if (op.kind === 'habit.help') {
      patched = existing.status === 'pending_repair' ? { ...existing, status: 'pending_help', updatedAt: at } : null
    } else if (op.kind === 'habit.retry') {
      patched = existing.status === 'pending_help' ? { ...existing, status: 'pending_repair', updatedAt: at } : null
    } else if (op.kind === 'habit.confirm') {
      patched =
        existing.status === 'pending_help' || existing.status === 'pending_confirm'
          ? { ...existing, status: 'repaired', repairedAt: at, repairedBy: 'parent', updatedAt: at }
          : null
    } else if (op.kind === 'habit.dispute') {
      patched =
        existing.status === 'pending_repair'
          ? { ...existing, status: 'disputed', updatedAt: at }
          : null
    } else if (op.kind === 'habit.excuse') {
      patched =
        existing.status === 'revoked' || existing.status === 'excused' || existing.status === 'logged'
          ? null
          : { ...existing, status: 'excused', updatedAt: at }
    } else {
      patched =
        !isClosedHabitStatus(existing.status) && existing.status !== 'repaired'
          ? { ...existing, status: 'revoked', updatedAt: at }
          : null
    }
    if (!patched) return parts
    return {
      ...parts,
      habits: {
        ...parts.habits,
        observations: parts.habits.observations.map((item) => (item.id === id ? patched! : item))
      }
    }
  }
  if (op.kind === 'pet.adopt') {
    const outcome = applyPetAdoptOp(
      {
        children: parts.meta.children,
        pets: parts.pets.pets,
        redemptions: parts.redemptions,
        awards: parts.awards,
        medalAdjustments: parts.medalAdjustments
      },
      op.payload,
      { today: todayKey(), nowISO: nowISO() }
    )
    if (!outcome.ok || outcome.duplicate) return parts
    return {
      ...parts,
      pets: { ...parts.pets, pets: [...parts.pets.pets, outcome.pet] },
      redemptions: [...parts.redemptions, outcome.redemption]
    }
  }
  if (op.kind === 'pet.care') {
    const outcome = applyPetCareOp(
      { pets: parts.pets.pets },
      op.payload,
      { today: todayKey(), nowISO: nowISO(), opId: op.id }
    )
    if (!outcome.ok || outcome.duplicate) return parts
    return {
      ...parts,
      pets: {
        ...parts.pets,
        pets: parts.pets.pets.map((pet) => (pet.id === outcome.pet.id ? outcome.pet : pet))
      }
    }
  }
  if (op.kind === 'pet.evolve') {
    const payload = op.payload as { petId?: string; stageIndex?: number }
    const petId = payload?.petId
    if (!petId) return parts
    const target = parts.pets.pets.find((pet) => pet.id === petId)
    if (!target) return parts
    // 与电脑端 incoming 路径共用同一份夹紧规则：超出当前经验可达阶段一律夹到可达阶段，
    // 非法阶段（非整数 / 负数）直接丢弃
    const resolved = resolvePetEvolveStage(target, payload.stageIndex)
    if (!resolved.ok) return parts
    const stageIndex = resolved.stageIndex
    if ((target.celebratedStage ?? target.stageIndex) >= stageIndex) return parts
    const pets = parts.pets.pets.map((pet) =>
      pet.id === petId ? { ...pet, celebratedStage: stageIndex } : pet
    )
    const dex = parts.pets.petDex.some(
      (entry) => entry.childId === target.childId && entry.speciesId === target.speciesId
    )
      ? parts.pets.petDex.map((entry) =>
          entry.childId === target.childId && entry.speciesId === target.speciesId
            ? { ...entry, maxStage: Math.max(entry.maxStage, stageIndex) }
            : entry
        )
      : [
          ...parts.pets.petDex,
          { childId: target.childId, speciesId: target.speciesId, maxStage: stageIndex }
        ]
    return { ...parts, pets: { ...parts.pets, pets, petDex: dex } }
  }
  if (op.kind === 'voice.heard') {
    const payload = op.payload as { childId?: string; keys?: string[] }
    const childId = payload?.childId
    if (!childId || !Array.isArray(payload.keys) || payload.keys.length === 0) return parts
    const keys = payload.keys.filter((key) => typeof key === 'string' && key)
    if (keys.length === 0) return parts
    const index = parts.voice.heard.findIndex((row) => row.childId === childId)
    const existing = index >= 0 ? parts.voice.heard[index].keys : []
    const merged = [...new Set([...existing, ...keys])].slice(-4000)
    if (index >= 0 && merged.length === existing.length) return parts
    const row = { childId, keys: merged }
    return {
      ...parts,
      voice: {
        ...parts.voice,
        heard:
          index >= 0
            ? parts.voice.heard.map((item, i) => (i === index ? row : item))
            : [...parts.voice.heard, row]
      }
    }
  }
  return parts
}

/**
 * 合并电脑分区与手机本地缓存：
 * - 服务端返回的分区整体替换本地对应分区，桌面删除后手机也会消失；
 * - 之后重放尚未提交的操作，保证离线新增仍可见。
 */
export function applyParts(
  current: SyncParts,
  next: Partial<SyncParts>,
  pending: MobileOp[] = []
): SyncParts {
  const merged: SyncParts = {
    ...current,
    ...(next.meta ? { meta: next.meta } : {}),
    ...(next.checkins ? { checkins: next.checkins } : {}),
    ...(next.ledger ? { ledger: next.ledger } : {}),
    ...(next.awards ? { awards: next.awards } : {}),
    ...(next.redemptions ? { redemptions: next.redemptions } : {}),
    ...(next.medalAdjustments ? { medalAdjustments: next.medalAdjustments } : {}),
    ...(next.timers ? { timers: next.timers } : {}),
    ...(next.study ? { study: next.study } : {}),
    ...(next.habits ? { habits: next.habits } : {}),
    ...(next.pets ? { pets: next.pets } : {}),
    ...(next.voice ? { voice: next.voice } : {}),
    ...(next.starEnergy ? { starEnergy: next.starEnergy } : {})
  }
  return pending.reduce(replayOp, merged)
}
