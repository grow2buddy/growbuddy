import type {
  AiChatMessage,
  AppData,
  AssistantChatAction,
  AssistantChatMessage,
  AssistantSettings,
  AssistantTask,
  MemoryKind
} from '@shared/types'
import { isBusinessWriteDraft, parseAssistantChat, type BusinessActionDraft } from '@shared/ai/chat'
import { applyVoiceAction, type VoiceAction } from '@shared/ai/business'
import { buildAssistantContext } from '@shared/ai/context'
import { buildAssistantChatMessages } from '@shared/ai/prompts'
import { dateKey } from '@shared/ai/time'
import { nowISO, uid } from '../date'
import { aiAvailable } from './engine'

export interface ChatDataActions {
  updateAssistantSettings: (patch: Partial<AssistantSettings>) => void
  saveAssistantTask: (task: AssistantTask) => boolean
  saveMemory: (input: {
    id?: string
    childId?: string
    kind: MemoryKind
    content: string
    tags?: string[]
  }) => boolean
  /** 语音/文字共用执行器算出的新数据，整份落库（打卡、兑换、计时用） */
  applyData?: (next: AppData) => void
  showToast?: (message: string) => void
}

export interface ChatUndoActions extends ChatDataActions {
  deleteAssistantTask: (id: string) => void
  deleteMemory: (id: string) => void
  undoCheckin?: (id: string) => void
  undoRedeem?: (id: string) => void
  stopTimer?: (id: string) => void
}

export interface SendAssistantChatResult {
  ok: boolean
  message?: AssistantChatMessage
  error?: string
}

function currentChildId(data: AppData): string {
  return data.activeChildId ?? data.children[0]?.id ?? ''
}

function toHistory(messages: AssistantChatMessage[]): AiChatMessage[] {
  return messages
    .filter((message) => !message.error && message.content.trim())
    .slice(-8)
    .map((message) => ({ role: message.role, content: message.content }))
}

/** 文字小芽与终端语音小芽共用的五个动作，翻译成同一个执行器的入参 */
function toVoiceAction(draft: BusinessActionDraft): VoiceAction | null {
  switch (draft.type) {
    case 'checkin':
      return { type: 'checkin', activity: draft.activity }
    case 'query':
      return { type: 'query', kind: draft.kind }
    case 'redeem':
      return { type: 'redeem', reward: draft.reward }
    case 'timer':
      return { type: 'timer', minutes: draft.minutes, title: draft.title }
    default:
      return null
  }
}

function addedIds<T extends { id: string }>(
  before: readonly T[] | undefined,
  after: readonly T[] | undefined
): string[] {
  const seen = new Set((before ?? []).map((item) => item.id))
  return (after ?? []).filter((item) => !seen.has(item.id)).map((item) => item.id)
}

