import { useEffect, useMemo, useState } from 'react'
import type { Insight, WorkImage } from '@shared/types'
import type { ChildStage } from '@shared/epic'
import { localDayKey } from '@shared/date'
import {
  STUDY_STAGE_LABELS,
  normalizeKnowledgePoints,
  type StudyHomework,
  type StudyHomeworkStatus,
  type StudyRating
} from '@shared/study'
import type { StudyHomeworkReviewResult } from '@shared/ai/study'
import {
  homeworkOf,
  masteryLevel,
  resolveChildStage,
  stageLabelOf,
  subjectEmoji,
  subjectsForStage,
  summarizeStudy,
  weekHomeworkStats,
  type MasteryLevel
} from '@shared/study-logic'
import Sheet from '../components/Sheet'
import PhotoPicker from '../components/PhotoPicker'
import EmptyState from '../components/EmptyState'
import ConnectionBadge from '../components/ConnectionBadge'
import ChildSwitch from '../components/ChildSwitch'
import { syncEngine, useMobileStore } from '../lib/store'
import { dayLabel, nowISO, todayKey, uid } from '../lib/format'
import { localImageUrl } from '../lib/image'

type View = 'homework' | 'stats'
type StatusFilter = 'all' | StudyHomeworkStatus

const STATUS_LABELS: Record<StudyHomeworkStatus, string> = {
  assigned: '待完成',
  done: '已完成',
  reviewed: '已批阅'
}

const RATING_LABELS: { value: StudyRating; label: string; hint: string; tone: string }[] = [
  { value: 'again', label: '重来', hint: '忘了', tone: 'again' },
  { value: 'hard', label: '困难', hint: '勉强想起', tone: 'hard' },
  { value: 'good', label: '良好', hint: '记得住', tone: 'good' },
  { value: 'easy', label: '简单', hint: '太轻松', tone: 'easy' }
]

const MASTERY_LABELS: Record<MasteryLevel, string> = {
  solid: '扎实',
  ok: '基本掌握',
  weak: '待巩固'
}

function StudyImage({ image, variant = 'full' }: { image: WorkImage; variant?: 'thumb' | 'full' }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void (async () => {
      const next = image.path.startsWith('local:')
        ? await localImageUrl(image.path)
        : await syncEngine.mediaUrl(image.path, variant)
      if (alive) setUrl(next)
    })()
    return () => {
      alive = false
    }
  }, [image.path, variant])
  if (!url) return <span className="study-img-placeholder" aria-hidden="true" />
  return <img src={url} alt="学习照片" loading="lazy" />
}

