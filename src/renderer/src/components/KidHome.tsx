import { useState } from 'react'
import type { Activity, LedgerDirection } from '@shared/types'
import { useApp } from '../store'
import { balanceOf, currentStreak, getBadgeProgress, screenVoucherSummary } from '../lib/badges'
import { CATEGORIES, deviceEmoji } from '../lib/constants'
import {
  formatCN,
  greeting,
  startOfWeek,
  todayKey,
  weekDates,
  weekdayCN,
  weekdayShort
} from '../lib/date'
import { activeGoals, goalPercent, nextMilestone } from '../lib/goals'
import { habitChecklist, habitSettings } from '@shared/habits'
import { activityAppliesToChild } from '@shared/activityScope'
import { activeExemptionOn, exemptionKidText, neutralDateSet } from '@shared/exemptions'
import { workImageSrc } from '../lib/image'
import { childActivityRestriction } from '../lib/schedule'
import { confirm } from '../lib/confirm'
import {
  planStreakRepair,
  resolveStreakRepairSettings,
  streakRepairSummary
} from '../lib/streakRepair'
import LedgerEntryModal from './LedgerEntryModal'
import WorkCheckinModal from './WorkCheckinModal'
import AssistantKidCard from './AssistantKidCard'
import ChildAvatar from './ChildAvatar'
import DailyQuote from './DailyQuote'
import { Icon } from './Icon'
import { ThemeIcon } from './PixelIcon'
import { ActivityIcon } from './ActivityIcon'

type TaskFilter = 'all' | 'todo' | 'done'

const FILTERS: { key: TaskFilter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'todo', label: '待完成' },
  { key: 'done', label: '已完成' }
]

