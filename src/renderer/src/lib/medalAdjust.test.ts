import { describe, expect, it } from 'vitest'
import type { MedalAdjustment } from '@shared/types'
import { summarizeManualAdjustments, ADJUST_QUICK_AMOUNTS } from './medalAdjust'

function makeAdjust(
  id: string,
  amount: number,
  reason: string,
  by: MedalAdjustment['by'] = 'parent',
  at = '2026-12-01T00:00:00.000Z'
): MedalAdjustment {
  return { id, childId: 'child_test', amount, reason, at, by }
}

describe('summarizeManualAdjustments', () => {
  it('按方向聚合高频原因并取金额众数', () => {
    const entries = [
      makeAdjust('1', -1, '作业未按时完成'),
      makeAdjust('2', -1, '作业未按时完成'),
      makeAdjust('3', -2, '书房未收拾'),
      makeAdjust('4', 1, '江边跑步'),
      makeAdjust('5', 1, '江边跑步'),
      makeAdjust('6', 2, '江边跑步')
    ]
    const summary = summarizeManualAdjustments(entries)

    expect(summary.minus[0]).toMatchObject({ reason: '作业未按时完成', amount: 1, count: 2 })
    const run = summary.plus.find((item) => item.reason === '江边跑步')
    expect(run?.amount).toBe(1) // 众数：1 出现两次，2 出现一次
    expect(run?.count).toBe(3)
  })

  it('过滤补偿、初始、测试等噪声原因，不进入建议', () => {
    const entries = [
      makeAdjust('1', 18, '数据丢失补偿（抵消自动扣减）'),
      makeAdjust('2', 3, '初始勋章'),
      makeAdjust('3', 105, '测试'),
      makeAdjust('4', -1, '游戏超时')
    ]
    const summary = summarizeManualAdjustments(entries)
    const reasons = [...summary.plus, ...summary.minus].map((item) => item.reason)
    expect(reasons.some((reason) => /补偿|初始|测试/.test(reason))).toBe(false)
    expect(summary.minus[0].reason).toBe('游戏超时')
  })

  it('历史不足时用通用默认项补足，且去重', () => {
    const summary = summarizeManualAdjustments([makeAdjust('1', -1, '游戏超时')])
    expect(summary.minus.length).toBeGreaterThan(1)
    expect(summary.minus.filter((item) => item.reason === '游戏超时')).toHaveLength(1)
    expect(summary.plus.length).toBeGreaterThan(1)
  })

  it('系统自动扣减不参与建议，但最近一次只取家长记录', () => {
    const entries = [
      makeAdjust('1', -1, '必打卡「刷牙」未完成，自动扣减', 'system'),
      makeAdjust('2', 2, '主动做家务', 'parent')
    ]
    const summary = summarizeManualAdjustments(entries)
    expect(summary.plus.some((item) => item.reason.includes('自动扣减'))).toBe(false)
    expect(summary.last).toEqual({ amount: 2, reason: '主动做家务' })
  })

  it('无家长记录时返回空建议与空最近记录', () => {
    const summary = summarizeManualAdjustments([makeAdjust('1', -1, '漏打', 'system')])
    expect(summary.last).toBeNull()
    expect(summary.plus.every((item) => item.count === 0)).toBe(true)
  })

  it('快捷金额档位为 1、2、3', () => {
    expect(ADJUST_QUICK_AMOUNTS).toEqual([1, 2, 3])
  })
})
