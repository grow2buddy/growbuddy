/**
 * AI 伙伴首页 · 桌面对话主区。
 *
 * - 消息流按孩子隔离（本机 `buddyChatMessagesByChild`，60 条上限），不读不清家长端历史；
 * - 复用 `sendAssistantChat` 引擎并以孩子模式运行：家长侧动作（建提醒/任务/记忆）被丢弃，
 *   兑换先挂起待确认；
 * - 内嵌今日安排卡（只读派生，跳打卡页）；
 * - 语音只做转写回填，不触发播报；发送中/失败可重试。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { JSX, ReactNode } from 'react'
import type { AssistantChatAction, AssistantChatMessage, BuddyChatChoice } from '@shared/types'
import { useApp } from '../../store'
import { aiAvailable } from '../../lib/assistant/engine'
import {
  applyBuddyChatChoice,
  sendAssistantChat,
  undoAssistantChatAction
} from '../../lib/assistant/chat'
import { formatCN, greeting, nowISO, todayKey, uid, weekdayCN } from '../../lib/date'
import { isDesktop } from '../../lib/storage'
import { confirm } from '../../lib/confirm'
import { useDictation } from '../../lib/useDictation'
import { getBuddyChatMessages } from '@shared/buddy/history'
import { buildTodaySchedule } from '@shared/buddy/schedule'
import { buildBuddyDailySummary } from '@shared/buddy/summary'
import {
  buildDailyBriefMessage,
  dailyBriefMessageId,
  shouldDeliverDailyBrief
} from '../../lib/buddy/dailyBrief'
import { Icon } from '../Icon'
import ScheduleCard from './ScheduleCard'
import ChildAvatar from '../ChildAvatar'

interface QuickPrompt {
  text: string
  icon: Parameters<typeof Icon>[0]['name']
  /** 粉彩配色档位，对应 CSS 修饰类 */
  tone: 'sun' | 'sky' | 'pink' | 'mint' | 'lavender'
  /** 首页建议卡上的一行说明 */
  hint: string
}

const QUICK_PROMPTS: QuickPrompt[] = [
  { text: '这周表现怎么样？', icon: 'growth', tone: 'sun', hint: '看这周的打卡和勋章' },
  { text: '帮我安排今天', icon: 'home', tone: 'sky', hint: '必打卡和周目标排一排' },
  { text: '点评我的作品', icon: 'image', tone: 'pink', hint: '挑一件作品说说亮点' },
  { text: '出一道练习题', icon: 'book', tone: 'lavender', hint: '按年级出个小练习' },
  { text: '讲个小故事', icon: 'news', tone: 'mint', hint: '睡前听一个暖暖的故事' }
]

interface BuddyChatPanelProps {
  onGoHome: () => void
}

