import { useState } from 'react'
import type { Goal } from '@shared/types'
import { useApp } from '../store'
import { CATEGORIES } from '../lib/constants'
import { formatCN, dateKey, todayKey } from '../lib/date'
import { activeGoals, daysLeft, doneGoals, goalPercent, isGoalFull, nextMilestone } from '../lib/goals'
import Modal from './Modal'
import { confirm } from '../lib/confirm'

const SOURCE_LABEL: Record<string, string> = {
  checkin: '打卡自动',
  child: '孩子记录',
  parent: '家长记录'
}

export default function GoalsPage() {
  const { data, activeChild, actions } = useApp()
  const [advanceTarget, setAdvanceTarget] = useState<Goal | null>(null)
  const [detailGoal, setDetailGoal] = useState<Goal | null>(null)
  const [note, setNote] = useState('')

  if (!data || !activeChild) return null

  const active = activeGoals(data, activeChild.id)
  const done = doneGoals(data, activeChild.id)
  const abandoned = (data.goals ?? []).filter(
    (goal) => goal.childId === activeChild.id && goal.status === 'abandoned'
  )
  const activityMap = new Map(data.activities.map((activity) => [activity.id, activity]))
  const recentProgress = active
    .flatMap((goal) => (goal.history ?? []).map((item) => ({ ...item, goal })))
    .sort((a, b) => (a.date === b.date ? b.at - a.at : a.date < b.date ? 1 : -1))
    .slice(0, 4)
  const totalMilestones = active.reduce((sum, goal) => sum + (goal.milestones ?? []).length, 0)
  const litMilestones = active.reduce(
    (sum, goal) => sum + (goal.milestones ?? []).filter((item) => goal.progress >= item.at).length,
    0
  )
  const avgPercent = active.length
    ? Math.round(active.reduce((sum, goal) => sum + goalPercent(goal), 0) / active.length)
    : 0

  const submitAdvance = () => {
    if (!advanceTarget) return
    const ok = actions.addGoalProgress(advanceTarget.id, { note })
    if (!ok) return
    setAdvanceTarget(null)
    setNote('')
  }

  const tryComplete = async (goal: Goal) => {
    const ok = await confirm({
      title: `把「${goal.name}」标记为完成？`,
      message: '完成后会发一枚专属勋章，并记录进成长档案。',
      confirmText: '标记完成',
      tone: 'success',
      icon: '🏁'
    })
    if (ok) {
      actions.completeGoal(goal.id, 'child')
    }
  }

  return (
    <div className="goals-page">
      <section className="goals-head card">
        <div>
          <p className="hero-kicker">
            {activeChild.avatar} {activeChild.name} 的目标
          </p>
          <h2>
            正在进行 <em>{active.length}</em> 个目标
          </h2>
          <p className="goals-tip">目标不是每天的打卡，慢慢来，一步一格。</p>
        </div>
        <div className="goals-summary">
          <strong>{done.length}</strong>
          <span>已经达成</span>
        </div>
      </section>

      <div className="goals-main">
        {active.length === 0 ? (
        <div className="empty-card">还没有进行中的目标，请爸爸妈妈在家长中心 →「目标管理」里添加一个吧。</div>
      ) : (
        <div className="goal-list">
          {active.map((goal) => {
            const category = CATEGORIES[goal.category]
            const percent = goalPercent(goal)
            const left = daysLeft(goal, todayKey())
            const milestone = nextMilestone(goal)
            const bound = goal.boundActivityId ? activityMap.get(goal.boundActivityId) : undefined
            const full = isGoalFull(goal)
            return (
              <article key={goal.id} className={`goal-card tone-${category.color}`}>
                <div className="goal-card-head">
                  <span className="goal-emoji">{category.emoji}</span>
                  <div className="goal-title">
                    <h3>{goal.name}</h3>
                    {goal.description && <p>{goal.description}</p>}
                  </div>
                  <span className={`goal-left ${left < 0 ? 'overdue' : ''}`}>
                    {left < 0 ? '已过计划日期' : `还剩 ${left} 天`}
                  </span>
                </div>

                <div className="goal-card-body">
                  <div className="goal-meta">
                    <span>{category.label}</span>
                    <span>
                      {formatCN(goal.startDate)} – {formatCN(goal.endDate)}
                    </span>
                  </div>

                  <div className="goal-progress-row">
                    <div className="goal-bar">
                      <i style={{ width: `${percent}%` }} />
                      {(goal.milestones ?? []).map((item) => (
                        <span
                          key={item.id}
                          className={`goal-node ${goal.progress >= item.at ? 'lit' : ''}`}
                          style={{ left: `${Math.min(100, Math.round((item.at / Math.max(1, goal.target)) * 100))}%` }}
                          title={`${item.title}（${item.at} ${goal.unit}）`}
                        />
                      ))}
                    </div>
                    <strong className={full ? 'full' : ''}>
                      {goal.progress}/{goal.target} {goal.unit}
                    </strong>
                  </div>

                  {(goal.milestones ?? []).length > 0 && (
                    <ul className="goal-ms-list">
                      {[...(goal.milestones ?? [])]
                        .sort((a, b) => a.at - b.at)
                        .map((item) => (
                          <li key={item.id} className={goal.progress >= item.at ? 'lit' : ''}>
                            <i aria-hidden="true" />
                            {item.title}
                          </li>
                        ))}
                    </ul>
                  )}

                  {bound && (
                    <p className="goal-bound">
                      🔗 绑定「{bound.emoji} {bound.name}」：每次打卡自动 +{goal.stepPerCheckin ?? 1} {goal.unit}
                    </p>
                  )}
                  {!bound && milestone && <p className="goal-bound">🌟 下一站：{milestone.title}</p>}
                </div>

                <div className="goal-card-side" aria-hidden="true">
                  <div
                    className="goal-ring"
                    style={{
                      background: `conic-gradient(var(--tone, #a78bfa) ${percent}%, rgba(255, 255, 255, 0.92) 0)`
                    }}
                  >
                    <div className="goal-ring-inner">
                      <strong>{percent}%</strong>
                      <span>完成度</span>
                    </div>
                  </div>
                  <p>
                    还差 {Math.max(0, goal.target - goal.progress)} {goal.unit}
                  </p>
                </div>

                <div className="goal-actions">
                  {!full && (
                    <button
                      type="button"
                      className="btn btn-secondary small"
                      onClick={() => {
                        setNote('')
                        setAdvanceTarget(goal)
                      }}
                    >
                      推进一格
                    </button>
                  )}
                  {full && (
                    <button type="button" className="btn btn-primary small" onClick={() => tryComplete(goal)}>
                      标记完成
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost small" onClick={() => setDetailGoal(goal)}>
                    进度记录
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <section className="section">
        <div className="section-head">
          <h3>达成</h3>
          <p>坚持到最后的目标，都在这里</p>
        </div>
        {done.length === 0 ? (
          <div className="empty-card">还没有达成的目标，第一个马上就到啦。</div>
        ) : (
          <div className="goal-done-list">
            {done.map((goal) => {
              const category = CATEGORIES[goal.category]
              const rule = goal.badgeRuleId ? data.rules.find((item) => item.id === goal.badgeRuleId) : undefined
              return (
                <div key={goal.id} className="goal-done-card">
                  <span className="goal-done-emoji">{category.emoji}</span>
                  <div className="goal-done-body">
                    <strong>{goal.name}</strong>
                    <span>
                      {goal.target} {goal.unit} ·{' '}
                      {goal.completedAt ? formatCN(dateKey(new Date(goal.completedAt))) : '已达成'}
                    </span>
                  </div>
                  {rule && (
                    <span className={`goal-done-badge tier-${rule.tier}`}>
                      {rule.emoji} {rule.name}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {abandoned.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h3>已放弃</h3>
            <p>记录会一直留着，想重新开始随时可以再来</p>
          </div>
          <div className="goal-abandoned-list">
            {abandoned.map((goal) => (
              <span key={goal.id} className="goal-abandoned">
                {CATEGORIES[goal.category].emoji} {goal.name}
                <em>
                  {goal.progress}/{goal.target} {goal.unit}
                </em>
              </span>
            ))}
          </div>
        </section>
      )}
      </div>

      <aside className="goals-rail">
        <div className="goals-panel card">
          <div className="goals-panel-head">
            <strong>目标小档案</strong>
            <span>一步一格</span>
          </div>
          <div className="goals-rail-stats">
            <div>
              <strong>{active.length}</strong>
              <span>进行中</span>
            </div>
            <div>
              <strong>{done.length}</strong>
              <span>已达成</span>
            </div>
            <div>
              <strong>
                {avgPercent}
                <em>%</em>
              </strong>
              <span>平均进度</span>
            </div>
          </div>
          <div className="goals-rail-mile">
            <div className="goals-rail-mile-head">
              <span>里程碑</span>
              <span>
                已点亮 {litMilestones}/{totalMilestones}
              </span>
            </div>
            <div className="goals-rail-bar">
              <i
                style={{
                  width: `${totalMilestones ? Math.round((litMilestones / totalMilestones) * 100) : 0}%`
                }}
              />
            </div>
          </div>
        </div>

        <div className="goals-panel card">
          <div className="goals-panel-head">
            <strong>最近的进步</strong>
            <span>{recentProgress.length > 0 ? `最近 ${recentProgress.length} 条` : '等一次推进'}</span>
          </div>
          {recentProgress.length === 0 ? (
            <p className="goals-rail-empty">
              推进一格，或完成一次绑定的打卡，这里就会留下一个小小的脚印。
            </p>
          ) : (
            <ul className="goals-timeline">
              {recentProgress.map((item) => (
                <li key={item.id}>
                  <span className="goals-timeline-emoji" aria-hidden="true">
                    {CATEGORIES[item.goal.category].emoji}
                  </span>
                  <div>
                    <strong>{item.note ?? `${item.goal.name}前进了一步`}</strong>
                    <span>
                      {formatCN(item.date)} · {item.goal.name} {item.at}/{item.goal.target} {item.goal.unit}
                    </span>
                  </div>
                  <em>+{item.amount}</em>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="goals-rail-tip">💡 小目标更容易坚持：把大目标拆成 3–5 个里程碑试试。</p>
      </aside>

      {advanceTarget && (
        <Modal
          title="推进一格"
          onClose={() => setAdvanceTarget(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setAdvanceTarget(null)}>
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={submitAdvance}>
                推进 +1
              </button>
            </>
          }
        >
          <p className="form-hint">
            「{advanceTarget.name}」现在是 {advanceTarget.progress}/{advanceTarget.target} {advanceTarget.unit}
          </p>
          <div className="form-field">
            <label htmlFor="goal-note">写一句备注（可选）</label>
            <input
              id="goal-note"
              value={note}
              maxLength={60}
              placeholder="例如：今天读完了《猜猜我有多爱你》"
              onChange={(e) => setNote(e.target.value)}
              autoFocus
            />
          </div>
          <p className="form-hint">进度不会超过目标总量，满格后可以自己标记完成。</p>
        </Modal>
      )}

      {detailGoal && (
        <Modal title="进度记录" wide onClose={() => setDetailGoal(null)}>
          <div className="goal-detail-head">
            <span className="goal-emoji">{CATEGORIES[detailGoal.category].emoji}</span>
            <div>
              <strong>{detailGoal.name}</strong>
              <span>
                {detailGoal.progress}/{detailGoal.target} {detailGoal.unit}
              </span>
            </div>
          </div>
          {detailGoal.history.length === 0 ? (
            <div className="empty-card">还没有推进记录。</div>
          ) : (
            <ul className="goal-history">
              {[...detailGoal.history]
                .sort((a, b) => (a.date === b.date ? (a.at < b.at ? 1 : -1) : a.date < b.date ? 1 : -1))
                .map((item) => (
                  <li key={item.id} className="goal-history-item">
                    <span className="goal-history-plus">+{item.amount}</span>
                    <div className="goal-history-body">
                      <strong>{item.note ?? `${detailGoal.name}前进了一步`}</strong>
                      <span>
                        {formatCN(item.date)} · {SOURCE_LABEL[item.by] ?? '记录'} · 累计 {item.at}/{detailGoal.target}
                      </span>
                    </div>
                  </li>
                ))}
            </ul>
          )}
        </Modal>
      )}
    </div>
  )
}
