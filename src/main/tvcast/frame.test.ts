import { describe, expect, it } from 'vitest'
import { buildTvFrameHtml, escapeHtml, type TvFrameChild } from './frame'

function child(overrides: Partial<TvFrameChild> = {}): TvFrameChild {
  return {
    name: '小明',
    avatar: '🐻',
    color: '#f97316',
    stageLabel: '小学低年级',
    done: 1,
    total: 2,
    percent: 50,
    streak: 3,
    items: [
      { emoji: '📚', name: '阅读', done: true },
      { emoji: '⚽', name: '运动', done: false }
    ],
    awards: [],
    goals: [],
    ...overrides
  }
}

describe('escapeHtml', () => {
  it('转义用户输入中的特殊字符', () => {
    expect(escapeHtml('<b>&"\'')).toBe('&lt;b&gt;&amp;&quot;&#39;')
  })
})

describe('buildTvFrameHtml', () => {
  it('包含孩子、完成度与任务状态', () => {
    const html = buildTvFrameHtml({ now: new Date('2026-11-20T19:30:00'), children: [child()] })
    expect(html).toContain('小明')
    expect(html).toContain('50%')
    expect(html).toContain('1/2')
    expect(html).toContain('阅读')
    expect(html).toContain('✓ 完成')
    expect(html).toContain('等待中')
  })

  it('孩子名字中的 HTML 会被转义', () => {
    const html = buildTvFrameHtml({
      now: new Date('2026-11-20T19:30:00'),
      children: [child({ name: '<script>alert(1)</script>' })]
    })
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('没有孩子时展示引导文案', () => {
    const html = buildTvFrameHtml({ now: new Date('2026-11-20T19:30:00'), children: [] })
    expect(html).toContain('还没有添加孩子档案')
  })
})
