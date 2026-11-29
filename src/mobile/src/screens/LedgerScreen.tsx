import { useMemo, useState } from 'react'
import type { LedgerDirection } from '@shared/types'
import Sheet from '../components/Sheet'
import EmptyState from '../components/EmptyState'
import ConnectionBadge from '../components/ConnectionBadge'
import ChildSwitch from '../components/ChildSwitch'
import { syncEngine, useMobileStore } from '../lib/store'
import { dayLabel, formatMoney, formatMoneyShort, monthLabel, todayKey } from '../lib/format'

const QUICK_AMOUNTS = [1, 5, 10, 20, 50]
const NOTES: Record<LedgerDirection, string[]> = {
  expense: ['买文具', '买零食', '买书', '坐公交'],
  income: ['零花钱', '压岁钱', '奖励', '帮做家务']
}

export default function LedgerScreen() {
  const state = useMobileStore()
  const parts = state.parts
  const childId = state.activeChildId
  const [sheetOpen, setSheetOpen] = useState(false)
  const [direction, setDirection] = useState<LedgerDirection>('expense')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const month = new Date()
  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`

  const entries = useMemo(() => {
    if (!parts || !childId) return []
    return parts.ledger.entries
      .filter((item) => item.childId === childId && item.date.startsWith(monthKey))
      .sort((left, right) => right.at.localeCompare(left.at))
  }, [parts, childId, monthKey])

  const income = entries.filter((item) => item.direction === 'income').reduce((sum, item) => sum + item.amount, 0)
  const expense = entries.filter((item) => item.direction === 'expense').reduce((sum, item) => sum + item.amount, 0)
  const today = todayKey()

  const openComposer = (next: LedgerDirection) => {
    setDirection(next)
    setAmount('')
    setNote('')
    setError(null)
    setSheetOpen(true)
  }

  const save = async () => {
    const yuan = Number(amount)
    if (!Number.isFinite(yuan) || yuan <= 0) {
      setError('请输入大于 0 的金额')
      return
    }
    const ok = await syncEngine.addLedger({
      direction,
      amount: Math.round(yuan * 100),
      note
    })
    if (!ok) {
      setError('保存失败，请稍后重试')
      return
    }
    setSheetOpen(false)
  }

  if (!parts || !childId) {
    return (
      <div className="screen">
        <EmptyState emoji="⏳" title="正在准备数据" />
      </div>
    )
  }

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <p className="screen-kicker">记账</p>
          <h1 className="screen-title">小小账本</h1>
        </div>
        <ConnectionBadge
          channel={state.channel}
          channelLabel={state.channelLabel}
          syncing={state.syncing}
          pending={state.pending}
          desktopOnline={state.desktopOnline}
        />
      </header>

      <ChildSwitch
        children={parts.meta.children}
        activeId={childId}
        onChange={(id) => void syncEngine.setActiveChild(id)}
      />

      <div className="ledger-layout">
        <section className="ledger-summary card">
          <p className="ledger-month">{monthLabel(month)}</p>
          <div className="ledger-stats">
            <div>
              <span>收入</span>
              <strong className="income">+{formatMoney(income)}</strong>
            </div>
            <div>
              <span>支出</span>
              <strong className="expense">-{formatMoney(expense)}</strong>
            </div>
            <div>
              <span>本月结余</span>
              <strong>{formatMoney(income - expense)}</strong>
            </div>
          </div>
          <div className="ledger-actions">
            <button type="button" className="btn btn-soft" onClick={() => openComposer('income')}>
              记一笔收入
            </button>
            <button type="button" className="btn btn-primary" onClick={() => openComposer('expense')}>
              记一笔支出
            </button>
          </div>
        </section>

        <section className="section ledger-section">
          <div className="section-head">
            <h2>
              <span className="section-emoji" aria-hidden="true">
                🧾
              </span>
              本月记录
            </h2>
            <span className="section-hint">{entries.length} 笔</span>
          </div>
          {entries.length ? (
            <ul className="ledger-list card">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <span className={`ledger-icon ${entry.direction}`} aria-hidden="true">
                    {entry.direction === 'income' ? '↓' : '↑'}
                  </span>
                  <div className="ledger-text">
                    <strong>{entry.note}</strong>
                    <small>{dayLabel(entry.date)}</small>
                  </div>
                  <strong className={`ledger-amount ${entry.direction}`}>
                    {entry.direction === 'income' ? '+' : '-'}
                    {formatMoney(entry.amount)}
                  </strong>
                  {entry.date === today && (
                    <button
                      type="button"
                      className="ledger-delete"
                      onClick={() => void syncEngine.deleteLedger(entry.id)}
                      aria-label="撤销这笔记录"
                    >
                      ✕
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState emoji="🪙" title="本月还没有记录" hint="点上面的按钮记下第一笔" />
          )}
        </section>
      </div>

      <Sheet
        open={sheetOpen}
        title={direction === 'income' ? '记一笔收入' : '记一笔支出'}
        onClose={() => setSheetOpen(false)}
      >
        <div className="segmented">
          <button
            type="button"
            className={direction === 'expense' ? 'active' : ''}
            onClick={() => setDirection('expense')}
          >
            支出
          </button>
          <button
            type="button"
            className={direction === 'income' ? 'active' : ''}
            onClick={() => setDirection('income')}
          >
            收入
          </button>
        </div>

        <label className="field">
          <span>金额（元）</span>
          <input
            className="amount-input"
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, '').slice(0, 8))}
            placeholder="0.00"
          />
        </label>
        <div className="chip-row">
          {QUICK_AMOUNTS.map((value) => (
            <button key={value} type="button" className="chip" onClick={() => setAmount(String(value))}>
              ¥{formatMoneyShort(value * 100)}
            </button>
          ))}
        </div>

        <label className="field">
          <span>备注</span>
          <input
            type="text"
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 40))}
            placeholder="买了什么 / 什么收入"
          />
        </label>
        <div className="chip-row">
          {NOTES[direction].map((text) => (
            <button key={text} type="button" className="chip ghost" onClick={() => setNote(text)}>
              {text}
            </button>
          ))}
        </div>

        {error && <p className="field-error">{error}</p>}
        <button type="button" className="btn btn-primary" onClick={() => void save()}>
          保存
        </button>
      </Sheet>
    </div>
  )
}
