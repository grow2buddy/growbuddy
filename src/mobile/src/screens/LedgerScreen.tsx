import { useMemo, useState } from 'react'
import EmptyState from '../components/EmptyState'
import ConnectionBadge from '../components/ConnectionBadge'
import ChildSwitch from '../components/ChildSwitch'
import { syncEngine, useMobileStore } from '../lib/store'
import { dayLabel, formatMoney, monthLabel, todayKey } from '../lib/format'
import {
  WalletBalanceTrendChart,
  WalletFlowChart,
  WalletShareChart
} from '@shared/ui/WalletCharts'
import type { LedgerEntry } from '@shared/types'

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 周一为一周起点，与桌面端结算口径保持一致 */
function startOfWeekKey(key: string): string {
  const date = new Date(`${key}T00:00:00`)
  const offset = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - offset)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function addDaysKey(key: string, days: number): string {
  const date = new Date(`${key}T00:00:00`)
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function shiftDay(key: string, days: number): string {
  return addDaysKey(key, days)
}

/**
 * 手机端钱包：一期只读。
 * 只展示钱包、余额、图表与账目；不提供创建/编辑/转账，也没有转账列表（二期随同步上线）。
 */
export default function LedgerScreen() {
  const state = useMobileStore()
  const parts = state.parts
  const childId = state.activeChildId
  const [walletId, setWalletId] = useState<'all' | string>('all')
  const [range, setRange] = useState<7 | 30 | 90>(30)
  const [flowMode, setFlowMode] = useState<'month' | 'category'>('month')

  const month = new Date()
  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
  const today = todayKey()

  const entries = useMemo(() => {
    if (!parts || !childId) return []
    return parts.ledger.entries
      .filter((item) => item.childId === childId && item.date.startsWith(monthKey))
      .sort((left, right) => right.at.localeCompare(left.at))
  }, [parts, childId, monthKey])

  const income = entries.filter((item) => item.direction === 'income').reduce((sum, item) => sum + item.amount, 0)
  const expense = entries.filter((item) => item.direction === 'expense').reduce((sum, item) => sum + item.amount, 0)

  const wallets = (parts?.ledger.wallets ?? []).filter((wallet) => wallet.childId === childId)
  const summary = parts?.ledger.walletSummary?.find((item) => item.childId === childId)
  // 余额以桌面端摘要为准，手机本地 90 天账目只用于画图
  const total = summary?.total ?? 0
  const selectedBalance =
    walletId === 'all' ? total : summary?.balances?.[walletId] ?? 0

  const walletIds = walletId === 'all' ? wallets.map((wallet) => wallet.id) : [walletId]
  const allEntries = (parts?.ledger.entries ?? []).filter(
    (item) =>
      item.childId === childId &&
      (walletIds.length === 0 || walletIds.includes(item.walletId ?? `wallet_default_${childId}`))
  )

  const trend = useMemo(() => {
    const start = shiftDay(today, -(range - 1))
    const daily = new Map<string, number>()
    for (const entry of allEntries) {
      if (entry.date < start || entry.date > today) continue
      const delta = entry.direction === 'income' ? entry.amount : -entry.amount
      daily.set(entry.date, (daily.get(entry.date) ?? 0) + delta)
    }
    const points: { date: string; balance: number }[] = []
    const warnings: string[] = []
    const windowNet = [...daily.values()].reduce((sum, value) => sum + value, 0)
    // 以桌面摘要余额为终点反推窗口起点，避免手机只有 90 天账目时曲线从 0 开始
    let running = Math.max(0, selectedBalance) - windowNet
    for (let offset = 0; offset < range; offset += 1) {
      const date = shiftDay(start, offset)
      running += daily.get(date) ?? 0
      if (running < 0) warnings.push(`${date} 余额为负，按 0 显示`)
      points.push({ date, balance: Math.max(0, running) })
    }
    return { points, warnings }
  }, [allEntries, range, today, selectedBalance])

  const flow = useMemo(() => {
    const buckets: { key: string; label: string; income: number; expense: number }[] = []
    if (flowMode === 'category') {
      const map = new Map<string, { key: string; label: string; income: number; expense: number }>()
      for (const entry of allEntries) {
        const key = entry.category ?? 'other'
        const bucket = map.get(key) ?? { key, label: key, income: 0, expense: 0 }
        bucket[entry.direction] += entry.amount
        map.set(key, bucket)
      }
      buckets.push(...map.values())
    } else {
      for (let offset = 5; offset >= 0; offset -= 1) {
        const date = new Date(month.getFullYear(), month.getMonth() - offset, 1)
        const key = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`
        buckets.push({ key, label: `${date.getMonth() + 1}月`, income: 0, expense: 0 })
      }
      const index = new Map(buckets.map((bucket) => [bucket.key, bucket]))
      for (const entry of allEntries) {
        const bucket = index.get(entry.date.slice(0, 7))
        if (!bucket) continue
        bucket[entry.direction] += entry.amount
      }
    }
    return { buckets, warnings: [] as string[] }
  }, [allEntries, flowMode, month])

  const share = useMemo(() => {
    const valueOf = (id: string) => Math.max(0, summary?.balances?.[id] ?? 0)
    const list = wallets.map((wallet) => ({
      walletId: wallet.id,
      label: wallet.name,
      value: valueOf(wallet.id)
    }))
    const sum = list.reduce((acc, item) => acc + item.value, 0)
    return {
      slices: list.map((item) => ({
        ...item,
        percent: sum > 0 ? Math.round((item.value / sum) * 1000) / 10 : 0
      })),
      warnings: [] as string[]
    }
  }, [wallets, summary])

  const allowanceView = (() => {
    if (!parts || !childId) return null
    const rule = parts.ledger.allowances.find((item) => item.childId === childId)
    if (!rule || !rule.enabled) return null
    const weekStart = startOfWeekKey(today)
    const weekEnd = addDaysKey(weekStart, 6)
    const manual = parts.ledger.entries.filter(
      (item) => item.childId === childId && !item.allowanceId
    )
    const recorded = manual.filter((item) => item.date >= weekStart && item.date <= weekEnd).length
    return { rule, recorded }
  })()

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
          <p className="screen-kicker">零花钱</p>
          <h1 className="screen-title">我的钱包</h1>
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

      <section className="ledger-summary card">
        <p className="ledger-month">全部钱包</p>
        <strong className="wallet-mobile-total">{formatMoney(Math.max(0, selectedBalance))}</strong>
        <small className="wallet-mobile-hint">只读 · 转账由家长在电脑端发起</small>
        <div className="wallet-chip-row">
          <button
            type="button"
            className={`chip ${walletId === 'all' ? 'active' : ''}`}
            onClick={() => setWalletId('all')}
          >
            全部
          </button>
          {wallets.map((wallet) => (
            <button
              key={wallet.id}
              type="button"
              className={`chip ${walletId === wallet.id ? 'active' : ''}`}
              onClick={() => setWalletId(wallet.id)}
            >
              {wallet.emoji || '👛'} {wallet.name}
            </button>
          ))}
        </div>
        <div className="ledger-stats">
          <div>
            <span>本月收入</span>
            <strong className="income">+{formatMoney(income)}</strong>
          </div>
          <div>
            <span>本月支出</span>
            <strong className="expense">-{formatMoney(expense)}</strong>
          </div>
          <div>
            <span>本月结余</span>
            <strong>{formatMoney(income - expense)}</strong>
          </div>
        </div>
        {allowanceView && (
          <div className="ledger-allowance-card">
            <strong>
              🎁 {allowanceView.rule.period === 'weekly' ? '每周' : '每月'}零花钱{' '}
              {formatMoney(allowanceView.rule.amount)}
            </strong>
            <p>本周已记 {allowanceView.recorded} 次</p>
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>余额与收支</h2>
          <span className="section-hint">{range} 天</span>
        </div>
        <div className="chip-row">
          {([7, 30, 90] as const).map((value) => (
            <button
              key={value}
              type="button"
              className={`chip ${range === value ? 'active' : ''}`}
              onClick={() => setRange(value)}
            >
              {value} 天
            </button>
          ))}
          <button
            type="button"
            className={`chip ${flowMode === 'month' ? 'active' : ''}`}
            onClick={() => setFlowMode('month')}
          >
            按月
          </button>
          <button
            type="button"
            className={`chip ${flowMode === 'category' ? 'active' : ''}`}
            onClick={() => setFlowMode('category')}
          >
            按分类
          </button>
        </div>
        <WalletBalanceTrendChart points={trend.points} range={range} warnings={trend.warnings} />
        <WalletFlowChart buckets={flow.buckets} mode={flowMode} warnings={flow.warnings} />
        <WalletShareChart slices={share.slices} warnings={share.warnings} />
      </section>

      <section className="section ledger-section">
        <div className="section-head">
          <h2>
            <span className="section-emoji" aria-hidden="true">🧾</span>
            本月记录
          </h2>
          <span className="section-hint">{entries.length} 笔</span>
        </div>
        {entries.length ? (
          <ul className="ledger-list card">
            {entries.map((entry: LedgerEntry) => (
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
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState emoji="🪙" title="本月还没有记录" hint="记账请在电脑端完成" />
        )}
      </section>
    </div>
  )
}
