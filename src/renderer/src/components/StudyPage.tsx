import { useMemo, useState } from 'react'
import type { StudyHomework, StudyKnowledgeCard, StudyRating, StudyScore } from '@shared/study'
import { useApp } from '../store'
import { formatCN, localDayKey, todayKey } from '../lib/date'
import { workImageSrc } from '../lib/image'
import {
  homeworkOf,
  knowledgeOf,
  scoreRate,
  scoresOf,
  stageLabelOf,
  subjectEmoji,
  summarizeStudy,
  subjectsForStage,
  weekHomeworkStats
} from '../lib/study'
import { masteryLevel, reviewKnowledgeCard } from '../lib/studySchedule'
import { requestStudyHomeworkReview } from '../lib/studyReview'
import { mergeReviewKnowledgePoints } from '@shared/ai/study'
import Modal from './Modal'
import StudyHomeworkModal from './StudyHomeworkModal'
import StudyScoreModal from './StudyScoreModal'
import ScoreCardImportModal from './ScoreCardImportModal'

type View = 'homework' | 'scores' | 'stats'
type HomeworkMode = 'create' | 'edit' | 'complete' | 'review'

const STATUS_LABEL: Record<StudyHomework['status'], string> = {
  assigned: '待完成',
  done: '已完成',
  reviewed: '已批阅'
}

const GRADE_LABEL: Record<string, string> = {
  excellent: '优',
  good: '良',
  pass: '合格',
  improve: '待改进'
}

const MASTERY_LABEL: Record<string, string> = {
  solid: '扎实',
  ok: '基本掌握',
  weak: '待巩固'
}

const RATING_OPTIONS: { rating: StudyRating; label: string; hint: string }[] = [
  { rating: 'again', label: '重来', hint: '没想起来' },
  { rating: 'hard', label: '困难', hint: '勉强想起' },
  { rating: 'good', label: '良好', hint: '顺利想起' },
  { rating: 'easy', label: '简单', hint: '非常熟练' }
]

function dueLabel(card?: StudyKnowledgeCard): string {
  if (!card?.due) return '还没安排复习'
  const day = localDayKey(card.due)
  if (!day) return '还没安排复习'
  return day <= todayKey() ? '今天该复习' : `下次复习 ${formatCN(day)}`
}

