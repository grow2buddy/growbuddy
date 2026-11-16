import { useMemo, useState } from 'react'
import type { LedgerDirection } from '@shared/types'
import { useApp } from '../store'
import { LEDGER_DIRECTIONS, LEDGER_NOTE_LIMIT } from '../lib/constants'
import { formatCN, todayKey } from '../lib/date'
import { findLedgerTriggerActivity, parseMoney } from '../lib/ledger'
import Modal from './Modal'

interface Props {
  by?: 'child' | 'parent'
  date?: string
  /** 预选方向：从首页「记一笔收入/支出」卡片进入时使用 */
  initialDirection?: LedgerDirection
  onClose: () => void
}

export default function LedgerEntryModal({
  by = 'child',
  date,
  initialDirection,
  onClose
}: Props) {
  const { data, activeChild, actions } = useApp()
  const [direction, setDirection] = useState<LedgerDirection>(initialDirection ?? 'income')
  const [amountText, setAmountText] = useState('')
  const [note, setNote] = useState('')
  const [entryDate, setEntryDate] = useState(date ?? todayKey())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const activity = useMemo(
    () =>
      data ? findLedgerTriggerActivity(data.activities, direction) : undefined,
    [data, direction]
  )

  if (!data || !activeChild) return null

  const today = todayKey()
  const cents = parseMoney(amountText)
  const dateLabel = entryDate === today ? '今天' : formatCN(entryDate)

  const submit = () => {
    if (saving) return
    if (cents === null) {
      setError('请输入 0.01 ~ 9999.99 之间的金额')
      return
    }
    if (!note.trim()) {
      setError('写一句这笔钱是做什么的吧')
      return
    }
    if (!entryDate || entryDate > today) {
      setError('不能记未来的账哦')
      return
    }
    setError('')
    setSaving(true)
    // 同步写入前先渲染「保存中」，同时避免连点重复记账
    window.setTimeout(() => {
      const ok = actions.addLedgerEntry({
        direction,
        amount: cents,
        note,
        date: entryDate,
        by
      })
      if (ok) onClose()
      else setSaving(false)
    }, 0)
  }

  const meta = LEDGER_DIRECTIONS[direction]

  return (
    <Modal
      title={by === 'parent' ? '家长代记一笔' : '记一笔'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button
            type="button"
            data-testid="ledger-save"
            className="btn btn-primary"
            onClick={submit}
            disabled={saving}
          >
            {saving ? '保存中…' : '保存'}
          </button>
        </>
      }
    >
      <div className="adjust-mode" role="group" aria-label="记账方向">
        {(Object.keys(LEDGER_DIRECTIONS) as LedgerDirection[]).map((key) => {
          const item = LEDGER_DIRECTIONS[key]
          return (
            <button
              key={key}
              type="button"
              data-testid={`ledger-dir-${key}`}
              className={`adjust-mode-btn ${direction === key ? `active ${key === 'income' ? 'plus' : 'minus'}` : ''}`}
              onClick={() => {
                setDirection(key)
                setError('')
              }}
              aria-pressed={direction === key}
            >
              {item.emoji} {item.label}
            </button>
          )
        })}
      </div>

      <div className="ledger-amount-field">
        <label htmlFor="ledger-amount">金额（元）</label>
        <div className={`ledger-amount-input ${direction}`}>
          <span>¥</span>
          <input
            id="ledger-amount"
            data-testid="ledger-amount"
            value={amountText}
            inputMode="decimal"
            placeholder="0.00"
            autoFocus
            disabled={saving}
            onChange={(event) => {
              setAmountText(event.target.value)
              setError('')
            }}
          />
        </div>
      </div>

      <div className="form-field">
        <label htmlFor="ledger-note">事项说明</label>
        <input
          id="ledger-note"
          data-testid="ledger-note"
          value={note}
          maxLength={LEDGER_NOTE_LIMIT}
          placeholder="例如：帮妈妈洗碗 / 买了贴纸"
          onChange={(event) => {
            setNote(event.target.value)
            setError('')
          }}
        />
        <span className="form-hint">
          {note.length}/{LEDGER_NOTE_LIMIT}
        </span>
      </div>

      <div className="form-field">
        <label htmlFor="ledger-date">日期</label>
        <input
          id="ledger-date"
          type="date"
          value={entryDate}
          max={today}
          onChange={(event) => {
            setEntryDate(event.target.value)
            setError('')
          }}
        />
      </div>

      {error && <p className="form-error">{error}</p>}

      <p className={`ledger-auto-hint ${activity ? 'ok' : 'muted'}`}>
        {activity
          ? `保存后会自动完成${dateLabel}「${activity.emoji} ${activity.name}」的打卡`
          : `保存后会记入账本，但「${meta.label}」记账打卡项目已停用，不会补打卡`}
      </p>
    </Modal>
  )
}