export default function BuddyChatPanel({ onGoHome }: BuddyChatPanelProps): JSX.Element | null {
  const { data, actions } = useApp()
  const childId = data?.activeChildId ?? data?.children[0]?.id ?? ''
  const child = data?.children.find((item) => item.id === childId) ?? null
  const childName = child?.name ?? ''

  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const listRef = useRef<HTMLDivElement | null>(null)
  const prevLenRef = useRef<number | null>(null)

  const messages = childId ? getBuddyChatMessages(data?.buddyChatMessagesByChild, childId) : []
  // 用本地日期而不是 UTC 切片：凌晨 00:00–08:00 两者差一天，会让安排卡和总结跨日
  const today = todayKey()
  /** 当天只有「小结」这一条：仍按开场状态展示，别把安排卡和第一次见面挤掉 */
  const onlyBrief = messages.length === 1 && messages[0].id === dailyBriefMessageId(today)
  const canUse = Boolean(data) && isDesktop() && Boolean(data?.settings.ai.enabled) && aiAvailable(data!)

  const dictation = useDictation({
    onText: (text) => {
      setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
    }
  })

  useEffect(() => {
    prevLenRef.current = null
    if (listRef.current) listRef.current.scrollTop = 0
  }, [childId])

  useEffect(() => {
    // 空态停在顶部（欢迎语 + 安排卡）；当天只有小结时也从顶部看起，
    // 让「今天要做什么 → 近期怎么样」顺着往下读；真正有对话才落到底部看最新一条
    const node = listRef.current
    if (!node) return
    const keepTop = messages.length === 0 || onlyBrief
    if (prevLenRef.current === null) {
      node.scrollTop = keepTop ? 0 : node.scrollHeight
    } else if (messages.length !== prevLenRef.current || sending) {
      node.scrollTop = keepTop ? 0 : node.scrollHeight
    }
    prevLenRef.current = messages.length
  }, [messages.length, onlyBrief, sending])

  /**
   * 每天第一次进首页：小芽先把近期的打卡总结说出来。
   * 纯本地派生，不用启动模型，也不占对话额度；同一天只发一次
   * （认聊天里那条固定 id 的消息，落库丢了下次进来会自己补上）。
   */
  const dailyBriefRef = useRef('')
  useEffect(() => {
    if (!data || !childId) return
    const today = todayKey()
    const stamp = `${childId}:${today}`
    if (dailyBriefRef.current === stamp) return
    dailyBriefRef.current = stamp
    const hasMessage = messages.some((message) => message.id === dailyBriefMessageId(today))
    if (!shouldDeliverDailyBrief({ childId, date: today, hasMessage })) return
    const summary = buildBuddyDailySummary({
      childId,
      today,
      childName,
      activities: data.activities,
      checkins: data.checkins,
      holidays: data.settings.display?.holidays ?? []
    })
    actions.appendBuddyChat(childId, [buildDailyBriefMessage(summary)])
  }, [actions, childId, childName, data, messages])

  const replaceMessages = useCallback(
    (next: AssistantChatMessage[]) => {
      if (!data || !childId) return
      actions.applyData({
        ...data,
        buddyChatMessagesByChild: { ...data.buddyChatMessagesByChild, [childId]: next }
      })
    },
    [actions, data, childId]
  )

  const send = useCallback(
    async (question: string) => {
      const content = question.trim()
      if (!data || !childId || !content || sending) return
      if (!canUse) {
        actions.showToast('请先在家长模式开启 AI 并选择模型')
        return
      }
      const history = getBuddyChatMessages(data.buddyChatMessagesByChild, childId)
      actions.appendBuddyChat(childId, [
        { id: uid('chat'), role: 'user', content, at: nowISO() }
      ])
      setInput('')
      setSending(true)
      try {
        const result = await sendAssistantChat({
          data,
          question: content,
          history,
          childMode: true,
          actions: {
            updateAssistantSettings: actions.updateAssistantSettings,
            saveAssistantTask: actions.saveAssistantTask,
            saveMemory: actions.saveMemory,
            applyData: actions.applyData,
            showToast: actions.showToast
          }
        })
        if (result.ok && result.message) {
          actions.appendBuddyChat(childId, [result.message])
        } else {
          actions.appendBuddyChat(childId, [
            {
              id: uid('chat'),
              role: 'assistant',
              content: '小芽暂时没连上，请稍后再试。',
              at: nowISO(),
              error: result.error || 'AI 调用失败'
            }
          ])
        }
      } finally {
        setSending(false)
      }
    },
    [actions, canUse, childId, data, sending]
  )

  const undo = useCallback(
    (action: AssistantChatAction, messageId: string) => {
      if (!data || action.undone) return
      const changed = undoAssistantChatAction(action, data, {
        updateAssistantSettings: actions.updateAssistantSettings,
        saveAssistantTask: actions.saveAssistantTask,
        saveMemory: actions.saveMemory,
        deleteAssistantTask: actions.deleteAssistantTask,
        deleteMemory: actions.deleteMemory,
        undoCheckin: actions.undoCheckin,
        undoRedeem: actions.undoRedeem,
        stopTimer: actions.stopTimer,
        showToast: actions.showToast
      })
      if (!changed) return
      const next = messages.map((message) =>
        message.id === messageId
          ? {
              ...message,
              actions: message.actions?.map((item) =>
                item.id === action.id ? { ...item, undone: true } : item
              )
            }
          : message
      )
      replaceMessages(next)
    },
    [actions, data, messages, replaceMessages]
  )

  const clearPendingRedeem = useCallback(
    (messageId: string) => {
      const next = messages.map((message) =>
        message.id === messageId ? { ...message, pendingRedeem: undefined } : message
      )
      replaceMessages(next)
    },
    [messages, replaceMessages]
  )

  /** 孩子点了小芽列出的候选：这时才真的打卡 / 起计时，卡片随即变成已完成 */
  const choose = useCallback(
    (messageId: string, choice: BuddyChatChoice) => {
      if (!data) return
      const result = applyBuddyChatChoice({ data, choice })
      if (!result.ok) {
        actions.showToast(result.reply)
        return
      }
      const nextMessages = messages.map((message) =>
        message.id === messageId
          ? {
              ...message,
              choices: message.choices?.map((item) =>
                item.id === choice.id ? { ...item, used: true } : item
              ),
              actions: [...(message.actions ?? []), result.action]
            }
          : message
      )
      actions.applyData({
        ...result.data,
        buddyChatMessagesByChild: {
          ...result.data.buddyChatMessagesByChild,
          [childId]: nextMessages
        }
      })
    },
    [actions, childId, data, messages]
  )

  const confirmRedeem = useCallback(
    async (message: AssistantChatMessage) => {
      if (!data || !message.pendingRedeem) return
      const reward = data.rewards.find((item) => item.name === message.pendingRedeem!.reward)
      if (!reward) {
        actions.showToast('这个奖励找不到啦')
        clearPendingRedeem(message.id)
        return
      }
      const starCost = reward.starCost ?? 0
      const costParts: string[] = []
      if (reward.cost > 0) costParts.push(`🏅 ${reward.cost} 枚勋章`)
      if (starCost > 0) costParts.push(`⭐ ${starCost} 星能`)
      const ok = await confirm({
        title: `确认兑换 ${reward.name}？`,
        message: `${reward.emoji} ${reward.name}`,
        detail: `本次消耗 ${costParts.join('、') || '免费'}`,
        confirmText: '确认兑换',
        cancelText: '再想想',
        tone: 'success',
        icon: '🎁'
      })
      if (!ok) return
      actions.redeem({
        reward: reward.name,
        cost: reward.cost,
        type: reward.type,
        device: reward.device,
        minutes: reward.minutes,
        gameId: reward.gameId,
        playMode: reward.playMode,
        plays: reward.plays,
        rewardId: reward.id
      })
      clearPendingRedeem(message.id)
    },
    [actions, clearPendingRedeem, data]
  )

  if (!data) return null

  // 用本地日期而不是 UTC 切片：凌晨 00:00–08:00 两者差一天，会让安排卡和总结跨日
  const schedule = buildTodaySchedule(
    data.activities,
    data.checkins,
    childId,
    today,
    data.settings.display?.holidays ?? []
  )

  const previousQuestion = (index: number): string => {
    for (let i = index - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') return messages[i].content
    }
    return ''
  }

  const messageText = (content: string): ReactNode[] => {
    const names = (data.activities ?? [])
      .map((activity) => activity.name.trim())
      .filter((name) => name.length >= 2)
      .sort((left, right) => right.length - left.length)
    const numberWithUnit = '\\d+(?:\\.\\d+)?\\s*(?:分钟|小时|次|天|页|本|件|枚)'
    const pattern = new RegExp(`(${numberWithUnit}${names.length ? `|${names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}` : ''})`, 'g')
    const nameSet = new Set(names)
    return content.split(pattern).filter(Boolean).map((part, index) => {
      if (/^\d+(?:\.\d+)?\s*(?:分钟|小时|次|天|页|本|件|枚)$/.test(part)) {
        return <span className="buddy-chat-number" key={index}>{part}</span>
      }
      if (nameSet.has(part)) {
        return <span className="buddy-chat-activity" key={index}>{part}</span>
      }
      return part
    })
  }

  const showStarters = messages.length === 0 && !sending

  return (
    <section className="buddy-chat" aria-label="和小芽聊聊">
          <header className="buddy-chat-head">
            <span className="buddy-chat-head-avatar" role="img" aria-label="小芽">
              <img src="./buddy/desktop-sprout.png" alt="" />
            </span>
            <div className="buddy-chat-head-text">
              <span className="buddy-chat-head-name">
                小芽
                <span
                  className={`buddy-chat-head-status ${canUse ? 'online' : 'offline'}`}
                  title={canUse ? '小芽在线' : 'AI 未开启'}
                  aria-hidden="true"
                />
              </span>
              <span className="buddy-chat-head-tip">
                {childName ? `陪${childName}一起长大` : '陪孩子一起长大'}
              </span>
            </div>
            <div className="buddy-chat-head-meta">
              <span className="buddy-chat-head-day">
                {formatCN(today)} {weekdayCN(today)}
              </span>
              <span className="buddy-chat-head-mood">开心♥</span>
            </div>
          </header>

          <div
            className={`buddy-chat-list ${messages.length === 0 && !sending ? 'is-empty' : ''}`}
            ref={listRef}
          >
            <ScheduleCard schedule={schedule} onGoHome={onGoHome} compact={messages.length > 0 && !onlyBrief} />

            {!canUse && showStarters && (
              <p className="buddy-chat-ai-note" role="status">AI 暂未配置，可在家长模式开启；今日安排和输入区仍可查看。</p>
            )}

            {messages.map((message, index) => (
              <div
                key={message.id}
                className={`buddy-chat-msg ${message.role} ${message.error ? 'error' : ''}`}
              >
                {message.role === 'assistant' && (
                  <span className="buddy-chat-avatar" role="img" aria-label="小芽">
                    <img src="./buddy/mobile-sprout.png" alt="" />
                  </span>
                )}
                <div className="buddy-chat-side">
                  <div className="buddy-chat-bubble">
                    {messageText(message.content)}
                    {message.pendingRedeem && (
                      <div className="buddy-chat-redeem">
                        <span className="buddy-chat-redeem-label">🎁 兑换：{message.pendingRedeem.reward}</span>
                        <button
                          type="button"
                          className="btn btn-primary small"
                          onClick={() => void confirmRedeem(message)}
                        >
                          确认兑换
                        </button>
                      </div>
                    )}
                  </div>

                  {message.choices && message.choices.length > 0 && (
                    <div className="buddy-chat-choices">
                      <span className="buddy-chat-choices-tip">点一下，我才真的记上</span>
                      {message.choices.map((choice) => (
                        <button
                          key={choice.id}
                          type="button"
                          className={`buddy-chat-choice ${choice.used ? 'used' : ''}`}
                          onClick={() => choose(message.id, choice)}
                          disabled={choice.used || sending}
                        >
                          <span className="buddy-chat-choice-label">{choice.label}</span>
                          <span className="buddy-chat-choice-go">
                            {choice.used ? '✓ 已记上' : '点我'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {message.actions && message.actions.length > 0 && (
                    <div className="buddy-chat-actions">
                      {message.actions.map((action) => (
                        <div
                          key={action.id}
                          className={`buddy-chat-action ${action.undone ? 'undone' : ''}`}
                        >
                          <span>{action.label}</span>
                          {action.undone ? (
                            <em>已撤销</em>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-ghost small"
                              onClick={() => undo(action, message.id)}
                            >
                              撤销
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {message.error && (
                    <div className="buddy-chat-meta">
                      <span className="buddy-chat-error-detail">{message.error}</span>
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => void send(previousQuestion(index))}
                        disabled={sending}
                      >
                        重试
                      </button>
                    </div>
                  )}
                </div>
                {message.role === 'user' && child && (
                  <ChildAvatar child={child} className="buddy-chat-avatar buddy-chat-avatar-child" />
                )}
              </div>
            ))}

            {sending && <div className="buddy-chat-typing">小芽正在输入… <span className="buddy-typing-dots">●●●</span></div>}

            {showStarters && (
              <div className="buddy-starters">
                <div className="buddy-greeting">
                  <p className="buddy-greeting-title">
                    {childName ? `${childName}，${greeting()}！` : `${greeting()}！`}
                    <span className="buddy-greeting-brand">我是小芽</span>
                  </p>
                  <p className="buddy-greeting-tip">今天的安排我理好啦，也可以这样问我</p>
                </div>
                <div className="buddy-starters-grid">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt.text}
                      type="button"
                      className={`buddy-starter tone-${prompt.tone}`}
                      onClick={() => void send(prompt.text)}
                      disabled={sending}
                    >
                      <span className="buddy-starter-icon" aria-hidden="true">
                        <Icon name={prompt.icon} size={16} />
                      </span>
                      <span className="buddy-starter-text">
                        <span className="buddy-starter-title">{prompt.text}</span>
                        <span className="buddy-starter-hint">{prompt.hint}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {!showStarters && messages.length > 0 && (
            <div className="buddy-chat-prompts">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt.text}
                  type="button"
                  className={`buddy-chat-prompt tone-${prompt.tone}`}
                  onClick={() => void send(prompt.text)}
                  disabled={sending}
                >
                  <Icon name={prompt.icon} size={15} aria-hidden="true" />
                  <span>{prompt.text}</span>
                </button>
              ))}
            </div>
          )}

          <div className="buddy-input-bar">
            <button
              type="button"
              className={`buddy-input-mic ${dictation.recording ? 'recording' : ''}`}
              onClick={dictation.toggle}
              disabled={!dictation.available}
              title="语音输入"
              aria-label="语音输入"
            >
              <Icon name="mic" size={18} aria-hidden="true" />
              <span className="buddy-input-mic-label">语音输入</span>
            </button>
            <textarea
              rows={1}
              value={input}
              placeholder="跟小芽说点什么…"
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void send(input)
                }
              }}
              disabled={sending}
            />
            <button
              type="button"
              className={`buddy-input-mic-round ${dictation.recording ? 'recording' : ''}`}
              onClick={dictation.toggle}
              disabled={!dictation.available}
              title="语音输入"
              aria-label="语音输入"
            >
              <Icon name="mic" size={19} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="buddy-input-send"
              onClick={() => void send(input)}
              disabled={sending || !input.trim()}
            >
              {sending ? (
                '…'
              ) : (
                <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 3 10.5 13.5" />
                  <path d="M21 3 14.5 21l-4-7.5L3.5 9.5 21 3Z" />
                </svg>
              )}
            </button>
          </div>
          {dictation.error && <p className="buddy-input-error">{dictation.error}</p>}
          <p className="buddy-input-foot">小芽由 AI 生成，重要的事记得和爸爸妈妈确认一下</p>
    </section>
  )
}
