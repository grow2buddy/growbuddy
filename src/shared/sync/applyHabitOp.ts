/**
 * 桌面端应用手机 / 平板上行"习惯提醒"操作的纯函数实现。
 * 抽离到共享层便于单测；store.tsx 的 applyIncomingOp 直接调用。
 *
 * 口径与桌面端一致的部分全部复用 habits.ts：
 * - 创建：仅补记录，不动勋章（扣章只在超时结算时发生）
 * - 自证修复：走 repairHabitByChild，自证即通过开关在电脑端读，手机端只发意向
 * - 撤销 / 求助 / 申诉：状态机漂移由 habits.ts 决定，越界即 invalid_status
 */
import type { AppData, HabitObservation } from '../types'
import {
  addHabitRoom,
  disputeHabit,
  habitSettings,
  isClosedHabitStatus,
  repairHabitByChild,
  requestHabitHelp,
  revokeHabit
} from '../habits'
import { nowISO } from '../date'

export interface HabitOpOutcome {
  data: AppData
  changed: boolean
  duplicate: boolean
}

/** 手机端建记录：同 id 幂等；缺 childId 视为脏数据 */
export function applyHabitCreateOp(
  data: AppData,
  record: HabitObservation
): HabitOpOutcome {
  if (!record?.id || !record.childId) throw new Error('习惯记录不完整')
  const list = data.habitObservations ?? []
  if (list.some((item) => item.id === record.id)) {
    return { data, changed: false, duplicate: true }
  }
  if (!record.date || !record.at) throw new Error('习惯记录缺少时间')
  const next: HabitObservation = {
    ...record,
    status: record.kind === 'civil' ? 'logged' : 'pending_repair',
    updatedAt: record.updatedAt || nowISO()
  }
  return {
    data: { ...data, habitObservations: [...list, next] },
    changed: true,
    duplicate: false
  }
}

export interface HabitSignalPayload {
  id?: string
  at?: string
}

/**
 * 手机端把临时输入的位置并进共享「家庭空间」清单。
 * 已在清单里或超出上限时按重复处理，手机端不重试。
 */
export function applyHabitRoomOp(data: AppData, payload: { name?: string }): HabitOpOutcome {
  const name = String(payload?.name ?? '').trim()
  if (!name) throw new Error('缺少空间名称')
  const base = habitSettings(data)
  const rooms = addHabitRoom(base.rooms, name)
  if (!rooms) return { data, changed: false, duplicate: true }
  return {
    data: { ...data, settings: { ...data.settings, habit: { ...base, rooms } } },
    changed: true,
    duplicate: false
  }
}

/** 孩子端的三个动作 + 家长端撤销，全部只改状态 */
export function applyHabitSignalOp(
  data: AppData,
  kind: 'habit.repair' | 'habit.help' | 'habit.dispute' | 'habit.revoke',
  payload: HabitSignalPayload
): HabitOpOutcome {
  const id = payload?.id
  if (!id) throw new Error('缺少习惯记录编号')
  const observation = (data.habitObservations ?? []).find((item) => item.id === id)
  if (!observation) return { data, changed: false, duplicate: true }
  const at = payload.at ?? nowISO()
  // 重复推送同一动作：状态已经到位就当作重复，不再改写 repairedAt
  if (
    (kind === 'habit.repair' && (observation.status === 'repaired' || observation.status === 'pending_confirm')) ||
    (kind === 'habit.help' && observation.status === 'pending_help') ||
    (kind === 'habit.dispute' && observation.status === 'disputed') ||
    (kind === 'habit.revoke' && isClosedHabitStatus(observation.status))
  ) {
    return { data, changed: false, duplicate: true }
  }
  const result =
    kind === 'habit.repair'
      ? repairHabitByChild(data, id, at)
      : kind === 'habit.help'
        ? requestHabitHelp(data, id, at)
        : kind === 'habit.dispute'
          ? disputeHabit(data, id, at)
          : revokeHabit(data, id, at)
  if (result.reason) {
    // 越界状态按"重复/已处理"处理，避免手机端无限重试
    if (result.reason === 'invalid_status') return { data, changed: false, duplicate: true }
    throw new Error(
      result.reason === 'not_found' ? '习惯记录不存在' : `操作不被允许：${result.reason}`
    )
  }
  return { data: result.data, changed: true, duplicate: false }
}
