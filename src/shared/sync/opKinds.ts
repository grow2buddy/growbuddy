/**
 * 手机 / 平板端推送到电脑端的操作类型清单——唯一事实来源。
 *
 * 桌面端 LAN 服务（src/main/lanlink/server.ts）与云端中继服务
 * （server/src/routes/sync.ts）共用同一份，避免两边白名单漂移
 * 导致某些操作在某条链路上被静默丢弃、永远同步不掉。
 *
 * 新增操作类型时只需改这里，两端自动同步。
 */
export const MOBILE_OP_KINDS = [
  'checkin.create',
  'checkin.delete',
  'ledger.create',
  'ledger.delete',
  'redemption.create',
  'medal.adjust',
  'study.homework.upsert',
  'study.knowledge.review',
  'habit.create',
  'habit.room',
  'habit.repair',
  'habit.help',
  'habit.retry',
  'habit.confirm',
  'habit.dispute',
  'habit.revoke',
  'habit.excuse',
  'habit.rule.toggle',
  'pet.adopt',
  'pet.care',
  'pet.evolve',
  'voice.heard'
] as const

export type MobileOpKind = (typeof MOBILE_OP_KINDS)[number]

export const MOBILE_OP_KIND_SET: ReadonlySet<MobileOpKind> = new Set(MOBILE_OP_KINDS)

/** 运行时校验任意值是否为合法的操作类型 */
export function isMobileOpKind(value: unknown): value is MobileOpKind {
  return typeof value === 'string' && MOBILE_OP_KIND_SET.has(value as MobileOpKind)
}