export default function StudyScreen() {
  const state = useMobileStore()
  const parts = state.parts
  const childId = state.activeChildId
  const today = todayKey()

  const [view, setView] = useState<View>('homework')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [subjectFilter, setSubjectFilter] = useState<string>('all')

  const [createOpen, setCreateOpen] = useState(false)
  const [completeTarget, setCompleteTarget] = useState<StudyHomework | null>(null)
  const [detailTarget, setDetailTarget] = useState<StudyHomework | null>(null)
  const [reviewTarget, setReviewTarget] = useState<{ subject: string; name: string } | null>(null)

  const child = useMemo(
    () => parts?.meta.children.find((item) => item.id === childId) ?? null,
    [parts, childId]
  )
  const childStage = useMemo<ChildStage>(() => {
    if (!child) return 'lower'
    return resolveChildStage(child, today).stage ?? child.stage ?? 'lower'
  }, [child, today])

  const homework = useMemo(
    () => (parts && childId ? homeworkOf(parts.study.homework, childId) : []),
    [parts, childId]
  )
  const summary = useMemo(
    () => (parts && childId ? summarizeStudy(parts.study, childId, today) : null),
    [parts, childId, today]
  )
  const weekStats = useMemo(() => weekHomeworkStats(homework, today), [homework, today])

  const subjectsInUse = useMemo(() => {
    const set = new Set<string>()
    homework.forEach((item) => set.add(item.subject))
    return Array.from(set)
  }, [homework])

  const filteredHomework = useMemo(() => {
    return homework
      .filter((item) => (statusFilter === 'all' ? true : item.status === statusFilter))
      .filter((item) => (subjectFilter === 'all' ? true : item.subject === subjectFilter))
      .sort((a, b) => (a.date === b.date ? b.at.localeCompare(a.at) : b.date.localeCompare(a.date)))
  }, [homework, statusFilter, subjectFilter])

  if (!parts || !childId) {
    return (
      <div className="screen">
        <EmptyState emoji="⏳" title="正在准备数据" />
      </div>
    )
  }

  const pct = (value: number | null | undefined) =>
    value == null ? 0 : Math.round(Math.max(0, Math.min(1, value)) * 100)

  return (
    <div className="screen study-screen">
      <header className="screen-head">
        <div>
          <p className="screen-kicker">学习</p>
          <h1 className="screen-title">学习小天地</h1>
        </div>
        <ConnectionBadge
          channel={state.channel}
          channelLabel={state.channelLabel}
          syncing={state.syncing}
          pending={state.pending}
          desktopOnline={state.desktopOnline}
        />
      </header>

      <ChildSwitch
        children={parts.meta.children}
        activeId={childId}
        onChange={(id) => void syncEngine.setActiveChild(id)}
      />

      <div className="study-segmented segmented">
        <button type="button" className={view === 'homework' ? 'active' : ''} onClick={() => setView('homework')}>
          📚 作业
        </button>
        <button type="button" className={view === 'stats' ? 'active' : ''} onClick={() => setView('stats')}>
          📈 学情
        </button>
      </div>

      {view === 'homework' ? (
        <>
          <div className="study-mini-stats">
            <div className="study-mini-card">
              <span className="study-mini-emoji" aria-hidden="true">✅</span>
              <strong>{weekStats.done}</strong>
              <small>本周完成 / {weekStats.total}</small>
            </div>
            <div className="study-mini-card">
              <span className="study-mini-emoji" aria-hidden="true">🧠</span>
              <strong>{summary?.dueCount ?? 0}</strong>
              <small>待复习知识点</small>
            </div>
            <div className="study-mini-card">
              <span className="study-mini-emoji" aria-hidden="true">📝</span>
              <strong>{homework.filter((h) => h.status === 'assigned').length}</strong>
              <small>待完成作业</small>
            </div>
          </div>

          <div className="study-filter-row">
            <div className="chip-row scroll">
              {(['all', 'assigned', 'done', 'reviewed'] as StatusFilter[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  className={`chip ${statusFilter === value ? 'active' : ''}`}
                  onClick={() => setStatusFilter(value)}
                >
                  {value === 'all' ? '全部' : STATUS_LABELS[value]}
                </button>
              ))}
            </div>
            {subjectsInUse.length > 1 && (
              <div className="chip-row scroll">
                <button
                  type="button"
                  className={`chip ghost ${subjectFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setSubjectFilter('all')}
                >
                  全部学科
                </button>
                {subjectsInUse.map((subject) => (
                  <button
                    key={subject}
                    type="button"
                    className={`chip ghost ${subjectFilter === subject ? 'active' : ''}`}
                    onClick={() => setSubjectFilter(subject)}
                  >
                    {subjectEmoji(subject)} {subject}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredHomework.length ? (
            <ul className="study-homework-list">
              {filteredHomework.map((item) => (
                <li key={item.id} className="study-hw-card card">
                  <button type="button" className="study-hw-main" onClick={() => setDetailTarget(item)}>
                    <span className="study-hw-emoji" aria-hidden="true">
                      {subjectEmoji(item.subject)}
                    </span>
                    <div className="study-hw-body">
                      <div className="study-hw-top">
                        <strong className="study-hw-title">{item.title}</strong>
                        <span className={`study-badge status-${item.status}`}>{STATUS_LABELS[item.status]}</span>
                      </div>
                      <small className="study-hw-meta">
                        {item.subject} · {dayLabel(item.date)}
                        {item.dueDate ? ` · 截止 ${dayLabel(item.dueDate)}` : ''}
                      </small>
                      {!!item.knowledgePoints?.length && (
                        <div className="study-hw-tags">
                          {item.knowledgePoints.slice(0, 4).map((point) => (
                            <span key={point} className="study-tag">
                              {point}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                  <div className="study-hw-actions">
                    {item.status === 'assigned' ? (
                      <>
                        <span className="study-hw-hint">完成后可以拍照记录</span>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setCompleteTarget(item)}
                        >
                          完成
                        </button>
                      </>
                    ) : item.completedImages?.length ? (
                      <div className="study-hw-thumbs">
                        {item.completedImages.slice(0, 3).map((image, index) => (
                          <StudyImage key={index} image={image} variant="thumb" />
                        ))}
                      </div>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              emoji="📭"
              title={homework.length ? '没有符合条件的作业' : '还没有作业'}
              hint={homework.length ? '换个筛选条件看看' : '点右下角按钮记下今天的作业'}
            />
          )}

          <button
            type="button"
            className="study-fab"
            onClick={() => setCreateOpen(true)}
            aria-label="记作业"
          >
            ＋
          </button>
        </>
      ) : (
        <div className="study-stats">
          <div className="study-summary-grid">
            <div className="study-summary-card card">
              <span className="study-summary-emoji" aria-hidden="true">✅</span>
              <strong>{summary ? `${summary.overall.done}/${summary.overall.assigned}` : '0/0'}</strong>
              <small>作业完成</small>
            </div>
            <div className="study-summary-card card">
              <span className="study-summary-emoji" aria-hidden="true">🎯</span>
              <strong>{summary?.overall.avgScoreRate == null ? '—' : `${pct(summary.overall.avgScoreRate)}%`}</strong>
              <small>平均得分率</small>
            </div>
            <div className="study-summary-card card">
              <span className="study-summary-emoji" aria-hidden="true">🧠</span>
              <strong>{summary?.dueCount ?? 0}</strong>
              <small>待复习知识点</small>
            </div>
          </div>

          {summary && summary.subjects.length ? (
            <div className="study-subject-grid">
              {summary.subjects.map((subject) => (
                <section key={subject.subject} className="study-subject-card card">
                  <div className="study-subject-head">
                    <span className="study-hw-emoji" aria-hidden="true">
                      {subjectEmoji(subject.subject)}
                    </span>
                    <strong>{subject.subject}</strong>
                    <small>
                      完成 {subject.done}/{subject.assigned}
                    </small>
                  </div>

                  <div className="study-progress-block">
                    <div className="study-progress-row">
                      <span>作业完成率</span>
                      <strong>{pct(subject.completionRate)}%</strong>
                    </div>
                    <div className="study-progress">
                      <div className="study-progress-bar" style={{ width: `${pct(subject.completionRate)}%` }} />
                    </div>
                  </div>

                  {subject.latestScoreRate != null && (
                    <div className="study-score-row">
                      <span>最近得分率</span>
                      <strong className={`trend-${subject.trend}`}>
                        {pct(subject.latestScoreRate)}%{' '}
                        {subject.trend === 'up' ? '↑' : subject.trend === 'down' ? '↓' : '→'}
                      </strong>
                    </div>
                  )}

                  {subject.knowledge.length ? (
                    <ul className="study-knowledge-list">
                      {subject.knowledge.map((knowledge) => {
                        const level = masteryLevel(knowledge.mastery)
                        const due = isKnowledgeDueLocal(knowledge.due, today)
                        return (
                          <li key={knowledge.name} className={`study-knowledge-item ${due ? 'due' : ''}`}>
                            <div className="study-knowledge-main">
                              <div className="study-knowledge-top">
                                <strong>{knowledge.name}</strong>
                                <span className={`study-level level-${level}`}>{MASTERY_LABELS[level]}</span>
                              </div>
                              <div className="study-progress thin">
                                <div
                                  className={`study-progress-bar mastery-${level}`}
                                  style={{ width: `${pct(knowledge.mastery)}%` }}
                                />
                              </div>
                              <small>
                                {due ? '今天该复习' : knowledge.due ? `下次 ${dayLabel(knowledge.due)}` : '还没复习过'} · 已复习 {knowledge.reps} 次
                              </small>
                            </div>
                            <button
                              type="button"
                              className="btn btn-soft btn-sm"
                              onClick={() => setReviewTarget({ subject: subject.subject, name: knowledge.name })}
                            >
                              复习
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <p className="study-empty-line">这个学科还没有知识点，完成作业时加上标签吧</p>
                  )}
                </section>
              ))}
            </div>
          ) : (
            <EmptyState emoji="📈" title="还没有学情数据" hint="记作业、完成作业后这里会出现你的学习情况" />
          )}
        </div>
      )}

      <CreateHomeworkSheet
        open={createOpen}
        stage={childStage}
        onClose={() => setCreateOpen(false)}
        onSaved={() => setCreateOpen(false)}
      />

      <CompleteHomeworkSheet
        target={completeTarget}
        today={today}
        onClose={() => setCompleteTarget(null)}
      />

      <HomeworkDetailSheet
        target={detailTarget}
        insights={parts.study.insights ?? []}
        onClose={() => setDetailTarget(null)}
      />

      <ReviewSheet
        target={reviewTarget}
        childId={childId}
        onClose={() => setReviewTarget(null)}
      />
    </div>
  )
}

function isKnowledgeDueLocal(due: string | undefined, today: string): boolean {
  if (!due) return false
  return localDayKey(due) <= today
}

function CreateHomeworkSheet({
  open,
  stage,
  onClose,
  onSaved
}: {
  open: boolean
  stage: ChildStage
  onClose: () => void
  onSaved: () => void
}) {
  const [formStage, setFormStage] = useState<ChildStage>(stage)
  const [date, setDate] = useState(todayKey())
  const [dueDate, setDueDate] = useState('')
  const [subject, setSubject] = useState('')
  const [customSubject, setCustomSubject] = useState('')
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [images, setImages] = useState<WorkImage[]>([])
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const childId = useActiveChildId()

  useEffect(() => {
    if (open) {
      setFormStage(stage)
      setDate(todayKey())
      setDueDate('')
      setSubject('')
      setCustomSubject('')
      setTitle('')
      setContent('')
      setImages([])
      setError(null)
    }
  }, [open, stage])

  const stageSubjects = subjectsForStage(formStage)
  const finalSubject = customSubject.trim() || subject

  const save = async () => {
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('请填写作业标题')
      return
    }
    if (!finalSubject) {
      setError('请选择或填写学科')
      return
    }
    setSaving(true)
    const now = nowISO()
    const record: StudyHomework = {
      id: uid('hw'),
      childId,
      stage: formStage,
      subject: finalSubject.slice(0, 12),
      title: trimmedTitle.slice(0, 40),
      content: content.trim().slice(0, 2000) || undefined,
      assignedImages: images.length ? images : undefined,
      date,
      dueDate: dueDate || undefined,
      status: 'assigned',
      knowledgePoints: [],
      at: now,
      by: 'child',
      createdAt: now,
      updatedAt: now
    }
    const ok = await syncEngine.saveStudyHomework(record)
    setSaving(false)
    if (!ok) {
      setError('保存失败，请稍后重试')
      return
    }
    onSaved()
  }

  return (
    <Sheet open={open} title="记作业" onClose={onClose}>
      <label className="field">
        <span>学段</span>
        <div className="segmented small">
          {(['lower', 'middle', 'upper', 'junior'] as ChildStage[]).map((value) => (
            <button
              key={value}
              type="button"
              className={formStage === value ? 'active' : ''}
              onClick={() => {
                setFormStage(value)
                setSubject('')
              }}
            >
              {STUDY_STAGE_LABELS[value]}
            </button>
          ))}
        </div>
      </label>

      <div className="field-grid">
        <label className="field">
          <span>布置日期</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>截止日期（可选）</span>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
      </div>

      <label className="field">
        <span>学科</span>
        <div className="chip-row wrap">
          {stageSubjects.map((option) => (
            <button
              key={option.name}
              type="button"
              className={`chip ${subject === option.name && !customSubject ? 'active' : ''}`}
              onClick={() => {
                setSubject(option.name)
                setCustomSubject('')
              }}
            >
              {option.emoji} {option.name}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={customSubject}
          onChange={(e) => setCustomSubject(e.target.value.slice(0, 12))}
          placeholder="或自定义学科（≤12 字）"
        />
      </label>

      <label className="field">
        <span>作业标题（必填）</span>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value.slice(0, 40))}
          placeholder="比如：朗读第 3 课"
        />
      </label>

      <label className="field">
        <span>要求 / 题目（可选）</span>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value.slice(0, 2000))}
          placeholder="今天要做什么"
          rows={3}
        />
      </label>

      <PhotoPicker value={images} onChange={setImages} max={3} />

      {error && <p className="field-error">{error}</p>}
      <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>
        {saving ? '保存中…' : '保存'}
      </button>
    </Sheet>
  )
}

function useActiveChildId(): string {
  return useMobileStore().activeChildId ?? ''
}

function CompleteHomeworkSheet({
  target,
  today,
  onClose
}: {
  target: StudyHomework | null
  today: string
  onClose: () => void
}) {
  const [note, setNote] = useState('')
  const [images, setImages] = useState<WorkImage[]>([])
  const [points, setPoints] = useState<string[]>([])
  const [pointInput, setPointInput] = useState('')
  const [alsoCheckin, setAlsoCheckin] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (target) {
      setNote('')
      setImages([])
      setPoints(target.knowledgePoints ?? [])
      setPointInput('')
      setAlsoCheckin(true)
      setError(null)
    }
  }, [target])

  if (!target) return null
  const showCheckin = target.date === today

  const addPoint = () => {
    const next = normalizeKnowledgePoints([...points, pointInput])
    setPoints(next)
    setPointInput('')
  }

  const save = async () => {
    setSaving(true)
    const now = nowISO()
    const record: StudyHomework = {
      ...target,
      status: 'done',
      completedAt: now,
      completedNote: note.trim().slice(0, 500) || undefined,
      completedImages: images.length ? images : undefined,
      knowledgePoints: points,
      updatedAt: now
    }
    const ok = await syncEngine.completeStudyHomework({
      record,
      knowledgePoints: points,
      alsoCheckin
    })
    setSaving(false)
    if (!ok) {
      setError('保存失败，请稍后重试')
      return
    }
    onClose()
  }

  return (
    <Sheet open={!!target} title="完成作业" onClose={onClose}>
      <div className="study-complete-head">
        <span className="study-hw-emoji" aria-hidden="true">
          {subjectEmoji(target.subject)}
        </span>
        <div>
          <strong>{target.title}</strong>
          <small>{target.subject} · {dayLabel(target.date)}</small>
        </div>
      </div>

      <label className="field">
        <span>完成说明（可选）</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, 500))}
          placeholder="今天完成得怎么样"
          rows={2}
        />
      </label>

      <label className="field">
        <span>完成照片（可选）</span>
        <PhotoPicker value={images} onChange={setImages} max={3} />
      </label>

      <label className="field">
        <span>知识点标签（最多 8 个）</span>
        <div className="study-point-input">
          <input
            type="text"
            value={pointInput}
            onChange={(e) => setPointInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                addPoint()
              }
            }}
            placeholder="输入后回车添加，比如：乘法口诀"
          />
          <button type="button" className="btn btn-soft btn-sm" onClick={addPoint}>
            添加
          </button>
        </div>
        {points.length > 0 && (
          <div className="chip-row wrap">
            {points.map((point) => (
              <button
                key={point}
                type="button"
                className="chip active"
                onClick={() => setPoints(points.filter((p) => p !== point))}
              >
                {point} ✕
              </button>
            ))}
          </div>
        )}
        <small className="field-hint">完成后每个知识点会按「良好」安排一次复习</small>
      </label>

      {showCheckin && (
        <label className="study-check">
          <input
            type="checkbox"
            checked={alsoCheckin}
            onChange={(e) => setAlsoCheckin(e.target.checked)}
          />
          <span>同时完成今天的「写作业」打卡</span>
        </label>
      )}

      {error && <p className="field-error">{error}</p>}
      <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>
        {saving ? '保存中…' : '完成作业'}
      </button>
    </Sheet>
  )
}

function HomeworkDetailSheet({
  target,
  insights,
  onClose
}: {
  target: StudyHomework | null
  insights: Insight[]
  onClose: () => void
}) {
  if (!target) return null

  const reviewInsight = insights.find(
    (entry) => entry.kind === 'studyReview' && entry.refId === target.id && !entry.dismissed
  )
  const review = reviewInsight?.data as StudyHomeworkReviewResult | undefined
  const stars = Math.max(0, Math.min(5, Math.round(review?.score ?? 0)))
  const strengths = review?.strengths ?? []
  const mistakes = review?.mistakes ?? []
  const tips = review?.tips ?? []
  const reviewPoints = review?.knowledgePoints ?? []

  const photos =
    target.status !== 'assigned'
      ? (target.completedImages ?? [])
      : (target.assignedImages ?? [])
  const photoTitle = target.status !== 'assigned' ? '完成照片' : '题目照片'
  const emptyReviewHint =
    target.status === 'assigned'
      ? '完成作业后，在电脑端点「AI 点评」，结果会自动同步到这里。'
      : '这份作业还没有 AI 点评。在电脑端点「AI 点评」后，结果会自动同步到这里。'

  return (
    <Sheet open={!!target} title="作业详情" className="sheet-detail" onClose={onClose}>
      <header className="hd-hero">
        <span className="hd-emoji" aria-hidden="true">
          {subjectEmoji(target.subject)}
        </span>
        <div className="hd-hero-body">
          <h4 className="hd-title">{target.title}</h4>
          <p className="hd-meta">
            <span className="hd-meta-group">
              {target.subject} · {stageLabelOf(target.stage)}
            </span>
            <span className="hd-meta-group">
              {dayLabel(target.date)}
              {target.dueDate ? ` · 截止 ${dayLabel(target.dueDate)}` : ''}
            </span>
          </p>
        </div>
        <span className={`study-badge status-${target.status}`}>{STATUS_LABELS[target.status]}</span>
      </header>

      {target.content && (
        <section className="hd-block">
          <span className="hd-label">要求 / 题目</span>
          <p className="hd-text">{target.content}</p>
        </section>
      )}

      {photos.length > 0 && (
        <section className="hd-block">
          <div className="hd-block-head">
            <span className="hd-label">{photoTitle}</span>
            <small>{photos.length} 张</small>
          </div>
          <div className="hd-photos" data-count={Math.min(photos.length, 3)}>
            {photos.map((image, index) => (
              <StudyImage key={`${image.path}-${index}`} image={image} />
            ))}
          </div>
        </section>
      )}

      {target.status !== 'assigned' && target.completedNote && (
        <section className="hd-block">
          <span className="hd-label">完成说明</span>
          <p className="hd-text">{target.completedNote}</p>
        </section>
      )}

      {target.knowledgePoints?.length ? (
        <section className="hd-block">
          <span className="hd-label">知识点</span>
          <div className="hd-tags">
            {target.knowledgePoints.map((point) => (
              <span key={point} className="hd-tag">
                {point}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {(target.teacherNote || target.teacherGrade) && (
        <section className="hd-block">
          <span className="hd-label">老师批阅</span>
          {target.teacherNote && <p className="hd-text">{target.teacherNote}</p>}
          {target.teacherGrade && (
            <span className="hd-grade">评语等级：{TEACHER_GRADE_LABELS[target.teacherGrade]}</span>
          )}
        </section>
      )}

      <section className="hd-review">
        <header className="hd-review-head">
          <span className="hd-review-title">
            <span aria-hidden="true">✨</span> AI 点评
          </span>
          {review && (
            <span className="hd-stars" aria-label={`${stars} 星评价`}>
              {'★'.repeat(stars)}
              <span className="hd-stars-dim">{'★'.repeat(5 - stars)}</span>
            </span>
          )}
        </header>

        {review ? (
          <div className="hd-review-body">
            {review.encouragement && <p className="hd-review-lead">{review.encouragement}</p>}
            <ReviewList emoji="👍" title="做得好的" items={strengths} />
            <ReviewList emoji="🔍" title="可以再练" items={mistakes} />
            <ReviewList emoji="💡" title="小芽建议" items={tips} />
            {reviewPoints.length > 0 && (
              <div className="hd-review-points">
                {reviewPoints.map((point) => (
                  <span
                    key={point.name}
                    className={`hd-tag ${point.mastery === 'weak' ? 'is-weak' : 'is-strong'}`}
                  >
                    {point.mastery === 'weak' ? '需加强 ' : '已掌握 '}
                    {point.name}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="hd-review-empty">{emptyReviewHint}</p>
        )}
      </section>
    </Sheet>
  )
}

const TEACHER_GRADE_LABELS: Record<NonNullable<StudyHomework['teacherGrade']>, string> = {
  excellent: '优',
  good: '良',
  pass: '合格',
  improve: '待改进'
}

function ReviewList({ emoji, title, items }: { emoji: string; title: string; items: string[] }) {
  if (!items.length) return null
  return (
    <div className="hd-review-group">
      <p className="hd-review-group-title">
        <span aria-hidden="true">{emoji}</span> {title}
      </p>
      <ul>
        {items.map((item, index) => (
          <li key={`${title}-${index}`}>{item}</li>
        ))}
      </ul>
    </div>
  )
}


function ReviewSheet({
  target,
  childId,
  onClose
}: {
  target: { subject: string; name: string } | null
  childId: string
  onClose: () => void
}) {
  const [saving, setSaving] = useState<StudyRating | null>(null)
  useEffect(() => {
    if (!target) setSaving(null)
  }, [target])
  if (!target) return null

  const rate = async (rating: StudyRating) => {
    setSaving(rating)
    const ok = await syncEngine.reviewStudyKnowledge({
      childId,
      subject: target.subject,
      name: target.name,
      rating
    })
    setSaving(null)
    if (ok) onClose()
  }

  return (
    <Sheet open={!!target} title={`复习：${target.name}`} onClose={onClose}>
      <p className="study-review-subject">{target.subject}</p>
      <p className="study-review-hint">这次记得怎么样？选一个就能更新复习进度</p>
      <div className="study-rating-grid">
        {RATING_LABELS.map((option) => (
          <button
            key={option.value}
            type="button"
            className={`study-rating-btn tone-${option.tone}`}
            disabled={saving !== null}
            onClick={() => void rate(option.value)}
          >
            <strong>{option.label}</strong>
            <small>{option.hint}</small>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
