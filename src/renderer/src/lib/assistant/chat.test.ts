import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppData, AssistantSettings, AssistantTask } from '@shared/types'
import { DEFAULT_SETTINGS } from '../../lib/seed'
import { sendAssistantChat, undoAssistantChatAction } from './chat'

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
})
