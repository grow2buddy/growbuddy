import type {
  AiChatMessage,
  AppData,
  AssistantChatAction,
  AssistantChatMessage,
  AssistantSettings,
  AssistantTask,
  MemoryKind
} from '@shared/types'
import { parseAssistantChat } from '@shared/ai/chat'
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
  showToast?: (message: string) => void
}

export interface ChatUndoActions extends ChatDataActions {
  deleteAssistantTask: (id: string) => void
  deleteMemory: (id: string) => void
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
  for (const draft of parsed.actions) {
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

  return {
    ok: true,
    message: {
      id: uid('chat'),
      role: 'assistant',
      content: parsed.reply,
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
  } else {
    actions.deleteMemory(action.targetId)
  }
  actions.showToast?.('已撤销')
  return true
}
