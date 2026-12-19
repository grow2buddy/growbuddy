import { describe, expect, it } from 'vitest'
import { MOON_GRID, MOON_PEOPLE } from '@shared/moon'
import { personPin } from './moonMap'

/**
 * 一格结算的「四座城」长卷全靠 personPin 取城名：
 * 24 格 × 4 人共 96 个点，缺一个就会在结算页出现「不知何处」。
 */
describe('moonMap · 四座城', () => {
  it('96 个人每个都有位置点', () => {
    const missing = MOON_PEOPLE.filter((person) => !personPin(person.id)).map((person) => person.name)
    expect(missing).toEqual([])
  })

  it('24 格的四个点都能落到具体地名', () => {
    const slots = MOON_GRID.map((slot) => ({
      code: slot.code,
      pins: slot.four.map((name) => {
        const person = MOON_PEOPLE.find((item) => item.name === name)
        return person ? personPin(person.id) : null
      })
    }))
    const broken = slots.filter((slot) => slot.pins.some((pin) => !pin || !pin.place))
    expect(broken).toEqual([])
    expect(slots).toHaveLength(24)
  })
})
