/**
 * AI 伙伴首页（移动端）。
 *
 * 与桌面端不同：移动端不挂右侧秀面板，整屏就是聊天（对话流 + 今日安排卡 + 输入栏）。
 * 全局 SproutCompanion 在本 Tab 已由 App.tsx 隐藏，录音与播报不启用；
 * 本屏语音只做转写回填输入框，不触发动作、不做 TTS 播报。
 *
 * 历史：按孩子隔离存本机 JSON（buddyChat.ts），不进同步队列、不上云、不混家长端历史。
 * 每日小结：每天第一次进来往对话里插一条近 7 天打卡总结（@shared/buddy/summary，纯本地派生）。
 * 对话：经家庭中转打到电脑端同一套提示词 / 校验 / 动作裁决；电脑离线、未配对、AI 未配置、
 * 网络失败各自降级，不发起无效重试。
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AssistantChatMessage, BuddyChatChoice } from '@shared/types'
import { buildTodaySchedule } from '@shared/buddy/schedule'
import type { ScheduleItem } from '@shared/buddy/schedule'
import { buildBuddyDailySummary } from '@shared/buddy/summary'
import { activityAppliesToChild } from '@shared/activityScope'
import {
  buildDailyBriefMessage,
  dailyBriefMessageId,
  shouldDeliverDailyBrief
} from '@renderer/lib/buddy/dailyBrief'
import { WavRecorder } from '@shared/voice/wavRecorder'
import { syncEngine, useMobileStore } from '../lib/store'
import { confirm } from '../lib/confirm'
import {
  appendToBuddyChat,
  buddyChatMessagesOf,
  buddyErrorText,
  loadBuddyChatRecord,
  postBuddyChat,
  postBuddyTranscribe,
  saveBuddyChatRecord
} from '../lib/buddyChat'
import { formatMoney, nowISO, todayKey, uid } from '../lib/format'
import { medalBalanceOf } from '@shared/habits'
import { starEnergyBalance } from '@shared/starEnergy'

interface QuickPrompt {
  text: string
  emoji: string
  tone: 'sun' | 'sky' | 'pink' | 'mint' | 'lavender'
  /** 建议卡上的一行说明，和桌面端同一套文案 */
  hint: string
}

const QUICK_PROMPTS: QuickPrompt[] = [
  { text: '这周表现怎么样？', emoji: '📈', tone: 'sun', hint: '看这周的打卡和勋章' },
  { text: '帮我安排今天', emoji: '🏠', tone: 'sky', hint: '必打卡和周目标排一排' },
  { text: '点评我的作品', emoji: '🖼️', tone: 'pink', hint: '挑一件作品说说亮点' },
  { text: '出一道练习题', emoji: '📘', tone: 'lavender', hint: '按年级出个小练习' },
  { text: '讲个小故事', emoji: '📜', tone: 'mint', hint: '睡前听一个暖暖的故事' }
]

/** 与桌面端一致的时段问候 */
function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深啦'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

const MAX_RECORD_SECONDS = 15
const MIN_VOICE_MS = 1000

interface BuddyScreenProps {
  onGoHome: () => void
}

