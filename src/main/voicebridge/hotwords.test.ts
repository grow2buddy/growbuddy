import { describe, expect, it } from 'vitest'
import type { AppData } from '../../shared/types'
import { asrHotwords } from './hotwords'

/**
 * 识别热词表：孩子名、打卡项目名、奖励名都要带上，
 * 真机上「勋章→肾脏」「亲子阅读→亲子月读」这类错，靠词表能少几次。
 */

function data(partial: Record<string, unknown>): AppData {
  return {
    children: [],
    activities: [],
    rewards: [],
    ...partial
  } as unknown as AppData
}

describe('识别热词', () => {
  it('没有数据时也给固定的高频词，不返回空表', () => {
    expect(asrHotwords(null)).toEqual(['小芽', '打卡', '勋章', '兑换', '倒计时', '古诗', '背诗'])
  })

  it('带上孩子名、项目名、奖励名，并去掉重复', () => {
    const words = asrHotwords(
      data({
        children: [{ name: '小满' }, { name: '东东' }],
        activities: [{ name: '亲子阅读' }, { name: '打卡' }, { name: '户外运动' }],
        rewards: [{ name: '看动画片 20 分钟' }, { name: '小满' }]
      })
    )
    expect(words).toContain('小满')
    expect(words).toContain('东东')
    expect(words).toContain('亲子阅读')
    expect(words).toContain('户外运动')
    expect(words).toContain('看动画片 20 分钟')
    // 「打卡」是固定词，项目里再来一个不能重复
    expect(words.filter((word) => word === '打卡')).toHaveLength(1)
    expect(words.filter((word) => word === '小满')).toHaveLength(1)
  })

  it('空白名字不进表', () => {
    const words = asrHotwords(
      data({
        children: [{ name: '   ' }],
        activities: [{ name: '' }],
        rewards: [{ name: '  ' }]
      })
    )
    expect(words).toEqual(['小芽', '打卡', '勋章', '兑换', '倒计时', '古诗', '背诗'])
  })

  it('最多 60 个，别把腾讯云的额度撑满', () => {
    const activities = Array.from({ length: 100 }, (_, i) => ({ name: `项目${i}` }))
    const words = asrHotwords(data({ activities }))
    expect(words).toHaveLength(60)
  })
})
