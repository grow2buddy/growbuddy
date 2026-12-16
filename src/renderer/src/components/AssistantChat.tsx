import { useCallback, useEffect, useRef, useState, type JSX } from 'react'
import type { AssistantChatAction, AssistantChatMessage } from '@shared/types'
import { useApp } from '../store'
import { aiAvailable } from '../lib/assistant/engine'
import { sendAssistantChat, undoAssistantChatAction } from '../lib/assistant/chat'
import { nowISO, uid } from '../lib/date'
import { isDesktop } from '../lib/storage'
import { confirm } from '../lib/confirm'

interface AssistantChatProps {
  onOpenModels: () => void
  seedPrompt: string
  onSeedConsumed: () => void
}

const MESSAGE_LIMIT = 60

const SUGGESTED_PROMPTS = [
  '这周表现怎么样？',
  '帮我建一个每天 19:00 阅读的提醒',
  '有哪些需要我注意的地方？',
  '根据最近表现，给我一个家庭任务'
]

export default function AssistantChat({
  onOpenModels,
  seedPrompt,
  onSeedConsumed
}: AssistantChatProps): JSX.Element | null {
  const { data, actions } = useApp()
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const listRef = useRef<HTMLDivElement | null>(null)

  const messages = data?.settings.assistant.chatMessages ?? []
  const messagesRef = useRef<AssistantChatMessage[]>(messages)
  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const canUse = Boolean(data) && isDesktop() && Boolean(data?.settings.ai.enabled) && aiAvailable(data!)

  const appendMessages = useCallback(
    (next: AssistantChatMessage[]) => {
      const merged = [...messagesRef.current, ...next].slice(-MESSAGE_LIMIT)
      messagesRef.current = merged
      actions.updateAssistantSettings({ chatMessages: merged })
    },
    [actions]
  )

  const send = useCallback(
    async (question: string) => {
      const content = question.trim()
      if (!data || !content || sending) return
      if (!canUse) {
        actions.showToast('请先在「模型」页开启 AI 并选择模型')
        return
      }
      const history = messagesRef.current
      appendMessages([
        {
          id: uid('chat'),
          role: 'user',
          content,
          at: nowISO()
        }
      ])
      setInput('')
      setSending(true)
      try {
        const result = await sendAssistantChat({
          data,
          question: content,
          history,
          actions: {
            updateAssistantSettings: actions.updateAssistantSettings,
            saveAssistantTask: actions.saveAssistantTask,
            saveMemory: actions.saveMemory,
            applyData: actions.applyData,
            showToast: actions.showToast
          }
        })
        if (result.ok && result.message) {
          appendMessages([result.message])
        } else {
          appendMessages([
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
    [actions, appendMessages, canUse, data, sending]
  )

  useEffect(() => {
    if (!seedPrompt) return
    setInput(seedPrompt)
    onSeedConsumed()
  }, [onSeedConsumed, seedPrompt])

  useEffect(() => {
    const node = listRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages.length, sending])

  const undo = (action: AssistantChatAction, messageId: string): void => {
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
    const next = messagesRef.current.map((message) =>
      message.id === messageId
        ? {
            ...message,
            actions: message.actions?.map((item) =>
              item.id === action.id ? { ...item, undone: true } : item
            )
          }
        : message
    )
    messagesRef.current = next
    actions.updateAssistantSettings({ chatMessages: next })
  }

  const clearChat = async (): Promise<void> => {
    const ok = await confirm({
      title: '清空和小芽的全部对话？',
      message: '已创建的提醒、任务和记忆不会被删除。',
      confirmText: '清空',
      tone: 'danger',
      icon: '🧹'
    })
    if (!ok) return
    actions.updateAssistantSettings({ chatMessages: [] })
  }

  const previousQuestion = (index: number): string => {
    for (let i = index - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') return messages[i].content
    }
    return ''
  }

  if (!data) return null

  return (
    <section className="assistant-chat">
      <div className="assistant-chat-head">
        <div>
          <h4>和小芽聊聊</h4>
          <p>可以直接问情况，也可以让小芽帮你新建提醒、任务或记忆；每个操作都能单独撤销。</p>
        </div>
        {messages.length > 0 && (
          <button type="button" className="btn btn-ghost small" onClick={clearChat}>
            清空对话
          </button>
        )}
      </div>

      {!canUse ? (
        <div className="assistant-empty">
          <span>🌱</span>
          <p>{isDesktop() ? '小芽还没启用或还没配置模型。' : '对话功能仅在桌面端可用。'}</p>
          {isDesktop() && (
            <button type="button" className="btn btn-primary small" onClick={onOpenModels}>
              去配置模型
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="assistant-chat-list" ref={listRef}>
            {messages.length === 0 && (
              <div className="assistant-chat-empty">
                <p>可以这样问小芽：</p>
                <div className="assistant-chat-prompts">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="assistant-chat-prompt"
                      onClick={() => void send(prompt)}
                      disabled={sending}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((message, index) => (
              <div
                key={message.id}
                className={`assistant-chat-msg ${message.role} ${message.error ? 'error' : ''}`}
              >
                <div className="assistant-chat-bubble">{message.content}</div>
                {message.actions && message.actions.length > 0 && (
                  <div className="assistant-chat-actions">
                    {message.actions.map((action) => (
                      <div
                        key={action.id}
                        className={`assistant-chat-action ${action.undone ? 'undone' : ''}`}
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
                <div className="assistant-chat-meta">
                  {message.role === 'assistant' && message.model ? <span>{message.model}</span> : null}
                  {message.error && (
                    <>
                      <span className="assistant-chat-error-detail">{message.error}</span>
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => void send(previousQuestion(index))}
                        disabled={sending}
                      >
                        重试
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
            {sending && <div className="assistant-chat-typing">小芽正在想…</div>}
          </div>
          <div className="assistant-chat-input">
            <textarea
              rows={2}
              value={input}
              placeholder="例如：帮我建一个每天 19 点阅读的提醒"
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
              className="btn btn-primary"
              onClick={() => void send(input)}
              disabled={sending || !input.trim()}
            >
              {sending ? '发送中…' : '发送'}
            </button>
          </div>
          <p className="assistant-hint">
            对话只保存在本机；小芽只会新建数据，不会修改或删除已有内容。Enter 发送，Shift+Enter 换行。
          </p>
        </>
      )}
    </section>
  )
}