/** 发送一条对话：调用模型、校验输出，并自动执行允许的新建动作 */
export async function sendAssistantChat(input: {
  data: AppData
  question: string
  history: AssistantChatMessage[]
  actions: ChatDataActions
}): Promise<SendAssistantChatResult> {
  const { data, question, actions } = input
  if (!aiAvailable(data)) {
    return { ok: false, error: 'AI 未启用，请先在「模型」页开启' }
  }
  const api = window.babyAPI
  if (!api?.aiChat) return { ok: false, error: '当前环境不支持 AI 调用' }

  const childId = currentChildId(data)
  const contextText = buildAssistantContext(data, childId, question)
  const messages = buildAssistantChatMessages({
    contextText,
    history: toHistory(input.history),
    question
  })

  let text = ''
  let model: string | undefined
  try {
    const result = await api.aiChat({
      messages,
      maxTokens: Math.min(data.settings.ai.maxTokens, 800),
      temperature: 0.5
    })
    if (!result.ok || !result.text) {
      return { ok: false, error: result.error || '模型没有返回内容' }
    }
    text = result.text
    model = result.model
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'AI 调用失败' }
  }

  const parsed = parseAssistantChat(text, {
    childIds: data.children.map((child) => child.id),
    today: dateKey(new Date())
  })
  if (!parsed) return { ok: false, error: '小芽这次没听懂，请再试一次' }

  let reminders = data.settings.assistant.reminders
  const applied: AssistantChatAction[] = []
  // 业务动作逐个执行，后一个基于前一个的结果，最后一次性落库
  let working = data
  const receipts: string[] = []
  for (const draft of parsed.actions) {
    if (draft.type === 'recite') {
      receipts.push(`背《${draft.title}》得在小芽终端上按着说话，这边听不到声音。`)
      continue
    }
    if (
      draft.type === 'checkin' ||
      draft.type === 'query' ||
      draft.type === 'redeem' ||
      draft.type === 'timer'
    ) {
      const action = toVoiceAction(draft)
      if (!action) continue
      const before = working
      const result = applyVoiceAction(working, action, { childId })
      receipts.push(result.reply)
      if (!result.data) continue
      working = result.data
      if (!isBusinessWriteDraft(draft)) continue
      const targetId =
        draft.type === 'checkin'
          ? addedIds(before.checkins, working.checkins)[0]
          : draft.type === 'redeem'
            ? addedIds(before.redemptions, working.redemptions)[0]
            : addedIds(before.timers, working.timers)[0]
      if (!targetId) continue
      applied.push({
        id: uid('chatact'),
        type: draft.type === 'checkin' ? 'checkin' : draft.type === 'redeem' ? 'redeem' : 'timer',
        label:
          draft.type === 'checkin'
            ? `已打卡：${draft.activity}`
            : draft.type === 'redeem'
              ? `已兑换：${draft.reward}`
              : `已开始计时：${(draft.title ?? '计时').trim()} ${draft.minutes} 分钟`,
        targetId,
        undone: false
      })
      continue
    }
    if (draft.type === 'createReminder') {
      const id = uid('rem')
      const reminder = {
        id,
        title: draft.title,
        emoji: draft.emoji,
        childId: draft.childId,
        times: draft.times,
        weekdays: draft.weekdays,
        channel: draft.channel,
        enabled: true,
        createdAt: nowISO()
      }
      reminders = [...reminders, reminder]
      actions.updateAssistantSettings({ reminders })
      applied.push({
        id: uid('chatact'),
        type: 'createReminder',
        label: `已创建提醒：${draft.title} ${draft.times.join('、')}`,
        targetId: id,
        undone: false
      })
    } else if (draft.type === 'createTask') {
      const at = nowISO()
      const task: AssistantTask = {
        id: uid('task'),
        childId: draft.childId ?? data.activeChildId ?? null,
        title: draft.title,
        description: draft.reason,
        kind: 'smart',
        status: 'active',
        schedule: draft.schedule,
        steps: draft.steps.map((title) => ({
          id: uid('step'),
          title: title.slice(0, 40),
          done: false
        })),
        source: 'agent',
        tags: ['小芽对话'],
        createdAt: at,
        updatedAt: at
      }
      if (actions.saveAssistantTask(task)) {
        applied.push({
          id: uid('chatact'),
          type: 'createTask',
          label: `已创建任务：${draft.title}`,
          targetId: task.id,
          undone: false
        })
      }
    } else {
      const id = uid('mem')
      if (
        actions.saveMemory({
          id,
          childId,
          kind: draft.kind,
          content: draft.content,
          tags: draft.tags
        })
      ) {
        applied.push({
          id: uid('chatact'),
          type: 'addMemory',
          label: `已记住：${draft.content}`,
          targetId: id,
          undone: false
        })
      }
    }
  }

  if (working !== data) {
    if (actions.applyData) actions.applyData(working)
    else applied.length = 0
  }

  // 办了事就念执行回执，模型说的「已经打卡成功」不算数
  const content = receipts.length > 0 ? receipts.join(' ') : parsed.reply

  return {
    ok: true,
    message: {
      id: uid('chat'),
      role: 'assistant',
      content,
      at: nowISO(),
      ...(applied.length > 0 ? { actions: applied } : {}),
      model
    }
  }
}

/** 撤销对话中自动执行的一次新建操作 */
export function undoAssistantChatAction(
  action: AssistantChatAction,
  data: AppData,
  actions: ChatUndoActions
): boolean {
  if (action.undone) return false
  if (action.type === 'createReminder') {
    actions.updateAssistantSettings({
      reminders: data.settings.assistant.reminders.filter(
        (reminder) => reminder.id !== action.targetId
      )
    })
  } else if (action.type === 'createTask') {
    actions.deleteAssistantTask(action.targetId)
  } else if (action.type === 'checkin') {
    if (!actions.undoCheckin) return false
    actions.undoCheckin(action.targetId)
  } else if (action.type === 'redeem') {
    if (!actions.undoRedeem) return false
    actions.undoRedeem(action.targetId)
    return true
  } else if (action.type === 'timer') {
    if (!actions.stopTimer) return false
    actions.stopTimer(action.targetId)
  } else {
    actions.deleteMemory(action.targetId)
  }
  actions.showToast?.('已撤销')
  return true
}
