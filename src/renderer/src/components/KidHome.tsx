import { useState } from 'react'
import type { Activity, LedgerDirection } from '@shared/types'
import { useApp } from '../store'
import { balanceOf, currentStreak, getBadgeProgress, screenVoucherSummary } from '../lib/badges'
import { CATEGORIES, deviceEmoji } from '../lib/constants'
import { formatCN, greeting, startOfWeek, todayKey, weekDates, weekdayCN } from '../lib/date'
import { activeGoals, goalPercent, nextMilestone } from '../lib/goals'
import { workImageSrc } from '../lib/image'
import { childActivityRestriction } from '../lib/schedule'
import LedgerEntryModal from './LedgerEntryModal'
import WorkCheckinModal from './WorkCheckinModal'
import AssistantKidCard from './AssistantKidCard'
import ChildAvatar from './ChildAvatar'

const CHEERS = [
  '每一小步，都是长大的证明 🌱',
  '坚持的样子最帅啦 ✨',
  '今天也要开开心心地打卡哦 🎈',
  '小小的坚持，会变成大大的本领 💪',
  '慢慢来，你已经在变厉害了 🌈'
]

function ProgressRing({ done, total }: { done: number; total: number }) {
  const radius = 54
  const circumference = 2 * Math.PI * radius
  const ratio = total === 0 ? 0 : Math.min(1, done / total)

  return (
    <div className="ring-wrap">
      <svg viewBox="0 0 140 140" className="ring" aria-hidden="true">
        <circle cx="70" cy="70" r={radius} className="ring-track" />
        <circle
          cx="70"
          cy="70"
          r={radius}
          className="ring-value"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          transform="rotate(-90 70 70)"
        />
      </svg>
      <div className="ring-center">
        <strong>{done}</strong>
        <span>/{total}</span>
        <em>今日完成</em>
      </div>
    </div>
  )
}

