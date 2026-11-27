import type {
  AppData,
  Checkin,
  LedgerEntry,
  MobileOp,
  MobileSnapshot
} from '@shared/types'

function unionById<T extends { id: string }>(host: T[], local: T[]): T[] {
  const merged = [...host]
  const seen = new Set(host.map((item) => item.id))
  for (const item of local) {
    if (!seen.has(item.id)) merged.push(item)
  }
  return merged
}

/** 电脑快照里的打卡会覆盖手机记录；已同步的图片沿用本地路径与同步标记，方便按需清理本地原图 */
function mergeCheckins(host: Checkin[], local: Checkin[]): Checkin[] {
  const localById = new Map(local.map((item) => [item.id, item]))
  const merged = host.map((item) => {
    const existing = localById.get(item.id)
    if (!existing?.images?.length || !item.images?.length) return item
    return {
      ...item,
      images: item.images.map((image, index) => {
        const localImage = existing.images?.[index]
        if (!localImage?.syncedAt) return image
        return {
          ...image,
          path: localImage.path || image.path,
          syncedAt: image.syncedAt ?? localImage.syncedAt
        }
      })
    }
  })
  return unionById(merged, local)
}

function replayOp(data: AppData, op: MobileOp): AppData {
  if (op.kind === 'checkin.create') {
    const record = op.payload as Checkin
    if (!record?.id || data.checkins.some((item) => item.id === record.id)) return data
    return { ...data, checkins: [...data.checkins, record] }
  }
  if (op.kind === 'checkin.delete') {
    const id = (op.payload as { id?: string }).id
    if (!id) return data
    return { ...data, checkins: data.checkins.filter((item) => item.id !== id) }
  }
  if (op.kind === 'ledger.create') {
    const record = op.payload as LedgerEntry
    if (!record?.id || data.ledger.some((item) => item.id === record.id)) return data
    return { ...data, ledger: [...data.ledger, record] }
  }
  if (op.kind === 'ledger.delete') {
    const id = (op.payload as { id?: string }).id
    if (!id) return data
    return { ...data, ledger: data.ledger.filter((item) => item.id !== id) }
  }
  return data
}

function pickActiveChild(local: AppData, snapshot: MobileSnapshot): string | null {
  // 多台设备各自切换孩子时互不打扰：本机选中的孩子仍存在于电脑档案就沿用
  if (local.activeChildId && snapshot.children.some((child) => child.id === local.activeChildId)) {
    return local.activeChildId
  }
  return snapshot.activeChildId ?? local.activeChildId ?? null
}

/**
 * 合并电脑快照与手机本地数据：
 * 共享配置以电脑为准；打卡 / 账目 / 勋章按 id 取并集（电脑优先）；
 * 最后把尚未上传的操作重放到本地，保证界面仍能看到未同步的记录。
 */
export function mergeSnapshot(
  local: AppData,
  snapshot: MobileSnapshot,
  pending: MobileOp[]
): AppData {
  const merged: AppData = {
    ...local,
    children: snapshot.children,
    activities: snapshot.activities,
    goals: snapshot.goals,
    rules: snapshot.rules,
    awards: unionById(snapshot.awards, local.awards),
    rewards: snapshot.rewards,
    redemptions: unionById(snapshot.redemptions, local.redemptions),
    medalAdjustments: unionById(snapshot.medalAdjustments, local.medalAdjustments),
    ledgerAllowances: snapshot.ledgerAllowances,
    checkins: mergeCheckins(snapshot.checkins, local.checkins),
    ledger: unionById(snapshot.ledger, local.ledger),
    settings: { ...snapshot.settings, parentPin: local.settings.parentPin },
    activeChildId: pickActiveChild(local, snapshot)
  }
  return pending.reduce(replayOp, merged)
}
