import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { playErrorSound } from '../lib/sound'

interface PinGateProps {
  onSuccess: () => void
  onClose: () => void
  title?: string
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back']

export default function PinGate({ onSuccess, onClose, title = '家长验证' }: PinGateProps) {
  const { data } = useApp()
  const expected = data?.settings.parentPin || '1234'
  const expectedLength = expected.length >= 4 && expected.length <= 6 ? expected.length : 4
  const [value, setValue] = useState('')
  const [error, setError] = useState(false)
  const [notice, setNotice] = useState('')

  const submit = async (pin: string) => {
    const api = window.babyAPI
    if (api?.txlogVerifyParentPin) {
      const result = await api.txlogVerifyParentPin(pin).catch(() => null)
      if (result?.ok) {
        onSuccess()
        return
      }
      playErrorSound()
      setError(true)
      setNotice(result?.error ?? 'PIN 不对，再试一次吧')
      if (result?.lockedUntil) {
        setValue('')
        return
      }
      window.setTimeout(() => {
        setValue('')
        setError(false)
        setNotice('')
      }, 620)
      return
    }
    if (pin === expected) {
      onSuccess()
      return
    }
    playErrorSound()
    setError(true)
    setNotice('PIN 不对，再试一次吧')
    window.setTimeout(() => {
      setValue('')
      setError(false)
      setNotice('')
    }, 620)
  }

  const press = (digit: string) => {
    if (value.length >= expectedLength) return
    const next = value + digit
    setValue(next)
    if (next.length === expectedLength) {
      window.setTimeout(() => void submit(next), 120)
    }
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault()
        press(event.key)
      } else if (event.key === 'Backspace') {
        event.preventDefault()
        setValue((prev) => prev.slice(0, -1))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <div className="modal-backdrop pin-backdrop" onMouseDown={onClose}>
      <div className="pin-panel" onMouseDown={(event) => event.stopPropagation()}>
        <div className="pin-head">
          <span className="pin-icon">🔒</span>
          <h3>{title}</h3>
          <p>请输入 {expectedLength} 位家长 PIN</p>
        </div>

        <div className={`pin-dots ${error ? 'shake' : ''}`} aria-label={`已输入 ${value.length} 位`}>
          {Array.from({ length: expectedLength }).map((_, index) => (
            <span key={index} className={index < value.length ? 'filled' : ''}>
              {index < value.length ? '●' : ''}
            </span>
          ))}
        </div>
        <p className={`pin-error ${error ? 'visible' : ''}`}>{notice || 'PIN 不对，再试一次吧'}</p>

        <div className="pin-keypad">
          {KEYS.map((key) => {
            if (key === 'clear') {
              return (
                <button
                  key={key}
                  type="button"
                  data-testid="pin-cancel"
                  className="pin-key ghost"
                  onClick={onClose}
                >
                  取消
                </button>
              )
            }
            if (key === 'back') {
              return (
                <button
                  key={key}
                  type="button"
                  data-testid="pin-back"
                  className="pin-key ghost"
                  onClick={() => setValue((prev) => prev.slice(0, -1))}
                  aria-label="删除"
                >
                  ⌫
                </button>
              )
            }
            return (
              <button
                key={key}
                type="button"
                data-testid={`pin-key-${key}`}
                className="pin-key"
                onClick={() => press(key)}
              >
                {key}
              </button>
            )
          })}
        </div>
        <p className="pin-hint">长按「家长模式」进入 · 默认 PIN 1234</p>
      </div>
    </div>
  )
}
