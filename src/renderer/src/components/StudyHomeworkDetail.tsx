import type { StudyHomework, StudyKnowledgeCard, StudyTeacherGrade } from '@shared/study'
import { STUDY_STAGE_LABELS } from '@shared/study'
import type { Insight, WorkImage } from '@shared/types'
import { formatCN, localDayKey, todayKey } from '../lib/date'
import { workImageSrc } from '../lib/image'
import { stageLabelOf, subjectEmoji } from '../lib/study'
import {
  studyActionsOf,
  type StudyActionPlan,
  type StudyHomeworkBriefResult,
  type StudyHomeworkReviewResult
} from '@shared/ai/study'
import Modal from './Modal'

const STATUS_LABEL: Record<StudyHomework['status'], string> = {
  assigned: '待完成',
  done: '已完成',
  reviewed: '已批阅'
}

const GRADE_LABEL: Record<StudyTeacherGrade, string> = {
  excellent: '优',
  good: '良',
  pass: '合格',
  improve: '待改进'
}

const DIFFICULTY_LABEL: Record<StudyHomeworkBriefResult['difficulty'], string> = {
  easy: '轻松',
  normal: '适中',
  hard: '偏难'
}

const IMAGE_GROUP_TITLE: Record<string, string> = {
  assigned: '题目照片',
  completed: '完成照片',
  teacher: '批阅照片'
}

