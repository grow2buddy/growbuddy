import { describe, expect, it } from 'vitest'
import {
  DEFAULT_MOBILE_THEME,
  MOBILE_THEMES,
  MOBILE_THEME_STORAGE_KEY,
  isMobileThemeId,
  loadMobileTheme,
  normalizeMobileTheme,
  saveMobileTheme,
  type ThemeStorage
} from './theme'

function memoryStorage(initial: Record<string, string> = {}): ThemeStorage {
  const values = { ...initial }
  return {
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value
    }
  }
}

describe('mobile themes', () => {
  it('内置 3 个换肤主题，并保留可回退的小花园', () => {
    expect(MOBILE_THEMES.map((item) => item.id)).toEqual([
      'default',
      'block-world',
      'ink',
      'space'
    ])
    expect(DEFAULT_MOBILE_THEME).toBe('ink')
    expect(MOBILE_THEMES.every((item) => item.cover.startsWith('./themes/'))).toBe(true)
    expect(MOBILE_THEMES.find((item) => item.id === 'default')?.scheme).toBe('auto')
    expect(MOBILE_THEMES.find((item) => item.id === 'space')?.scheme).toBe('dark')
  })

  it('未知主题一律回退到国风绘本', () => {
    expect(normalizeMobileTheme('unknown')).toBe('ink')
    expect(normalizeMobileTheme(null)).toBe('ink')
    expect(isMobileThemeId('space')).toBe(true)
    expect(isMobileThemeId('ink-wash')).toBe(false)
  })

  it('主题写入后可读回，存储异常时不影响启动', () => {
    const storage = memoryStorage()
    saveMobileTheme('space', storage)
    expect(storage.getItem(MOBILE_THEME_STORAGE_KEY)).toBe('space')
    expect(loadMobileTheme(storage)).toBe('space')

    const broken: ThemeStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      }
    }
    expect(() => saveMobileTheme('block-world', broken)).not.toThrow()
    expect(loadMobileTheme(broken)).toBe('ink')
  })

  it('旧值或空值按默认主题处理', () => {
    expect(loadMobileTheme(memoryStorage())).toBe('ink')
    expect(loadMobileTheme(memoryStorage({ [MOBILE_THEME_STORAGE_KEY]: 'pixel' }))).toBe('ink')
    expect(loadMobileTheme(memoryStorage({ [MOBILE_THEME_STORAGE_KEY]: 'default' }))).toBe('default')
  })
})
