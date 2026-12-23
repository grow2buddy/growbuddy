import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_TERMS, termLabel } from './terms'
import {
  cssVarEntries,
  resetThemeIssueReports,
  resolveTheme,
  resolveThemeOrDefault,
  setThemeIssueReporter,
  type ThemeIssue
} from './resolve'
import { getTheme, listThemes, DEFAULT_THEME_ID } from './registry'
import { BASE_THEME } from './resolve'
import { BLOCK_WORLD_THEME } from './packs/block-world'
import { PET_GARDEN_THEME } from './packs/pet-garden'
import { isThemeAvailable } from './availability'
import { createFragmentState, BLOCK_WORLD_FRAGMENTS } from '../fragments'
import { isVersionAtLeast, parseVersion, validateThemePack } from './validate'

describe('主题包校验', () => {
  it('方块大陆是合法主题包', () => {
    const result = validateThemePack(BLOCK_WORLD_THEME)
    expect(result.ok).toBe(true)
    expect(result.errors).toEqual([])
  })

  it('萌宠花园是合法主题包且带齐 9 张碎片图', () => {
    const result = validateThemePack(PET_GARDEN_THEME)
    expect(result.ok).toBe(true)
    expect(result.errors).toEqual([])
    expect(PET_GARDEN_THEME.assets?.tiles).toHaveLength(9)
    expect(PET_GARDEN_THEME.assets?.cover).toBeTruthy()
  })

  it('萌宠花园的圆角与阴影沿用引擎变量名（r-* / shadow-e*）', () => {
    const vars = PET_GARDEN_THEME.vars
    // 00-foundation.css 只认这几个名字，写成 radius-* / e* 会静默失效
    expect(vars['r-sm']).toBeTruthy()
    expect(vars['r-md']).toBeTruthy()
    expect(vars['r-lg']).toBeTruthy()
    expect(vars['r-xl']).toBeTruthy()
    expect(vars['r-pill']).toBe('999px')
    expect(vars['shadow-e1']).toBeTruthy()
    expect(vars['shadow-e2']).toBeTruthy()
    expect(vars['shadow-e3']).toBeTruthy()
    expect(vars['shadow-press']).toBeTruthy()
    for (const key of Object.keys(vars)) {
      expect(key.startsWith('radius-')).toBe(false)
      expect(/^(e\d|press)$/.test(key)).toBe(false)
    }
  })

  it('缺字段直接失败', () => {
    expect(validateThemePack(null).ok).toBe(false)
    expect(validateThemePack({}).ok).toBe(false)
    expect(validateThemePack({ id: 'x', name: 'a', version: '1.0.0' }).ok).toBe(false)
  })

  it('拒绝 url() 与脚本类取值', () => {
    const bad = {
      id: 'evil-theme',
      name: 'evil',
      version: '1.0.0',
      vars: { bg: 'url(javascript:alert(1))' }
    }
    const result = validateThemePack(bad)
    expect(result.ok).toBe(false)
    expect(result.errors.join()).toContain('bg')
  })

  it('拒绝不合法的变量名', () => {
    const bad = {
      id: 'bad-theme',
      name: 'bad',
      version: '1.0.0',
      vars: { '--bg': '#fff' }
    }
    expect(validateThemePack(bad).ok).toBe(false)
  })

  it('碎片图必须 9 张', () => {
    const bad = {
      id: 'half-theme',
      name: 'half',
      version: '1.0.0',
      vars: { bg: '#fff' },
      assets: { tiles: ['a.svg', 'b.svg'] }
    }
    expect(validateThemePack(bad).ok).toBe(false)
  })

  it('dropRate 越界失败', () => {
    expect(
      validateThemePack({
        id: 'rate-theme',
        name: 'r',
        version: '1.0.0',
        vars: { bg: '#fff' },
        dropRate: { rare: 1.4, pity: 8 }
      }).ok
    ).toBe(false)
  })
})

