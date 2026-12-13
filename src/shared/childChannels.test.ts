import { describe, expect, it } from 'vitest'
import { CHILD_CHANNELS, childrenForChannel, resolveChannels } from './childChannels'

describe('孩子各端展示开关', () => {
  it('缺省时五个端都展示，书桌端排在电脑端之后', () => {
    expect(resolveChannels(undefined)).toEqual({
      phone: true,
      tv: true,
      cast: true,
      desktop: true,
      desk: true
    })
    expect(CHILD_CHANNELS.map((item) => item.key)).toEqual([
      'phone',
      'tv',
      'cast',
      'desktop',
      'desk'
    ])
  })

  it('关掉书桌端只影响书桌端，其他端照常展示', () => {
    const hidden = { channels: { desk: false } }
    const shown = { channels: undefined }
    expect(childrenForChannel([hidden, shown], 'desk')).toEqual([shown])
    expect(childrenForChannel([hidden, shown], 'desktop')).toHaveLength(2)
    expect(childrenForChannel([hidden, shown], 'phone')).toHaveLength(2)
  })
})