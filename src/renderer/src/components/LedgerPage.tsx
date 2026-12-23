import { useState } from 'react'
import type { LedgerDirection } from '@shared/types'
import { useApp } from '../store'
import { getBadgeProgress } from '../lib/badges'
import {
  ALLOWANCE_PERIOD_LABEL,
  allowanceStatusOf,
  isManualLedgerEntry
} from '../lib/allowance'
import { LEDGER_DIRECTIONS } from '../lib/constants'
import { formatCN, monthKey, pad2, todayKey, weekdayCN } from '../lib/date'
import {
  formatMoneyCN,
  groupLedgerByDate,
  ledgerEntriesOf,
  ledgerStreak,
  ledgerSummary,
  monthSummary,
  weekCount
} from '../lib/ledger'
import LedgerEntryModal from './LedgerEntryModal'
import WalletOverview from './WalletOverview'
import { confirm } from '../lib/confirm'

type Filter = 'all' | LedgerDirection

function shiftMonth(month: string, delta: number): string {
  const [year, value] = month.split('-').map(Number)
  const date = new Date(year, value - 1 + delta, 1)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`
}

function monthLabel(month: string): string {
  const [year, value] = month.split('-').map(Number)
  return `${year}年${value}月`
}

export default function LedgerPage() {
  const { data, activeChild, actions } = useApp()
  const [month, setMonth] = useState(() => monthKey(todayKey()))
  const [filter, setFilter] = useState<Filter>('all')
  const [open, setOpen] = useState(false)

  if (!data || !activeChild) return null

  const today = todayKey()
  const entries = ledgerEntriesOf(data.ledger ?? [], activeChild.id)
  const manualEntries = entries.filter(isManualLedgerEntry)
  const allowance = allowanceStatusOf(data, activeChild.id, today)
  const total = ledgerSummary(entries)
  const stats = monthSummary(entries, month)
  const maxFlow = Math.max(stats.income, stats.expense, 1)
  const balanceText = `${total.balance < 0 ? '-' : ''}${formatMoneyCN(Math.abs(total.balance))}`
  const activityMap = new Map(data.activities.map((activity) => [activity.id, activity]))

  const monthEntries = entries.filter((entry) => {
    if (entry.date.slice(0, 7) !== month) return false
    return filter === 'all' || entry.direction === filter
  })
  const groups = groupLedgerByDate(monthEntries)

  const incentives = getBadgeProgress(data, activeChild.id)
    .filter((item) => item.rule.type === 'ledgerCount' && item.rule.repeat)
    .slice(0, 2)

  const removeEntry = async (id: string, note: string) => {
    const ok = await confirm({
      title: `撤销「${note}」这笔账？`,
      message: '删除后这笔账会从账本里移除；早期自动打卡生成的老账目还会一并撤销当天的打卡。',
      confirmText: '撤销账目',
      tone: 'danger',
      icon: '🧾'
    })
    if (ok) {
      actions.undoLedgerEntry(id)
    }
  }

  return (
    <div className="ledger-page">
      <section className="ledger-hero card">
        <div className="ledger-hero-main">
          <p className="hero-kicker">
            {activeChild.avatar} {activeChild.name} 的记账本
          </p>
          <p className="ledger-balance-label">当前结余</p>
          <p className={`ledger-balance ${total.balance < 0 ? 'negative' : ''}`}>{balanceText}</p>
          <p className="ledger-tip">每一笔小小的收支，都是长大的脚印。</p>
        </div>
        <div className="ledger-hero-chart" aria-label="本月收支概览">
          <span className="ledger-hero-chart-title">本月收支</span>
          <div className="ledger-hero-chart-row">
            <span>收入</span>
            <i>
              <b style={{ width: `${Math.round((stats.income / maxFlow) * 100)}%` }} />
            </i>
            <em className="income">+{formatMoneyCN(stats.income)}</em>
          </div>
          <div className="ledger-hero-chart-row">
            <span>支出</span>
            <i>
              <b className="expense" style={{ width: `${Math.round((stats.expense / maxFlow) * 100)}%` }} />
            </i>
            <em className="expense">
              {stats.expense > 0 ? '-' : ''}
              {formatMoneyCN(stats.expense)}
            </em>
          </div>
        </div>
        <button
          type="button"
          data-testid="ledger-add"
          className="btn btn-primary ledger-add-btn"
          onClick={() => setOpen(true)}
        >
          记一笔
        </button>
      </section>

      <WalletOverview data={data} childId={activeChild.id} />

      <div className="ledger-body">
        <aside className="ledger-side">
          <div className="ledger-stats">
            <div>
              <span>本月收入</span>
              <strong className="income">+{formatMoneyCN(stats.income)}</strong>
            </div>
            <div>
              <span>本月支出</span>
              <strong className="expense">
                {stats.expense > 0 ? '-' : ''}
                {formatMoneyCN(stats.expense)}
              </strong>
            </div>
            <div>
              <span>本周记账</span>
              <strong>{weekCount(manualEntries)} 笔</strong>
            </div>
            <div>
              <span>累计记账</span>
              <strong>{manualEntries.length} 笔</strong>
            </div>
            <div>
              <span>连续记账</span>
              <strong>{ledgerStreak(manualEntries)} 天</strong>
            </div>
          </div>

          {allowance && (
        <div className="ledger-allowance" data-testid="ledger-allowance">
          <span className="ledger-allowance-icon" aria-hidden="true">
            🎁
          </span>
          <div className="ledger-allowance-body">
            <strong>
              {ALLOWANCE_PERIOD_LABEL[allowance.rule.period]}零花钱{' '}
              {formatMoneyCN(allowance.rule.amount)}
            </strong>
            {allowance.rule.requireStreak ? (
              allowance.qualified ? (
                <p className="ledger-allowance-done">
                  本周已记 {allowance.recorded} 次，达标啦，{formatCN(allowance.nextGrantDate)} 自动到账
                </p>
              ) : (
                <p>
                  本周已记 {allowance.recorded}/{allowance.required} 次，再记 {allowance.remaining} 次，
                  {formatCN(allowance.nextGrantDate)} 就能领到
                </p>
              )
            ) : (
              <p>{formatCN(allowance.nextGrantDate)} 自动到账，记不记账都会发放</p>
            )}
            {allowance.lastPeriod && !allowance.lastPeriod.granted && (
              <p className="ledger-allowance-missed">
                {allowance.lastPeriod.recorded < allowance.lastPeriod.required
                  ? `上周（${allowance.lastPeriod.label}）只记了 ${allowance.lastPeriod.recorded} 次，没到 ${allowance.lastPeriod.required} 次，这周没有发放零花钱`
                  : `上周（${allowance.lastPeriod.label}）的零花钱没有发放`}
              </p>
            )}
          </div>
          {allowance.rule.requireStreak && (
            <span
              className={`ledger-allowance-progress ${allowance.qualified ? 'done' : ''}`}
            >
              {allowance.recorded}/{allowance.required}
            </span>
          )}
        </div>
      )}

      {incentives.length > 0 && (
        <div className="ledger-incentives">
          {incentives.map((item) => (
            <div key={item.rule.id} className={`ledger-incentive ${item.earnedThisPeriod ? 'done' : ''}`}>
              <span aria-hidden="true">{item.earnedThisPeriod ? '✅' : '📅'}</span>
              <span className="ledger-incentive-name">{item.rule.name}</span>
              <span>
                {item.earnedThisPeriod
                  ? `${item.rule.repeat === 'weekly' ? '本周' : '本月'}已达成`
                  : `${item.current}/${item.target} 笔 · 还差 ${Math.max(0, item.target - item.current)} 笔`}
              </span>
            </div>
          ))}
        </div>
      )}

        </aside>

        <div className="ledger-main">
          <div className="ledger-toolbar">
        <div className="ledger-month-nav">
          <button
            type="button"
            aria-label="上个月"
            onClick={() => setMonth((value) => shiftMonth(value, -1))}
          >
            ‹
          </button>
          <strong>{monthLabel(month)}</strong>
          <button
            type="button"
            aria-label="下个月"
            disabled={month >= monthKey(today)}
            onClick={() => setMonth((value) => shiftMonth(value, 1))}
          >
            ›
          </button>
        </div>
        <div className="ledger-filters" role="group" aria-label="账目筛选">
          {(
            [
              ['all', '全部'],
              ['income', '收入'],
              ['expense', '支出']
            ] as [Filter, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={filter === key ? 'active' : ''}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="empty-card ledger-empty">
          <span className="ledger-empty-icon" aria-hidden="true">
            🧾
          </span>
          <strong>这个月还没有记账</strong>
          <p>记下第一笔零花钱吧，收入和支出都记在这本账上。</p>
          <button type="button" className="btn btn-primary small" onClick={() => setOpen(true)}>
            记下第一笔
          </button>
        </div>
      ) : (
        <div className="ledger-list" data-testid="ledger-list">
          {groups.map((group) => (
            <section key={group.date} className="ledger-day">
              <div className="ledger-day-head">
                <strong>
                  {formatCN(group.date)} · {weekdayCN(group.date)}
                </strong>
                <span>
                  {group.income > 0 && <em className="income">收入 +{formatMoneyCN(group.income)}</em>}
                  {group.expense > 0 && <em className="expense">支出 -{formatMoneyCN(group.expense)}</em>}
                </span>
              </div>
              {group.entries.map((entry) => {
                const meta = LEDGER_DIRECTIONS[entry.direction]
                const activity = entry.activityId ? activityMap.get(entry.activityId) : undefined
                return (
                  <div
                    key={entry.id}
                    className="ledger-item"
                    data-testid={`ledger-item-${entry.id}`}
                  >
                    <span className={`ledger-dir ${entry.direction}`} aria-hidden="true">
                      {meta.emoji}
                    </span>
                    <div className="ledger-main">
                      <p className="ledger-note">{entry.note}</p>
                      <div className="ledger-sub">
                        {activity && (
                          <span className="ledger-tag">
                            ✅ 自动打卡：{activity.emoji} {activity.name}
                          </span>
                        )}
                        {entry.allowanceId && (
                          <span className="ledger-tag allowance">🎁 自动发放</span>
                        )}
                        <span>{entry.by === 'parent' ? '家长记录' : '孩子记录'}</span>
                      </div>
                    </div>
                    <strong className={`ledger-amount ${entry.direction}`}>
                      {meta.sign}
                      {formatMoneyCN(entry.amount)}
                    </strong>
                    {!entry.allowanceId && (
                      <button
                        type="button"
                        className="ledger-remove"
                        aria-label={`撤销账目：${entry.note}`}
                        onClick={() => removeEntry(entry.id, entry.note)}
                      >
                        撤销
                      </button>
                    )}
                  </div>
                )
              })}
            </section>
          ))}
        </div>
      )}

        </div>
      </div>

      {open && <LedgerEntryModal by="child" onClose={() => setOpen(false)} />}
    </div>
  )
}