export default function StudyPage({ mode }: { mode: 'child' | 'parent' }) {
  const { data, activeChild, actions } = useApp()
  const [view, setView] = useState<View>('homework')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | StudyHomework['status']>('all')
  const [statSubject, setStatSubject] = useState('all')
  const [homeworkModal, setHomeworkModal] = useState<{ mode: HomeworkMode; item?: StudyHomework } | null>(null)
  const [scoreModal, setScoreModal] = useState<{ item?: StudyScore } | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [reviewingId, setReviewingId] = useState<string | null>(null)
  const [reviewDetail, setReviewDetail] = useState<StudyHomework | null>(null)
  const [reviewTarget, setReviewTarget] = useState<{
    subject: string
    name: string
    card?: StudyKnowledgeCard
  } | null>(null)

  const today = todayKey()
  const childId = activeChild?.id ?? ''
  const homework = useMemo(
    () => (data ? homeworkOf(data.studyHomework, childId) : []),
    [data, childId]
  )
  const scores = useMemo(() => (data ? scoresOf(data.studyScores, childId) : []), [data, childId])
  const cards = useMemo(
    () => (data ? knowledgeOf(data.studyKnowledge, childId) : []),
    [data, childId]
  )
  const summary = useMemo(
    () =>
      summarizeStudy(
        { homework: data?.studyHomework, scores: data?.studyScores, knowledge: data?.studyKnowledge },
        childId,
        today
      ),
    [data, childId, today]
  )

  if (!data || !activeChild) return null

  const stage = activeChild.stage ?? 'lower'
  const week = weekHomeworkStats(homework, today)
  const subjectNames = Array.from(new Set([...homework, ...scores].map((item) => item.subject)))
  const filtered = [...homework]
    .filter((item) => subjectFilter === 'all' || item.subject === subjectFilter)
    .filter((item) => statusFilter === 'all' || item.status === statusFilter)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
  const sortedScores = [...scores].sort((a, b) => (a.date < b.date ? 1 : -1))
  const stats = summary.subjects.filter(
    (item) => statSubject === 'all' || item.subject === statSubject
  )

  const startTimer = () => {
    actions.addTimer({
      title: '写作业',
      emoji: '✍️',
      minutes: 30,
      source: 'manual',
      createdBy: mode === 'child' ? 'child' : 'parent'
    })
  }

  const runReview = async (item: StudyHomework) => {
    if (!data || reviewingId) return
    const existing = data.insights.find(
      (entry) => entry.kind === 'studyReview' && entry.refId === item.id && !entry.dismissed
    )
    if (existing) {
      setReviewDetail(item)
      return
    }
    setReviewingId(item.id)
    const result = await requestStudyHomeworkReview(data, item.id, actions.saveInsight)
    setReviewingId(null)
    if (!result.ok || !result.review) {
      actions.showToast(result.error ?? '点评失败，请稍后再试')
      return
    }
    // 合并 AI 提炼的知识点，并按掌握情况安排复习
    const points = mergeReviewKnowledgePoints(item.knowledgePoints, result.review.knowledgePoints)
    actions.saveStudyHomework({ ...item, knowledgePoints: points })
    for (const point of result.review.knowledgePoints) {
      actions.reviewStudyKnowledge({
        childId: item.childId,
        subject: item.subject,
        name: point.name,
        rating: point.mastery === 'strong' ? 'easy' : 'hard'
      })
    }
    setReviewDetail({ ...item, knowledgePoints: points })
    actions.showToast('小芽已经点评好啦')
  }

  const removeHomework = (item: StudyHomework) => {
    if (!window.confirm(`删除「${item.title}」？相关图片也会一起清理。`)) return
    actions.deleteStudyHomework(item.id)
  }

  const removeScore = (item: StudyScore) => {
    if (!window.confirm(`删除「${item.examName} · ${item.subject}」的成绩？`)) return
    actions.deleteStudyScore(item.id)
  }

  const reviewKnowledge = (
    target: { subject: string; name: string; card?: StudyKnowledgeCard },
    rating: StudyRating
  ) => {
    const next = reviewKnowledgeCard({
      existing: target.card,
      childId,
      subject: target.subject,
      name: target.name,
      rating
    })
    actions.reviewStudyKnowledge({
      childId,
      subject: target.subject,
      name: target.name,
      rating
    })
    setReviewTarget(null)
    actions.showToast(`已记录复习 · ${dueLabel(next)}`)
  }

  return (
    <div className="study-page">
      <div className="study-page-head">
        <div>
          <h2>
            学习 · {activeChild.name}
            <span className="study-stage-badge">{stageLabelOf(stage)}</span>
          </h2>
          <p>作业、成绩和知识点掌握，都在这里慢慢积累</p>
        </div>
        <div className="study-head-actions">
          <button
            type="button"
            className="btn btn-primary small"
            onClick={() => setHomeworkModal({ mode: 'create' })}
          >
            ＋ 记作业
          </button>
          {mode === 'parent' && (
            <button type="button" className="btn btn-secondary small" onClick={() => setScoreModal({})}>
              ＋ 记成绩
            </button>
          )}
          <button type="button" className="btn btn-ghost small" onClick={startTimer}>
            ⏱️ 写作业 30 分钟
          </button>
        </div>
      </div>

      <div className="study-segmented" role="tablist" aria-label="学习分区">
        <button
          type="button"
          className={view === 'homework' ? 'active' : ''}
          onClick={() => setView('homework')}
        >
          作业
        </button>
        {mode === 'parent' && (
          <button
            type="button"
            className={view === 'scores' ? 'active' : ''}
            onClick={() => setView('scores')}
          >
            成绩
          </button>
        )}
        <button
          type="button"
          className={view === 'stats' ? 'active' : ''}
          onClick={() => setView('stats')}
        >
          学情
        </button>
      </div>

      {view === 'homework' && (
        <section className="study-section">
          <div className="study-summary">
            <div>
              <b>
                {week.done}/{week.total}
              </b>
              <span>本周完成</span>
            </div>
            <div>
              <b>
                {summary.overall.avgScoreRate === null
                  ? '—'
                  : `${Math.round(summary.overall.avgScoreRate * 100)}%`}
              </b>
              <span>平均得分率</span>
            </div>
            <div>
              <b>{summary.dueCount}</b>
              <span>待复习知识点</span>
            </div>
          </div>

          <div className="study-filters">
            <div className="study-chips">
              <button
                type="button"
                className={`study-chip ${subjectFilter === 'all' ? 'active' : ''}`}
                onClick={() => setSubjectFilter('all')}
              >
                全部学科
              </button>
              {subjectNames.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={`study-chip ${subjectFilter === name ? 'active' : ''}`}
                  onClick={() => setSubjectFilter(name)}
                >
                  {subjectEmoji(name)} {name}
                </button>
              ))}
            </div>
            <div className="study-chips">
              {(['all', 'assigned', 'done', 'reviewed'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`study-chip ${statusFilter === key ? 'active' : ''}`}
                  onClick={() => setStatusFilter(key)}
                >
                  {key === 'all' ? '全部' : STATUS_LABEL[key]}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="study-empty">
              <span>📚</span>
              <p>还没有作业记录，先记一条今天布置的作业吧</p>
            </div>
          ) : (
            <ul className="study-list">
              {filtered.map((item) => {
                const reviewInsight = data.insights.find(
                  (insight) => insight.kind === 'studyReview' && insight.refId === item.id
                )
                return (
                  <li key={item.id} className="study-card">
                    <div className="study-card-main">
                      <span className="study-subject-emoji">{subjectEmoji(item.subject)}</span>
                      <div className="study-card-info">
                        <div className="study-card-title">
                          <strong>{item.title}</strong>
                          <span className={`study-status ${item.status}`}>
                            {STATUS_LABEL[item.status]}
                          </span>
                        </div>
                        <div className="study-card-meta">
                          <span>{item.subject}</span>
                          <span>{formatCN(item.date)}</span>
                          {item.dueDate && <span>截止 {formatCN(item.dueDate)}</span>}
                          {item.teacherGrade && <span>{GRADE_LABEL[item.teacherGrade]}</span>}
                        </div>
                        {(item.knowledgePoints?.length ?? 0) > 0 && (
                          <div className="study-knowledge-tags">
                            {item.knowledgePoints!.map((point) => (
                              <span key={point}>{point}</span>
                            ))}
                          </div>
                        )}
                        {(item.completedImages?.length ?? 0) > 0 && (
                          <div className="study-thumbs">
                            {item.completedImages!.slice(0, 3).map((image, index) => (
                              <img key={index} src={workImageSrc(image)} alt="完成记录" />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="study-card-actions">
                      {item.status === 'assigned' && (
                        <button
                          type="button"
                          className="btn btn-primary small"
                          onClick={() => setHomeworkModal({ mode: 'complete', item })}
                        >
                          完成
                        </button>
                      )}
                      {item.status !== 'assigned' && (
                        <button
                          type="button"
                          className="btn btn-secondary small"
                          disabled={reviewingId === item.id}
                          onClick={() => void runReview(item)}
                        >
                          {reviewingId === item.id ? '点评中…' : 'AI 点评'}
                        </button>
                      )}
                      {reviewInsight && (
                        <button
                          type="button"
                          className="btn btn-ghost small"
                          onClick={() => setReviewDetail(item)}
                        >
                          看点评
                        </button>
                      )}
                      {mode === 'parent' && (
                        <button
                          type="button"
                          className="btn btn-ghost small"
                          onClick={() => setHomeworkModal({ mode: 'review', item })}
                        >
                          上传批阅
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => setHomeworkModal({ mode: 'edit', item })}
                      >
                        编辑
                      </button>
                      {mode === 'parent' && (
                        <button
                          type="button"
                          className="btn btn-ghost small danger"
                          onClick={() => removeHomework(item)}
                        >
                          删除
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}

      {view === 'scores' && mode === 'parent' && (
        <section className="study-section">
          <div className="study-score-actions">
            <button
              type="button"
              className="btn btn-secondary small"
              onClick={() => setImportOpen(true)}
            >
              📷 拍成绩单导入
            </button>
            <button
              type="button"
              className="btn btn-ghost small"
              onClick={() => setScoreModal({})}
            >
              ＋ 手动录入
            </button>
          </div>
          {sortedScores.length === 0 ? (
            <div className="study-empty">
              <span>📄</span>
              <p>还没有成绩记录，可以手动录入或拍照识别成绩单</p>
            </div>
          ) : (
            <ul className="study-list">
              {sortedScores.map((item) => (
                <li key={item.id} className="study-card">
                  <div className="study-card-main">
                    <span className="study-subject-emoji">{subjectEmoji(item.subject)}</span>
                    <div className="study-card-info">
                      <div className="study-card-title">
                        <strong>
                          {item.examName} · {item.subject}
                        </strong>
                        <span className={`study-rate ${masteryLevel(scoreRate(item))}`}>
                          {Math.round(scoreRate(item) * 100)}%
                        </span>
                      </div>
                      <div className="study-card-meta">
                        <span>
                          {item.score} / {item.fullScore}
                        </span>
                        <span>{formatCN(item.date)}</span>
                        {item.rank && (
                          <span>
                            排名 {item.rank}
                            {item.classSize ? ` / ${item.classSize}` : ''}
                          </span>
                        )}
                      </div>
                      {(item.knowledgePoints?.length ?? 0) > 0 && (
                        <div className="study-knowledge-tags">
                          {item.knowledgePoints!.map((point) => (
                            <span key={point}>{point}</span>
                          ))}
                        </div>
                      )}
                      {item.note && <p className="study-note">{item.note}</p>}
                    </div>
                  </div>
                  <div className="study-card-actions">
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      onClick={() => setScoreModal({ item })}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost small danger"
                      onClick={() => removeScore(item)}
                    >
                      删除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {view === 'stats' && (
        <section className="study-section">
          <div className="study-filters">
            <div className="study-chips">
              <button
                type="button"
                className={`study-chip ${statSubject === 'all' ? 'active' : ''}`}
                onClick={() => setStatSubject('all')}
              >
                全部学科
              </button>
              {summary.subjects.map((item) => (
                <button
                  key={item.subject}
                  type="button"
                  className={`study-chip ${statSubject === item.subject ? 'active' : ''}`}
                  onClick={() => setStatSubject(item.subject)}
                >
                  {subjectEmoji(item.subject)} {item.subject}
                </button>
              ))}
            </div>
          </div>

          {stats.length === 0 ? (
            <div className="study-empty">
              <span>🌱</span>
              <p>记录作业和成绩后，这里会自动生成本地学情统计</p>
            </div>
          ) : (
            <div className="study-stats">
              {stats.map((item) => (
                <article key={item.subject} className="study-stat-card">
                  <header>
                    <strong>
                      {subjectEmoji(item.subject)} {item.subject}
                    </strong>
                    <span>
                      完成率 {Math.round(item.completionRate * 100)}%
                      {item.avgScoreRate !== null
                        ? ` · 平均得分率 ${Math.round(item.avgScoreRate * 100)}%`
                        : ''}
                    </span>
                  </header>
                  <div className="study-progress">
                    <span style={{ width: `${Math.round(item.completionRate * 100)}%` }} />
                  </div>
                  <div className="study-stat-meta">
                    <span>
                      作业 {item.done}/{item.assigned}
                    </span>
                    <span>
                      成绩趋势{' '}
                      {item.trend === 'up' ? '↑ 上升' : item.trend === 'down' ? '↓ 回落' : '— 持平'}
                    </span>
                  </div>
                  {item.knowledge.length > 0 ? (
                    <ul className="study-knowledge-list">
                      {item.knowledge.map((point) => {
                        const card = cards.find(
                          (entry) => entry.subject === item.subject && entry.name === point.name
                        )
                        const level = masteryLevel(point.mastery)
                        return (
                          <li key={point.name}>
                            <div className="study-knowledge-head">
                              <span>{point.name}</span>
                              <em className={level}>{MASTERY_LABEL[level]}</em>
                            </div>
                            <div className={`study-mastery ${level}`}>
                              <span style={{ width: `${Math.round(point.mastery * 100)}%` }} />
                            </div>
                            <div className="study-knowledge-meta">
                              <span>{dueLabel(card)}</span>
                              <span>{point.reps > 0 ? `复习 ${point.reps} 次` : '暂无复习记录'}</span>
                              <button
                                type="button"
                                className="study-review-entry"
                                onClick={() =>
                                  setReviewTarget({
                                    subject: item.subject,
                                    name: point.name,
                                    card
                                  })
                                }
                              >
                                复习
                              </button>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <p className="study-note">还没有知识点，完成作业时添加就会出现在这里</p>
                  )}
                </article>
              ))}
            </div>
          )}
          <p className="study-privacy">学情统计完全在本机计算，不会上传到任何服务器。</p>
        </section>
      )}

      {homeworkModal && (
        <StudyHomeworkModal
          mode={homeworkModal.mode}
          homework={homeworkModal.item}
          by={mode}
          onClose={() => setHomeworkModal(null)}
        />
      )}
      {scoreModal && (
        <StudyScoreModal
          score={scoreModal.item}
          by="parent"
          onClose={() => setScoreModal(null)}
        />
      )}
      {importOpen && (
        <ScoreCardImportModal
          onClose={() => setImportOpen(false)}
          onManual={() => {
            setImportOpen(false)
            setScoreModal({})
          }}
        />
      )}
      {reviewDetail && (
        <Modal title="作业点评" onClose={() => setReviewDetail(null)}>
          <div className="study-review">
            {(() => {
              const insight = data.insights.find(
                (entry) => entry.kind === 'studyReview' && entry.refId === reviewDetail.id
              )
              const review = insight?.data as
                | {
                    score?: number
                    strengths?: string[]
                    mistakes?: string[]
                    tips?: string[]
                    encouragement?: string
                  }
                | undefined
              if (!review) return <p>点评内容还在整理中</p>
              return (
                <>
                  {review.score && <p className="study-review-score">完成度 {review.score} / 5</p>}
                  {(review.strengths ?? []).length > 0 && (
                    <div>
                      <h4>做得好的地方</h4>
                      <ul>
                        {review.strengths!.map((text) => (
                          <li key={text}>{text}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {(review.mistakes ?? []).length > 0 && (
                    <div>
                      <h4>可以改进</h4>
                      <ul>
                        {review.mistakes!.map((text) => (
                          <li key={text}>{text}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {(review.tips ?? []).length > 0 && (
                    <div>
                      <h4>下次试试</h4>
                      <ul>
                        {review.tips!.map((text) => (
                          <li key={text}>{text}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {review.encouragement && (
                    <p className="study-review-cheer">🌱 {review.encouragement}</p>
                  )}
                </>
              )
            })()}
          </div>
        </Modal>
      )}
      {reviewTarget && (
        <Modal title="复习知识点" onClose={() => setReviewTarget(null)}>
          <div className="study-review-point">
            <div className="study-complete-head">
              <span className="study-subject-emoji">{subjectEmoji(reviewTarget.subject)}</span>
              <div>
                <strong>{reviewTarget.name}</strong>
                <span>
                  {reviewTarget.subject}
                  {reviewTarget.card ? ` · ${dueLabel(reviewTarget.card)}` : ' · 第一次复习'}
                </span>
              </div>
            </div>
            <p className="form-hint">
              先在心里回想一遍这个知识点，再选择刚才的感觉，小芽会据此安排下次复习。
            </p>
            <div className="study-rating-grid">
              {RATING_OPTIONS.map((option) => (
                <button
                  key={option.rating}
                  type="button"
                  className="study-rating-btn"
                  onClick={() => reviewKnowledge(reviewTarget, option.rating)}
                >
                  <b>{option.label}</b>
                  <span>{option.hint}</span>
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
