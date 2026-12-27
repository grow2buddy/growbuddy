/**
 * 云端中继（`server/src/routes/sync.ts`）的分区白名单。
 *
 * 这份清单必须与 `src/shared/sync/types.ts` 的 `SYNC_PART_NAMES` 完全一致。
 * 服务端按 NodeNext 编译，types 模块内部是免扩展名的相对导入，直接引会报错，
 * 所以这里手抄一份；一致性由 `server/test/sync-parts.test.ts` 断言——
 * 任一侧增删分区而另一侧没跟上，单测直接失败，避免"手机推上来、云端拒收"的静默丢数据。
 */
export const PART_NAMES: ReadonlySet<string> = new Set([
  'meta',
  'checkins',
  'ledger',
  'awards',
  'redemptions',
  'medalAdjustments',
  'timers',
  'study',
  'habits',
  'pets',
  'voice',
  'starEnergy'
])
