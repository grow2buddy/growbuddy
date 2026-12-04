import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'

/**
 * 全局统一的确认框。
 *
 * 用法：
 *   if (!(await confirm({ title: '删除这条记录？', message: '照片也会一起清理。', tone: 'danger' }))) return
 *
 * 设计目标：
 * - 一套 API / 一套结构同时给桌面端、手机端使用（两端各自补样式）；
 * - 不依赖 React 上下文，任何位置（含弹窗内部）都能直接调用；
 * - 支持排队，连续触发时逐个展示，不会丢请求。
 */

export type ConfirmTone = 'default' | 'warn' | 'danger' | 'success'

export interface ConfirmOptions {
  /** 主问题，建议一句话：删除这条记录？ */
  title: string
  /** 补充说明，说明清楚"会发生什么" */
  message?: ReactNode
  /** 需要强调的后果，例如「删除后不可恢复」 */
  detail?: ReactNode
  confirmText?: string
  cancelText?: string
  /** 语气：普通确认 / 需要留意 / 危险操作 / 正向确认 */
  tone?: ConfirmTone
  /** 自定义图标，默认按语气自动选择 */
  icon?: string
}

interface ConfirmRequest {
  id: number
  options: ConfirmOptions
  resolve: (value: boolean) => void
}

const requests: ConfirmRequest[] = []
const subscribers = new Set<() => void>()
let layerRoot: Root | null = null
let sequence = 0

const TONE_ICON: Record<ConfirmTone, string> = {
  default: '💬',
  warn: '⚠️',
  danger: '🗑️',
  success: '🎉'
}

function emit(): void {
  for (const subscriber of subscribers) subscriber()
}

function mountLayer(): void {
  if (layerRoot) return
  const container = document.createElement('div')
  container.setAttribute('data-confirm-root', '')
  document.body.appendChild(container)
  layerRoot = createRoot(container)
  layerRoot.render(<ConfirmLayer />)
}

/** 打开确认框，确认返回 true，取消 / Esc / 点背景返回 false */
export function confirm(input: ConfirmOptions | string): Promise<boolean> {
  const options: ConfirmOptions = typeof input === 'string' ? { title: input } : input
  mountLayer()
  return new Promise<boolean>((resolve) => {
    requests.push({ id: ++sequence, options, resolve })
    emit()
  })
}

function ConfirmLayer() {
  const [stack, setStack] = useState<ConfirmRequest[]>(() => requests.slice())

  useEffect(() => {
    const update = () => setStack(requests.slice())
    subscribers.add(update)
    update()
    return () => {
      subscribers.delete(update)
    }
  }, [])

  const current = stack[0]
  if (!current) return null
  return <ConfirmDialog key={current.id} request={current} />
}

function ConfirmDialog({ request }: { request: ConfirmRequest }) {
  const { options } = request
  const tone: ConfirmTone = options.tone ?? 'default'
  const [leaving, setLeaving] = useState(false)
  const settled = useRef(false)
  const titleId = useId()
  const messageId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const primaryRef = useRef<HTMLButtonElement>(null)

  const settle = (value: boolean) => {
    if (settled.current) return
    settled.current = true
    setLeaving(true)
    window.setTimeout(() => {
      const index = requests.findIndex((item) => item.id === request.id)
      if (index >= 0) requests.splice(index, 1)
      request.resolve(value)
      emit()
    }, 180)
  }

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    document.body.style.overflow = 'hidden'
    // 危险操作默认把焦点放在「取消」上，避免顺手回车误删
    const target = tone === 'danger' ? cancelRef.current : primaryRef.current
    target?.focus()

    // 用捕获阶段拦下 Esc：确认框打开时，Esc 只关闭确认框，
    // 不能顺带关掉下层弹窗（Modal / 游戏 / 面板也都在 window 上监听 Esc）
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      settle(false)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      document.body.style.overflow = previousOverflow
      if (previousFocus && previousFocus.isConnected) previousFocus.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className={`confirm-layer${leaving ? ' leaving' : ''}`} data-tone={tone}>
      <div className="confirm-backdrop" onClick={() => settle(false)} />
      <div
        className="confirm-card"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={options.message ? messageId : undefined}
        data-testid="confirm-dialog"
      >
        <span className="confirm-glow" aria-hidden="true" />
        <span className="confirm-icon" aria-hidden="true">
          {options.icon ?? TONE_ICON[tone]}
        </span>
        <h3 id={titleId} className="confirm-title">
          {options.title}
        </h3>
        {options.message ? (
          <p id={messageId} className="confirm-message">
            {options.message}
          </p>
        ) : null}
        {options.detail ? <div className="confirm-detail">{options.detail}</div> : null}
        <div className="confirm-actions">
          <button
            ref={cancelRef}
            type="button"
            className="confirm-btn ghost"
            data-testid="confirm-cancel"
            onClick={() => settle(false)}
          >
            {options.cancelText ?? '取消'}
          </button>
          <button
            ref={primaryRef}
            type="button"
            className="confirm-btn primary"
            data-testid="confirm-accept"
            onClick={() => settle(true)}
          >
            {options.confirmText ?? '确定'}
          </button>
        </div>
      </div>
    </div>
  )
}
