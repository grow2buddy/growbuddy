import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface ModalProps {
  title: string
  children: ReactNode
  onClose: () => void
  footer?: ReactNode
  wide?: boolean
  /** 更大的弹窗，用于详情或图片查看 */
  large?: boolean
  /** 视觉变体，用于局部换肤（学习板块、习惯提醒） */
  variant?: 'study' | 'habit'
  /** 标题左侧的图标气泡 */
  icon?: ReactNode
  /** 标题下方的说明文字 */
  subtitle?: ReactNode
  /** 需要覆盖其他高层页面时使用的背景层类名 */
  backdropClassName?: string
}

export default function Modal({
  title,
  children,
  onClose,
  footer,
  wide,
  large,
  variant,
  icon,
  subtitle,
  backdropClassName
}: ModalProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return createPortal(
    <div className={`modal-backdrop${backdropClassName ? ` ${backdropClassName}` : ''}`} onMouseDown={onClose}>
      <div
        className={`modal${wide ? ' modal-wide' : ''}${large ? ' modal-large' : ''}${
          variant ? ` modal--${variant}` : ''
        }`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-head">
          <div className="modal-head-main">
            {icon && <span className="modal-head-icon">{icon}</span>}
            <div className="modal-head-text">
              <h3>{title}</h3>
              {subtitle && <p className="modal-head-sub">{subtitle}</p>}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body
  )
}
