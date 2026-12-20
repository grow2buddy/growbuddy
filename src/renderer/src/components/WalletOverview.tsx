import { useMemo, useState } from 'react'
import type { AppData } from '@shared/types'
import {
  childWalletTotal,
  walletBalanceSeries,
  walletBalancesOf,
  walletFlowSeries,
  walletShareSeries
} from '@shared/wallets'
import {
  WalletBalanceTrendChart,
  WalletFlowChart,
  WalletShareChart
} from '@shared/ui/WalletCharts'
import { formatMoneyCN } from '../lib/ledger'

type Range = 7 | 30 | 90

/** 孩子端只读钱包总览：余额、三张图、转账列表；创建/编辑/转账只在家长中心 */
export default function WalletOverview({
  data,
  childId,
  onManage
}: {
  data: AppData
  childId: string
  onManage?: () => void
}) {
  const [walletId, setWalletId] = useState<'all' | string>('all')
  const [range, setRange] = useState<Range>(30)
  const [flowMode, setFlowMode] = useState<'month' | 'category'>('month')

  const wallets = walletBalancesOf(data, childId)
  const total = childWalletTotal(data, childId)
  const trend = useMemo(
    () => walletBalanceSeries(data, childId, walletId, range),
    [data, childId, walletId, range]
  )
  const flow = useMemo(
    () => walletFlowSeries(data, childId, walletId, flowMode),
    [data, childId, walletId, flowMode]
  )
  const share = useMemo(() => walletShareSeries(data, childId), [data, childId])
  const transfers = useMemo(
    () =>
      (data.transfers ?? [])
        .filter(
          (transfer) => transfer.fromChildId === childId || transfer.toChildId === childId
        )
        .sort((left, right) => right.at.localeCompare(left.at))
        .slice(0, 8),
    [data.transfers, childId]
  )
  // Q20：孩子端只见金额/方向/日期与通用文案，不暴露对方孩子姓名或钱包名
  const transferLabel = (fromChildId: string, toChildId: string): string => {
    const out = fromChildId === childId
    const into = toChildId === childId
    if (out && into) return '钱包互转'
    if (out) return '转出到家庭钱包'
    return '从家庭钱包转入'
  }

  return (
    <section className="wallet-overview" aria-label="我的钱包">
      <div className="wallet-overview-head">
        <div>
          <p className="hero-kicker">我的钱包</p>
          <p className="wallet-total">{formatMoneyCN(Math.max(0, total))}</p>
          <p className="wallet-total-hint">
            {wallets.length} 个钱包 · 转账只移动余额，不计收支和勋章
          </p>
        </div>
        {onManage && (
          <button type="button" className="btn btn-ghost small" onClick={onManage}>
            管理钱包
          </button>
        )}
      </div>

      <div className="wallet-card-row">
        <button
          type="button"
          className={`wallet-card ${walletId === 'all' ? 'active' : ''}`}
          onClick={() => setWalletId('all')}
          aria-pressed={walletId === 'all'}
        >
          <span className="wallet-card-emoji">🏦</span>
          <span className="wallet-card-name">全部钱包</span>
          <strong>{formatMoneyCN(Math.max(0, total))}</strong>
        </button>
        {wallets.map((row) => (
          <button
            key={row.wallet.id}
            type="button"
            className={`wallet-card ${walletId === row.wallet.id ? 'active' : ''}`}
            onClick={() => setWalletId(row.wallet.id)}
            aria-pressed={walletId === row.wallet.id}
            data-testid={`wallet-card-${row.wallet.id}`}
          >
            <span className="wallet-card-emoji">{row.wallet.emoji || '👛'}</span>
            <span className="wallet-card-name">
              {row.wallet.name}
              {row.wallet.isDefault && <em className="wallet-badge">默认</em>}
            </span>
            <strong className={row.balance < 0 ? 'negative' : ''}>
              {formatMoneyCN(Math.max(0, row.balance))}
            </strong>
          </button>
        ))}
      </div>

      <div className="wallet-chart-toolbar">
        <div className="ledger-filters" role="group" aria-label="余额时间范围">
          {([7, 30, 90] as Range[]).map((value) => (
            <button
              key={value}
              type="button"
              className={range === value ? 'active' : ''}
              aria-pressed={range === value}
              onClick={() => setRange(value)}
            >
              {value} 天
            </button>
          ))}
        </div>
        <div className="ledger-filters" role="group" aria-label="收支统计方式">
          {(
            [
              ['month', '按月'],
              ['category', '按分类']
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={flowMode === key ? 'active' : ''}
              aria-pressed={flowMode === key}
              onClick={() => setFlowMode(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="wallet-chart-grid">
        <WalletBalanceTrendChart points={trend.points} range={range} warnings={trend.warnings} />
        <WalletFlowChart buckets={flow.buckets} mode={flowMode} warnings={flow.warnings} />
        <WalletShareChart slices={share.slices} warnings={share.warnings} />
      </div>

      <section className="wallet-transfers card" aria-label="转账记录">
        <header className="wallet-chart-head">
          <strong>转账记录</strong>
          <span>只读 · 由家长发起</span>
        </header>
        {transfers.length === 0 ? (
          <p className="wallet-transfer-empty">还没有转账记录，家长可以在家长中心发起。</p>
        ) : (
          <ul className="wallet-transfer-list">
            {transfers.map((transfer) => (
              <li key={transfer.id} className={transfer.status === 'voided' ? 'voided' : ''}>
                <span className="wallet-transfer-route">
                  {transferLabel(transfer.fromChildId, transfer.toChildId)}
                </span>
                <span className="wallet-transfer-note">{transfer.note || '转账'}</span>
                <strong>{formatMoneyCN(transfer.amount)}</strong>
                <em>{transfer.status === 'voided' ? '已作废' : transfer.date}</em>
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}
