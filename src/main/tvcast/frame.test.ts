import { describe, expect, it } from 'vitest'
import { surfaceQuote } from '../../shared/quotes'
import { buildTvFrameHtml, escapeHtml, frameSignature, type TvFrameChild } from './frame'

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
    weekCount: 9,
    lastCheckinLabel: '19:05',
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

describe('frameSignature', () => {
  const base = { children: [child()] }

  it('同一分钟前后的画面签名一致，分钟级时钟不再触发重编码', () => {
    const a = frameSignature({ now: new Date('2026-12-24T19:30:05'), ...base })
    const b = frameSignature({ now: new Date('2026-12-24T19:30:55'), ...base })
    const c = frameSignature({ now: new Date('2026-12-24T19:31:05'), ...base })
    expect(b).toBe(a)
    expect(c).toBe(a)
  })

  it('业务数据变化时签名随之变化', () => {
    const a = frameSignature({ now: new Date('2026-12-24T19:30:05'), ...base })
    const b = frameSignature({
      now: new Date('2026-12-24T19:30:05'),
      children: [child({ done: 2, percent: 100 })]
    })
    const c = frameSignature({ now: new Date('2026-12-25T09:00:00'), ...base })
    expect(b).not.toBe(a)
    // 跨天也算内容变化
    expect(c).not.toBe(a)
  })

  it('计时、史诗、时段引导变化都会改变签名', () => {
    const now = new Date('2026-12-24T19:30:05')
    const a = frameSignature({ now, ...base })
    const timer = frameSignature({
      now,
      ...base,
      timers: [
        { emoji: '📺', title: '看电视', childName: '小明', minutes: 20, endsAtLabel: '19:48' }
      ]
    })
    const epic = frameSignature({
      now,
      ...base,
      activeEpic: {
        childId: 'child-1',
        childName: '小明',
        packId: 'poetry',
        packTitle: '诗境之旅',
        packEmoji: '📜',
        stageId: 'stage-1',
        stageTitle: '山水卷',
        stageEmoji: '⛰️',
        startedAt: '2026-12-24T11:00:00.000Z'
      }
    })
    const segment = frameSignature({ now, ...base, segment: 'evening' })
    for (const other of [timer, epic, segment]) expect(other).not.toBe(a)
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
    expect(html).toContain('本周打卡')
    expect(html).toContain('最近打卡 19:05')
    expect(html).toContain('还有 1 项待完成')
  })

  it('页头右侧只显示日期与星期，分钟级时钟不再烤进画面', () => {
    const html = buildTvFrameHtml({ now: new Date('2026-11-20T19:30:00'), children: [child()] })
    expect(html).toContain('<strong>11月20日</strong>')
    expect(html).toContain('<span>星期五</span>')
    // 分钟级时间一旦烤进画面，签名就会每分钟变化，逼出每分钟一次 4K 重编码
    expect(html).not.toContain('<strong>19:30</strong>')
  })

  it('收拾板块有任务时按孩子展示待收拾，没有任务时不渲染', () => {
    const html = buildTvFrameHtml({
      now: new Date('2026-11-20T19:30:00'),
      children: [
        child({
          tidy: [
            { emoji: '🧦', title: '袜子乱丢', deadlineLabel: '还剩 2 小时' },
            { emoji: '🧸', title: '玩具没收', deadlineLabel: '还剩 30 分钟' }
          ]
        })
      ]
    })
    expect(html).toContain('class="tidy-row"')
    expect(html).toContain('待收拾 2 件')
    expect(html).toContain('袜子乱丢')
    expect(html).toContain('还剩 2 小时')
    expect(html).toContain('玩具没收')

    const empty = buildTvFrameHtml({ now: new Date('2026-11-20T19:30:00'), children: [child()] })
    expect(empty).not.toContain('class="tidy-row"')
  })

  it('待收拾超过 3 件时折叠剩余数量，标题会转义', () => {
    const html = buildTvFrameHtml({
      now: new Date('2026-11-20T19:30:00'),
      children: [
        child({
          tidy: [
            { emoji: '🧦', title: '<b>袜子</b>', deadlineLabel: '还剩 2 小时' },
            { emoji: '👟', title: '鞋子乱放', deadlineLabel: '还剩 1 小时' },
            { emoji: '🗑️', title: '垃圾没进桶', deadlineLabel: '还剩 40 分钟' },
            { emoji: '🧸', title: '玩具没收', deadlineLabel: '还剩 20 分钟' }
          ]
        })
      ]
    })
    expect(html).toContain('待收拾 4 件')
    expect(html).toContain('&lt;b&gt;袜子&lt;/b&gt;')
    expect(html).not.toContain('<b>袜子</b>')
    expect(html).toContain('class="tidy-chip tidy-more">+1')
  })

  it('页脚带今日一句和出处，且注明是 TV 那份顺序', () => {
    const html = buildTvFrameHtml({ now: new Date('2026-11-20T19:30:00'), children: [child()] })
    expect(html).toContain('class="quote-text"')
    expect(html).toContain('class="quote-source"')
    const expected = surfaceQuote('family', '2026-11-20', 'tv')
    expect(html).toContain(escapeHtml(expected.text))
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

  it('正在计时时在看板底部显示计时信息', () => {
    const html = buildTvFrameHtml({
      now: new Date('2026-11-20T19:30:00'),
      children: [child()],
      timers: [
        {
          emoji: '📺',
          title: '看电视',
          childName: '小明',
          minutes: 20,
          endsAtLabel: '19:48'
        }
      ]
    })
    expect(html).toContain('正在计时')
    expect(html).toContain('看电视')
    expect(html).toContain('共 20 分钟')
    expect(html).toContain('19:48 结束')
    expect(html).toContain('with-timers')
  })

  it('超过两个孩子时只渲染传入的两张卡片并提示其余数量', () => {
    const html = buildTvFrameHtml({
      now: new Date('2026-11-20T19:30:00'),
      children: [child({ name: '小明' }), child({ name: '小红' })],
      totalChildren: 4
    })
    expect(html).toContain('小明')
    expect(html).toContain('小红')
    expect(html).toContain('另有 2 位宝贝')
  })

  it('突出必达卡与学习概况', () => {
    const html = buildTvFrameHtml({
      now: new Date('2026-11-20T19:30:00'),
      children: [
        child({
          requiredDone: 1,
          requiredTotal: 2,
          items: [
            { emoji: '📚', name: '阅读', done: true, required: true },
            { emoji: '⚽', name: '运动', done: false }
          ],
          study: {
            total: 2,
            done: 1,
            subject: '数学',
            title: '口算练习',
            status: 'done',
            comment: '计算又快又稳'
          }
        })
      ]
    })
    expect(html).toContain('必达 1/2')
    expect(html).toContain('item-tag')
    expect(html).toContain('学习')
    expect(html).toContain('数学 · 口算练习')
    expect(html).toContain('计算又快又稳')
  })

  it('已开营的史诗展示关卡进度、章节与待确认状态', () => {
    const html = buildTvFrameHtml({
      now: new Date('2026-11-20T19:30:00'),
      children: [
        child({
          epic: [
            {
              packId: 'poetry',
              title: '诗境之旅',
              emoji: '📜',
              done: 8,
              total: 20,
              chapter: '山水卷',
              pending: 2
            },
            {
              packId: 'star',
              title: '星空探索',
              emoji: '🌌',
              done: 3,
              total: 12,
              finished: false,
              todayDone: 1
            }
          ]
        })
      ]
    })
    expect(html).toContain('class="epic-row"')
    expect(html).toContain('诗境之旅')
    expect(html).toContain('8/20')
    expect(html).toContain('山水卷')
    expect(html).toContain('待确认 2 关')
    expect(html).toContain('星空探索')
    expect(html).toContain('今日 +1')
  })

  it('没有开营史诗时不渲染史诗块', () => {
    const html = buildTvFrameHtml({ now: new Date('2026-11-20T19:30:00'), children: [child()] })
    expect(html).not.toContain('class="epic-row"')
  })

  it('展示今日兑换与记账概览', () => {
    const html = buildTvFrameHtml({
      now: new Date('2026-11-20T19:30:00'),
      children: [
        child({
          redeem: { count: 2, items: [{ emoji: '🎮', name: '玩平板', cost: 5 }] },
          ledger: { balance: 325, incomeToday: 100, expenseToday: 50 }
        })
      ]
    })
    expect(html).toContain('兑换 2 次')
    expect(html).toContain('玩平板')
    expect(html).toContain('−5 勋章')
    expect(html).toContain('余额 ¥3.25')
    expect(html).toContain('收 +1.00')
    expect(html).toContain('支 −0.50')
  })

  it('没有兑换与记账时不渲染钱包行', () => {
    const html = buildTvFrameHtml({ now: new Date('2026-11-20T19:30:00'), children: [child()] })
    expect(html).not.toContain('class="wallet-row"')
  })

  it('没有计时时不渲染计时栏', () => {
    const html = buildTvFrameHtml({ now: new Date('2026-11-20T19:30:00'), children: [child()] })
    expect(html).not.toContain('正在计时')
    expect(html).not.toContain('class="grid count-1 with-timers"')
  })

  it('分时段引导按时段渲染对应标题与建议', () => {
    const morning = buildTvFrameHtml({
      now: new Date('2026-11-21T09:10:00'),
      children: [child()],
      segment: 'morning'
    })
    expect(morning).toContain('晨间引导')
    expect(morning).toContain('阅读和户外运动')
    expect(morning).toContain('<section class="segment-guide"')

    const afternoon = buildTvFrameHtml({
      now: new Date('2026-11-21T15:10:00'),
      children: [child()],
      segment: 'afternoon'
    })
    expect(afternoon).toContain('闯关与学习')
    expect(afternoon).toContain('史诗关卡进度')

    const evening = buildTvFrameHtml({
      now: new Date('2026-11-21T18:40:00'),
      children: [child()],
      segment: 'evening'
    })
    expect(evening).toContain('习惯与奖励')
    expect(evening).toContain('可兑换奖励')
  })

  it('普通投屏不传时段时不渲染引导条', () => {
    const html = buildTvFrameHtml({ now: new Date('2026-11-20T19:30:00'), children: [child()] })
    expect(html).not.toContain('<section class="segment-guide"')
    expect(html).not.toContain('grid count-1 with-guide')
  })
})
