import { useEffect, useRef } from 'react'

interface Props {
  value: string
  onChange: (value: string) => void
  onSubmit: (pin: string) => void
  disabled?: boolean
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back']

export function PinPad({ value, onChange, onSubmit, disabled = false }: Props) {
  const valueRef = useRef(value)
  valueRef.current = value
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const onSubmitRef = useRef(onSubmit)
  onSubmitRef.current = onSubmit
  const disabledRef = useRef(disabled)
  disabledRef.current = disabled

  const press = (key: string): void => {
    if (disabledRef.current) return
    const current = valueRef.current
    if (key === 'clear') {
      onChangeRef.current('')
      return
    }
    if (key === 'back') {
      onChangeRef.current(current.slice(0, -1))
      return
    }
    if (current.length >= 4) return
    const next = current + key
    onChangeRef.current(next)
    if (next.length === 4) onSubmitRef.current(next)
  }

  // 捕捉阶段处理数字与退格，避免返回键把弹层关掉
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (disabledRef.current) return
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault()
        event.stopPropagation()
        press(event.key)
        return
      }
      if (event.key === 'Backspace') {
        event.preventDefault()
        event.stopPropagation()
        onChangeRef.current(valueRef.current.slice(0, -1))
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  return (
    <div>
      <div className="pin-dots">
        {[0, 1, 2, 3].map((index) => (
          <span
            key={index}
            className={`pin-dot${index < value.length ? ' is-filled' : ''}`}
          />
        ))}
      </div>
      <div className="pin-hint">请输入 4 位家长密码</div>
      <div className="pin-pad">
        {KEYS.map((key) => {
          const label = key === 'clear' ? '清除' : key === 'back' ? '⌫' : key
          const action = key === 'clear' || key === 'back'
          return (
            <button
              key={key}
              type="button"
              data-focusable={disabled ? undefined : true}
              disabled={disabled}
              className={`pin-key${action ? ' is-action' : ''}`}
              onClick={() => press(key)}
            >
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
