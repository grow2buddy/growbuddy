import { useMemo, useState } from 'react'
import type { AppData, Wallet } from '@shared/types'
import {
  activeWalletsOf,
  walletBalance,
  walletBalancesOf,
  MAX_ACTIVE_WALLETS
} from '@shared/wallets'
import { useApp } from '../../store'
import { formatMoneyCN, parseMoney } from '../../lib/ledger'
import { uid } from '../../lib/date'

/** 家长中心钱包管理：创建/改名/归档/恢复 + 同家庭跨孩子转账 */
export default function ParentWalletPanel({ data }: { data: AppData }) {
  const { actions, allChildren, activeChild } = useApp()
  const [childId, setChildId] = useState(activeChild?.id ?? allChildren[0]?.id ?? '')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fromWalletId, setFromWalletId] = useState('')
  const [toWalletId, setToWalletId] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')

  const wallets = useMemo(() => (childId ? walletBalancesOf(data, childId) : []), [data, childId])
  const allWallets = useMemo(
    () =>
      allChildren.flatMap((child) =>
        activeWalletsOf(data, child.id).map((wallet) => ({ child, wallet }))
      ),
    [data, allChildren]
  )
  const childById = useMemo(
    () => new Map(allChildren.map((child) => [child.id, child])),
    [allChildren]
  )
  const negatives = wallets.filter((row) => row.balance < 0)
  const signed = (value: number) =>
    value < 0 ? `-${formatMoneyCN(Math.abs(value))}` : formatMoneyCN(value)

  const refresh = async (): Promise<boolean> => {
    const loaded = await window.babyAPI?.loadData?.()
    if (!loaded) return false
    actions.applyData(loaded)
    return true
  }

  const run = async (task: () => Promise<{ ok: boolean; error?: string } | undefined>): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const result = await task()
      if (result && !result.ok) {
        setError(result.error ?? '操作失败')
        return
      }
      await refresh()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    } finally {
      setBusy(false)
    }
  }

  const create = () =>
    run(async () => {
      if (!childId) return { ok: false, error: '先选择孩子' }
      const clean = name.trim()
      if (!clean) return { ok: false, error: '请输入钱包名称' }
      const result = await window.babyAPI?.walletCreate?.({ childId, name: clean })
      if (result?.ok) setName('')
      return result
    })

  const rename = (wallet: Wallet) => {
    const next = window.prompt('钱包名称', wallet.name)
    if (!next || next.trim() === wallet.name) return
    void run(async () => window.babyAPI?.walletUpdate?.({ walletId: wallet.id, name: next.trim() }))
  }

  const archive = (wallet: Wallet) =>
    run(async () => window.babyAPI?.walletArchive?.({ walletId: wallet.id }))

  const restore = (wallet: Wallet) =>
    run(async () => window.babyAPI?.walletRestore?.({ walletId: wallet.id }))

  const transfer = () =>
    run(async () => {
      if (!fromWalletId || !toWalletId) return { ok: false, error: '请选择转出和转入钱包' }
      const cents = parseMoney(amount)
      if (!cents) return { ok: false, error: '请输入 0.01 ~ 9999.99 的金额' }
      const result = await window.babyAPI?.walletTransfer?.({
        id: uid('transfer'),
        fromWalletId,
        toWalletId,
        amount: cents,
        note
      })
      if (result?.ok) {
        setAmount('')
        setNote('')
      }
      return result
    })

  const voidTransfer = (transferId: string) =>
    run(async () => window.babyAPI?.walletVoidTransfer?.({ transferId }))

  const transfers = (data.transfers ?? [])
    .slice()
    .sort((left, right) => right.at.localeCompare(left.at))
    .slice(0, 20)

  return (
    <section className="parent-wallet card" aria-label="钱包管理">
      <div className="parent-wallet-head">
        <div>
          <strong>多钱包</strong>
          <p>每个孩子最多 {MAX_ACTIVE_WALLETS} 个活跃钱包；默认钱包可改名，不可删除或归档。</p>
        </div>
        <select value={childId} onChange={(event) => setChildId(event.target.value)}>
          {allChildren.map((child) => (
            <option key={child.id} value={child.id}>
              {child.name}
            </option>
          ))}
        </select>
      </div>

      {negatives.length > 0 && (
        <p className="wallet-negative-warning" role="alert">
          ⚠️ 历史数据出现负余额：{negatives.map((row) => `${row.wallet.name} ${signed(row.balance)}`).join('、')}
          。系统不会静默修正，请家长核对账目后再处理。
        </p>
      )}

      <ul className="parent-wallet-list">
        {wallets.map(({ wallet, balance }) => (
          <li key={wallet.id}>
            <span>{wallet.emoji || '👛'}</span>
            <div>
              <strong>
                {wallet.name}
                {wallet.isDefault && <em className="wallet-badge">默认</em>}
              </strong>
              <small className={balance < 0 ? 'negative' : ''}>余额 {signed(balance)}</small>
            </div>
            <button type="button" className="btn btn-ghost small" onClick={() => rename(wallet)}>
              改名
            </button>
            {!wallet.isDefault && (
              <button
                type="button"
                className="btn btn-ghost small"
                disabled={balance !== 0}
                title={balance !== 0 ? '请先把余额转到其他钱包（默认钱包）再归档' : '归档钱包'}
                onClick={() => void archive(wallet)}
              >
                归档
              </button>
            )}
            {balance < 0 && <em className="wallet-negative-warning">余额异常（负数），请家长核对</em>}
          </li>
        ))}
      </ul>

      <div className="parent-wallet-create">
        <input
          value={name}
          onChange={(event) => setName(event.target.value.slice(0, 20))}
          placeholder="新钱包名称，如 储蓄罐"
          aria-label="新钱包名称"
        />
        <button type="button" className="btn btn-primary small" disabled={busy} onClick={() => void create()}>
          新建钱包
        </button>
      </div>

      <ArchivedWallets data={data} childId={childId} onRestore={restore} />

      <div className="parent-wallet-transfer">
        <strong>转账（只移动余额，不计收支/勋章）</strong>
        <div className="parent-wallet-transfer-row">
          <select value={fromWalletId} onChange={(event) => setFromWalletId(event.target.value)} aria-label="转出钱包">
            <option value="">转出钱包</option>
            {allWallets.map(({ child, wallet }) => (
              <option key={`from-${wallet.id}`} value={wallet.id}>
                {child.name} · {wallet.name}（{formatMoneyCN(walletBalance(data, wallet.id))}）
              </option>
            ))}
          </select>
          <span aria-hidden="true">→</span>
          <select value={toWalletId} onChange={(event) => setToWalletId(event.target.value)} aria-label="转入钱包">
            <option value="">转入钱包</option>
            {allWallets.map(({ child, wallet }) => (
              <option key={`to-${wallet.id}`} value={wallet.id}>
                {child.name} · {wallet.name}
              </option>
            ))}
          </select>
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value.replace(/[^\d.]/g, '').slice(0, 8))}
            placeholder="金额"
            aria-label="转账金额"
          />
          <input
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 40))}
            placeholder="备注（可选）"
            aria-label="转账备注"
          />
          <button type="button" className="btn btn-primary small" disabled={busy} onClick={() => void transfer()}>
            转账
          </button>
        </div>
        {error && <p className="field-error">{error}</p>}
      </div>

      <ul className="parent-wallet-transfers">
        {transfers.map((item) => (
          <li key={item.id} className={item.status === 'voided' ? 'voided' : ''}>
            <span>
              {childById.get(item.fromChildId)?.name ?? '孩子'} ·{' '}
              {data.wallets?.find((wallet) => wallet.id === item.fromWalletId)?.name ?? '钱包'} →{' '}
              {childById.get(item.toChildId)?.name ?? '孩子'} ·{' '}
              {data.wallets?.find((wallet) => wallet.id === item.toWalletId)?.name ?? '钱包'}
            </span>
            <strong>{formatMoneyCN(item.amount)}</strong>
            <small>{item.date}</small>
            {item.status === 'voided' ? (
              <em>已作废</em>
            ) : (
              <button type="button" className="btn btn-ghost small" disabled={busy} onClick={() => void voidTransfer(item.id)}>
                作废
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function ArchivedWallets({
  data,
  childId,
  onRestore
}: {
  data: AppData
  childId: string
  onRestore: (wallet: Wallet) => void
}) {
  const archived = (data.wallets ?? []).filter(
    (wallet) => wallet.childId === childId && wallet.archived
  )
  if (archived.length === 0) return null
  return (
    <div className="parent-wallet-archived">
      <span>已归档：</span>
      {archived.map((wallet) => (
        <button key={wallet.id} type="button" className="chip" onClick={() => onRestore(wallet)}>
          恢复 {wallet.name}
        </button>
      ))}
    </div>
  )
}
