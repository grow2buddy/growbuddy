import type { StudyReportSubject, StudyWeeklyReport } from '@shared/study-report'
import { subjectEmoji } from '../lib/study'

function rangeLabel(start: string, end: string): string {
  const fmt = (key: string) => `${Number(key.slice(5, 7))}月${Number(key.slice(8, 10))}日`
  return `${fmt(start)} – ${fmt(end)}`
}

function percent(value: number | null, digits = 0): string {
  if (value === null) return '—'
  const scaled = value * 100
  return digits > 0 ? scaled.toFixed(digits) : String(Math.round(scaled))
}

function deltaText(value: number | null): string {
  if (value === null) return ''
  const points = Math.round(value * 100)
  if (points === 0) return '与上周持平'
  return points > 0 ? `比上周 +${points} 个百分点` : `比上周 ${points} 个百分点`
}

function SubjectRow({ item }: { item: StudyReportSubject }) {
  const completion = Math.round(item.completionRate * 100)
  return (
    <li className="study-report-subject">
      <span className="study-report-subject-emoji">{subjectEmoji(item.subject)}</span>
      <div className="study-report-subject-body">
        <div className="study-report-subject-head">
          <strong>{item.subject}</strong>
          <span>
            作业 {item.done}/{item.assigned}
            {item.avgScoreRate !== null ? ` · 平均 ${percent(item.avgScoreRate)}%` : ''}
            {item.scoreDelta !== null && item.scoreDelta <= -0.05
              ? ` · ${deltaText(item.scoreDelta)}`
              : ''}
          </span>
        </div>
        {item.weakPoints.length > 0 && (
          <div className="study-report-weak">
            {item.weakPoints.map((point) => (
              <em key={point}>{point}</em>
            ))}
          </div>
        )}
      </div>
      {item.assigned > 0 && (
        <span className="study-report-bar" title={`完成 ${completion}%`} aria-hidden="true">
          <span style={{ width: `${completion}%` }} />
        </span>
      )}
    </li>
  )
}

/**
 * 学习周报卡：一周的完成、成绩、复习摊成一张，只给一条「这周盯什么」。
 * 数字全部来自本地纯函数，AI 不参与。
 */
export default function StudyWeeklyReportCard({ report }: { report: StudyWeeklyReport }) {
  const empty =
    report.homework.assigned === 0 &&
    report.scores.count === 0 &&
    report.review.solid + report.review.ok + report.review.weak === 0
  const focusTone = report.focus?.tone ?? 'steady'
  const topSubjects = report.subjects
    .filter((item) => item.assigned > 0 || item.avgScoreRate !== null)
    .slice(0, 4)

  return (
    <section className={`study-report${empty ? ' is-empty' : ''}`} aria-label="学习周报">
      <header className="study-report-head">
        <div>
          <strong>本周小结</strong>
          <span>{rangeLabel(report.weekStart, report.weekEnd)}</span>
        </div>
        {report.homework.overdue > 0 && (
          <span className="study-report-flag">积压 {report.homework.overdue} 条</span>
        )}
      </header>

      {empty ? (
        <p className="study-report-empty-text">
          这周还没有作业和成绩记录。记一条作业后，这里会自动汇总完成、得分和复习情况。
        </p>
      ) : (
        <>
          <div className="study-report-metrics">
            <div className="study-report-metric tone-mint">
              <b>
                {report.homework.done}
                <em>/{report.homework.assigned}</em>
              </b>
              <span>作业完成</span>
            </div>
            <div className="study-report-metric tone-sky">
              <b>
                {percent(report.scores.avgRate)}
                {report.scores.avgRate !== null && <em>%</em>}
              </b>
              <span>平均得分率</span>
            </div>
            <div className="study-report-metric tone-sun">
              <b>
                {report.review.reps}
                <em>个</em>
              </b>
              <span>复习知识点</span>
            </div>
          </div>

          {report.focus && (
            <div className={`study-report-focus tone-${focusTone}`}>
              <span aria-hidden="true">
                {focusTone === 'great' ? '🌟' : focusTone === 'cautious' ? '🎯' : '🧭'}
              </span>
              <div>
                <strong>{report.focus.title}</strong>
                <p>{report.focus.detail}</p>
              </div>
            </div>
          )}

          {topSubjects.length > 0 && (
            <ul className="study-report-subjects">
              {topSubjects.map((item) => (
                <SubjectRow key={item.subject} item={item} />
              ))}
            </ul>
          )}

          {report.highlights.length > 0 && (
            <ul className="study-report-highlights">
              {report.highlights.map((text) => (
                <li key={text}>
                  <span aria-hidden="true">✓</span>
                  {text}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