describe('版本比较', () => {
  it('按段落比较', () => {
    expect(isVersionAtLeast('1.16.0', '1.16.0')).toBe(true)
    expect(isVersionAtLeast('1.17.2', '1.16.0')).toBe(true)
    expect(isVersionAtLeast('1.15.9', '1.16.0')).toBe(false)
    expect(isVersionAtLeast('2.0.0', '1.99.99')).toBe(true)
  })

  it('非数字段落按 0 处理', () => {
    expect(parseVersion('1.2.3-beta')).toEqual([1, 2, 3, 0])
  })
})

describe('主题解析', () => {
  it('版本不足时返回 null', () => {
    expect(resolveTheme(BLOCK_WORLD_THEME, '1.15.0')).toBeNull()
    expect(resolveTheme(BLOCK_WORLD_THEME, '1.16.0')).not.toBeNull()
  })

  it('非法输入回落到基准主题', () => {
    const fallback = resolveThemeOrDefault({ id: 'oops' }, '1.16.0')
    expect(fallback.id).toBe('default')
    expect(fallback.vars).toEqual({})
  })

  it('未提供的字段补默认值', () => {
    const theme = resolveThemeOrDefault(BLOCK_WORLD_THEME, '1.16.0')
    expect(theme.dropRate).toEqual({ rare: 0.3, pity: 8 })
    expect(theme.terms.checkin).toBe('采集')
    expect(theme.chapters).toHaveLength(5)
  })

  it('CSS 变量带 -- 前缀输出', () => {
    const theme = resolveThemeOrDefault(BLOCK_WORLD_THEME, '1.16.0')
    const entries = cssVarEntries(theme)
    expect(entries.every(([key]) => key.startsWith('--'))).toBe(true)
    expect(entries.find(([key]) => key === '--radius')?.[1]).toBe('2px')
  })

  it('主题列表按版本过滤', () => {
    // 1.15.0 低于方块大陆 / 萌宠花园的 minAppVersion，只剩基准主题
    expect(listThemes('1.15.0')).toHaveLength(1)
    // 1.16.0 起方块大陆与萌宠花园都可用；小芽伙伴主题已移除，不再随版本增加
    expect(listThemes('1.16.0')).toHaveLength(3)
    expect(listThemes('1.21.0')).toHaveLength(3)
  })

  it('可以按 id 取到萌宠花园', () => {
    expect(getTheme('1.16.0', 'pet-garden').id).toBe('pet-garden')
    expect(getTheme('1.16.0', 'pet-garden').terms.energy).toBe('阳光')
  })

  it('未知 id 回落默认主题', () => {
    expect(getTheme('1.16.0', 'not-exists').id).toBe('default')
    expect(getTheme('1.16.0', undefined).id).toBe('default')
  })
})

describe('默认主题 default', () => {
  it('校验通过：免费、不覆盖任何变量、不配置碎片图集 / 抽卡 / 章节', () => {
    const result = validateThemePack(BASE_THEME)
    expect(result.ok).toBe(true)
    expect(result.errors).toEqual([])
    expect(BASE_THEME.availability).toBe('free')
    expect(BASE_THEME.vars).toEqual({})
    expect(BASE_THEME.assets?.tiles).toBeUndefined()
    expect(BASE_THEME.dropRate).toBeUndefined()
    expect(BASE_THEME.chapters).toBeUndefined()
  })

  it('解析后 availability 为 free，且是默认主题', () => {
    const theme = resolveTheme(BASE_THEME, '1.21.0')
    expect(theme?.availability).toBe('free')
    expect(DEFAULT_THEME_ID).toBe('default')
  })

  it('免费主题即使没有碎片状态也可装备', () => {
    expect(isThemeAvailable({ id: 'default', availability: 'free' }, null)).toBe(true)
    expect(isThemeAvailable({ id: 'default', availability: 'free' }, createFragmentState('c1', '2026-12-21'))).toBe(true)
  })

  it('收集主题未集齐不可装备，集齐后可装备', () => {
    const state = createFragmentState('c1', '2026-12-21')
    expect(isThemeAvailable({ id: 'block-world', availability: 'collectible' }, state)).toBe(false)
    expect(isThemeAvailable({ id: 'block-world', availability: 'collectible' }, null)).toBe(false)
    const complete = {
      ...state,
      owned: { 'block-world': BLOCK_WORLD_FRAGMENTS.map((f) => f.id) }
    }
    expect(isThemeAvailable({ id: 'block-world', availability: 'collectible' }, complete)).toBe(true)
  })

  it('免费主题配置 tiles 或缺封面都被拒绝', () => {
    const withTiles = { ...BASE_THEME, assets: { cover: 'x.webp', tiles: ['a.webp'] } }
    expect(validateThemePack(withTiles).ok).toBe(false)
    const noCover = { ...BASE_THEME, assets: {} }
    expect(validateThemePack(noCover).ok).toBe(false)
  })
})

