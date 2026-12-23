/**
 * AI 伙伴首页顶部三资产 HUD：勋章 / 零花钱 / 星能。
 *
 * 仅展示图标 + 数字（不做入口跳转），口径与既有页面一致：
 * - 勋章余额：`balanceOf(...).balance`
 * - 零花钱余额：`ledgerSummary(...).balance`，分转元
 * - 星能余额：`starEnergyBalance(...)`，缺省 0
 *
 * 数据随当前孩子读取；无活跃孩子时不渲染。
 */
import { useApp } from '../../store'
import { balanceOf } from '../../lib/badges'
import { formatMoneyCN, ledgerEntriesOf, ledgerSummary } from '../../lib/ledger'
import { starEnergyBalance } from '@shared/starEnergy'

function HudIcon({ kind }: { kind: 'medal' | 'wallet' | 'star' }) {
  if (kind === 'medal') {
    return (
      <svg className="buddy-hud-icon" viewBox="5 1 14 21" aria-hidden="true">
        <path d="M8 2h3l1 7H7L8 2Z" fill="#f5c354" />
        <path d="M13 2h3l1 7h-5l1-7Z" fill="#e9aa3e" />
        <circle cx="12" cy="15" r="6" fill="#f8cf62" stroke="#e8ad39" strokeWidth="1" />
        <path d="m12 11 1.2 2.4 2.7.4-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.4Z" fill="#fff2ae" />
      </svg>
    )
  }
  if (kind === 'wallet') {
    return (
      <svg className="buddy-hud-icon" viewBox="4 2 16 21" aria-hidden="true">
        <path d="M9 4h6l-1 3h-4L9 4Z" fill="#e7a537" />
        <path d="M10 7h4c1 2 5 5 5 8 0 4-3 6-7 6s-7-2-7-6c0-3 4-6 5-8Z" fill="#f3bf51" stroke="#e5aa3e" strokeWidth="0.8" />
        <path d="M9 4c1-2 5-2 6 0M12 10v8m2.5-6.5c-.5-1-4.5-1.5-4.5.5 0 2.5 5 1 5 3.5 0 2-4 2-5 .5" fill="none" stroke="#d79b32" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    )
  }
  return (
    <svg className="buddy-hud-icon" viewBox="2 2 17 19" aria-hidden="true">
      <path d="m12 2.8 2.8 5.7 6.3.9-4.6 4.4 1.1 6.3-5.6-3-5.6 3 1.1-6.3L2.9 9.4l6.3-.9L12 2.8Z" fill="#f6ca55" stroke="#eab23e" strokeWidth="0.9" strokeLinejoin="round" />
      <path d="m12 5.5 1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4L7 9.1l3.4-.5L12 5.5Z" fill="#ffdf76" />
    </svg>
  )
}

export default function AssetHud() {
  const { data, activeChild } = useApp()
  if (!activeChild || !data) return null
  const childId = activeChild.id

  const medal = balanceOf(data, childId).balance
  const entries = ledgerEntriesOf(data.ledger ?? [], childId)
  const ledgerBalance = ledgerSummary(entries).balance
  const moneyText = `${ledgerBalance < 0 ? '-' : ''}${formatMoneyCN(Math.abs(ledgerBalance))}`
  const star = starEnergyBalance(data.starEnergyStates ?? [], childId)

  return (
    <div className="buddy-hud" aria-label="我的资产">
      <span className="buddy-hud-item is-medal" title="勋章">
        <HudIcon kind="medal" />
        <span className="buddy-hud-value">{medal}</span>
      </span>
      <span className="buddy-hud-item is-wallet" title="零花钱">
        <HudIcon kind="wallet" />
        <span className="buddy-hud-value">{moneyText}</span>
      </span>
      <span className="buddy-hud-item is-star" title="星能">
        <HudIcon kind="star" />
        <span className="buddy-hud-value">{star}</span>
      </span>
    </div>
  )
}
