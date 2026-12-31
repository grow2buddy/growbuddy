import type { Dispatch, SetStateAction } from 'react'
import { useApp } from '../../store'
import { activityAppliesToChild } from '@shared/activityScope'
import { Icon } from '../Icon'
import ParentReciteRecordings from '../ParentReciteRecordings'
import {
  CATEGORIES,
  LEDGER_DIRECTIONS,
  REPEAT_LABEL,
  deviceEmoji
} from '../../lib/constants'
import { addDays, formatCN, timeLabel, weekdayCN, weekdayShort } from '../../lib/date'
import { dailySummaryOf } from '../../lib/daily'
import { gameEmoji, gameRewardLabel } from '../../lib/games/labels'
import { workImageSrc } from '../../lib/image'
import { formatMoneyCN } from '../../lib/ledger'
import { buildGuideSuggestions } from '../../lib/parentGuide'
import { selectCoachInsight } from '../../lib/assistant/coach'
import CoachCard from '../CoachCard'
import { TABS } from './tabs'
import ParentExemptionPanel from './ParentExemptionPanel'
import type { PanelTab } from './types'

const TIMER_STATUS_LABEL = {
  running: '进行中',
  finished: '已结束',
  stopped: '已停止'
} as const

interface ParentDailyTabProps {
  /** 今天的日期键，由 ParentPanel 统一计算，避免跨渲染切换导致判定漂移 */
  isoToday: string
  dailyDate: string
  setDailyDate: Dispatch<SetStateAction<string>>
  guideDismissed: boolean
  setGuideDismissed: Dispatch<SetStateAction<boolean>>
  setTab: Dispatch<SetStateAction<PanelTab>>
  /** 当前结余文案，与记账本页签保持一致 */
  ledgerBalanceText: string
}