export default function KidHome({
  onGoBadges,
  onGoRewards,
  onGoWorks,
  onGoGoals
}: {
  onGoBadges: () => void
  onGoRewards: () => void
  onGoWorks: () => void
  onGoGoals: () => void
}) {
  const { data, activeChild, actions } = useApp()
  const [workActivity, setWorkActivity] = useState<Activity | null>(null)
  const [ledgerDirection, setLedgerDirection] = useState<LedgerDirection | null>(null)
  if (!data || !activeChild) return null

  const today = todayKey()
  const activities = data.activities.filter((a) => !a.archived)
  const todays = data.checkins.filter((c) => c.childId === activeChild.id && c.date === today)
  const doneIds = new Set(todays.map((c) => c.activityId))
  const doneCount = activities.filter((a) => doneIds.has(a.id)).length
  const totalCount = activities.length
  const streak = currentStreak(data, activeChild.id)

  const daysOfWeek = new Set(weekDates(startOfWeek(today)))
  const weekCounts = new Map<string, number>()
  for (const c of data.checkins) {
    if (c.childId !== activeChild.id || !daysOfWeek.has(c.date)) continue
    weekCounts.set(c.activityId, (weekCounts.get(c.activityId) ?? 0) + 1)
  }
  const weekGoalMet = activities.filter((a) => (weekCounts.get(a.id) ?? 0) >= a.weeklyGoal).length

  const states = getBadgeProgress(data, activeChild.id)
  const { balance: medalBalance } = balanceOf(data, activeChild.id)
  const vouchers = screenVoucherSummary(data, activeChild.id)
  const voucherCount = vouchers.reduce((sum, item) => sum + item.count, 0)
  const nextBadges = states
    .filter((s) => (s.rule.repeat ? !s.earnedThisPeriod : !s.earned))
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 3)

  const activityMap = new Map(data.activities.map((activity) => [activity.id, activity]))
  const homeGoals = activeGoals(data, activeChild.id).slice(0, 2)
  const recentWorks = data.checkins
    .filter((c) => c.childId === activeChild.id && activityMap.get(c.activityId)?.type === 'work')
    .sort((a, b) => (a.date === b.date ? (a.at < b.at ? 1 : -1) : a.date < b.date ? 1 : -1))
    .slice(0, 3)

  const dayIndex = Math.floor(new Date(today).getTime() / 86400000)
  const cheer = CHEERS[dayIndex % CHEERS.length]

  const heroText =
    totalCount === 0
      ? '先去家长中心添加几个打卡项目吧～'
      : doneCount === 0
        ? '今天的第一件小事，从这里开始！'
        : doneCount >= totalCount
          ? '今天的任务全部完成，太厉害啦！'
          : `已经完成 ${doneCount} 项，还有 ${totalCount - doneCount} 项，加油！`

  return (
    <div className="home">
      <section className="hero card">
        <div className="hero-copy">
          <p className="hero-kicker">
            {greeting()}，{activeChild.name}
            <ChildAvatar child={activeChild} className="hero-avatar" />
          </p>
          <h2>
            {formatCN(today)} · {weekdayCN(today)}
          </h2>
          <p className="hero-text">{heroText}</p>
          <div className="hero-stats">
            <span className="stat-pill streak">🔥 连续 {streak} 天</span>
            <span className="stat-pill">
              🎯 本周目标 {weekGoalMet}/{activities.length}
            </span>
            <span className="stat-pill">🏅 勋章余额 {medalBalance} 枚</span>
            {voucherCount > 0 && <span className="stat-pill screen-pill">📺 屏幕时间 {voucherCount} 次</span>}
          </div>
        </div>
        <ProgressRing done={doneCount} total={totalCount} />
      </section>

      <AssistantKidCard />

      {homeGoals.length > 0 && (
        <section className="section">
          <div className="section-head row">
            <div>
              <h3>我的目标</h3>
              <p>慢慢来，一格一格往前走</p>
            </div>
            <button type="button" className="link-btn" onClick={onGoGoals}>
              全部目标 →
            </button>
          </div>
          <div className="home-goal-row">
            {homeGoals.map((goal) => {
              const category = CATEGORIES[goal.category]
              const percent = goalPercent(goal)
              const milestone = nextMilestone(goal)
              return (
                <button key={goal.id} type="button" className="home-goal-card" onClick={onGoGoals}>
                  <span className="home-goal-emoji">{category.emoji}</span>
                  <div className="home-goal-body">
                    <strong>{goal.name}</strong>
                    <div className="goal-bar small">
                      <i style={{ width: `${percent}%` }} />
                    </div>
                    <span>
                      {goal.progress}/{goal.target} {goal.unit}
                      {milestone ? ` · 下一站：${milestone.title}` : ' · 快到终点啦'}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h3>今天想做什么？</h3>
          <p>点一下卡片，就算完成啦</p>
        </div>

        {activities.length === 0 ? (
          <div className="empty-card">还没有打卡项目，请家长在「家长模式 → 打卡项目」里添加。</div>
        ) : (
          <div className="task-grid">
            {activities.map((activity) => {
              const done = doneIds.has(activity.id)
              const weekCount = weekCounts.get(activity.id) ?? 0
              const goalPercent = Math.min(100, Math.round((weekCount / Math.max(1, activity.weeklyGoal)) * 100))
              const category = CATEGORIES[activity.category]
              const isWork = activity.type === 'work'
              const isLedger = Boolean(activity.ledgerTrigger)
              return (
                <button
                  key={activity.id}
                  type="button"
                  data-testid={`task-${activity.id}`}
                  className={`task-card tone-${category.color} ${done ? 'done' : ''}`}
                  onClick={() => {
                    const restriction = childActivityRestriction(data.settings)
                    if (restriction) {
                      actions.showToast(restriction)
                      return
                    }
                    if (isLedger && activity.ledgerTrigger) {
                      setLedgerDirection(activity.ledgerTrigger)
                      return
                    }
                    if (isWork) {
                      if (done) {
                        actions.showToast('这项今天已经打过卡啦～')
                        return
                      }
                      setWorkActivity(activity)
                      return
                    }
                    actions.checkin(activity.id)
                  }}
                >
                  <div className="task-top">
                    <span className="task-emoji">{activity.emoji}</span>
                    <span className="task-cat">{category.label}</span>
                  </div>
                  <h4>{activity.name}</h4>
                  <p className="task-meta">
                    本周 {weekCount}/{activity.weeklyGoal} 次
                  </p>
                  <div className="mini-bar">
                    <i style={{ width: `${goalPercent}%` }} />
                  </div>
                  {isWork && <span className="task-work-tag">作品任务 · 不计屏幕时间</span>}
                  {isLedger && <span className="task-work-tag ledger-task-tag">记账项目</span>}
                  {activity.required && (
                    <span className="task-work-tag required-task-tag">
                      必打卡 · 漏打扣 {activity.penalty ?? 1} 枚
                    </span>
                  )}
                  <span className="task-action">
                    {done ? '✓ 今天完成啦' : isLedger ? '记一笔 · 自动打卡' : isWork ? '记录作品 +1' : '打卡 +1'}
                  </span>
                  {done && (
                    <span className="task-stamp" aria-hidden="true">
                      ✓
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </section>

      {recentWorks.length > 0 && (
        <section className="section">
          <div className="section-head row">
            <div>
              <h3>我的作品</h3>
              <p>最近做出来的小东西</p>
            </div>
            <button type="button" className="link-btn" onClick={onGoWorks}>
              全部作品 →
            </button>
          </div>
          <div className="home-works-row">
            {recentWorks.map((work) => {
              const activity = activityMap.get(work.activityId)
              const src = workImageSrc(work.images?.[0])
              return (
                <button key={work.id} type="button" className="home-work-card" onClick={onGoWorks}>
                  <div className="home-work-thumb">
                    {src ? (
                      <img src={src} alt={work.note ?? '作品截图'} loading="lazy" />
                    ) : (
                      <span>{activity?.emoji ?? '🛠️'}</span>
                    )}
                  </div>
                  <strong>{work.note}</strong>
                  <span>{formatCN(work.date)} · {activity?.name ?? '作品'}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}

      {vouchers.length > 0 && (
        <section className="section">
          <div className="section-head row">
            <div>
              <h3>我的屏幕时间</h3>
              <p>还有这些看电视、玩平板的机会</p>
            </div>
            <button type="button" className="link-btn" onClick={onGoRewards}>
              去兑换 →
            </button>
          </div>
          <div className="voucher-row">
            {vouchers.map((voucher) => (
              <article key={voucher.device} className="voucher-card">
                <span className="voucher-emoji" aria-hidden="true">
                  {deviceEmoji(voucher.device)}
                </span>
                <div className="voucher-body">
                  <strong>{voucher.device}</strong>
                  <p>
                    还有 <em>{voucher.count}</em> 次
                  </p>
                  <span>一共 {voucher.minutes} 分钟</span>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head row">
          <div>
            <h3>下一枚勋章</h3>
            <p>离你最近的小目标</p>
          </div>
          <button type="button" className="link-btn" onClick={onGoBadges}>
            勋章墙 →
          </button>
        </div>

        {nextBadges.length === 0 ? (
          <div className="empty-card celebrate">
            🎉 所有勋章都已经拿到啦，你太棒了！可以请爸爸妈妈添加新的勋章规则。
          </div>
        ) : (
          <div className="badge-preview-row">
            {nextBadges.map(({ rule, tier, percent, hint }) => (
              <button key={rule.id} type="button" className="badge-preview" onClick={onGoBadges}>
                <span className={`badge-mini tier-${tier}`}>{rule.emoji}</span>
                <div className="badge-preview-body">
                  <strong>{rule.name}</strong>
                  <div className="mini-bar">
                    <i style={{ width: `${percent}%` }} />
                  </div>
                  <span>{hint}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <p className="cheer">{cheer}</p>

      {workActivity && (
        <WorkCheckinModal activity={workActivity} onClose={() => setWorkActivity(null)} />
      )}
      {ledgerDirection && (
        <LedgerEntryModal
          initialDirection={ledgerDirection}
          onClose={() => setLedgerDirection(null)}
        />
      )}
    </div>
  )
}