export default function BuddyScreen({ onGoHome }: BuddyScreenProps) {
  const state = useMobileStore()
  const parts = state.parts
  const childId = state.activeChildId
  const child = parts?.meta.children.find((item) => item.id === childId) ?? null
  const childName = child?.name ?? ''

  const [record, setRecord] = useState<Record<string, AssistantChatMessage[]>>({})
  /** 本机历史读完了才谈得上「今天有没有发过小结」，否则会重复插一条 */
  const [recordLoaded, setRecordLoaded] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [notice, setNotice] = useState('')
  const [schedulePage, setSchedulePage] = useState(0)
  const recorderRef = useRef<WavRecorder | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const prevLenRef = useRef<number | null>(null)

  const messages = childId ? buddyChatMessagesOf(record, childId) : []

  const hud = useMemo(() => {
    if (!parts || !childId) return { medal: 0, money: '¥0.00', star: 0 }
    const medal = medalBalanceOf(
      parts.awards ?? [],
      parts.medalAdjustments ?? [],
      parts.redemptions ?? [],
      childId
    )
    const ledger = parts.ledger.entries
      .filter((item) => item.childId === childId)
      .reduce((sum, item) => sum + (item.direction === 'income' ? item.amount : -item.amount), 0)
    const star = starEnergyBalance(parts.starEnergy?.states ?? [], childId)
    return { medal, money: formatMoney(ledger), star }
  }, [parts, childId])

  const schedule = useMemo(() => {
    if (!parts || !childId) return null
    return buildTodaySchedule(
      parts.meta.activities,
      parts.checkins,
      childId,
      todayKey(),
      parts.meta.settings.display?.holidays ?? []
    )
  }, [parts, childId])

  const SCHEDULE_PAGE_SIZE = 5
  const scheduleRows = useMemo(() => {
    if (!schedule) return [] as { item: ScheduleItem; state: 'done' | 'active' | 'pending' }[]
    return [
      ...(schedule.active ? [{ item: schedule.active, state: 'active' as const }] : []),
      ...schedule.pending.map((item) => ({ item, state: 'pending' as const })),
      ...schedule.done.map((item) => ({ item, state: 'done' as const })),
    ]
  }, [schedule])
  const schedulePageCount = Math.max(1, Math.ceil(scheduleRows.length / SCHEDULE_PAGE_SIZE))
  const safeSchedulePage = Math.min(schedulePage, schedulePageCount - 1)
  const schedulePageRows = scheduleRows.slice(
    safeSchedulePage * SCHEDULE_PAGE_SIZE,
    safeSchedulePage * SCHEDULE_PAGE_SIZE + SCHEDULE_PAGE_SIZE
  )

  // 挂载后读取本机历史（分孩子隔离）
  useEffect(() => {
    let cancelled = false
    void loadBuddyChatRecord().then((saved) => {
      if (cancelled) return
      setRecord(saved)
      setRecordLoaded(true)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    prevLenRef.current = null
    if (listRef.current) listRef.current.scrollTop = 0
  }, [childId])

  useEffect(() => {
    const node = listRef.current
    if (!node) return
    if (prevLenRef.current === null) {
      node.scrollTop = 0
      // 本机历史异步读取完成后仍停在欢迎语；真正的发送 / 录音再跟随到底部。
      if (messages.length > 0) prevLenRef.current = messages.length
      return
    }
    if (messages.length !== prevLenRef.current || sending || recording) {
      node.scrollTop = node.scrollHeight
    }
    prevLenRef.current = messages.length
  }, [messages.length, sending, recording])

  const persist = useCallback((next: Record<string, AssistantChatMessage[]>) => {
    setRecord(next)
    void saveBuddyChatRecord(next)
  }, [])

  const enqueue = useCallback(
    (base: Record<string, AssistantChatMessage[]>, next: AssistantChatMessage[]) => {
      if (!childId) return base
      return appendToBuddyChat(base, childId, next)
    },
    [childId]
  )

  /**
   * 每天第一次进首页：小芽把近期的打卡总结说一遍。
   *
   * 去重认聊天里那条固定 id 的消息（落库是权威）：写丢了下次进来会补，
   * 换孩子、跨天都会重新生成。纯本地派生，电脑离线、AI 未配置也有同一份结果。
   */
  const briefedKeyRef = useRef('')
  useEffect(() => {
    if (!recordLoaded || !parts || !childId) return
    const today = todayKey()
    const key = `${childId}:${today}`
    if (briefedKeyRef.current === key) return
    briefedKeyRef.current = key
    const hasMessage = buddyChatMessagesOf(record, childId).some(
      (item) => item.id === dailyBriefMessageId(today)
    )
    if (!shouldDeliverDailyBrief({ childId, date: today, hasMessage })) return
    const summary = buildBuddyDailySummary({
      childId,
      today,
      childName: child?.name,
      activities: parts.meta.activities,
      checkins: parts.checkins,
      holidays: parts.meta.settings.display?.holidays ?? []
    })
    persist(enqueue(record, [buildDailyBriefMessage(summary, nowISO())]))
  }, [child?.name, childId, enqueue, parts, persist, record, recordLoaded])

  /** 孩子点了小芽列出的候选：这时才真的打卡，卡片立刻变已完成 */
  const choose = useCallback(
    async (message: AssistantChatMessage, choice: BuddyChatChoice) => {
      if (choice.used || !childId) return
      if (choice.kind !== 'checkin' || !choice.activity) {
        setNotice('计时要到电脑上帮你开')
        return
      }
      // 模型给的是活动名，落库要的是活动 id：先按名字对上（同名优先，其次包含匹配）
      const list = (parts?.meta.activities ?? []).filter(
        (item) => !item.archived && activityAppliesToChild(item, childId)
      )
      const wanted = choice.activity.trim()
      const activity =
        list.find((item) => item.name === wanted) ??
        list.find((item) => item.name.includes(wanted) || wanted.includes(item.name))
      if (!activity) {
        setNotice(`没找到「${wanted}」这个项目`)
        return
      }
      const next = messages.map((item) =>
        item.id === message.id
          ? {
              ...item,
              choices: item.choices?.map((one) => (one.id === choice.id ? { ...one, used: true } : one))
            }
          : item
      )
      const nextRecord = { ...record, [childId]: next }
      setRecord(nextRecord)
      saveBuddyChatRecord(nextRecord)
      await syncEngine.toggleCheckin(activity.id)
      void syncEngine.sync()
    },
    [childId, messages, parts, record]
  )

  const confirmRedeem = useCallback(
    async (message: AssistantChatMessage) => {
      if (!message.pendingRedeem || !parts || !childId) return
      const rewardId =
        message.pendingRedeem.rewardId ??
        parts.meta.rewards.find((item) => item.name === message.pendingRedeem!.reward)?.id
      if (!rewardId) {
        setNotice('这个奖励找不到啦')
        const next = enqueue(
          record,
          messages.filter((item) => item.id === message.id).map((item) => ({
            ...item,
            pendingRedeem: undefined
          }))
        )
        persist(next)
        return
      }
      const ok = await confirm({
        title: `确认兑换 ${message.pendingRedeem.reward}？`,
        message: `${message.pendingRedeem.reward}`,
        confirmText: '确认兑换',
        cancelText: '再想想',
        tone: 'success',
        icon: '🎁'
      })
      if (!ok) return
      const result = await syncEngine.redeemReward({ rewardId })
      if (!result.ok) {
        setNotice(result.error ?? '兑换失败，请稍后再试')
        return
      }
      const next = enqueue(
        record,
        messages.filter((item) => item.id === message.id).map((item) => ({
          ...item,
          pendingRedeem: undefined
        }))
      )
      persist(next)
      void syncEngine.sync()
    },
    [childId, enqueue, messages, parts, persist, record]
  )

  const send = useCallback(
    async (question: string) => {
      const content = question.trim()
      if (!content || sending || !childId || !state.config) return
      if (!state.desktopOnline) {
        setNotice('电脑没有连上，先用点按和我玩吧。')
        return
      }
      setNotice('')
      const history = messages
      let base = enqueue(record, [{ id: uid('chat'), role: 'user', content, at: nowISO() }])
      persist(base)
      setInput('')
      setSending(true)
      try {
        const reply = await postBuddyChat(state.config, { childId, text: content, history })
        if (reply.ok) {
          /* 孩子端不再自动落地打卡/计时：一句话不能把今天的卡片直接打掉，
           * 改成列成按钮，孩子点哪个才落哪个。 */
          const action = reply.action
          const choices: BuddyChatChoice[] = []
          if (action?.type === 'checkin' && action.activity) {
            choices.push({
              id: uid('choice'),
              kind: 'checkin',
              label: `打卡：${action.activity}`,
              activity: action.activity
            })
          } else if (action?.type === 'timer') {
            choices.push({
              id: uid('choice'),
              kind: 'timer',
              label: `开始计时：${(action.title ?? '专注').trim()} ${action.minutes} 分钟`,
              minutes: action.minutes,
              title: action.title
            })
          }
          // 兑换不在这里扣款：挂起待孩子确认，确认后走 redeemReward
          const pendingRedeem =
            reply.pendingRedeem ??
            (action?.type === 'redeem' && action.reward ? { reward: action.reward } : undefined)
          const assistant: AssistantChatMessage = {
            id: uid('chat'),
            role: 'assistant',
            content: reply.reply || '嗯，我在听着。',
            at: nowISO(),
            pendingRedeem,
            choices: choices.length > 0 ? choices : undefined
          }
          base = enqueue(base, [assistant])
        } else {
          base = enqueue(base, [
            {
              id: uid('chat'),
              role: 'assistant',
              content: buddyErrorText(reply.code, reply.error),
              at: nowISO(),
              error: reply.error
            }
          ])
        }
      } catch (error) {
        const code = (error as { code?: string })?.code
        base = enqueue(base, [
          {
            id: uid('chat'),
            role: 'assistant',
            content: buddyErrorText(code, error instanceof Error ? error.message : ''),
            at: nowISO(),
            error: code ?? 'network'
          }
        ])
      } finally {
        persist(base)
        setSending(false)
      }
    },
    [childId, enqueue, messages, persist, record, sending, state.config, state.desktopOnline]
  )

  const finishVoice = useCallback(async () => {
    const recorder = recorderRef.current
    if (!recorder) return
    recorderRef.current = null
    setRecording(false)
    let recording
    try {
      recording = await recorder.stop()
    } catch {
      return
    }
    if (recording.durationMs < MIN_VOICE_MS || recording.silent) {
      setNotice('没听见声音，靠近一点再说一次。')
      return
    }
    if (!state.config || !childId) {
      setNotice('先和电脑配对吧，配好了我才能听见你说话。')
      return
    }
    setTranscribing(true)
    setNotice('')
    try {
      const result = await postBuddyTranscribe(state.config, {
        childId,
        audio: recording.base64
      })
      if (result.ok && result.transcript) {
        setInput((prev) => (prev.trim() ? `${prev.trim()} ${result.transcript}` : result.transcript))
      } else {
        setNotice(buddyErrorText(result.code, result.error))
      }
    } catch (error) {
      setNotice(buddyErrorText((error as { code?: string })?.code, '转写失败，请再试一次'))
    } finally {
      setTranscribing(false)
    }
  }, [childId, state.config])

  const toggleMic = useCallback(async () => {
    if (recording) {
      void finishVoice()
      return
    }
    const recorder = new WavRecorder({
      maxSeconds: MAX_RECORD_SECONDS,
      onLimit: () => void finishVoice()
    })
    try {
      await recorder.start()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '打不开麦克风')
      return
    }
    recorderRef.current = recorder
    setRecording(true)
    setNotice('')
  }, [finishVoice, recording])

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void send(input)
    }
  }

  const offline = !state.config || !state.desktopOnline

  return (
    <section className="buddy-screen" aria-label="GrowBuddy 首页">
      <header className="buddy-topbar">
        <div className="buddy-topbar-text">
          <p className="screen-kicker">和小芽聊聊</p>
          <h1 className="screen-title buddy-topbar-title">GrowBuddy</h1>
        </div>
        {child && (
          <span className="buddy-child-chip">
            <span className="buddy-child-avatar">{child.avatar || child.name.slice(0, 1)}</span>
            <span className="buddy-child-name">{child.name}</span>
          </span>
        )}
      </header>

      <div className="buddy-hud" aria-label="我的资产" data-testid="buddy-hud">
        <span className="buddy-hud-item" title="勋章">
          <span className="buddy-hud-icon" aria-hidden="true">🏅</span>
          <span className="buddy-hud-value">{hud.medal}</span>
        </span>
        <span className="buddy-hud-item" title="零花钱">
          <span className="buddy-hud-icon" aria-hidden="true">💰</span>
          <span className="buddy-hud-value">{hud.money}</span>
        </span>
        <span className="buddy-hud-item" title="星能">
          <span className="buddy-hud-icon" aria-hidden="true">⭐</span>
          <span className="buddy-hud-value">{hud.star}</span>
        </span>
      </div>

      <div className="buddy-screen-chat" data-testid="buddy-chat">
        <div className="buddy-chat-list" ref={listRef}>
          {schedule &&
            (messages.length > 0 ? (
              <button
                type="button"
                className="buddy-schedule is-compact"
                onClick={onGoHome}
                data-testid="buddy-schedule"
              >
                <span className="buddy-schedule-title">
                  <span className="buddy-schedule-title-icon" aria-hidden="true">☀️</span>
                  今日安排
                </span>
                <span className="buddy-schedule-count">
                  {schedule.done.length}/{schedule.total}
                </span>
                <span className="buddy-schedule-progress" aria-hidden="true">
                  <span
                    className="buddy-schedule-progress-bar"
                    style={{
                      width: `${schedule.total ? Math.round((schedule.done.length / schedule.total) * 100) : 0}%`
                    }}
                  />
                </span>
                <span className={`buddy-schedule-next${schedule.active ? '' : ' is-quiet'}`}>
                  {schedule.active ? `下一件：${schedule.active.name}` : '今天的安排都打卡啦'}
                </span>
                <span className="buddy-schedule-go">去打卡 ›</span>
              </button>
            ) : (
              <div className="buddy-schedule" data-testid="buddy-schedule">
                <div className="buddy-schedule-head">
                  <span className="buddy-schedule-title">
                    <span className="buddy-schedule-title-icon" aria-hidden="true">☀️</span>
                    今日安排
                  </span>
                  {schedule.total > 0 && (
                    <span className="buddy-schedule-count">
                      {schedule.done.length}/{schedule.total}
                    </span>
                  )}
                </div>
                {schedule.total === 0 ? (
                  <p className="buddy-schedule-empty">今天还没有打卡项目，先跟小芽聊聊吧。</p>
                ) : (
                  <>
                    <ul className="buddy-schedule-list">
                      {schedulePageRows.map(({ item, state }) => (
                        <li key={item.id} className={`buddy-schedule-item ${state}`}>
                          <span className="buddy-schedule-index" aria-hidden="true">
                            {item.emoji || '📌'}
                          </span>
                          <span className="buddy-schedule-main">
                            <span className="buddy-schedule-heading">
                              <span className="buddy-schedule-name">{item.name}</span>
                              {item.requiredToday && (
                                <span className="buddy-schedule-required" title="今天属于必打卡日">
                                  必打卡
                                </span>
                              )}
                            </span>
                            <span className="buddy-schedule-goal">
                              本周 {item.weekCount}/{item.weeklyGoal} {item.type === 'work' ? '件' : '次'}
                            </span>
                          </span>
                          {state === 'done' ? (
                            <span className="buddy-schedule-state done">✓ 已完成</span>
                          ) : state === 'active' ? (
                            <button type="button" className="buddy-schedule-state active" onClick={onGoHome}>
                              开始
                            </button>
                          ) : (
                            <button type="button" className="buddy-schedule-state pending" onClick={onGoHome}>
                              {item.type === 'work' ? '+1' : '待完成'}
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                    {schedulePageCount > 1 && (
                      <div className="buddy-schedule-pager">
                        <button
                          type="button"
                          className="buddy-schedule-page"
                          disabled={safeSchedulePage === 0}
                          onClick={() => setSchedulePage(safeSchedulePage - 1)}
                          aria-label="上一页"
                        >
                          ‹
                        </button>
                        <span className="buddy-schedule-page-info">{safeSchedulePage + 1} / {schedulePageCount}</span>
                        <button
                          type="button"
                          className="buddy-schedule-page"
                          disabled={safeSchedulePage === schedulePageCount - 1}
                          onClick={() => setSchedulePage(safeSchedulePage + 1)}
                          aria-label="下一页"
                        >
                          ›
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}

          {messages.length === 0 && (
            <div className="buddy-starters">
              <div className="buddy-greeting">
                <p className="buddy-greeting-title">
                  {childName ? `${childName}，${greeting()}！` : `${greeting()}！`}
                  <span className="buddy-greeting-brand">我是小芽</span>
                </p>
                <p className="buddy-greeting-tip">今天的安排我理好啦，也可以这样问我</p>
              </div>

              {offline && (
                <p className="buddy-chat-ai-note" role="status">
                  手机还没连上电脑，先把两边配对吧；今日安排仍然可以查看。
                </p>
              )}

              <div className="buddy-starters-grid">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt.text}
                    type="button"
                    className={`buddy-starter tone-${prompt.tone}`}
                    onClick={() => void send(prompt.text)}
                    disabled={sending || offline}
                  >
                    <span className="buddy-starter-icon" aria-hidden="true">{prompt.emoji}</span>
                    <span className="buddy-starter-text">
                      <span className="buddy-starter-title">{prompt.text}</span>
                      <span className="buddy-starter-hint">{prompt.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.length > 0 && (
            <div
              className={`buddy-chat-thread${
                messages.length === 1 && messages[0].id === dailyBriefMessageId(todayKey())
                  ? ' is-brief'
                  : ''
              }`}
            >
              {messages.map((message) => (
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
                      {message.content}
                      {message.choices && message.choices.length > 0 && (
                        <div className="buddy-chat-choices">
                          <span className="buddy-chat-choices-tip">点一下，我才真的记上</span>
                          {message.choices.map((choice) => (
                            <button
                              key={choice.id}
                              type="button"
                              className={`buddy-chat-choice ${choice.used ? 'used' : ''}`}
                              disabled={choice.used}
                              onClick={() => void choose(message, choice)}
                            >
                              <span className="buddy-chat-choice-label">{choice.label}</span>
                              <span className="buddy-chat-choice-go">
                                {choice.used ? '✓ 已记上' : '点我'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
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
                  </div>
                  {message.role === 'user' && (
                    <span
                      className="buddy-chat-avatar buddy-chat-avatar-child"
                      role="img"
                      aria-label={childName || '孩子'}
                    >
                      {child?.avatar || childName.slice(0, 1) || '👶'}
                    </span>
                  )}
                </div>
              ))}

              {sending && (
                <div className="buddy-chat-typing">
                  小芽正在输入… <span className="buddy-typing-dots">●●●</span>
                </div>
              )}
            </div>
          )}
        </div>

        {messages.length > 0 && (
          <div className="buddy-chat-prompts">
            {QUICK_PROMPTS.map((prompt) => (
              <button
                key={prompt.text}
                type="button"
                className={`buddy-chat-prompt tone-${prompt.tone}`}
                onClick={() => void send(prompt.text)}
                disabled={sending || offline}
              >
                <span aria-hidden="true">{prompt.emoji}</span>
                <span>{prompt.text}</span>
              </button>
            ))}
          </div>
        )}

        <div className="buddy-input-bar">
          <button
            type="button"
            className={`buddy-input-mic ${recording ? 'recording' : ''}`}
            onClick={() => void toggleMic()}
            disabled={transcribing || offline}
            title="语音输入"
            aria-label="语音输入"
          >
            <span aria-hidden="true">{recording ? '⏹' : '🎤'}</span>
            <span className="buddy-input-mic-label">语音输入</span>
          </button>
          <textarea
            rows={1}
            value={input}
            placeholder="跟小芽说点什么…"
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            disabled={sending || offline}
          />
          <button
            type="button"
            className="buddy-input-send"
            onClick={() => void send(input)}
            disabled={sending || !input.trim() || offline}
            aria-label="发送"
          >
            {sending ? (
              '…'
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 3 10.5 13.5" />
                <path d="M21 3 14.5 21l-4-7.5L3.5 9.5 21 3Z" />
              </svg>
            )}
          </button>
        </div>

        {notice && <p className="buddy-input-error" role="status">{notice}</p>}
      </div>

    </section>
  )
}