describe('术语层', () => {
  const theme = resolveThemeOrDefault(BLOCK_WORLD_THEME, '1.16.0')

  it('主题词优先', () => {
    expect(termLabel('checkin', theme.terms)).toBe('采集')
  })

  it('家长端/直白模式强制默认词', () => {
    expect(termLabel('checkin', theme.terms, 'plain')).toBe(DEFAULT_TERMS.checkin)
  })

  it('缺失的 key 回落默认词', () => {
    expect(termLabel('rank', {} as never)).toBe(DEFAULT_TERMS.rank)
    expect(termLabel('rank', { rank: '   ' })).toBe(DEFAULT_TERMS.rank)
  })
})
describe('主题包被丢弃时的告警', () => {
  afterEach(() => {
    setThemeIssueReporter(null)
    resetThemeIssueReports()
  })

  it('校验失败会带上具体错误并回落默认主题', () => {
    const issues: ThemeIssue[] = []
    setThemeIssueReporter((issue) => issues.push(issue))
    resetThemeIssueReports()

    const broken = {
      id: 'broken-theme',
      name: '坏掉的',
      version: '1.0.0',
      vars: { surface: '0 3px 0 #cdc4aa' }
    }
    expect(resolveTheme(broken, '1.16.0')).toBeNull()
    expect(issues).toHaveLength(1)
    expect(issues[0].packId).toBe('broken-theme')
    expect(issues[0].errors.join('')).toContain('surface')
  })

  it('同一个问题只报一次，避免反复渲染刷日志', () => {
    const issues: ThemeIssue[] = []
    setThemeIssueReporter((issue) => issues.push(issue))
    resetThemeIssueReports()

    const broken = { id: 'broken-theme', name: '坏掉的', version: '1.0.0', vars: { 'BAD KEY': '#fff' } }
    resolveTheme(broken, '1.16.0')
    resolveTheme(broken, '1.16.0')
    resolveTheme(broken, '1.16.0')
    expect(issues).toHaveLength(1)
  })

  it('应用版本低于 minAppVersion 也会告警', () => {
    const issues: ThemeIssue[] = []
    setThemeIssueReporter((issue) => issues.push(issue))
    resetThemeIssueReports()

    expect(resolveTheme(BLOCK_WORLD_THEME, '1.0.0')).toBeNull()
    expect(issues).toHaveLength(1)
    expect(issues[0].packId).toBe('block-world')
    expect(issues[0].errors[0]).toContain('应用版本')
  })

  it('合法主题包不产生告警', () => {
    const issues: ThemeIssue[] = []
    setThemeIssueReporter((issue) => issues.push(issue))
    resetThemeIssueReports()

    expect(resolveTheme(BLOCK_WORLD_THEME, '1.16.0')).not.toBeNull()
    expect(issues).toHaveLength(0)
  })
})