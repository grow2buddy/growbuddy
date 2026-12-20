import { useApp } from '../store'
import { childWalletTotal } from '@shared/wallets'
import { formatMoneyCN } from '../lib/ledger'
import { formatCN, todayKey, weekdayCN } from '../lib/date'

/** 首页/今日：一屏看清今天要做什么、钱包有多少、最近的成就 */
export default function TodayPage({
  onGoCheckin,
  onGoLedger,
  onGoPets,
  onGoBadges
}: {
  onGoCheckin: () => void
  onGoLedger: () => void
  onGoPets: () => void
  onGoBadges: () => void
}) {
  const { data, activeChild } = useApp()
  if (!data || !activeChild) return null
  const today = todayKey()
  const todayCheckins = (data.checkins ?? []).filter(
    (checkin) => checkin.childId === activeChild.id && checkin.date === today
  )
  const activities = (data.activities ?? []).filter((activity) => !activity.archived)
  const done = new Set(todayCheckins.map((checkin) => checkin.activityId))
  const recentAwards = (data.awards ?? [])
    .filter((award) => award.childId === activeChild.id)
    .slice(-3)
    .reverse()
  const walletTotal = childWalletTotal(data, activeChild.id)

  return (
    <div className="today-page">
      <section className="today-hero card">
        <p className="hero-kicker">
          {activeChild.avatar} {activeChild.name} · {weekdayCN(today)} {formatCN(today)}
        </p>
        <h1 className="today-title">今天也慢慢长大</h1>
        <p className="today-sub">
          今日打卡 {done.size}/{activities.length} 项
          {activities.length > 0 && done.size >= activities.length ? '，全部完成啦！' : '，做完记得来打卡。'}
        </p>
        <div className="today-actions">
          <button type="button" className="btn btn-primary" onClick={onGoCheckin}>
            去打卡
          </button>
          <button type="button" className="btn btn-soft" onClick={onGoLedger}>
            看看零花钱
          </button>
        </div>
      </section>

      <div className="today-grid">
        <button type="button" className="today-tile card" onClick={onGoLedger}>
          <span className="today-tile-emoji">👛</span>
          <span className="today-tile-label">我的钱包</span>
          <strong>{formatMoneyCN(Math.max(0, walletTotal))}</strong>
          <small>转账只移动余额，不计收支</small>
        </button>
        <button type="button" className="today-tile card" onClick={onGoPets}>
          <span className="today-tile-emoji">🐾</span>
          <span className="today-tile-label">我的宠物</span>
          <strong>{(data.pets ?? []).filter((pet) => pet.childId === activeChild.id).length} 只</strong>
          <small>去照顾一下小伙伴</small>
        </button>
        <button type="button" className="today-tile card" onClick={onGoBadges}>
          <span className="today-tile-emoji">🏅</span>
          <span className="today-tile-label">最近勋章</span>
          <strong>{recentAwards.length > 0 ? recentAwards[0]?.ruleId : '继续加油'}</strong>
          <small>{recentAwards.length > 0 ? '看看勋章墙' : '完成打卡就能获得'}</small>
        </button>
      </div>

      <section className="today-checklist card">
        <header>
          <strong>今日清单</strong>
          <span>{done.size} 项已完成</span>
        </header>
        <ul>
          {activities.slice(0, 8).map((activity) => (
            <li key={activity.id} className={done.has(activity.id) ? 'done' : ''}>
              <span aria-hidden="true">{activity.emoji}</span>
              <span>{activity.name}</span>
              <em>{done.has(activity.id) ? '已完成' : '待打卡'}</em>
            </li>
          ))}
          {activities.length === 0 && <li className="muted">还没有打卡项目，去家长中心添加吧。</li>}
        </ul>
      </section>
    </div>
  )
}
