import { describe, expect, it } from 'vitest'
import { parseAssistantChat } from './chat'
import { buildAssistantChatMessages } from './prompts'

const options = { childIds: ['c1'], today: '2026-11-16' }

describe('小芽对话解析', () => {
  it('解析合法的新建提醒、任务与记忆', () => {
    const parsed = parseAssistantChat(
      JSON.stringify({
        reply: '已经帮你安排好了。',
        actions: [
          {
            type: 'createReminder',
            title: '阅读',
            emoji: '📚',
            times: ['19:00', '19:00', '25:00'],
            weekdays: [1, 3],
            childId: 'c1',
            channel: 'both'
          },
          {
            type: 'createTask',
            title: '睡前整理书包',
            reason: '减少早晨匆忙',
            steps: ['把课本放回书包', '检查水杯'],
            schedule: { type: 'weekly', time: '19:30', weekdays: [1, 3, 5] },
            childId: null
          },
          {
            type: 'addMemory',
            kind: 'habit',
            content: '喜欢在睡前读绘本',
            tags: ['阅读']
          }
        ]
      }),
      options
    )
    expect(parsed?.reply).toBe('已经帮你安排好了。')
    expect(parsed?.actions).toHaveLength(3)
    expect(parsed?.actions[0]).toMatchObject({
      type: 'createReminder',
      title: '阅读',
      times: ['19:00'],
      weekdays: [1, 3],
      childId: 'c1',
      channel: 'both'
    })
    expect(parsed?.actions[1]).toMatchObject({
      type: 'createTask',
      schedule: { type: 'weekly', time: '19:30', weekdays: [1, 3, 5] }
    })
    expect(parsed?.actions[2]).toMatchObject({ type: 'addMemory', kind: 'habit' })
  })

  it('丢弃非法动作与越界的 childId', () => {
    const parsed = parseAssistantChat(
      JSON.stringify({
        reply: '好的',
        actions: [
          { type: 'createReminder', title: '喝水', times: ['不是时间'] },
          { type: 'addMemory', kind: 'unknown', content: '内容' },
          { type: 'createTask', title: '任务', schedule: { type: 'weekly' } },
          { type: 'deleteTask', id: 'x' },
          {
            type: 'createReminder',
            title: '护眼',
            times: ['20:30'],
            childId: 'other',
            weekdays: [9]
          }
        ]
      }),
      options
    )
    expect(parsed?.actions).toHaveLength(1)
    expect(parsed?.actions[0]).toMatchObject({
      type: 'createReminder',
      title: '护眼',
      childId: null,
      weekdays: null,
      channel: 'system'
    })
  })

  it('最多保留 3 个动作，空回复但有动作时补默认文案', () => {
    const parsed = parseAssistantChat(
      JSON.stringify({
        reply: '',
        actions: Array.from({ length: 5 }, (_, index) => ({
          type: 'addMemory',
          kind: 'habit',
          content: `习惯 ${index}`
        }))
      }),
      options
    )
    expect(parsed?.actions).toHaveLength(3)
    expect(parsed?.reply).toBe('好的，已经按你说的安排好了。')
  })

  it('非 JSON 输出返回 null 以触发重试', () => {
    expect(parseAssistantChat('模型直接说了一段话', options)).toBeNull()
  })
})

describe('小芽对话提示词', () => {
  it('包含数据分隔符、历史对话、当前问题与执行边界', () => {
    const messages = buildAssistantChatMessages({
      contextText: '孩子：小满\n当前提醒：阅读 19:00',
      history: [{ role: 'user', content: '之前的问题' }],
      question: '帮我建一个每天 19 点阅读的提醒'
    })
    expect(messages[0].role).toBe('system')
    expect(messages[0].content).toContain('只允许新建')
    expect(messages[1]).toEqual({ role: 'user', content: '之前的问题' })
    expect(messages[2].content).toContain('<<<DATA>>>')
    expect(messages[2].content).toContain('当前提醒：阅读 19:00')
    expect(messages[2].content).toContain('帮我建一个每天 19 点阅读的提醒')
  })
})

describe('小芽对话的五类业务动作', () => {
  it('打卡/查询/兑换/计时/背诗都能解析成草稿', () => {
    const cases: Array<[unknown, unknown]> = [
      [{ type: 'checkin', activity: '亲子阅读' }, { type: 'checkin', activity: '亲子阅读' }],
      [{ type: 'query', kind: 'medals' }, { type: 'query', kind: 'medals' }],
      [{ type: 'redeem', reward: '看电视' }, { type: 'redeem', reward: '看电视' }],
      [{ type: 'timer', minutes: 15, title: '写作业' }, { type: 'timer', minutes: 15, title: '写作业' }],
      [{ type: 'recite', title: '静夜思' }, { type: 'recite', title: '静夜思' }]
    ]
    for (const [draft, expected] of cases) {
      const parsed = parseAssistantChat(JSON.stringify({ reply: '好', actions: [draft] }), options)
      expect(parsed?.actions, JSON.stringify(draft)).toEqual([expected])
    }
  })

  it('分钟越界、查询类型不认识、活动名为空的动作直接丢弃', () => {
    for (const bad of [
      { type: 'timer', minutes: 0 },
      { type: 'timer', minutes: 121 },
      { type: 'timer', minutes: 5.5 },
      { type: 'query', kind: 'weather' },
      { type: 'checkin', activity: '   ' },
      { type: 'recite', title: '' }
    ]) {
      const parsed = parseAssistantChat(JSON.stringify({ reply: '好', actions: [bad] }), options)
      expect(parsed?.actions, JSON.stringify(bad)).toHaveLength(0)
    }
  })

  it('孩子端提示词换人称，并写清出题按年级、不许说已经打卡', () => {
    const messages = buildAssistantChatMessages({
      contextText: '孩子：小满\n年级：三年级',
      history: [],
      question: '出一道练习题',
      audience: 'child'
    })
    const system = messages[0].content
    expect(system).toContain('孩子本人说话')
    expect(system).toContain('年级')
    expect(system).toContain('答案：')
    expect(system).toContain('绝不能说「已经帮你打卡了」')
    expect(messages[messages.length - 1].content).toContain('孩子的问题：出一道练习题')
  })

  it('提示词把「只判意图、不许替业务下结论」写清楚', () => {
    const messages = buildAssistantChatMessages({
      contextText: '孩子：小满',
      history: [],
      question: '帮我打卡亲子阅读'
    })
    expect(messages[0].content).toContain('不能自己说"已经打卡成功"')
    expect(messages[0].content).toContain('checkin')
    expect(messages[0].content).toContain('redeem')
  })
})
