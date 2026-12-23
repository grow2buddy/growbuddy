import type {
  AiChatMessage,
  AppData,
  AssistantChatAction,
  AssistantChatMessage,
  AssistantSettings,
  AssistantTask,
  BuddyChatChoice,
  MemoryKind
} from '@shared/types'
import { isBusinessWriteDraft, parseAssistantChat, type BusinessActionDraft } from '@shared/ai/chat'
import { isChildBlockedDraft } from '@shared/buddy/actions'
import { hasQuestionBody, PRACTICE_REPAIR, wantsPractice } from '@shared/ai/practice'
import { buildTodaySchedule } from '@shared/buddy/schedule'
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

/** 孩子问「帮我安排今天」这类，允许本地兜底出候选清单 */
const PLAN_ASK = /安排(一下)?今天|今天(怎么|如何)安排|帮我排一(下|排)|今天先做什么/

function isPlanAsk(question: string): boolean {
  return PLAN_ASK.test(question.replace(/\s+/g, ''))
}

/**
 * 孩子端「帮我安排今天」的本地兜底：模型没给动作时，
 * 直接按今日安排里还没做的项目列出来给孩子挑，不用等模型。
 */
function planChoicesFromSchedule(data: AppData, childId: string): BuddyChatChoice[] {
  const today = nowISO().slice(0, 10)
  const schedule = buildTodaySchedule(
    data.activities,
    data.checkins,
    childId,
    today,
    data.settings.display?.holidays ?? []
  )
  const rows = [...(schedule.active ? [schedule.active] : []), ...schedule.pending]
  return rows.slice(0, 5).map((item) => ({
    id: uid('choice'),
    kind: 'checkin' as const,
    label: `打卡：${item.name}`,
    activity: item.name
  }))
}

/**
 * 孩子点了候选按钮后，真正落地一次打卡 / 计时。
 * 只算数据、不落库：调用方把返回的 data 和更新后的消息一起 applyData，
 * 避免「先落打卡、再用旧数据覆盖消息」把刚打的卡冲掉。
 */
export function applyBuddyChatChoice(input: {
  data: AppData
  choice: BuddyChatChoice
}): { ok: true; data: AppData; action: AssistantChatAction } | { ok: false; reply: string } {
  const { data, choice } = input
  if (choice.used) return { ok: false, reply: '这条已经记过啦' }
  const childId = currentChildId(data)
  if (!childId) return { ok: false, reply: '还没选好是谁的账号' }
  const action: VoiceAction =
    choice.kind === 'checkin'
      ? { type: 'checkin', activity: choice.activity ?? '' }
      : { type: 'timer', minutes: choice.minutes ?? 15, title: choice.title }
  const result = applyVoiceAction(data, action, { childId })
  if (!result.data) return { ok: false, reply: result.reply }
  const targetId =
    choice.kind === 'checkin'
      ? addedIds(data.checkins, result.data.checkins)[0]
      : addedIds(data.timers, result.data.timers)[0]
  if (!targetId) return { ok: false, reply: result.reply }
  return {
    ok: true,
    data: result.data,
    action: {
      id: uid('chatact'),
      type: choice.kind,
      label:
        choice.kind === 'checkin'
          ? `已打卡：${choice.activity ?? ''}`
          : `已开始计时：${(choice.title ?? '专注').trim()} ${choice.minutes ?? 15} 分钟`,
      targetId,
      undone: false
    }
  }
}

/** 发送一条对话：调用模型、校验输出，并自动执行允许的新建动作 */
export async function sendAssistantChat(input: {
  data: AppData
  question: string
  history: AssistantChatMessage[]
  actions: ChatDataActions
  /** 孩子端首页模式：丢弃家长侧草稿（建提醒 / 建任务 / 记记忆），不执行、不展示 */
  childMode?: boolean
}): Promise<SendAssistantChatResult> {
  const { data, question, actions, childMode = false } = input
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
    question,
    audience: childMode ? 'child' : 'parent'
  })

  let text = ''
  let model: string | undefined
  const ask = async (repair?: string) => {
    const request = buildAssistantChatMessages({
      contextText,
      history: toHistory(input.history),
      question,
      audience: childMode ? 'child' : 'parent',
      repair
    })
    return api.aiChat({
      messages: request,
      maxTokens: Math.min(data.settings.ai.maxTokens, 800),
      temperature: 0.5
    })
  }
  try {
    const result = await ask()
    if (!result.ok || !result.text) {
      return { ok: false, error: result.error || '模型没有返回内容' }
    }
    text = result.text
    model = result.model
    /* 出题类问题最常见的翻车：只回「好嘞，来一道五年级的应用题」却没给题目。
     * 这种空转回复不算回答，补问一次，让模型把题干和答案写全。 */
    if (wantsPractice(question) && !hasQuestionBody(text)) {
      const retry = await ask(PRACTICE_REPAIR)
      if (retry.ok && retry.text && hasQuestionBody(retry.text)) {
        text = retry.text
        model = retry.model
      }
    }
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
  // 孩子端首页：兑换先挂起待确认，确认后由 UI 层走兑换入口，不在这里扣款
  let pendingRedeem: AssistantChatMessage['pendingRedeem']
  /** 孩子端：打卡 / 计时一律不自动落地，收集成待点选的候选 */
  const choices: BuddyChatChoice[] = []
  for (const draft of parsed.actions) {
    if (childMode && isChildBlockedDraft(draft)) continue
    if (childMode && draft.type === 'redeem') {
      pendingRedeem = { reward: draft.reward }
      continue
    }
    if (childMode && (draft.type === 'checkin' || draft.type === 'timer')) {
      /* 一句话不替孩子打卡：卡片保持原样，把动作列成按钮等他点 */
      choices.push(
        draft.type === 'checkin'
          ? {
              id: uid('choice'),
              kind: 'checkin',
              label: `打卡：${draft.activity}`,
              activity: draft.activity
            }
          : {
              id: uid('choice'),
              kind: 'timer',
              label: `开始计时：${(draft.title ?? '专注').trim()} ${draft.minutes} 分钟`,
              minutes: draft.minutes,
              title: draft.title
            }
      )
      continue
    }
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

  // 办完事就给出执行回执，模型说的「已经打卡成功」不算数
  let content = receipts.length > 0 ? receipts.join(' ') : parsed.reply

  // 孩子问「帮我安排今天」但模型没给动作：按今日安排本地补一份候选清单
  if (childMode && choices.length === 0 && isPlanAsk(question)) {
    const local = planChoicesFromSchedule(data, childId)
    if (local.length > 0) {
      choices.push(...local)
      if (!content.trim()) content = '今天还有这些没做，挑一个开始吧。'
    }
  }

  return {
    ok: true,
    message: {
      id: uid('chat'),
      role: 'assistant',
      content,
      at: nowISO(),
      ...(applied.length > 0 ? { actions: applied } : {}),
      ...(pendingRedeem ? { pendingRedeem } : {}),
      ...(choices.length > 0 ? { choices } : {}),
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
