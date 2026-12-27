import { describe, expect, it } from 'vitest'
import { PART_NAMES } from '../src/routes/syncParts'
import { SYNC_PART_NAMES } from '../../src/shared/sync/types'

/**
 * 云端中继的分区白名单是共享常量 SYNC_PART_NAMES 的手抄副本（NodeNext 编译限制所致）。
 * 这组断言保证两边不会悄悄漂移：任一侧加/删分区，这里立刻失败。
 */
describe('同步分区白名单一致', () => {
  it('与 src/shared/sync/types.ts 的 SYNC_PART_NAMES 逐项一致（含顺序）', () => {
    expect([...PART_NAMES]).toEqual([...SYNC_PART_NAMES])
  })

  it('两份清单都没有重复项', () => {
    expect(new Set(SYNC_PART_NAMES).size).toBe(SYNC_PART_NAMES.length)
    expect(PART_NAMES.size).toBe(new Set(PART_NAMES).size)
  })

  it('客户端类型联合里的分区都能在服务端白名单里找到', () => {
    const missing = SYNC_PART_NAMES.filter((name) => !PART_NAMES.has(name))
    expect(missing).toEqual([])
  })
})
