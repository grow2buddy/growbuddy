import { describe, expect, it } from 'vitest'
import { CARE_ACTIONS, careActionCopy, careActionLabel } from './catalog'

describe('careActionCopy', () => {
  it('宠物喝水，植物浇水和施肥', () => {
    expect(careActionCopy('water', 'pet')).toEqual({ label: '喝水', emoji: '💧' })
    expect(careActionCopy('water', 'plant')).toEqual({ label: '浇水', emoji: '💧' })
    expect(careActionCopy('feed', 'plant')).toEqual({ label: '施肥', emoji: '🌱' })
  })

  it('宠物喂食和玩耍沿用通用图标', () => {
    expect(careActionCopy('feed', 'pet')).toEqual({ label: '喂食', emoji: '🍖' })
    expect(careActionCopy('play', 'pet')).toEqual({ label: '玩耍', emoji: '🎾' })
    expect(careActionCopy('play', 'plant')).toEqual({ label: '玩耍', emoji: '🎾' })
  })

  it('每个照顾动作在宠物和植物上都有文案与图标', () => {
    for (const kind of ['pet', 'plant'] as const) {
      for (const action of CARE_ACTIONS) {
        const copy = careActionCopy(action.action, kind)
        expect(copy.label).not.toBe('')
        expect(copy.emoji).not.toBe('')
      }
    }
  })
})

describe('careActionLabel', () => {
  it('与 careActionCopy 的文案保持一致', () => {
    expect(careActionLabel('water', 'pet')).toBe('喝水')
    expect(careActionLabel('water', 'plant')).toBe('浇水')
    expect(careActionLabel('feed', 'plant')).toBe('施肥')
  })
})
