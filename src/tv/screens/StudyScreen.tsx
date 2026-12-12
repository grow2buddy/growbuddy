import { useState } from 'react'
import type { TvStudyPayload } from '@shared/tv'
import { fetchStudy } from '../api'
import { usePolling } from '../usePolling'

function statusClass(status: string): string {
  if (status === 'reviewed') return 'is-reviewed'
  if (status === 'done') return 'is-done'
  return 'is-pending'
}

function dayLabel(value: string): string {
  if (!value) return ''
  const [, month, day] = value.split('-')
  if (!month || !day) return value
  return `${Number(month)}月${Number(day)}日`
}

export function StudyScreen() {
  const [childId, setChildId] = useState<string | null>(null)
  const { data, error } = usePolling(fetchStudy.bind(null, childId), 30_000, [childId])

  if (!data) {
    return (
      <div className="screen">
        <div className={error ? 'error-hint' : 'loading-hint'}>
          {error || '正在翻作业本…'}
        </div>
      </div>
    )
  }

  const activeId = childId ?? data.child.id
  const { stats } = data
  const pendingLabel = stats.pending > 0 ? `${stats.pending} 条待完成` : '作业都完成了'
  const scoreLabel = stats.lastScore
    ? `${stats.lastScore.score}/${stats.lastScore.fullScore}`
    : '--'

  return (
    <div className="screen study-screen">
      <div className="screen-head">
        <div className="screen-head-copy">
          <span className="screen-kicker">学习频道 · 作业和成绩都在这</span>
          <div className="screen-title">{data.child.name}的学习进度</div>
          <div className="screen-sub">
            {data.child.stageLabel} · {pendingLabel} · 待复习知识点 {stats.reviewDue} 个
          </div>
        </div>
        <div className="child-tabs">
          {data.children.map((child) => (
            <button
              key={child.id}
              type="button"
              data-focusable
              className={`child-tab${child.id === activeId ? ' is-active' : ''}`}
              onClick={() => setChildId(child.id)}
            >
              <span className="child-tab-emoji">{child.avatar}</span>
              {child.name}
            </button>
          ))}
        </div>
      </div>

      <div className="study-stats">
        <div className="study-stat tone-sun">
          <span className="study-stat-label">📅 今日作业</span>
          <span className={`study-stat-value${stats.todayTotal === 0 ? ' is-empty' : ''}`}>
            {stats.todayTotal === 0 ? '—' : (
              <>
                {stats.todayDone}
                <i>/{stats.todayTotal}</i>
              </>
            )}
          </span>
          <span className="study-stat-hint">
            {stats.todayTotal === 0 ? '今天没有布置作业' : stats.todayDone >= stats.todayTotal ? '今天全部完成' : '还没做完'}
          </span>
        </div>
        <div className="study-stat tone-mint">
          <span className="study-stat-label">🗓️ 本周作业</span>
          <span className={`study-stat-value${stats.weekTotal === 0 ? ' is-empty' : ''}`}>
            {stats.weekTotal === 0 ? '—' : (
              <>
                {stats.weekDone}
                <i>/{stats.weekTotal}</i>
              </>
            )}
          </span>
          <span className="study-stat-hint">
            {stats.weekTotal === 0 ? '这周还没有作业' : '周一算起'}
          </span>
        </div>
        <div className="study-stat tone-rose">
          <span className="study-stat-label">⏳ 待完成</span>
          <span className="study-stat-value">
            {stats.pending}
            <i>条</i>
          </span>
          <span className="study-stat-hint">
            {stats.overdue > 0 ? `其中 ${stats.overdue} 条已过截止日` : '都在截止日之前'}
          </span>
        </div>
        <div className="study-stat tone-sky">
          <span className="study-stat-label">🧠 待复习知识点</span>
          <span className="study-stat-value">
            {stats.reviewDue}
            <i>个</i>
          </span>
          <span className="study-stat-hint">到今天就该复习</span>
        </div>
        <div className="study-stat tone-gold">
          <span className="study-stat-label">📈 近 30 天完成率</span>
          <span className="study-stat-value">
            {stats.monthRate === null ? '--' : stats.monthRate}
            <i>{stats.monthRate === null ? '' : '%'}</i>
          </span>
          <span className="study-stat-hint">按时完成的比例</span>
        </div>
        <div className="study-stat tone-mint">
          <span className="study-stat-label">📝 最近成绩</span>
          <span className="study-stat-value">{scoreLabel}</span>
          <span className="study-stat-hint">
            {stats.lastScore ? `${stats.lastScore.subject} · ${dayLabel(stats.lastScore.date)}` : '还没有录入成绩'}
          </span>
        </div>
      </div>

      <div className="study-grid">
        <section className="panel study-homework-panel">
          <div className="panel-head">
            <div>
              <div className="panel-title">作业清单</div>
              <div className="panel-sub">最近 8 条，电脑上记的作业会同步过来</div>
            </div>
            <div className="panel-sub">今天 {dayLabel(data.todayLabel)}</div>
          </div>
          {data.homework.length === 0 ? (
            <div className="empty-state">
              <div className="empty-emoji">📚</div>
              <div className="empty-text">还没有作业记录，在电脑或手机上记一条就会出现在这里。</div>
            </div>
          ) : (
            <ul className="study-homework-list">
              {data.homework.map((item) => (
                <li key={item.id} className={`study-homework-row ${statusClass(item.status)}`}>
                  <span className="study-homework-emoji">{item.emoji}</span>
                  <span className="study-homework-body">
                    <span className="study-homework-head">
                      <b>{item.title}</b>
                      <em>{item.subject}</em>
                    </span>
                    <span className="study-homework-meta">
                      <span className="study-day">{dayLabel(item.date)}</span>
                      {item.dueLabel ? <span>截止 {dayLabel(item.dueLabel)}</span> : null}
                      {item.overdue ? <span className="study-overdue">已超期</span> : null}
                      {item.teacherGradeLabel ? (
                        <span className="study-grade">老师评价 {item.teacherGradeLabel}</span>
                      ) : null}
                    </span>
                    {item.knowledgePoints.length > 0 ? (
                      <span className="study-points">
                        {item.knowledgePoints.map((point) => (
                          <span key={point} className="study-point">
                            {point}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </span>
                  <span className={`study-status ${statusClass(item.status)}`}>{item.statusLabel}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="study-side">
          <section className="panel">
            <div className="panel-head">
              <div>
                <div className="panel-title">学科完成情况</div>
                <div className="panel-sub">近 30 天各科作业</div>
              </div>
            </div>
            {data.subjects.length === 0 ? (
              <div className="study-empty">
                <span>📘</span>
                近 30 天还没有作业记录
              </div>
            ) : (
              <ul className="study-subjects">
                {data.subjects.slice(0, 5).map((subject) => {
                  const percent = subject.total ? Math.round((subject.done / subject.total) * 100) : 0
                  return (
                    <li key={subject.subject} className="study-subject">
                      <span className="study-subject-name">
                        <span>{subject.emoji}</span>
                        {subject.subject}
                      </span>
                      <span className="study-subject-bar">
                        <i style={{ width: `${percent}%` }} />
                      </span>
                      <span className="study-subject-count">
                        {subject.done}/{subject.total}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <div className="panel-title">最近成绩</div>
                <div className="panel-sub">录入的考试分数</div>
              </div>
            </div>
            {data.scores.length === 0 ? (
              <div className="study-empty">
                <span>📝</span>
                还没有成绩记录，在电脑上录一次考试就有了
              </div>
            ) : (
              <ul className="study-scores">
                {data.scores.map((score) => (
                  <li key={score.id} className="study-score">
                    <span className="study-score-emoji">{score.emoji}</span>
                    <span className="study-score-body">
                      <b>{score.examName}</b>
                      <em>
                        {score.subject} · {dayLabel(score.date)}
                        {score.rankLabel ? ` · ${score.rankLabel}` : ''}
                      </em>
                    </span>
                    <span className="study-score-value">
                      {score.score}
                      <i>/{score.fullScore}</i>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}