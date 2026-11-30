import type { Checkin, LedgerEntry, MobileOp } from '../types'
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
        }
      },
      hasParentPin: false,
      activeChildId: null
    },
    checkins: [],
    ledger: { entries: [], allowances: [] },
    awards: [],
    redemptions: [],
    medalAdjustments: [],
    timers: []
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
    return {
      ...parts,
      ledger: { ...parts.ledger, entries: [...parts.ledger.entries, record] }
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
    ...(next.timers ? { timers: next.timers } : {})
  }
  return pending.reduce(replayOp, merged)
}
