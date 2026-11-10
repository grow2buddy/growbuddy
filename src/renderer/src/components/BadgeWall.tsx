import { useState } from 'react'
import { useApp } from '../store'
import { getBadgeProgress } from '../lib/badges'
import { dateKey, formatCN } from '../lib/date'

type Filter = 'all' | 'earned' | 'locked'

const TIER_LABEL: Record<string, string> = {
  bronze: '铜章',
  silver: '银章',
  gold: '金章',
  rainbow: '彩虹章'
}

export default function BadgeWall() {
  const { data, activeChild } = useApp()
  const [filter, setFilter] = useState<Filter>('all')
  if (!data || !activeChild) return null

  const states = getBadgeProgress(data, activeChild.id)
  const earned = states.filter((s) => s.earned)
  const locked = states.filter((s) => !s.earned)
  const visible = filter === 'all' ? states : filter === 'earned' ? earned : locked
  const percent = states.length === 0 ? 0 : Math.round((earned.length / states.length) * 100)
  const recentAdjustments = data.medalAdjustments
    .filter((item) => item.childId === activeChild.id)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, 5)

  return (
    <div className="badge-wall">
      <section className="wall-head card">
        <div>
          <p className="hero-kicker">
            {activeChild.avatar} {activeChild.name} 的勋章墙
          </p>
          <h2>
            已获得 <em>{earned.length}</em> / {states.length} 枚勋章
          </h2>
          <div className="wall-bar">
            <i style={{ width: `${percent}%` }} />
          </div>
          <p className="wall-tip">
            {earned.length === 0 ? '从今天的第一次打卡开始，就能点亮第一枚勋章！' : percent === 100 ? '整面墙都亮起来啦，太了不起了！' : '继续加油，下一枚勋章就在前面～'}
          </p>
        </div>
        <div className="wall-trophy" aria-hidden="true">
          🏆
        </div>
      </section>

      <div className="filter-row" role="tablist" aria-label="勋章筛选">
        {(
          [
            ['all', `全部 ${states.length}`],
            ['earned', `已获得 ${earned.length}`],
            ['locked', `未获得 ${locked.length}`]
          ] as [Filter, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`filter-chip ${filter === key ? 'active' : ''}`}
            onClick={() => setFilter(key)}
            aria-pressed={filter === key}
          >
            {label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty-card">{filter === 'earned' ? '还没有获得勋章，先去打卡吧！' : '这个分类下暂时没有勋章。'}</div>
      ) : (
        <div className="badge-grid">
          {visible.map(({ rule, earned: isEarned, earnedDate, percent: barPercent, hint }) => (
            <article
              key={rule.id}
              className={`badge-card tier-${rule.tier} ${isEarned ? 'earned' : 'locked'}`}
              title={rule.description}
            >
              {isEarned && <span className="badge-ribbon">已获得</span>}
              <div className="badge-medal">
                <span className="badge-emoji">{rule.emoji}</span>
                {!isEarned && <span className="badge-lock">🔒</span>}
              </div>
              <span className="badge-tier">{TIER_LABEL[rule.tier] ?? '勋章'}</span>
              <h4>{rule.name}</h4>
              <p className="badge-desc">{rule.description}</p>
              {isEarned ? (
                <p className="badge-date">{earnedDate ? `${formatCN(earnedDate)} 获得` : '已获得'}</p>
              ) : (
                <div className="badge-progress">
                  <div className="mini-bar">
                    <i style={{ width: `${barPercent}%` }} />
                  </div>
                  <span>{hint}</span>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {recentAdjustments.length > 0 && (
        <section className="section medal-log">
          <div className="section-head">
            <h3>勋章小账本</h3>
            <p>勋章有了小变化，都可以在这里看到</p>
          </div>
          <ul className="medal-log-list">
            {recentAdjustments.map((item) => (
              <li key={item.id} className={`medal-log-item ${item.amount > 0 ? 'plus' : 'minus'}`}>
                <span className="medal-log-icon" aria-hidden="true">
                  {item.amount > 0 ? '🌟' : '🌱'}
                </span>
                <div className="medal-log-body">
                  <strong>
                    {item.amount > 0 ? `多了 ${item.amount} 枚勋章` : `少了 ${Math.abs(item.amount)} 枚勋章`}
                  </strong>
                  <span>{item.reason}</span>
                  <em>{formatCN(dateKey(new Date(item.at)))}</em>
                </div>
              </li>
            ))}
          </ul>
          <p className="medal-log-tip">勋章就像小种子，少了几枚也可以慢慢攒回来，明天继续加油 🌈</p>
        </section>
      )}
    </div>
  )
}