/** 今日动态页签：按所选日期汇总孩子的打卡、作品、目标、勋章、奖励与记账 */
export default function ParentDailyTab({
  isoToday,
  dailyDate,
  setDailyDate,
  guideDismissed,
  setGuideDismissed,
  setTab,
  ledgerBalanceText
}: ParentDailyTabProps) {
  const { data, activeChild, actions } = useApp()
  if (!data || !activeChild) return null

  const activities = data.activities.filter(
    (a) => !a.archived && activityAppliesToChild(a, activeChild.id)
  )
  const guideSuggestions = guideDismissed
    ? []
    : buildGuideSuggestions(data, activeChild?.id ?? null)
  const coachInsight =
    dailyDate === isoToday ? selectCoachInsight(data, activeChild.id, isoToday) : null

  // 今日动态：按所选日期汇总孩子当天的打卡、作品、目标、勋章、奖励与记账
  const activityById = new Map(data.activities.map((activity) => [activity.id, activity]))
  const {
    checkins: dailyCheckins,
    doneCount: dailyDoneCount,
    totalCount: dailyTotalCount,
    percent: dailyPercent,
    pending: dailyPending,
    works: dailyWorks,
    awards: dailyAwards,
    medals: dailyMedals,
    adjustments: dailyAdjustments,
    goalEvents: dailyGoalEvents,
    completedGoals: dailyCompletedGoals,
    redemptions: dailyRedemptions,
    ledger: dailyLedger,
    timers: dailyTimers,
    epicStages: dailyEpicStages
  } = dailySummaryOf(data, activeChild.id, dailyDate)

  // 亲子任务：孩子通关后把这一关讲给家人听，家人在家长空间点亮
  const tellTasks = (data.epicStageRecords ?? [])
    .filter(
      (record) =>
        record.childId === activeChild.id && record.by !== 'parent' && !record.tell?.confirmedAt
    )
    .sort((a, b) => b.at.localeCompare(a.at))
  const tellDoneCount = (data.epicStageRecords ?? []).filter(
    (record) => record.childId === activeChild.id && record.tell?.confirmedAt
  ).length

  // 今日动态总览：把完成度、分类进度、近 7 天节奏和家庭记录放在首屏
  const dailyDoneIds = new Set(dailyCheckins.map((checkin) => checkin.activityId))
  const dailyRemaining = dailyTotalCount - dailyDoneCount
  const dailyCategoryStats = Object.entries(CATEGORIES)
    .map(([key, meta]) => {
      const items = activities.filter((activity) => activity.category === key)
      const done = items.filter((activity) => dailyDoneIds.has(activity.id)).length
      return { key, label: meta.label, emoji: meta.emoji, color: meta.color, total: items.length, done }
    })
    .filter((row) => row.total > 0)
  const dailyRequiredTotal = activities.filter((activity) => activity.required).length
  const dailyRequiredDone = activities.filter(
    (activity) => activity.required && dailyDoneIds.has(activity.id)
  ).length
  const dailyRequiredPending = dailyPending.filter((activity) => activity.required).length
  let dailyStreak = 0
  for (let offset = 0; offset < 60; offset += 1) {
    const day = addDays(dailyDate, -offset)
    const hasRecord = data.checkins.some(
      (checkin) => checkin.childId === activeChild.id && checkin.date === day
    )
    if (!hasRecord) break
    dailyStreak += 1
  }
  const dailyTrend = Array.from({ length: 7 }, (_, index) => addDays(dailyDate, index - 6)).map(
    (day) => {
      const doneSet = new Set(
        data.checkins
          .filter((checkin) => checkin.childId === activeChild.id && checkin.date === day)
          .map((checkin) => checkin.activityId)
      )
      const done = activities.filter((activity) => doneSet.has(activity.id)).length
      const percent = activities.length === 0 ? 0 : Math.round((done / activities.length) * 100)
      return { date: day, done, total: activities.length, percent }
    }
  )
  const dailyTrendAverage = Math.round(
    dailyTrend.reduce((sum, item) => sum + item.percent, 0) / dailyTrend.length
  )
  const dailyLedgerIncome = dailyLedger
    .filter((entry) => entry.direction === 'income')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const dailyLedgerExpense = dailyLedger
    .filter((entry) => entry.direction === 'expense')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const dailyLedgerNet = dailyLedgerIncome - dailyLedgerExpense
  const dailyRedeemSpent = dailyRedemptions.reduce((sum, record) => sum + record.cost, 0)
  const dailyTimerMinutes = dailyTimers.reduce((sum, timer) => sum + timer.minutes, 0)
  const dailyMedalNet =
    dailyMedals + dailyAdjustments.reduce((sum, adjustment) => sum + adjustment.amount, 0)
  const dailyGoalAdvances = dailyGoalEvents.reduce((sum, event) => sum + event.entry.amount, 0)
  const dailyHeroTitle =
    dailyTotalCount === 0
      ? '还没有可打卡项目'
      : dailyRemaining === 0
        ? dailyDate === isoToday
          ? '今天全部完成'
          : '这一天全部完成'
        : dailyDoneCount === 0
          ? dailyDate === isoToday
            ? '今天还没有开始'
            : '这一天还没有开始'
          : `已完成 ${dailyDoneCount} 项，还差 ${dailyRemaining} 项`
  const dailyHeroNote =
    dailyTotalCount === 0
      ? '先在「打卡项目」里添加今天想培养的习惯。'
      : dailyRemaining === 0
        ? `各项都完成了，可以看看${dailyDate === isoToday ? '今天' : '当天'}的勋章和作品。`
        : dailyRequiredPending > 0
          ? `还有 ${dailyRequiredPending} 项必打卡没完成，优先补上更稳妥。`
          : tellTasks.length > 0
            ? `还有 ${tellTasks.length} 个亲子任务等家人点亮。`
            : '从剩余项目里挑一项最容易的先做，节奏就起来了。'

  return (
    <>
<section className="panel-section daily-section">
            <div className="panel-section-head">
              <div>
                <h3>
                  今日动态 · {activeChild.avatar} {activeChild.name}
                </h3>
                <p>按日期查看孩子当天的打卡、作品、目标、勋章、奖励、记账与计时情况</p>
              </div>
              <div className="date-nav">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setDailyDate(addDays(dailyDate, -1))}
                  aria-label="前一天"
                >
                  ‹
                </button>
                <input
                  type="date"
                  value={dailyDate}
                  max={isoToday}
                  onChange={(e) => setDailyDate(e.target.value || isoToday)}
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setDailyDate(addDays(dailyDate, 1))}
                  disabled={dailyDate >= isoToday}
                  aria-label="后一天"
                >
                  ›
                </button>
                <button type="button" className="btn btn-ghost small" onClick={() => setDailyDate(isoToday)}>
                  今天
                </button>
              </div>
            </div>
            <p className="panel-note">
              {formatCN(dailyDate)} · {weekdayCN(dailyDate)}
              {dailyDate === isoToday ? ' · 今天' : ' · 历史记录'}
            </p>

            {coachInsight && <CoachCard insight={coachInsight} />}

            <ParentExemptionPanel />

            {guideSuggestions.length > 0 && (
              <section className="guide-card" aria-label="使用引导">
                <div className="guide-card-head">
                  <span className="guide-card-icon">🧭</span>
                  <div className="guide-card-copy">
                    <h4>使用引导</h4>
                    <p>根据当前使用情况，优先完善这些环节</p>
                  </div>
                  <button
                    type="button"
                    className="icon-btn guide-dismiss"
                    aria-label="收起引导"
                    onClick={() => setGuideDismissed(true)}
                  >
                    ✕
                  </button>
                </div>
                <ul className="guide-list">
                  {guideSuggestions.map((item) => {
                    const tab = TABS.find((entry) => entry.key === item.target)
                    return (
                      <li key={item.target} className="guide-item">
                        <span className="guide-item-icon">
                          {tab ? <Icon name={tab.icon} size={18} /> : '✨'}
                        </span>
                        <div className="guide-item-body">
                          <strong>{item.title}</strong>
                          <span>{item.detail}</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost small guide-action"
                          onClick={() => setTab(item.target as PanelTab)}
                        >
                          去{tab?.label ?? '看看'} ›
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            <div className="daily-hero">
              <div
                className="daily-ring"
                style={{
                  background: `conic-gradient(#6f9c82 ${dailyPercent * 3.6}deg, #f1e5d4 0deg)`
                }}
              >
                <div className="daily-ring-inner">
                  <strong>
                    {dailyPercent}
                    <i>%</i>
                  </strong>
                  <span>
                    {dailyDoneCount}/{dailyTotalCount} 项
                  </span>
                </div>
              </div>

              <div className="daily-hero-main">
                <span className="daily-kicker">
                  {dailyDate === isoToday ? '今天' : formatCN(dailyDate)} · 每日简报
                </span>
                <h3>{dailyHeroTitle}</h3>
                <p>{dailyHeroNote}</p>
                <div className="daily-hero-chips">
                  <span className="daily-chip">
                    {dailyStreak > 0 ? `🔥 连续 ${dailyStreak} 天` : '🌱 暂无连续'}
                  </span>
                  <span className="daily-chip">
                    🏅 勋章 {dailyMedalNet >= 0 ? '+' : ''}
                    {dailyMedalNet}
                  </span>
                  <span className="daily-chip">
                    🎯 目标 {dailyGoalAdvances > 0 ? `+${dailyGoalAdvances}` : '暂无推进'}
                  </span>
                  {tellTasks.length > 0 && (
                    <span className="daily-chip attention">🗣 {tellTasks.length} 个亲子任务待点亮</span>
                  )}
                </div>
              </div>

              <div className="daily-trend">
                <div className="daily-trend-head">
                  <span>近 7 天完成度</span>
                  <b>平均 {dailyTrendAverage}%</b>
                </div>
                <div className="daily-trend-bars">
                  {dailyTrend.map((day) => (
                    <button
                      key={day.date}
                      type="button"
                      className={`daily-trend-day ${day.date === dailyDate ? 'active' : ''} ${
                        day.percent === 0 ? 'empty' : ''
                      }`}
                      onClick={() => setDailyDate(day.date)}
                      aria-label={`切换到 ${formatCN(day.date)} ${weekdayCN(day.date)}`}
                      aria-pressed={day.date === dailyDate}
                      title={`${formatCN(day.date)} ${weekdayCN(day.date)} · ${day.done}/${day.total}`}
                    >
                      <em>{day.percent}%</em>
                      <i style={{ height: `${Math.max(8, Math.round(day.percent * 0.62))}px` }} />
                      <span>{weekdayShort(day.date)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="daily-insight-grid">
              <div className="daily-insight-card">
                <div className="daily-insight-head">
                  <span>🧩 打卡分布</span>
                  <strong>
                    {dailyDoneCount}/{dailyTotalCount}
                  </strong>
                </div>
                {dailyCategoryStats.length === 0 ? (
                  <p className="daily-insight-empty">还没有打卡项目</p>
                ) : (
                  <div className="daily-cat-grid">
                    {dailyCategoryStats.map((row) => (
                      <div key={row.key} className="daily-cat">
                        <div className="daily-cat-label">
                          <span>
                            {row.emoji} {row.label}
                          </span>
                          <b>
                            {row.done}/{row.total}
                          </b>
                        </div>
                        <div className="daily-cat-track">
                          <i
                            className={`daily-cat-fill ${row.color}`}
                            style={{
                              width: `${row.total === 0 ? 0 : Math.round((row.done / row.total) * 100)}%`
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="daily-insight-foot">
                  <span className={dailyRequiredPending > 0 ? 'attention' : ''}>
                    {dailyRequiredTotal > 0
                      ? `必打卡 ${dailyRequiredDone}/${dailyRequiredTotal}`
                      : '必打卡 未设置'}
                  </span>
                  <span>待完成 {dailyRemaining}</span>
                </div>
              </div>

              <div className="daily-insight-card">
                <div className="daily-insight-head">
                  <span>🌱 今日收获</span>
                  <strong>
                    {dailyMedalNet >= 0 ? '+' : ''}
                    {dailyMedalNet} 枚
                  </strong>
                </div>
                <div className="daily-gain-grid">
                  <div>
                    <span>🏅 勋章变动</span>
                    <b>
                      {dailyMedalNet >= 0 ? '+' : ''}
                      {dailyMedalNet}
                    </b>
                    <small>{dailyAwards.length + dailyAdjustments.length} 条记录</small>
                  </div>
                  <div>
                    <span>🎨 作品</span>
                    <b>{dailyWorks.length}</b>
                    <small>件新作品</small>
                  </div>
                  <div>
                    <span>🏆 史诗通关</span>
                    <b>{dailyEpicStages.length}</b>
                    <small>关已确认</small>
                  </div>
                  <div>
                    <span>🎯 目标推进</span>
                    <b>{dailyGoalEvents.length}</b>
                    <small>
                      进度 +{dailyGoalAdvances}
                      {dailyCompletedGoals.length > 0 ? ` · 完成 ${dailyCompletedGoals.length}` : ''}
                    </small>
                  </div>
                </div>
              </div>

              <div className="daily-insight-card">
                <div className="daily-insight-head">
                  <span>👛 家庭记录</span>
                  <strong>{dailyLedger.length} 笔账</strong>
                </div>
                <div className={`daily-money ${dailyLedgerNet >= 0 ? 'income' : 'expense'}`}>
                  <strong>
                    {dailyLedgerNet >= 0 ? '+' : '-'}
                    {formatMoneyCN(Math.abs(dailyLedgerNet))}
                  </strong>
                  <span>当日净额</span>
                </div>
                <div className="daily-money-split">
                  <span>收入 {formatMoneyCN(dailyLedgerIncome)}</span>
                  <span>支出 {formatMoneyCN(dailyLedgerExpense)}</span>
                </div>
                <div className="daily-money-balance">
                  <span>账本余额</span>
                  <b>{ledgerBalanceText}</b>
                </div>
                <div className="daily-money-meta">
                  <span>🎁 兑换 {dailyRedemptions.length} 次</span>
                  <span>花费 {dailyRedeemSpent} 枚</span>
                  <span>⏱ 计时 {dailyTimerMinutes} 分钟</span>
                </div>
              </div>
            </div>

            {tellTasks.length > 0 && (
              <div className="daily-block epic-tell" data-testid="epic-tell">
                <div className="daily-block-head">
                  <h4>亲子任务 · 讲给家人听</h4>
                  <span>
                    {tellTasks.length} 个待点亮
                    {tellDoneCount > 0 ? ` · 已点亮 ${tellDoneCount}` : ''}
                  </span>
                </div>
                <p className="epic-tell-note">
                  {activeChild.name} 通关后把这一关讲给家人听，讲完由家人点一下「听到了」。
                </p>
                <ul className="epic-tell-list">
                  {tellTasks.map((record) => (
                    <li
                      key={record.id}
                      className="epic-tell-task tell-task"
                      data-testid={`tell-task-${record.id}`}
                    >
                      <span className="epic-tell-emoji" aria-hidden="true">
                        {record.stageEmoji}
                      </span>
                      <div className="epic-tell-body">
                        <strong>{record.stageTitle}</strong>
                        <span>
                          {record.date} 通关 · 等家人听
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary small"
                        onClick={() => actions.confirmEpicTelling(record.id)}
                        data-testid="tell-confirm"
                      >
                        听到了 · 点亮
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="daily-detail-head">
              <div>
                <h4>当天明细</h4>
                <span>按类型查看原始记录</span>
              </div>
              <em>
                打卡 {dailyCheckins.length} · 勋章 {dailyAwards.length + dailyAdjustments.length} · 记账{' '}
                {dailyLedger.length}
              </em>
            </div>

            <div className="daily-detail-grid">
            <div className="daily-block daily-block-wide">
              <div className="daily-block-head">
                <h4>打卡记录</h4>
                <span>
                  {dailyDoneCount}/{dailyTotalCount} 项完成
                </span>
              </div>
              {dailyCheckins.length === 0 ? (
                <div className="empty-card">这一天还没有打卡记录。</div>
              ) : (
                <ul className="manage-list">
                  {dailyCheckins.map((checkin) => {
                    const activity = activityById.get(checkin.activityId)
                    return (
                      <li key={checkin.id} className="manage-row">
                        <span className="manage-emoji">{activity?.emoji ?? '✅'}</span>
                        <div className="manage-body">
                          <strong>
                            {activity?.name ?? '已删除项目'}
                            {activity?.type === 'work' && <span className="work-type-tag">作品</span>}
                            {checkin.by === 'parent' && <span className="work-type-tag">家长补记</span>}
                          </strong>
                          <span>
                            {timeLabel(checkin.at)} · {checkin.note || '完成打卡'}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
              {dailyPending.length > 0 && (
                <div className="daily-pending">
                  <span>未完成 {dailyPending.length} 项</span>
                  <div>
                    {dailyPending.map((activity) => (
                      <em key={activity.id}>
                        {activity.emoji} {activity.name}
                      </em>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {dailyWorks.length > 0 && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>作品</h4>
                  <span>{dailyWorks.length} 件</span>
                </div>
                <ul className="daily-works">
                  {dailyWorks.map((work) => {
                    const activity = activityById.get(work.activityId)
                    const src = workImageSrc(work.images?.[0])
                    return (
                      <li key={work.id} className="daily-work">
                        <div className="daily-work-thumb">
                          {src ? <img src={src} alt={work.note ?? '作品图片'} loading="lazy" /> : <span>{activity?.emoji ?? '🛠️'}</span>}
                        </div>
                        <div>
                          <strong>{work.note || activity?.name || '作品'}</strong>
                          <span>
                            {activity?.name ?? '作品'} · {timeLabel(work.at)}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {dailyEpicStages.length > 0 && (
              <div className="daily-block" data-testid="daily-epic">
                <div className="daily-block-head">
                  <h4>史诗探险</h4>
                  <span>{dailyEpicStages.length} 关</span>
                </div>
                <ul className="daily-works">
                  {dailyEpicStages.map((record) => {
                    const src = workImageSrc(record.work?.images?.[0])
                    return (
                      <li key={record.id} className="daily-work">
                        <div className="daily-work-thumb">
                          {src ? <img src={src} alt={record.work?.note ?? '史诗作品'} loading="lazy" /> : <span>{record.stageEmoji}</span>}
                        </div>
                        <div>
                          <strong>
                            {record.stageTitle}
                            {record.work?.images?.length ? <span className="work-type-tag">作品</span> : null}
                            {record.by === 'parent' ? <span className="work-type-tag">家长补记</span> : null}
                          </strong>
                          <span>
                            古诗词 · 诗境之旅 · {timeLabel(record.at)}
                            {record.play?.attempts > 1 ? ` · 试了 ${record.play.attempts} 次` : ''}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {(dailyGoalEvents.length > 0 || dailyCompletedGoals.length > 0) && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>目标进展</h4>
                  <span>{dailyGoalEvents.length} 次推进</span>
                </div>
                {dailyGoalEvents.length > 0 && (
                  <ul className="goal-history">
                    {dailyGoalEvents.map(({ goal, entry }) => (
                      <li key={`${goal.id}-${entry.id}`} className="goal-history-item">
                        <span className="goal-history-plus">+{entry.amount}</span>
                        <div className="goal-history-body">
                          <strong>
                            {goal.name} · {entry.at}/{goal.target} {goal.unit}
                          </strong>
                          <span>
                            {entry.note || '推进进度'} ·{' '}
                            {entry.by === 'parent' ? '家长推进' : entry.by === 'checkin' ? '打卡自动推进' : '孩子推进'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {dailyCompletedGoals.length > 0 && (
                  <div className="daily-pending done">
                    <span>🎉 完成目标</span>
                    <div>
                      {dailyCompletedGoals.map((goal) => (
                        <em key={goal.id}>{goal.name}</em>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {(dailyAwards.length > 0 || dailyAdjustments.length > 0) && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>勋章</h4>
                  <span>{dailyAwards.length + dailyAdjustments.length} 条</span>
                </div>
                <div className="daily-badge-chips">
                  {dailyAwards.map((award) => {
                    const rule = data.rules.find((item) => item.id === award.ruleId)
                    return (
                      <span
                        key={award.id}
                        className={`daily-badge-chip ${rule ? `tier-${rule.tier}` : ''}`}
                        title={`${rule?.repeat ? REPEAT_LABEL[rule.repeat] : '新获得'} · ${timeLabel(award.at)}`}
                      >
                        <em>{rule?.emoji ?? '🏅'}</em>
                        <span>{rule?.name ?? '勋章'}</span>
                        <b>+{award.medals ?? 1}</b>
                      </span>
                    )
                  })}
                </div>
                {dailyAdjustments.length > 0 && (
                  <ul className="manage-list daily-adjust-list">
                    {dailyAdjustments.map((item) => (
                      <li key={item.id} className="manage-row">
                        <span className="manage-emoji">{item.amount >= 0 ? '🪙' : '🔻'}</span>
                        <div className="manage-body">
                          <strong>
                            {item.reason}
                            <span className={item.amount >= 0 ? 'status-done' : 'status-minus'}>
                              {item.amount >= 0 ? '+' : '-'}
                              {Math.abs(item.amount)} 枚
                            </span>
                          </strong>
                          <span>
                            家长{item.amount >= 0 ? '奖励' : '扣减'} · {timeLabel(item.at)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {dailyRedemptions.length > 0 && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>奖励兑换</h4>
                  <span>{dailyRedemptions.length} 次</span>
                </div>
                <ul className="manage-list">
                  {dailyRedemptions.map((record) => (
                    <li key={record.id} className="manage-row">
                      <span className="manage-emoji">
                        {record.type === 'screen'
                          ? deviceEmoji(record.device)
                          : record.type === 'game'
                            ? gameEmoji(record.gameId)
                            : '🎁'}
                      </span>
                      <div className="manage-body">
                        <strong>
                          {record.reward}
                          <span className="work-type-tag">-{record.cost} 枚</span>
                        </strong>
                        <span>
                          {record.type === 'screen'
                            ? `屏幕时间${record.device ? ` · ${record.device}` : ''}${
                                record.minutes ? ` · ${record.minutes} 分钟` : ''
                              } · ${record.used === false ? '待使用' : '已核销'}`
                            : record.type === 'game'
                              ? `${gameRewardLabel(record)}${
                                  record.playMode === 'rounds'
                                    ? ` · 已玩 ${record.playsUsed ?? 0}/${record.plays ?? 1} 局`
                                    : ` · ${record.used === false ? '待开始' : '已开始'}`
                                }`
                              : '已兑换'}
                          {' · '}
                          {timeLabel(record.at)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {dailyLedger.length > 0 && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>记账</h4>
                  <span>{dailyLedger.length} 笔</span>
                </div>
                <ul className="manage-list">
                  {dailyLedger.map((entry) => {
                    const meta = LEDGER_DIRECTIONS[entry.direction]
                    return (
                      <li key={entry.id} className="manage-row">
                        <span className="manage-emoji">{meta.emoji}</span>
                        <div className="manage-body">
                          <strong>{entry.note}</strong>
                          <span>
                            {meta.label} · {entry.by === 'parent' ? '家长记录' : '孩子记录'} ·{' '}
                            {timeLabel(entry.at)}
                          </span>
                        </div>
                        <strong className={`ledger-amount ${entry.direction}`}>
                          {meta.sign}
                          {formatMoneyCN(entry.amount)}
                        </strong>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {dailyTimers.length > 0 && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>计时器</h4>
                  <span>{dailyTimers.length} 次</span>
                </div>
                <ul className="manage-list">
                  {dailyTimers.map((timer) => (
                    <li key={timer.id} className="manage-row">
                      <span className="manage-emoji">{timer.emoji}</span>
                      <div className="manage-body">
                        <strong>{timer.title}</strong>
                        <span>
                          {timer.minutes} 分钟 · {timer.source === 'reward' ? '兑换屏幕时间' : '手动计时'} ·{' '}
                          {timeLabel(timer.startedAt)} · {TIMER_STATUS_LABEL[timer.status]}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            </div>
          </section>
<ParentReciteRecordings childId={activeChild?.id ?? null} childName={activeChild?.name ?? ''} />
    </>
  )
}