function formatTime(iso?: string): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`
}

function dueLabel(card?: StudyKnowledgeCard): string {
  if (!card?.due) return '还没安排复习'
  const day = localDayKey(card.due)
  if (!day) return '还没安排复习'
  return day <= todayKey() ? '今天该复习' : `下次复习 ${formatCN(day)}`
}

/** 结构化动作：一句讲解 + 三道口头练习 + 家长怎么陪，都是看完就能用的 */
function StudyActionBlocks({
  actions,
  forParent
}: {
  actions: StudyActionPlan
  forParent: boolean
}) {
  const hasExplain = Boolean(actions.explain)
  const hasDrills = actions.drills.length > 0
  const hasTips = forParent && actions.parentTips.length > 0
  if (!hasExplain && !hasDrills && !hasTips) return null
  return (
    <div className="study-actions">
      {hasExplain && (
        <div className="study-actions-block tone-sun">
          <h5>
            <span aria-hidden="true">💡</span>一句话讲解
            <em>可以直接念给孩子</em>
          </h5>
          <p className="study-actions-explain-text">{actions.explain}</p>
        </div>
      )}
      {hasDrills && (
        <div className="study-actions-block tone-mint">
          <h5>
            <span aria-hidden="true">🎲</span>口头练习
            <em>3 分钟，不用纸笔</em>
          </h5>
          <ol>
            {actions.drills.map((text, index) => (
              <li key={`${index}-${text}`}>{text}</li>
            ))}
          </ol>
        </div>
      )}
      {hasTips && (
        <div className="study-actions-block tone-sky">
          <h5>
            <span aria-hidden="true">🤝</span>陪写提示
            <em>家长看</em>
          </h5>
          <ul>
            {actions.parentTips.map((text, index) => (
              <li key={`${index}-${text}`}>{text}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

interface Props {
  homework: StudyHomework
  insights: Insight[]
  cards: StudyKnowledgeCard[]
  by: 'child' | 'parent'
  reviewing: boolean
  aiReady: boolean
  onAiReview: () => void
  onAiBrief: () => void
  onComplete: () => void
  onEdit: () => void
  onUploadReview: () => void
  onDelete: () => void
  onClose: () => void
  onPreview: (src: string, alt: string) => void
}

export default function StudyHomeworkDetail({
  homework,
  insights,
  cards,
  by,
  reviewing,
  aiReady,
  onAiReview,
  onAiBrief,
  onComplete,
  onEdit,
  onUploadReview,
  onDelete,
  onClose,
  onPreview
}: Props) {
  const briefInsight = insights.find(
    (entry) => entry.kind === 'studyBrief' && entry.refId === homework.id && !entry.dismissed
  )
  const reviewInsight = insights.find(
    (entry) => entry.kind === 'studyReview' && entry.refId === homework.id && !entry.dismissed
  )
  const brief = briefInsight?.data as StudyHomeworkBriefResult | undefined
  const review = reviewInsight?.data as StudyHomeworkReviewResult | undefined
  const stars = Math.max(0, Math.min(5, Math.round(review?.score ?? 0)))
  const strengths = review?.strengths ?? []
  const mistakes = review?.mistakes ?? []
  const reviewTips = review?.tips ?? []
  const briefFocus = brief?.focus ?? []
  const briefTips = brief?.tips ?? []
  const briefActions = studyActionsOf(brief)
  const reviewActions = studyActionsOf(review)
  const points = homework.knowledgePoints ?? []
  const images: { key: string; title: string; list: WorkImage[] }[] = [
    { key: 'assigned', title: IMAGE_GROUP_TITLE.assigned, list: homework.assignedImages ?? [] },
    { key: 'completed', title: IMAGE_GROUP_TITLE.completed, list: homework.completedImages ?? [] },
    { key: 'teacher', title: IMAGE_GROUP_TITLE.teacher, list: homework.teacherImages ?? [] }
  ].filter((group) => group.list.length > 0)
  const timeline = [
    { label: '布置', value: `${formatCN(homework.date)} ${homework.by === 'child' ? '（孩子记录）' : '（家长记录）'}` },
    { label: '完成', value: formatTime(homework.completedAt) || '还没完成' },
    { label: '批阅', value: homework.teacherGrade ? GRADE_LABEL[homework.teacherGrade] : homework.teacherNote ? '已记录评语' : '还没有批阅' }
  ]

  return (
    <Modal
      title="作业详情"
      subtitle={homework.title}
      icon={subjectEmoji(homework.subject)}
      variant="study"
      wide
      onClose={onClose}
      footer={
        <>
          {homework.status === 'assigned' && (
            <button type="button" className="btn btn-primary small" onClick={onComplete}>
              完成作业
            </button>
          )}
          {homework.status !== 'assigned' && aiReady && (
            <button
              type="button"
              className="btn btn-secondary small"
              onClick={onAiReview}
              disabled={reviewing}
            >
              {reviewing ? '点评中…' : review ? '重新点评' : 'AI 点评'}
            </button>
          )}
          {by === 'parent' && homework.status !== 'reviewed' && (
            <button type="button" className="btn btn-secondary small" onClick={onUploadReview}>
              上传批阅
            </button>
          )}
          <button type="button" className="btn btn-ghost small" onClick={onEdit}>
            编辑
          </button>
          {by === 'parent' && (
            <button type="button" className="btn btn-ghost small danger" onClick={onDelete}>
              删除
            </button>
          )}
        </>
      }
    >
      <div className="study-detail">
        <header className="study-detail-head">
          <span className="study-subject-emoji">{subjectEmoji(homework.subject)}</span>
          <div className="study-detail-head-text">
            <strong>{homework.title}</strong>
            <div className="study-detail-head-meta">
              <span className="study-meta-subject">{homework.subject}</span>
              <span>{STUDY_STAGE_LABELS[homework.stage] ?? stageLabelOf(homework.stage)}</span>
              <span className={`study-status ${homework.status}`}>
                <i aria-hidden="true" />
                {STATUS_LABEL[homework.status]}
              </span>
            </div>
          </div>
        </header>

        <div className="study-detail-facts">
          <div>
            <span>布置日期</span>
            <b>{formatCN(homework.date)}</b>
          </div>
          <div>
            <span>截止日期</span>
            <b>{homework.dueDate ? formatCN(homework.dueDate) : '没设置'}</b>
          </div>
          <div>
            <span>记录人</span>
            <b>{homework.by === 'child' ? '孩子' : '家长'}</b>
          </div>
          <div>
            <span>最近更新</span>
            <b>{formatTime(homework.updatedAt) || '—'}</b>
          </div>
        </div>

        {homework.content && (
          <section className="study-detail-section">
            <h4>
              <span aria-hidden="true">📖</span>作业要求
            </h4>
            <p className="study-detail-text">{homework.content}</p>
          </section>
        )}

        {points.length > 0 && (
          <section className="study-detail-section">
            <h4>
              <span aria-hidden="true">🧠</span>知识点
            </h4>
            <div className="study-knowledge-tags">
              {points.map((point) => {
                const card = cards.find(
                  (entry) => entry.subject === homework.subject && entry.name === point
                )
                return (
                  <span key={point}>
                    {point}
                    {card ? ` · ${dueLabel(card)}` : ''}
                  </span>
                )
              })}
            </div>
          </section>
        )}

        {images.length > 0 && (
          <section className="study-detail-section">
            <h4>
              <span aria-hidden="true">🖼️</span>照片记录
            </h4>
            <div className="study-detail-images">
              {images.map((group) => (
                <div key={group.key} className="study-detail-image-group">
                  <span className="study-detail-image-label">{group.title}</span>
                  <div className="study-detail-image-grid">
                    {group.list.map((image, index) => (
                      <button
                        type="button"
                        key={`${group.key}-${image.path}-${index}`}
                        className="study-detail-image"
                        onClick={() => {
                          const src = workImageSrc(image)
                          if (src) onPreview(src, group.title)
                        }}
                      >
                        <img src={workImageSrc(image)} alt={group.title} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {(homework.completedNote || homework.completedAt) && (
          <section className="study-detail-section">
            <h4>
              <span aria-hidden="true">✅</span>完成记录
            </h4>
            {homework.completedAt && (
              <p className="study-detail-line">完成时间：{formatTime(homework.completedAt)}</p>
            )}
            {homework.completedNote && <p className="study-detail-text">{homework.completedNote}</p>}
          </section>
        )}

        {(homework.teacherGrade || homework.teacherNote || (homework.teacherImages?.length ?? 0) > 0) && (
          <section className="study-detail-section">
            <h4>
              <span aria-hidden="true">🖍️</span>老师批阅
              {homework.teacherGrade && (
                <span className={`study-grade grade-${homework.teacherGrade}`}>
                  {GRADE_LABEL[homework.teacherGrade]}
                </span>
              )}
            </h4>
            {homework.teacherNote && <p className="study-detail-text">{homework.teacherNote}</p>}
          </section>
        )}

        {brief ? (
          <section className="study-detail-section study-detail-ai">
            <h4>
              <span aria-hidden="true">✦</span>小芽解读
              <span className={`study-difficulty ${brief.difficulty}`}>
                {DIFFICULTY_LABEL[brief.difficulty] ?? '适中'}
              </span>
              {aiReady && (
                <button type="button" className="study-detail-inline-btn" onClick={onAiBrief} disabled={reviewing}>
                  重新解读
                </button>
              )}
            </h4>
            {brief.summary && <p className="study-detail-text">{brief.summary}</p>}
            {briefFocus.length > 0 && (
              <ul className="study-detail-list">
                {briefFocus.map((text) => (
                  <li key={text}>
                    <em>重点</em>
                    {text}
                  </li>
                ))}
              </ul>
            )}
            {briefTips.length > 0 && (
              <ul className="study-detail-list">
                {briefTips.map((text) => (
                  <li key={text}>
                    <em>建议</em>
                    {text}
                  </li>
                ))}
              </ul>
            )}
            {brief.encouragement && (
              <p className="study-review-cheer">
                <span aria-hidden="true">🌱</span>
                {brief.encouragement}
              </p>
            )}
            <StudyActionBlocks actions={briefActions} forParent={by === 'parent'} />
          </section>
        ) : (
          <section className="study-detail-section study-detail-ai is-empty">
            <h4>
              <span aria-hidden="true">✦</span>小芽解读
            </h4>
            <p className="study-detail-line">
              {aiReady
                ? '还没有 AI 解读，可以现在生成，看看这次作业练什么、难点在哪。'
                : '在家长中心开启 AI 后，这里会自动解读这次作业练什么、难点在哪。'}
            </p>
            {aiReady && (
              <button type="button" className="btn btn-secondary small" onClick={onAiBrief} disabled={reviewing}>
                {reviewing ? '解读中…' : '生成 AI 解读'}
              </button>
            )}
          </section>
        )}

        {review ? (
          <section className="study-detail-section study-detail-ai">
            <h4>
              <span aria-hidden="true">✨</span>作业点评
              {reviewInsight?.model && <span className="study-detail-model">{reviewInsight.model}</span>}
            </h4>
            {review.score && (
              <div className="study-review-hero">
                <div className="study-review-scorebox">
                  <b>{review.score}</b>
                  <em>/ 5</em>
                </div>
                <div className="study-review-hero-text">
                  <strong>完成度</strong>
                  <div className="study-review-stars" aria-label={`${stars} 星`}>
                    {[1, 2, 3, 4, 5].map((index) => (
                      <span key={index} className={index <= stars ? 'on' : ''}>
                        ★
                      </span>
                    ))}
                  </div>
                </div>
                <span className="study-review-emoji" aria-hidden="true">🌟</span>
              </div>
            )}
            {strengths.length > 0 && (
              <div className="study-review-block tone-mint">
                <h4><span aria-hidden="true">👍</span>做得好的地方</h4>
                <ul>
                  {strengths.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </div>
            )}
            {mistakes.length > 0 && (
              <div className="study-review-block tone-sun">
                <h4><span aria-hidden="true">🔍</span>可以改进</h4>
                <ul>
                  {mistakes.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </div>
            )}
            {reviewTips.length > 0 && (
              <div className="study-review-block tone-sky">
                <h4><span aria-hidden="true">💡</span>下次试试</h4>
                <ul>
                  {reviewTips.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </div>
            )}
            {review.encouragement && (
              <p className="study-review-cheer">
                <span aria-hidden="true">🌱</span>
                {review.encouragement}
              </p>
            )}
            <StudyActionBlocks actions={reviewActions} forParent={by === 'parent'} />
          </section>
        ) : homework.status !== 'assigned' && aiReady ? (
          <section className="study-detail-section study-detail-ai is-empty">
            <h4><span aria-hidden="true">✨</span>作业点评</h4>
            <p className="study-detail-line">还没有 AI 点评，生成后可以在这里回看。</p>
            <button type="button" className="btn btn-secondary small" onClick={onAiReview} disabled={reviewing}>
              {reviewing ? '点评中…' : '让 AI 点评'}
            </button>
          </section>
        ) : null}

        <section className="study-detail-section">
          <h4><span aria-hidden="true">🕒</span>时间线</h4>
          <ul className="study-detail-timeline">
            {timeline.map((item) => (
              <li key={item.label}>
                <span>{item.label}</span>
                <b>{item.value}</b>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Modal>
  )
}


