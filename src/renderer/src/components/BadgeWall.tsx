import { useState } from 'react'
import { useApp } from '../store'
import { balanceOf, CALIBRATION_AUDIT_LIMIT, getBadgeProgress, olderMedalLogGroups } from '../lib/badges'
import { REPEAT_LABEL } from '../lib/constants'
import { dateKey, formatCN } from '../lib/date'
import { EPIC_PACKS } from '../lib/epics'
import {
  completedStageIds,
  getEnrollment,
  recordsOf,
  STAGE_LABELS,
  titleStates
} from '../lib/epics/progress'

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
  const { earned: earnedMedals } = balanceOf(data, activeChild.id)
  const wallRuleIds = new Set(states.map((state) => state.rule.id))
  const wallMedals = data.awards
    .filter((award) => award.childId === activeChild.id && wallRuleIds.has(award.ruleId))
    .reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const epicMedals = data.awards
    .filter((award) => award.childId === activeChild.id && award.ruleId.startsWith('epic:'))
    .reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const otherMedals = Math.max(0, earnedMedals - wallMedals - epicMedals)
  const latestAwardDate = new Map<string, string>()
  for (const award of data.awards) {
    if (award.childId !== activeChild.id) continue
    const prev = latestAwardDate.get(award.ruleId)
    if (!prev || award.date > prev) latestAwardDate.set(award.ruleId, award.date)
  }
  const adjustmentLog = data.medalAdjustments
    .filter((item) => item.childId === activeChild.id)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
  const recentAdjustments = adjustmentLog.slice(0, CALIBRATION_AUDIT_LIMIT)
  const olderAdjustments = olderMedalLogGroups(adjustmentLog, CALIBRATION_AUDIT_LIMIT)
  const pendingCalibration = adjustmentLog
    .filter((item) => item.kind === 'calibration')
    .reduce((sum, item) => sum + Math.abs(item.amount), 0)

  const epicGroups = EPIC_PACKS.map((pack) => {
    const enrollment = getEnrollment(data, activeChild.id, pack.id)
    const band = enrollment?.stageBand ?? activeChild.stage ?? 'lower'
    const completed = completedStageIds(data, activeChild.id, pack.id)
    return {
      pack,
      band,
      titles: titleStates(pack, band, completed, recordsOf(data, activeChild.id, pack.id)),
      started: Boolean(enrollment)
    }
  }).filter((group) => group.started)

  const unlockedTitles = epicGroups.reduce(
    (total, group) => total + group.titles.filter((item) => item.unlocked).length,
    0
  )
  const allTitles = epicGroups.reduce((total, group) => total + group.titles.length, 0)

  return (
    <div className="badge-wall">
      <section className="wall-head card">
        <div>
          <p className="hero-kicker">
            {activeChild.avatar} {activeChild.name} 的勋章墙
          </p>
          <h2>
            已点亮 <em>{earned.length}</em> / {states.length} 枚勋章
          </h2>
          <div className="wall-bar">
            <i style={{ width: `${percent}%` }} />
          </div>
          <p className="wall-tip">
            累计获得 <b>{earnedMedals}</b> 枚奖章
            {epicMedals > 0 || otherMedals > 0
              ? `（勋章墙 ${wallMedals} 枚${epicMedals > 0 ? ` · 史诗关卡 ${epicMedals} 枚` : ''}${otherMedals > 0 ? ` · 其他 ${otherMedals} 枚` : ''}）`
              : ''} ·{' '}
            {earned.length === 0 ? '从今天的第一次打卡开始，就能点亮第一枚勋章！' : percent === 100 ? '整面墙都亮起来啦，太了不起了！' : '继续加油，下一枚勋章就在前面～'}
          </p>
          {pendingCalibration > 0 && (
            <p className="wall-tip">
              发现 {pendingCalibration} 枚待核对，请家长在「勋章调整」里确认处理
            </p>
          )}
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
          {visible.map(({ rule, earned: isEarned, earnedThisPeriod, earnedCount, level, maxLevel, tier, percent: barPercent, hint }) => {
            const showProgress =
              !isEarned || (Boolean(rule.repeat) && !earnedThisPeriod) || (maxLevel > 1 && level < maxLevel)
            const earnedDate = latestAwardDate.get(rule.id)
            return (
              <article
                key={rule.id}
                className={`badge-card tier-${tier} ${isEarned ? 'earned' : 'locked'}`}
                title={rule.description}
              >
                {isEarned && (
                  <span className="badge-ribbon">
                    {rule.repeat && earnedThisPeriod ? '本期已获得' : '已获得'}
                  </span>
                )}
                <div className="badge-medal">
                  <span className="badge-emoji">{rule.emoji}</span>
                  {!isEarned && <span className="badge-lock">🔒</span>}
                </div>
                <span className="badge-tier">{TIER_LABEL[tier] ?? '勋章'}</span>
                <div className="badge-tags">
                  {rule.repeat && <span className="badge-tag repeat">{REPEAT_LABEL[rule.repeat]}</span>}
                  {maxLevel > 1 && (
                    <span className="badge-tag level">
                      Lv.{level} / {maxLevel}
                    </span>
                  )}
                </div>
                <h4>{rule.name}</h4>
                <p className="badge-desc">{rule.description}</p>
                {showProgress ? (
                  <div className="badge-progress">
                    <div className="mini-bar">
                      <i style={{ width: `${barPercent}%` }} />
                    </div>
                    <span>{hint}</span>
                    {isEarned && rule.repeat && <span className="badge-count">已获得 {earnedCount} 次</span>}
                  </div>
                ) : (
                  <p className="badge-date">
                    {rule.repeat
                      ? `已获得 ${earnedCount} 次`
                      : maxLevel > 1
                        ? `已满级 · ${earnedDate ? `${formatCN(earnedDate)} 获得` : '已获得'}`
                        : earnedDate
                          ? `${formatCN(earnedDate)} 获得`
                          : '已获得'}
                  </p>
                )}
              </article>
            )
          })}
        </div>
      )}

      {epicGroups.length > 0 && (
        <section className="section epic-title-section" data-testid="epic-titles">
          <div className="section-head">
            <h3>史诗称号</h3>
            <p>
              已点亮 <b>{unlockedTitles}</b> / {allTitles} 个称号
            </p>
          </div>
          {epicGroups.map((group) => (
            <div key={group.pack.id} className={`epic-title-group skin-${group.pack.skin}`}>
              <header className="epic-title-group-head">
                <span aria-hidden="true">{group.pack.emoji}</span>
                <strong>{group.pack.title}</strong>
                <em>{STAGE_LABELS[group.band as keyof typeof STAGE_LABELS]}</em>
              </header>
              <div className="title-grid">
                {group.titles.map(({ title, unlocked, current, target }) => (
                  <article
                    key={title.id}
                    className={`title-card${unlocked ? ' is-unlocked' : ' is-locked'}`}
                    data-testid={`title-card-${title.id}`}
                  >
                    <span className="title-emoji" aria-hidden="true">
                      {unlocked ? title.emoji : '🔒'}
                    </span>
                    <strong>{title.name}</strong>
                    <p>{title.description}</p>
                    {!unlocked && target > 0 ? (
                      <div className="mini-bar">
                        <i style={{ width: `${Math.round((current / target) * 100)}%` }} />
                      </div>
                    ) : null}
                    <span className="title-state">{unlocked ? '已点亮' : `${current} / ${target}`}</span>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </section>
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
                    {item.kind === 'calibration'
                      ? `待核对 ${Math.abs(item.amount)} 枚勋章`
                      : item.kind === 'deduction'
                        ? `删除记录收回 ${Math.abs(item.amount)} 枚勋章`
                        : item.amount > 0
                          ? `多了 ${item.amount} 枚勋章`
                          : `少了 ${Math.abs(item.amount)} 枚勋章`}
                  </strong>
                  <span>{item.reason}</span>
                  <em>{formatCN(dateKey(new Date(item.occurredAt ?? item.at)))}</em>
                </div>
              </li>
            ))}
            {olderAdjustments.map((group) => (
              <li key={`older-${group.key}`} className="medal-log-item">
                <span className="medal-log-icon" aria-hidden="true">
                  🗂️
                </span>
                <div className="medal-log-body">
                  <strong>
                    更早 {group.count} 条记录合计 {group.amount > 0 ? '+' : ''}
                    {group.amount} 枚
                  </strong>
                  <span>
                    {data.rules.find((rule) => rule.id === group.ruleId)?.name ?? '其他调整'}
                  </span>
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
