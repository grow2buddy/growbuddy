import type { Dispatch, SetStateAction } from 'react'
import type { AllowancePeriod } from '@shared/types'
import { useApp } from '../../store'
import { ALLOWANCE_PERIOD_LABEL, allowanceStatusOf } from '../../lib/allowance'
import { LEDGER_DIRECTIONS } from '../../lib/constants'
import { formatCN, monthKey, pad2, weekdayCN } from '../../lib/date'
import {
  formatMoneyCN,
  groupLedgerByDate,
  ledgerEntriesOf,
  ledgerSummary,
  monthSummary,
  parseMoney
} from '../../lib/ledger'
import { confirm } from '../../lib/confirm'
import ParentWalletPanel from './ParentWalletPanel'

function shiftMonth(month: string, delta: number): string {
  const [year, value] = month.split('-').map(Number)
  const date = new Date(year, value - 1 + delta, 1)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`
}

function monthLabel(month: string): string {
  const [year, value] = month.split('-').map(Number)
  return `${year}年${value}月`
}

interface ParentLedgerTabProps {
  isoToday: string
  ledgerMonth: string
  setLedgerMonth: Dispatch<SetStateAction<string>>
  setLedgerOpen: Dispatch<SetStateAction<boolean>>
  allowanceEnabled: boolean
  setAllowanceEnabled: Dispatch<SetStateAction<boolean>>
  allowancePeriod: AllowancePeriod
  setAllowancePeriod: Dispatch<SetStateAction<AllowancePeriod>>
  allowanceAmount: string
  setAllowanceAmount: Dispatch<SetStateAction<string>>
  allowanceStreak: boolean
  setAllowanceStreak: Dispatch<SetStateAction<boolean>>
  allowanceMinRecords: number
  setAllowanceMinRecords: Dispatch<SetStateAction<number>>
}

/** 记账本页签：零花钱规则、月度收支与按日分组的账目明细 */
export default function ParentLedgerTab({
  isoToday,
  ledgerMonth,
  setLedgerMonth,
  setLedgerOpen,
  allowanceEnabled,
  setAllowanceEnabled,
  allowancePeriod,
  setAllowancePeriod,
  allowanceAmount,
  setAllowanceAmount,
  allowanceStreak,
  setAllowanceStreak,
  allowanceMinRecords,
  setAllowanceMinRecords
}: ParentLedgerTabProps) {
  const { data, activeChild, actions } = useApp()
  if (!data || !activeChild) return null

  const childLedger = ledgerEntriesOf(data.ledger ?? [], activeChild.id)
  const ledgerTotal = ledgerSummary(childLedger)
  const ledgerStats = monthSummary(childLedger, ledgerMonth)
  const ledgerGroups = groupLedgerByDate(
    childLedger.filter((entry) => entry.date.slice(0, 7) === ledgerMonth)
  )
  const ledgerBalanceText = `${ledgerTotal.balance < 0 ? '-' : ''}${formatMoneyCN(Math.abs(ledgerTotal.balance))}`
  const allowanceStatus = allowanceStatusOf(data, activeChild.id)

  const saveAllowance = () => {
    const cents = parseMoney(allowanceAmount)
    if (cents === null) {
      actions.showToast('请输入 0.01 ~ 9999.99 之间的零花钱金额')
      return
    }
    actions.saveLedgerAllowance({
      enabled: allowanceEnabled,
      period: allowancePeriod,
      amount: cents,
      requireStreak: allowanceStreak,
      minRecords: allowanceMinRecords
    })
  }

  return (
<section className="panel-section">
            <ParentWalletPanel data={data} />
            <div className="panel-section-head">
              <div>
                <h3>记账本 · {activeChild.name}</h3>
                <p>
                  孩子记账后会自动完成「记一笔收入 / 支出」打卡；家长可以在这里代记或删除，删除自动打卡生成的账目会同步撤销打卡
                </p>
              </div>
              <div className="panel-head-actions">
                <div className="date-nav">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="上个月"
                    onClick={() => setLedgerMonth((value) => shiftMonth(value, -1))}
                  >
                    ‹
                  </button>
                  <strong>{monthLabel(ledgerMonth)}</strong>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="下个月"
                    disabled={ledgerMonth >= monthKey(isoToday)}
                    onClick={() => setLedgerMonth((value) => shiftMonth(value, 1))}
                  >
                    ›
                  </button>
                </div>
                <button type="button" className="btn btn-primary small" onClick={() => setLedgerOpen(true)}>
                  + 代记一笔
                </button>
              </div>
            </div>

            <div className="allowance-config">
              <div className="allowance-config-head">
                <span className="allowance-config-icon" aria-hidden="true">
                  🎁
                </span>
                <div className="allowance-config-title">
                  <div className="allowance-config-title-row">
                    <strong>零花钱自动发放</strong>
                    <span className={`allowance-state ${allowanceEnabled ? 'on' : 'off'}`}>
                      {allowanceEnabled ? '已开启' : '已暂停'}
                    </span>
                  </div>
                  <p>到期自动记一笔收入；每周规则可要求孩子记满 N 次才发放</p>
                </div>
                <button
                  type="button"
                  className={`switch ${allowanceEnabled ? 'on' : ''}`}
                  aria-pressed={allowanceEnabled}
                  aria-label="开启零花钱自动发放"
                  onClick={() => setAllowanceEnabled((value) => !value)}
                >
                  <span />
                </button>
              </div>

              <div className="allowance-config-body">
                <div className="allowance-field">
                  <div className="allowance-field-text">
                    <strong>发放周期</strong>
                    <p>
                      {allowancePeriod === 'weekly'
                        ? '每周一发放上一周的零花钱'
                        : '每月 1 日发放上个月的零花钱'}
                    </p>
                  </div>
                  <div className="allowance-segment" role="group" aria-label="发放周期">
                    {(['weekly', 'monthly'] as AllowancePeriod[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        className={`allowance-segment-btn ${allowancePeriod === key ? 'active' : ''}`}
                        aria-pressed={allowancePeriod === key}
                        onClick={() => setAllowancePeriod(key)}
                      >
                        <span aria-hidden="true">{key === 'weekly' ? '📅' : '🗓️'}</span>
                        {ALLOWANCE_PERIOD_LABEL[key]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="allowance-field">
                  <div className="allowance-field-text">
                    <strong>每次金额</strong>
                    <p>发放时自动记入当天账目</p>
                  </div>
                  <label className="allowance-amount">
                    <span>¥</span>
                    <input
                      value={allowanceAmount}
                      inputMode="decimal"
                      aria-label="零花钱金额"
                      onChange={(event) => setAllowanceAmount(event.target.value)}
                    />
                  </label>
                </div>

                {allowancePeriod === 'weekly' && (
                  <div className="allowance-field">
                    <div className="allowance-field-text">
                      <strong>记满次数才发放</strong>
                      <p>
                        本周记满 {allowanceMinRecords} 次，下周一自动到账；少记则本周不发，也不补发
                      </p>
                    </div>
                    <div className="allowance-streak">
                      {allowanceStreak && (
                        <div className="allowance-min-records" role="group" aria-label="每周需记账次数">
                          <button
                            type="button"
                            aria-label="减少每周记账次数"
                            disabled={allowanceMinRecords <= 1}
                            onClick={() => setAllowanceMinRecords((value) => Math.max(1, value - 1))}
                          >
                            −
                          </button>
                          <span>{allowanceMinRecords} 次</span>
                          <button
                            type="button"
                            aria-label="增加每周记账次数"
                            disabled={allowanceMinRecords >= 7}
                            onClick={() => setAllowanceMinRecords((value) => Math.min(7, value + 1))}
                          >
                            +
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        className={`switch ${allowanceStreak ? 'on' : ''}`}
                        aria-pressed={allowanceStreak}
                        aria-label="记满次数才发放"
                        onClick={() => setAllowanceStreak((value) => !value)}
                      >
                        <span />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="allowance-config-foot">
                <div className="allowance-status">
                  <span
                    className={`allowance-status-dot ${allowanceStatus ? 'live' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="allowance-status-text">
                    {allowanceStatus
                      ? allowanceStatus.rule.requireStreak
                        ? `本周期已记 ${allowanceStatus.recorded}/${allowanceStatus.required} 次${
                            allowanceStatus.qualified ? '，已达标' : ''
                          }`
                        : '到期自动到账'
                      : '保存并开启后，从下一个周期开始自动发放'}
                  </span>
                  {allowanceStatus && (
                    <span className="allowance-status-next">
                      下次发放 {formatCN(allowanceStatus.nextGrantDate)}
                    </span>
                  )}
                  {allowanceStatus?.rule.requireStreak && (
                    <span className="allowance-progress" aria-hidden="true">
                      <span
                        style={{
                          width: `${Math.round(
                            (allowanceStatus.recorded / Math.max(1, allowanceStatus.required)) * 100
                          )}%`
                        }}
                      />
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-primary allowance-save"
                  onClick={saveAllowance}
                >
                  保存规则
                </button>
              </div>
            </div>

            <div className="ledger-parent-summary">
              <div>
                <span>当前结余</span>
                <strong className={ledgerTotal.balance < 0 ? 'negative' : ''}>{ledgerBalanceText}</strong>
              </div>
              <div>
                <span>本月收入</span>
                <strong className="income">+{formatMoneyCN(ledgerStats.income)}</strong>
              </div>
              <div>
                <span>本月支出</span>
                <strong className="expense">
                  {ledgerStats.expense > 0 ? '-' : ''}
                  {formatMoneyCN(ledgerStats.expense)}
                </strong>
              </div>
              <div>
                <span>本月笔数</span>
                <strong>{ledgerStats.count} 笔</strong>
              </div>
            </div>

            {ledgerGroups.length === 0 ? (
              <div className="empty-card">这个月还没有账目，可以用「代记一笔」帮孩子记录。</div>
            ) : (
              <ul className="manage-list">
                {ledgerGroups.map((group) => (
                  <li key={group.date} className="ledger-parent-group">
                    <div className="ledger-parent-day">
                      <strong>
                        {formatCN(group.date)} · {weekdayCN(group.date)}
                      </strong>
                      <span>
                        {group.income > 0 && <em className="income">收入 +{formatMoneyCN(group.income)}</em>}
                        {group.expense > 0 && <em className="expense">支出 -{formatMoneyCN(group.expense)}</em>}
                      </span>
                    </div>
                    <ul className="ledger-parent-list">
                      {group.entries.map((entry) => {
                        const meta = LEDGER_DIRECTIONS[entry.direction]
                        const activity = entry.activityId
                          ? data.activities.find((item) => item.id === entry.activityId)
                          : undefined
                        return (
                          <li key={entry.id} className="manage-row">
                            <span className="manage-emoji">{meta.emoji}</span>
                            <div className="manage-body">
                              <strong>{entry.note}</strong>
                              <span>
                                {meta.label} · {entry.by === 'parent' ? '家长记录' : '孩子记录'}
                                {activity && ` · 已自动打卡「${activity.emoji} ${activity.name}」`}
                                {entry.allowanceId && ' · 零花钱自动发放'}
                              </span>
                            </div>
                            <strong className={`ledger-amount ${entry.direction}`}>
                              {meta.sign}
                              {formatMoneyCN(entry.amount)}
                            </strong>
                            <button
                              type="button"
                              className="btn btn-danger small"
                              aria-label={`删除账目：${entry.note}`}
                              onClick={async () => {
                                const ok = await confirm({
                                  title: `删除「${entry.note}」这笔账？`,
                                  message: entry.checkinId
                                    ? '对应的自动打卡也会同步撤销。'
                                    : '这笔收支会从账本里移除。',
                                  confirmText: '删除账目',
                                  tone: 'danger',
                                  icon: '🧾'
                                })
                                if (ok) {
                                  actions.undoLedgerEntry(entry.id)
                                }
                              }}
                            >
                              删除
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </section>
  )
}
