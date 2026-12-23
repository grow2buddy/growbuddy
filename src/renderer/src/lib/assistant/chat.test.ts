import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppData, AssistantSettings, AssistantTask } from '@shared/types'
import { DEFAULT_SETTINGS } from '../../lib/seed'
import { applyBuddyChatChoice, sendAssistantChat, undoAssistantChatAction } from './chat'

function data(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 20,
    children: [{ id: 'c1', name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-01-01' }],
    activities: [
      { id: 'a1', name: '阅读', emoji: '📖', category: 'reading', type: 'behavior', weeklyGoal: 5 }
    ],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    settings: {
      ...DEFAULT_SETTINGS,
      ai: {
        enabled: true,
        activeProviderId: 'p1',
        model: 'mock',
        visionModel: '',
        temperature: 0.4,
        maxTokens: 1200
      },
      assistant: {
        ...DEFAULT_SETTINGS.assistant,
        reminders: [],
        chatMessages: []
      }
    },
    activeChildId: 'c1',
    ...overrides
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('小芽对话执行器', () => {
  it('创建提醒后写入列表，并可单独撤销', async () => {
    vi.stubGlobal('window', {
      babyAPI: {
        aiChat: async () => ({
          ok: true,
          model: 'mock',
          text: JSON.stringify({
            reply: '已经帮你建好提醒了。',
            actions: [
              {
                type: 'createReminder',
                title: '阅读',
                emoji: '📚',
                times: ['19:00'],
                weekdays: null,
                childId: null,
                channel: 'system'
              }
            ]
          })
        })
      }
    })
    const base = data()
    let settings: AssistantSettings = base.settings.assistant
    const savedTasks: AssistantTask[] = []
    const savedMemories: string[] = []
    const actions = {
      updateAssistantSettings: (patch: Partial<AssistantSettings>) => {
        settings = { ...settings, ...patch }
      },
      saveAssistantTask: (task: AssistantTask) => {
        savedTasks.push(task)
        return true
      },
      saveMemory: (input: { id?: string; kind: string; content: string }) => {
        savedMemories.push(input.id ?? input.content)
        return true
      },
      showToast: () => undefined
    }

    const result = await sendAssistantChat({
      data: base,
      question: '帮我建一个每天 19:00 阅读的提醒',
      history: [],
      actions
    })

    expect(result.ok).toBe(true)
    expect(result.message?.content).toBe('已经帮你建好提醒了。')
    expect(result.message?.actions).toHaveLength(1)
    const reminder = settings.reminders[0]
    expect(reminder).toMatchObject({ title: '阅读', times: ['19:00'], enabled: true })

    const undoTarget = data({
      settings: { ...base.settings, assistant: settings }
    })
    const undone = undoAssistantChatAction(result.message!.actions![0], undoTarget, {
      ...actions,
      deleteAssistantTask: () => undefined,
      deleteMemory: () => undefined
    })
    expect(undone).toBe(true)
    expect(settings.reminders).toHaveLength(0)
    expect(savedTasks).toHaveLength(0)
    expect(savedMemories).toHaveLength(0)
  })

  it('创建任务与记忆，动作数量受限且错误输出不写入', async () => {
    vi.stubGlobal('window', {
      babyAPI: {
        aiChat: async () => ({
          ok: true,
          model: 'mock',
          text: JSON.stringify({
            reply: '安排好了。',
            actions: [
              {
                type: 'createTask',
                title: '睡前整理书包',
                steps: ['把课本放回书包'],
                schedule: { type: 'daily', time: '19:30' }
              },
              {
                type: 'addMemory',
                kind: 'habit',
                content: '喜欢在睡前读绘本',
                tags: ['阅读']
              }
            ]
          })
        })
      }
    })
    const base = data()
    const savedTasks: AssistantTask[] = []
    const savedMemories: Array<{ id?: string; content: string }> = []
    const result = await sendAssistantChat({
      data: base,
      question: '建一个睡前整理任务，并记住他喜欢睡前读绘本',
      history: [],
      actions: {
        updateAssistantSettings: () => undefined,
        saveAssistantTask: (task) => {
          savedTasks.push(task)
          return true
        },
        saveMemory: (input) => {
          savedMemories.push({ id: input.id, content: input.content })
          return true
        }
      }
    })
    expect(result.message?.actions?.map((item) => item.type)).toEqual([
      'createTask',
      'addMemory'
    ])
    expect(savedTasks[0]).toMatchObject({ title: '睡前整理书包', kind: 'smart' })
    expect(savedMemories[0].content).toBe('喜欢在睡前读绘本')
  })

  it('模型返回非 JSON 时提示重试且不产生动作', async () => {
    vi.stubGlobal('window', {
      babyAPI: {
        aiChat: async () => ({ ok: true, model: 'mock', text: '抱歉我直接说了一段话' })
      }
    })
    const result = await sendAssistantChat({
      data: data(),
      question: '你好',
      history: [],
      actions: {
        updateAssistantSettings: () => undefined,
        saveAssistantTask: () => true,
        saveMemory: () => true
      }
    })
    expect(result.ok).toBe(false)
    expect(result.error).toContain('没听懂')
  })

  it('文字小芽定计时，走的是终端语音同一个执行器，话术以执行结果为准', async () => {
    vi.stubGlobal('window', {
      babyAPI: {
        aiChat: async () => ({
          ok: true,
          model: 'mock',
          text: JSON.stringify({
            // 模型自己报「成功」不算数，回执要用执行结果
            reply: '已经给你定好计时啦！',
            actions: [{ type: 'timer', minutes: 5, title: '写作业' }]
          })
        })
      }
    })
    const committed: AppData[] = []
    const result = await sendAssistantChat({
      data: data(),
      question: '定 5 分钟写作业',
      history: [],
      actions: {
        updateAssistantSettings: () => undefined,
        saveAssistantTask: () => true,
        saveMemory: () => true,
        applyData: (next) => committed.push(next),
        showToast: () => undefined
      }
    })

    expect(result.ok).toBe(true)
    expect(committed).toHaveLength(1)
    expect(committed[0].timers).toHaveLength(1)
    expect(committed[0].timers[0]).toMatchObject({ childId: 'c1', title: '写作业', minutes: 5 })
    expect(result.message?.content).not.toBe('已经给你定好计时啦！')
    expect(result.message?.content).toContain('写作业 5 分钟')
    expect(result.message?.actions?.[0]).toMatchObject({ type: 'timer', undone: false })
  })

  it('文字小芽问勋章：只查不写库，回的是真实余额', async () => {
    vi.stubGlobal('window', {
      babyAPI: {
        aiChat: async () => ({
          ok: true,
          model: 'mock',
          text: JSON.stringify({ reply: '你有 6 枚勋章', actions: [{ type: 'query', kind: 'medals' }] })
        })
      }
    })
    const committed: AppData[] = []
    const result = await sendAssistantChat({
      data: data(),
      question: '我还有多少勋章',
      history: [],
      actions: {
        updateAssistantSettings: () => undefined,
        saveAssistantTask: () => true,
        saveMemory: () => true,
        applyData: (next) => committed.push(next),
        showToast: () => undefined
      }
    })
    expect(committed).toHaveLength(0)
    expect(result.message?.content).toContain('0 枚勋章')
    expect(result.message?.content).not.toContain('6 枚勋章')
  })

  it('孩子模式下丢弃建任务/记记忆，计时改成待点选的候选，不自动开始', async () => {
    vi.stubGlobal('window', {
      babyAPI: {
        aiChat: async () => ({
          ok: true,
          model: 'mock',
          text: JSON.stringify({
            reply: '安排好了。',
            actions: [
              {
                type: 'createTask',
                title: '睡前整理书包',
                steps: ['把课本放回书包'],
                schedule: { type: 'daily', time: '19:30' }
              },
              { type: 'addMemory', kind: 'habit', content: '喜欢睡前读绘本', tags: [] },
              { type: 'timer', minutes: 5, title: '写作业' }
            ]
          })
        })
      }
    })
    const committed: AppData[] = []
    const savedTasks: AssistantTask[] = []
    const savedMemories: string[] = []
    const result = await sendAssistantChat({
      data: data(),
      question: '记一下，再定个计时',
      history: [],
      childMode: true,
      actions: {
        updateAssistantSettings: () => undefined,
        saveAssistantTask: (task) => {
          savedTasks.push(task)
          return true
        },
        saveMemory: (input) => {
          savedMemories.push(input.content)
          return true
        },
        applyData: (next) => committed.push(next),
        showToast: () => undefined
      }
    })

    expect(result.ok).toBe(true)
    expect(savedTasks).toHaveLength(0)
    expect(savedMemories).toHaveLength(0)
    // 孩子端一句话不落地：不自动开始计时，也不产生执行动作
    expect(committed).toHaveLength(0)
    expect(result.message?.actions).toBeUndefined()
    expect(result.message?.choices?.map((item) => item.kind)).toEqual(['timer'])
    expect(result.message?.choices?.[0].label).toContain('写作业 5 分钟')
  })

  it('孩子点选候选后才真的打卡，且只打这一项', () => {
    const base = data({
      settings: {
        ...DEFAULT_SETTINGS,
        // 打卡时段限制不影响这条用例：这里只验证「点了才落库」
        checkin: { ...DEFAULT_SETTINGS.checkin, enabled: false }
      }
    })
    const result = applyBuddyChatChoice({
      data: base,
      choice: {
        id: 'ch1',
        kind: 'checkin',
        label: '打卡：阅读',
        activity: '阅读'
      }
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.data.checkins).toHaveLength(1)
    expect(result.data.checkins[0]).toMatchObject({ childId: 'c1', activityId: 'a1' })
    expect(result.action).toMatchObject({ type: 'checkin', label: '已打卡：阅读' })
    // 原数据不被就地修改
    expect(base.checkins).toHaveLength(0)
  })

  it('出练习题只回「来一道」时补问一次，并把题目和答案留下来', async () => {
    const replies = [
      JSON.stringify({ reply: '好嘞，来一道五年级的应用题，慢慢想，不着急～', actions: [] }),
      JSON.stringify({
        reply: '小明买了 3 盒彩笔，每盒 12 支，送给同学 8 支，还剩几支？\n答案：28 支',
        actions: []
      })
    ]
    let calls = 0
    vi.stubGlobal('window', {
      babyAPI: {
        aiChat: async () => ({ ok: true, model: 'mock', text: replies[Math.min(calls++, replies.length - 1)] })
      }
    })
    const result = await sendAssistantChat({
      data: data(),
      question: '出一道练习题',
      history: [],
      childMode: true,
      actions: {
        updateAssistantSettings: () => undefined,
        saveAssistantTask: () => true,
        saveMemory: () => true,
        showToast: () => undefined
      }
    })

    expect(calls).toBe(2)
    expect(result.message?.content).toContain('还剩几支？')
    expect(result.message?.content).toContain('答案：28 支')
  })

  it('孩子问「帮我安排今天」时，没给动作也把今日安排列成候选让孩子点', async () => {
    vi.stubGlobal('window', {
      babyAPI: {
        aiChat: async () => ({
          ok: true,
          model: 'mock',
          text: JSON.stringify({ reply: '今天先把没做的排一下。', actions: [] })
        })
      }
    })
    const committed: AppData[] = []
    const result = await sendAssistantChat({
      data: data(),
      question: '帮我安排今天',
      history: [],
      childMode: true,
      actions: {
        updateAssistantSettings: () => undefined,
        saveAssistantTask: () => true,
        saveMemory: () => true,
        applyData: (next) => committed.push(next),
        showToast: () => undefined
      }
    })

    expect(result.ok).toBe(true)
    expect(committed).toHaveLength(0)
    expect(result.message?.choices?.map((item) => item.label)).toEqual(['打卡：阅读'])
    expect(result.message?.choices?.[0].activity).toBe('阅读')
  })

  it('孩子模式下建提醒被丢弃，不写入提醒列表', async () => {
    vi.stubGlobal('window', {
      babyAPI: {
        aiChat: async () => ({
          ok: true,
          model: 'mock',
          text: JSON.stringify({
            reply: '已经帮你建好提醒了。',
            actions: [
              {
                type: 'createReminder',
                title: '阅读',
                emoji: '📚',
                times: ['19:00'],
                weekdays: null,
                childId: null,
                channel: 'system'
              }
            ]
          })
        })
      }
    })
    let settings: AssistantSettings = data().settings.assistant
    const result = await sendAssistantChat({
      data: data(),
      question: '建个阅读提醒',
      history: [],
      childMode: true,
      actions: {
        updateAssistantSettings: (patch) => {
          settings = { ...settings, ...patch }
        },
        saveAssistantTask: () => true,
        saveMemory: () => true,
        showToast: () => undefined
      }
    })

    expect(result.ok).toBe(true)
    expect(settings.reminders).toHaveLength(0)
    expect(result.message?.actions).toBeUndefined()
  })

  it('孩子模式下兑换挂起待确认，不立即扣款', async () => {
    vi.stubGlobal('window', {
      babyAPI: {
        aiChat: async () => ({
          ok: true,
          model: 'mock',
          text: JSON.stringify({
            reply: '好的，想给你换贴纸。',
            actions: [{ type: 'redeem', reward: '贴纸' }]
          })
        })
      }
    })
    const committed: AppData[] = []
    const result = await sendAssistantChat({
      data: data(),
      question: '给我换张贴纸',
      history: [],
      childMode: true,
      actions: {
        updateAssistantSettings: () => undefined,
        saveAssistantTask: () => true,
        saveMemory: () => true,
        applyData: (next) => committed.push(next),
        showToast: () => undefined
      }
    })

    expect(result.ok).toBe(true)
    expect(committed).toHaveLength(0)
    expect(result.message?.pendingRedeem).toEqual({ reward: '贴纸' })
    expect(result.message?.actions).toBeUndefined()
  })
})