function ProgressRing({ done, total }: { done: number; total: number }) {
  const radius = 58
  const circumference = 2 * Math.PI * radius
  const ratio = total === 0 ? 0 : Math.min(1, done / total)

  return (
    <div className="ring-wrap">
      <svg viewBox="0 0 156 156" className="ring" aria-hidden="true">
        <defs>
          <linearGradient id="homeRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffd166" />
            <stop offset="55%" stopColor="#ff9f45" />
            <stop offset="100%" stopColor="#ff7a59" />
          </linearGradient>
        </defs>
        <circle cx="78" cy="78" r="72" className="ring-ticks" />
        <circle cx="78" cy="78" r={radius} className="ring-track" />
        <circle
          cx="78"
          cy="78"
          r={radius}
          className="ring-value"
          style={{ stroke: 'url(#homeRingGrad)' }}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - ratio)}
          transform="rotate(-90 78 78)"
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
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('all')
  if (!data || !activeChild) return null

  const today = todayKey()
  const activities = data.activities.filter(
    (a) => !a.archived && activityAppliesToChild(a, activeChild.id)
  )
  const todays = data.checkins.filter((c) => c.childId === activeChild.id && c.date === today)
  const doneIds = new Set(todays.map((c) => c.activityId))
  const doneCount = activities.filter((a) => doneIds.has(a.id)).length
  const totalCount = activities.length
  const streak = currentStreak(data, activeChild.id)
  // 孩子端"习惯小清单"：只显示本人可见、还没到期的待修复项
  const habitItems = habitSettings(data).enabled ? habitChecklist(data, activeChild.id) : []

  const daysOfWeek = new Set(weekDates(startOfWeek(today)))
  const weekCounts = new Map<string, number>()
  for (const c of data.checkins) {
    if (c.childId !== activeChild.id || !daysOfWeek.has(c.date)) continue
    weekCounts.set(c.activityId, (weekCounts.get(c.activityId) ?? 0) + 1)
  }
  const weekGoalMet = activities.filter((a) => (weekCounts.get(a.id) ?? 0) >= a.weeklyGoal).length

  // 本周每一天的打卡数，用来画首页顶部的小节奏条
  // 外出 / 生病等整日豁免的那天不画空柱，改画行李箱，避免孩子以为自己断签了
  const neutralDays = neutralDateSet(data, activeChild.id)
  const todayExemption = neutralDays.has(today)
    ? activeExemptionOn(data, activeChild.id, today)
    : undefined
  const weekStrip = weekDates(startOfWeek(today)).map((day) => {
    const count = data.checkins.filter(
      (c) => c.childId === activeChild.id && c.date === day && !c.repair
    ).length
    const exemption = neutralDays.has(day) ? activeExemptionOn(data, activeChild.id, day) : undefined
    return {
      day,
      count,
      label: weekdayShort(day),
      isToday: day === today,
      isFuture: day > today,
      exempt: Boolean(exemption),
      note: exemption?.note
    }
  })
  const weekTotal = weekStrip.reduce((sum, item) => sum + item.count, 0)
  const weekPeak = Math.max(1, ...weekStrip.map((item) => item.count))

  const states = getBadgeProgress(data, activeChild.id)
  const { balance: medalBalance } = balanceOf(data, activeChild.id)
  const repairSettings = resolveStreakRepairSettings(data.settings.checkin)
  const repairPlan = repairSettings.enabled
    ? planStreakRepair(data, activeChild.id, today, repairSettings)
    : null
  const vouchers = screenVoucherSummary(data, activeChild.id)
  const voucherCount = vouchers.reduce((sum, item) => sum + item.count, 0)
  const nextBadges = states
    .filter((s) => (s.rule.repeat ? !s.earnedThisPeriod : !s.earned))
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 3)

  const handleRepair = async () => {
    if (!repairPlan) return
    const enough = medalBalance >= repairPlan.totalMedals
    const ok = await confirm({
      title: `补上断掉的 ${repairPlan.dates.length} 天？`,
      message: streakRepairSummary(repairPlan),
      detail: enough
        ? `会花掉 ${repairPlan.totalMedals} 枚勋章。${
            repairPlan.checkedToday ? '' : '补完后今天再打一个卡，连续天数就能接上。'
          }补签只修连续天数，不算当天真实打卡，也不影响本周目标。`
        : `勋章还差 ${repairPlan.totalMedals - medalBalance} 枚，先攒一攒再来吧。`,
      confirmText: enough ? '用勋章补签' : '知道了',
      tone: enough ? 'success' : 'warn'
    })
    if (!ok || !enough) return
    actions.repairStreak()
  }

  const activityMap = new Map(data.activities.map((activity) => [activity.id, activity]))
  const homeGoals = activeGoals(data, activeChild.id).slice(0, 2)
  const recentWorks = data.checkins
    .filter((c) => c.childId === activeChild.id && activityMap.get(c.activityId)?.type === 'work')
    .sort((a, b) => (a.date === b.date ? (a.at < b.at ? 1 : -1) : a.date < b.date ? 1 : -1))
    .slice(0, 3)

  const allDone = totalCount > 0 && doneCount >= totalCount
  const remaining = Math.max(0, totalCount - doneCount)
  const heroText =
    totalCount === 0
      ? '先去家长中心添加几个打卡项目吧～'
      : doneCount === 0
        ? '今天的第一件小事，从这里开始！'
        : allDone
          ? '今天的任务全部完成，太厉害啦！'
          : `已经完成 ${doneCount} 项，还有 ${remaining} 项，加油！`

  // 完成的卡片排到后面，让孩子先看到今天还没做的事
  const orderedActivities = [...activities].sort(
    (a, b) => Number(doneIds.has(a.id)) - Number(doneIds.has(b.id))
  )
  const visibleActivities = orderedActivities.filter((activity) => {
    if (taskFilter === 'all') return true
    if (taskFilter === 'done') return doneIds.has(activity.id)
    return !doneIds.has(activity.id)
  })
  const filterCount = (key: TaskFilter) =>
    key === 'all' ? totalCount : key === 'done' ? doneCount : remaining

  return (
    <div className="home">
      <section className={`hero card ${allDone ? 'hero-done' : ''}`}>
        <div className="hero-deco" aria-hidden="true">
          <span className="hero-glow" />
          <span className="hero-spark spark-a">✦</span>
          <span className="hero-spark spark-b">✦</span>
          <span className="hero-spark spark-c">✧</span>
        </div>

        <div className="hero-copy">
          <p className="hero-kicker">
            {greeting()}，{activeChild.name}
            <ChildAvatar child={activeChild} className="hero-avatar" />
          </p>
          <h2 className="hero-date">
            {formatCN(today)}
            <i>{weekdayCN(today)}</i>
          </h2>
          <p className="hero-text">{heroText}</p>
          <div className="hero-stats">
            <span className="stat-pill streak">
              <span className="stat-ico" aria-hidden="true">
                🔥
              </span>
              <span className="stat-body">
                <em>连续打卡</em>
                <b>{streak} 天</b>
              </span>
            </span>
            <span className="stat-pill weekly">
              <span className="stat-ico" aria-hidden="true">
                🎯
              </span>
              <span className="stat-body">
                <em>本周目标</em>
                <b>
                  {weekGoalMet}
                  <small>/{activities.length}</small>
                </b>
              </span>
            </span>
            <span className="stat-pill medal">
              <span className="stat-ico" aria-hidden="true">
                🏅
              </span>
              <span className="stat-body">
                <em>勋章余额</em>
                <b>
                  {medalBalance}
                  <small> 枚</small>
                </b>
              </span>
            </span>
            {voucherCount > 0 && (
              <span className="stat-pill screen">
                <span className="stat-ico" aria-hidden="true">
                  📺
                </span>
                <span className="stat-body">
                  <em>屏幕时间</em>
                  <b>
                    {voucherCount}
                    <small> 次</small>
                  </b>
                </span>
              </span>
            )}
          </div>
          {repairPlan && (
            <button type="button" className="hero-repair" onClick={handleRepair}>
              <span className="hero-repair-ico" aria-hidden="true">
                🩹
              </span>
              <span className="hero-repair-text">{streakRepairSummary(repairPlan)}</span>
              <span className="hero-repair-cost">{repairPlan.totalMedals} 枚勋章</span>
            </button>
          )}
        </div>

        <div className="hero-progress">
          <div className="hero-side">
            <ProgressRing done={doneCount} total={totalCount} />
            <p className="hero-ring-note">
              {allDone ? '今天全部完成啦 🎉' : totalCount === 0 ? '等待添加打卡项目' : `还差 ${remaining} 项就完成啦`}
            </p>
          </div>

          <div className="hero-week" aria-label="本周打卡节奏">
            <div className="hero-week-head">
              <span>本周节奏</span>
              <em>{weekTotal} 次打卡</em>
            </div>
            <ol className="hero-week-bars">
              {weekStrip.map((item) => (
                <li
                  key={item.day}
                  className={`week-day ${item.isToday ? 'today' : ''} ${
                    item.isFuture ? 'future' : ''
                  } ${item.count === 0 ? 'zero' : ''} ${item.exempt ? 'exempt' : ''}`}
                  aria-label={
                    item.exempt
                      ? `${weekdayCN(item.day)} 在外${item.note ? `（${item.note}）` : ''}`
                      : `${weekdayCN(item.day)} ${item.count} 次`
                  }
                  title={item.exempt ? `${item.note ?? '外出'}，这天不算缺勤` : undefined}
                >
                  <span className="week-num">{item.exempt ? '🧳' : item.count}</span>
                  <span className="week-track">
                    {item.exempt ? (
                      <span className="week-trip-dot" aria-hidden="true" />
                    ) : (
                      <i
                        style={{
                          height: `${Math.min(100, (item.count / weekPeak) * 100)}%`
                        }}
                      />
                    )}
                  </span>
                  <span className="week-label">{item.label}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {todayExemption && (
        <div className="exempt-banner" role="status">
          <span aria-hidden="true">🧳</span>
          <div>
            <strong>{exemptionKidText(todayExemption)}</strong>
            <em>这几天不扣勋章，连续打卡也已经帮你留着了</em>
          </div>
        </div>
      )}

      {habitItems.length > 0 && (
        <section className="section habit-kid-section">
          <div className="section-head row">
            <div className="sec-title">
              <span className="sec-icon tone-amber" aria-hidden="true">
                <ThemeIcon name="target" size={22} />
              </span>
              <div>
                <h3>需要我收拾一下</h3>
                <p>看看是哪里，收好了点一下；弄不了也可以告诉我</p>
              </div>
            </div>
            <span className="habit-kid-count">{habitItems.length} 件</span>
          </div>
          <ul className="habit-kid-list">
            {habitItems.map((item) => {
              const scene = item.location || '家里'
              const showPhoto = habitSettings(data).showPhotoToChild && item.photoName
              return (
                <li key={item.id} className="habit-kid-card">
                  <div className="habit-kid-main">
                    {showPhoto ? (
                      <img
                        className="habit-kid-photo"
                        src={`app-media://habits/${encodeURIComponent(item.photoName!)}`}
                        alt={`${scene}的定位照`}
                      />
                    ) : (
                      <span className="habit-kid-emoji">🧹</span>
                    )}
                    <div className="habit-kid-text">
                      <strong>{item.title}</strong>
                      <span className="habit-kid-where">📍 {scene}</span>
                      <span className="habit-kid-do">要做的是：{item.expectedAction}</span>
                      <em className="habit-kid-deadline">
                        {(() => {
                          const diff = new Date(item.repairDeadline).getTime() - Date.now()
                          if (diff <= 0) return '时间到了，等家长结算'
                          const hours = Math.floor(diff / 3600000)
                          const minutes = Math.floor((diff % 3600000) / 60000)
                          return hours >= 1 ? `还有 ${hours} 小时` : `还有 ${minutes} 分钟`
                        })()}
                      </em>
                    </div>
                  </div>
                  <div className="habit-kid-actions">
                    <button className="btn btn-primary btn-sm" onClick={() => actions.repairHabit(item.id, 'child')}>
                      我修好了
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => actions.requestHabitHelp(item.id)}>
                      这个我弄不了
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => actions.disputeHabit(item.id)}>
                      我觉得不是我的
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <div className="home-layout">
        <div className="home-main">
          <section className="section task-section">
            <div className="section-head row">
              <div className="sec-title">
                <span className="sec-icon tone-coral" aria-hidden="true">
                  <ThemeIcon name="list" size={22} />
                </span>
                <div>
                  <h3>今天想做什么？</h3>
                  <p>点一下卡片，就算完成啦</p>
                </div>
              </div>
              {activities.length > 0 && (
                <div className="task-tools">
                  <div className="filter-chips" role="group" aria-label="筛选打卡项目">
                    {FILTERS.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        className={`filter-chip ${taskFilter === item.key ? 'active' : ''}`}
                        onClick={() => setTaskFilter(item.key)}
                        aria-pressed={taskFilter === item.key}
                      >
                        {item.label}
                        <b>{filterCount(item.key)}</b>
                      </button>
                    ))}
                  </div>
                  {allDone && <span className="task-all-badge">🎉 今天全勤</span>}
                </div>
              )}
            </div>

            {activities.length === 0 ? (
              <div className="empty-card">还没有打卡项目，请家长在「家长模式 → 打卡项目」里添加。</div>
            ) : visibleActivities.length === 0 ? (
              <div className="empty-card celebrate">
                {taskFilter === 'done'
                  ? '还没有完成的项目，点一下卡片就开始啦～'
                  : '今天的事项都完成啦，去目标或作品里逛逛吧！'}
              </div>
            ) : (
              <div className="task-grid">
                {visibleActivities.map((activity) => {
                  const done = doneIds.has(activity.id)
                  const weekCount = weekCounts.get(activity.id) ?? 0
                  const goalPercent = Math.min(
                    100,
                    Math.round((weekCount / Math.max(1, activity.weeklyGoal)) * 100)
                  )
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
                        <span className="task-emoji-wrap">
                          <span className="task-emoji">
                            <ActivityIcon activity={activity} size={36} />
                          </span>
                        </span>
                        <span className="task-cat">{category.label}</span>
                      </div>
                      <h4>{activity.name}</h4>
                      <div className="task-week">
                        <span>本周进度</span>
                        <b>
                          {weekCount}
                          <i>/{activity.weeklyGoal} 次</i>
                        </b>
                      </div>
                      <div className="mini-bar">
                        <i style={{ width: `${goalPercent}%` }} />
                      </div>
                      {(isWork || isLedger || activity.required) && (
                        <div className="task-tags">
                          {isWork && <span className="task-work-tag">作品任务 · 不计屏幕时间</span>}
                          {isLedger && <span className="task-work-tag ledger-task-tag">记账项目</span>}
                          {activity.required && (
                            <span className="task-work-tag required-task-tag">
                              必打卡 · 漏打扣 {activity.penalty ?? 1} 枚
                            </span>
                          )}
                        </div>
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
        </div>

        <aside className="home-rail">
          <AssistantKidCard />

          {homeGoals.length > 0 && (
            <section className="section">
              <div className="section-head row">
                <div className="sec-title">
                  <span className="sec-icon tone-mint" aria-hidden="true">
                    <ThemeIcon name="target" size={22} />
                  </span>
                  <div>
                    <h3>我的目标</h3>
                    <p>一格一格往前走</p>
                  </div>
                </div>
                <button type="button" className="link-btn" onClick={onGoGoals}>
                  全部 →
                </button>
              </div>
              <div className="home-goal-row">
                {homeGoals.map((goal) => {
                  const category = CATEGORIES[goal.category]
                  const percent = goalPercent(goal)
                  const milestone = nextMilestone(goal)
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      className={`home-goal-card tone-${category.color}`}
                      onClick={onGoGoals}
                    >
                      <span className="home-goal-emoji" aria-hidden="true">
                        {category.emoji}
                      </span>
                      <div className="home-goal-body">
                        <div className="home-goal-top">
                          <strong>{goal.name}</strong>
                          <em>{percent}%</em>
                        </div>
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

          {vouchers.length > 0 && (
            <section className="section">
              <div className="section-head row">
                <div className="sec-title">
                  <span className="sec-icon tone-sky" aria-hidden="true">
                    <ThemeIcon name="tv" size={22} />
                  </span>
                  <div>
                    <h3>我的屏幕时间</h3>
                    <p>看电视、玩平板的机会</p>
                  </div>
                </div>
                <button type="button" className="link-btn" onClick={onGoRewards}>
                  去商店 →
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
              <div className="sec-title">
                <span className="sec-icon tone-sun" aria-hidden="true">
                  <ThemeIcon name="medal" size={22} />
                </span>
                <div>
                  <h3>下一枚勋章</h3>
                  <p>离你最近的小目标</p>
                </div>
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
                      <div className="badge-preview-top">
                        <strong>{rule.name}</strong>
                        <em>{percent}%</em>
                      </div>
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

          {recentWorks.length > 0 && (
            <section className="section rail-works">
              <div className="section-head row">
                <div className="sec-title">
                  <span className="sec-icon tone-pink" aria-hidden="true">
                    <ThemeIcon name="image" size={22} />
                  </span>
                  <div>
                    <h3>我的作品</h3>
                    <p>最近做出来的小东西</p>
                  </div>
                </div>
                <button type="button" className="link-btn" onClick={onGoWorks}>
                  全部 →
                </button>
              </div>
              <div className="rail-work-strip">
                {recentWorks.map((work) => {
                  const activity = activityMap.get(work.activityId)
                  const src = workImageSrc(work.images?.[0])
                  return (
                    <button
                      key={work.id}
                      type="button"
                      className="rail-work-card"
                      onClick={onGoWorks}
                      title={work.note ?? '作品'}
                    >
                      <span className="rail-work-thumb">
                        {src ? (
                          <img src={src} alt={work.note ?? '作品截图'} loading="lazy" />
                        ) : (
                          <em aria-hidden="true">{activity?.emoji ?? '🛠️'}</em>
                        )}
                        <i>{formatCN(work.date)}</i>
                      </span>
                      <strong>{work.note ?? activity?.name ?? '作品'}</strong>
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          <DailyQuote childId={activeChild.id} slot={1} variant="home" className="home-quote" />
        </aside>
      </div>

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
