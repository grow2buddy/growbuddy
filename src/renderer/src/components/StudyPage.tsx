import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import type { StudyHomework, StudyKnowledgeCard, StudyRating, StudyScore } from '@shared/study'
import { CHILD_GRADE_LABELS, stageFromGrade } from '@shared/study'
import type { Child } from '@shared/types'
import { useApp } from '../store'
import { formatCN, localDayKey, todayKey, weekdayShort } from '../lib/date'
import { workImageSrc } from '../lib/image'
import { confirm } from '../lib/confirm'
import {
  homeworkDayStats,
  homeworkInPeriod,
  homeworkMonthCalendar,
  homeworkOf,
  homeworkPeriod,
  knowledgeOf,
  periodHomeworkStats,
  periodLabel,
  periodRangeLabel,
  resolveChildStage,
  scoreRate,
  scoresOf,
  shiftHomeworkPeriod,
  stageLabelOf,
  subjectEmoji,
  summarizeStudy,
  weekHomeworkStats,
  type HomeworkDayStat,
  type HomeworkTimeView
} from '../lib/study'
import { createPortal } from 'react-dom'
import { isKnowledgeDue, masteryLevel, reviewKnowledgeCard } from '../lib/studySchedule'
import { requestStudyHomeworkBrief, requestStudyHomeworkReview } from '../lib/studyReview'
import { mergeReviewKnowledgePoints } from '@shared/ai/study'
import { buildStudyWeeklyReport } from '@shared/study-report'
import { buildKnowledgeHeat } from '@shared/study-knowledge'
import { aiAvailable } from '../lib/assistant/engine'
import { Icon } from './Icon'
import Modal from './Modal'
import StudyHomeworkModal from './StudyHomeworkModal'
import StudyHomeworkDetail from './StudyHomeworkDetail'
import StudyScoreDetail from './StudyScoreDetail'
import StudyScoreModal from './StudyScoreModal'
import ScoreCardImportModal from './ScoreCardImportModal'
import StudyWeeklyReportCard from './StudyWeeklyReportCard'
import StudyKnowledgeHeatmap from './StudyKnowledgeHeatmap'
import DailyQuote from './DailyQuote'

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

const MASTERY_TONE: Record<string, string> = {
  solid: 'mint',
  ok: 'sun',
  weak: 'coral'
}

const RATING_OPTIONS: { rating: StudyRating; label: string; hint: string; emoji: string }[] = [
  { rating: 'again', label: '重来', hint: '没想起来', emoji: '🌀' },
  { rating: 'hard', label: '困难', hint: '勉强想起', emoji: '😣' },
  { rating: 'good', label: '良好', hint: '顺利想起', emoji: '🙂' },
  { rating: 'easy', label: '简单', hint: '非常熟练', emoji: '⚡' }
]

const SUBJECT_TONES: Record<string, string> = {
  语文: 'coral',
  数学: 'sky',
  英语: 'lavender',
  科学: 'mint',
  道德与法治: 'sun',
  历史: 'sun',
  地理: 'mint',
  生物: 'mint',
  物理: 'sky',
  化学: 'lavender',
  信息科技: 'sky',
  音乐: 'pink',
  美术: 'pink',
  体育: 'coral',
  劳动: 'sun'
}

const TONE_FALLBACK = ['mint', 'coral', 'sky', 'sun', 'lavender', 'pink']

const TIME_VIEWS: { value: HomeworkTimeView; label: string; jump: string }[] = [
  { value: 'all', label: '全部', jump: '全部' },
  { value: 'day', label: '按天', jump: '今天' },
  { value: 'week', label: '按周', jump: '本周' },
  { value: 'month', label: '按月', jump: '本月' },
  { value: 'semester', label: '按学期', jump: '本学期' }
]

const PERIOD_WORD: Record<Exclude<HomeworkTimeView, 'all'>, string> = {
  day: '天',
  week: '周',
  month: '月',
  semester: '学期'
}

/** 学科固定配色，自定义学科用名称散列，保证同科同色 */
function subjectTone(subject: string): string {
  const known = SUBJECT_TONES[subject]
  if (known) return known
  let hash = 0
  for (const char of subject) hash = (hash + (char.codePointAt(0) ?? 0)) % TONE_FALLBACK.length
  return TONE_FALLBACK[hash]
}

type DayState = 'empty' | 'done' | 'partial' | 'pending'

function dayStateOf(stat?: HomeworkDayStat): DayState {
  if (!stat || stat.total === 0) return 'empty'
  if (stat.done === stat.total) return 'done'
  return stat.done === 0 ? 'pending' : 'partial'
}

function daySummary(stat: HomeworkDayStat | undefined, date: string): string {
  const base = `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日 ${weekdayShort(date)}`
  if (!stat || stat.total === 0) return `${base}，没有作业`
  return `${base}，${stat.total} 条作业已完成 ${stat.done} 条`
}

/** 一周七天的情况条：有机完成情况、今天高亮，点一天可直接进入按天视图 */
function StudyWeekStrip({
  days,
  activeDate,
  today,
  onSelect
}: {
  days: HomeworkDayStat[]
  activeDate?: string
  today: string
  onSelect: (date: string) => void
}) {
  return (
    <div className="study-week-strip" aria-label="每日作业情况">
      {days.map((day) => {
        const state = dayStateOf(day)
        return (
          <button
            key={day.date}
            type="button"
            className={`study-week-day ${state}${day.date === today ? ' today' : ''}${
              day.date === activeDate ? ' active' : ''
            }`}
            aria-label={daySummary(day, day.date)}
            onClick={() => onSelect(day.date)}
          >
            <span className="study-week-weekday">{weekdayShort(day.date)}</span>
            <strong>{Number(day.date.slice(8, 10))}</strong>
            <em>{state === 'empty' ? '—' : state === 'done' ? '✓' : `${day.done}/${day.total}`}</em>
          </button>
        )
      })}
    </div>
  )
}

const MONTH_WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

/** 月历：每个格子显示当天的完成情况，点一天进入按天视图 */
function StudyMonthBoard({
  days,
  stats,
  activeDate,
  today,
  onSelect
}: {
  days: { date: string; inMonth: boolean }[]
  stats: HomeworkDayStat[]
  activeDate?: string
  today: string
  onSelect: (date: string) => void
}) {
  const map = new Map(stats.map((item) => [item.date, item]))
  return (
    <div className="study-month-board" aria-label="本月每日作业情况">
      <div className="study-month-weekdays" aria-hidden="true">
        {MONTH_WEEKDAYS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="study-month-grid">
        {days.map((day) => {
          if (!day.inMonth) {
            return <span key={day.date} className="study-month-day out" aria-hidden="true" />
          }
          const stat = map.get(day.date)
          const state = dayStateOf(stat)
          const isFuture = day.date > today
          return (
            <button
              key={day.date}
              type="button"
              className={`study-month-day ${state}${day.date === today ? ' today' : ''}${
                day.date === activeDate ? ' active' : ''
              }${isFuture ? ' future' : ''}`}
              aria-label={daySummary(stat, day.date)}
              onClick={() => onSelect(day.date)}
            >
              <span>{Number(day.date.slice(8, 10))}</span>
              {stat && stat.total > 0 && (
                <em>{state === 'done' ? '✓' : `${stat.done}/${stat.total}`}</em>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function dueLabel(card?: StudyKnowledgeCard): string {
  if (!card?.due) return '还没安排复习'
  const day = localDayKey(card.due)
  if (!day) return '还没安排复习'
  return day <= todayKey() ? '今天该复习' : `下次复习 ${formatCN(day)}`
}

function EmptyState({
  emoji,
  title,
  hint,
  children
}: {
  emoji: string
  title: string
  hint: string
  children?: ReactNode
}) {
  return (
    <div className="study-empty">
      <span className="study-empty-emoji" aria-hidden="true">
        {emoji}
      </span>
      <strong>{title}</strong>
      <p>{hint}</p>
      {children && <div className="study-empty-actions">{children}</div>}
    </div>
  )
}

/** 补充孩子年级 / 生日：写回档案后，学习板块按学段自动匹配学科 */
function ChildProfileModal({ child, onClose }: { child: Child; onClose: () => void }) {
  const { actions } = useApp()
  const [grade, setGrade] = useState<Child['grade']>(child.grade)
  const [birthday, setBirthday] = useState(child.birthday ?? '')

  const save = () => {
    if (!grade && !birthday) {
      actions.showToast('先选一个年级，或者填写生日')
      return
    }
    actions.updateChild(child.id, {
      grade,
      birthday: birthday || undefined,
      stage: stageFromGrade(grade) ?? child.stage
    })
    actions.showToast('已补充，学科会自动匹配')
    onClose()
  }

  return (
    <Modal
      title="补充宝贝信息"
      subtitle="学习板块按年级自动匹配学科"
      icon="🎓"
      variant="study"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={save}>
            保存
          </button>
        </>
      }
    >
      <div className="form-field">
        <label>年级</label>
        <select
          value={grade ?? ''}
          onChange={(e) =>
            setGrade(
              e.target.value ? (Number(e.target.value) as NonNullable<Child['grade']>) : undefined
            )
          }
        >
          <option value="">还没填</option>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((value) => (
            <option key={value} value={value}>
              {CHILD_GRADE_LABELS[value as NonNullable<Child['grade']>]}
            </option>
          ))}
        </select>
      </div>
      <div className="form-field">
        <label>生日（可选）</label>
        <input
          type="date"
          value={birthday}
          max={todayKey()}
          onChange={(e) => setBirthday(e.target.value)}
        />
        <p className="form-hint">没有填年级时，会按生日推算年龄和学段</p>
      </div>
    </Modal>
  )
}

export default function StudyPage({ mode }: { mode: 'child' | 'parent' }) {
  const { data, activeChild, actions } = useApp()
  const [view, setView] = useState<View>('homework')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState<'all' | StudyHomework['status']>('all')
  const [timeView, setTimeView] = useState<HomeworkTimeView>('all')
  const [periodAnchor, setPeriodAnchor] = useState(() => todayKey())
  const [statSubject, setStatSubject] = useState('all')
  const [homeworkModal, setHomeworkModal] = useState<{ mode: HomeworkMode; item?: StudyHomework } | null>(null)
  const [scoreModal, setScoreModal] = useState<{ item?: StudyScore } | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [reviewingId, setReviewingId] = useState<string | null>(null)
  const [detail, setDetail] = useState<StudyHomework | null>(null)
  const [scoreDetail, setScoreDetail] = useState<StudyScore | null>(null)
  const [preview, setPreview] = useState<{ src: string; alt: string } | null>(null)
  const [reviewTarget, setReviewTarget] = useState<{
    subject: string
    name: string
    card?: StudyKnowledgeCard
  } | null>(null)
  const [profileOpen, setProfileOpen] = useState(false)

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
  const dueCards = useMemo(
    () => cards.filter((card) => isKnowledgeDue(card, today)),
    [cards, today]
  )
  // 周报与热力图都是纯函数，换一天/换一份数据即时重算，不做缓存表
  const weekly = useMemo(
    () =>
      buildStudyWeeklyReport(
        { homework: data?.studyHomework, scores: data?.studyScores, knowledge: data?.studyKnowledge },
        childId,
        today
      ),
    [data, childId, today]
  )
  const heat = useMemo(() => buildKnowledgeHeat(cards, { today }), [cards, today])

  if (!data || !activeChild) return null

  const stageInfo = resolveChildStage(activeChild, today)
  const stage = stageInfo.stage ?? 'lower'
  const needsProfile = !activeChild.grade && !activeChild.birthday
  const profileBadge = stageInfo.grade
    ? `${stageInfo.source === 'birthday' ? '约' : ''}${CHILD_GRADE_LABELS[stageInfo.grade]} · ${stageLabelOf(stage)}`
    : stageInfo.age !== null
      ? `${stageInfo.age} 岁 · ${stageLabelOf(stage)}`
      : '未填写年级'
  const week = weekHomeworkStats(homework, today)
  const subjectNames = Array.from(new Set([...homework, ...scores].map((item) => item.subject)))
  const period = homeworkPeriod(timeView, periodAnchor)
  const periodItems = homeworkInPeriod(homework, period)
  const periodStats = periodHomeworkStats(homework, period)
  const currentPeriod = homeworkPeriod(timeView, today)
  const isCurrentPeriod = timeView !== 'all' && period.key === currentPeriod.key
  const hasFilter = subjectFilter !== 'all' || statusFilter !== 'all'
  const filtered = [...periodItems]
    .filter((item) => subjectFilter === 'all' || item.subject === subjectFilter)
    .filter((item) => statusFilter === 'all' || item.status === statusFilter)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
  // 每日一览使用同样的学科/状态筛选口径，但不限制在当前周期，方便周条和月历连续展示
  const boardHomework = homework
    .filter((item) => subjectFilter === 'all' || item.subject === subjectFilter)
    .filter((item) => statusFilter === 'all' || item.status === statusFilter)
  const boardWeek = homeworkPeriod('week', periodAnchor)
  const weekDayStats = homeworkDayStats(boardHomework, boardWeek.start, boardWeek.end)
  const monthCalendar = timeView === 'month' ? homeworkMonthCalendar(periodAnchor) : null
  const monthDayStats = monthCalendar
    ? homeworkDayStats(boardHomework, monthCalendar.start, monthCalendar.end)
    : []
  const sortedScores = [...scores].sort((a, b) => (a.date < b.date ? 1 : -1))
  const stats = summary.subjects.filter(
    (item) => statSubject === 'all' || item.subject === statSubject
  )
  const weekRate = week.total > 0 ? Math.round((week.done / week.total) * 100) : 0
  const avgRate =
    summary.overall.avgScoreRate === null
      ? null
      : Math.round(summary.overall.avgScoreRate * 100)

  const startTimer = () => {
    actions.addTimer({
      title: '写作业',
      emoji: '✍️',
      minutes: 30,
      source: 'manual',
      createdBy: mode === 'child' ? 'child' : 'parent'
    })
  }

  const openFirstDueReview = () => {
    const first = dueCards[0]
    if (!first) return
    setReviewTarget({ subject: first.subject, name: first.name, card: first })
  }

  const runReview = async (
    item: StudyHomework,
    options?: { auto?: boolean; refresh?: boolean }
  ) => {
    if (!data || reviewingId) return
    const existing = data.insights.find(
      (entry) => entry.kind === 'studyReview' && entry.refId === item.id && !entry.dismissed
    )
    if (existing && !options?.refresh) {
      setDetail(item)
      return
    }
    if (existing) actions.dismissInsight(existing.id)
    setReviewingId(item.id)
    setDetail(item)
    const result = await requestStudyHomeworkReview(data, item, actions.saveInsight, {
      refresh: options?.refresh,
      fallbackToText: options?.auto
    })
    setReviewingId(null)
    if (!result.ok || !result.review) {
      actions.showToast(
        options?.auto
          ? `作业已保存，自动点评没成功：${result.error ?? '稍后可以在详情里手动点评'}`
          : result.error ?? '点评失败，请稍后再试'
      )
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
    setDetail({ ...item, knowledgePoints: points })
    actions.showToast(options?.auto ? '作业已保存，小芽自动点评完成' : '小芽已经点评好啦')
  }

  const runBrief = async (item: StudyHomework, options?: { refresh?: boolean }) => {
    if (!data || reviewingId) return
    const existing = data.insights.find(
      (entry) => entry.kind === 'studyBrief' && entry.refId === item.id && !entry.dismissed
    )
    if (existing && !options?.refresh) {
      setDetail(item)
      return
    }
    if (existing) actions.dismissInsight(existing.id)
    setReviewingId(item.id)
    setDetail(item)
    const result = await requestStudyHomeworkBrief(data, item, actions.saveInsight, {
      refresh: options?.refresh
    })
    setReviewingId(null)
    if (!result.ok || !result.brief) {
      actions.showToast(result.error ?? '作业解读失败，请稍后再试')
      return
    }
    actions.showToast('小芽已经把这次作业解读好啦')
  }

  /** 保存作业后：已配置 LLM 时自动解读/点评，并打开详情窗口展示结果 */
  const handleHomeworkSaved = (
    record: StudyHomework,
    savedMode: 'create' | 'edit' | 'complete' | 'review'
  ) => {
    if (!data) return
    if (savedMode === 'create') {
      if (aiAvailable(data)) void runBrief(record)
      return
    }
    // 完成作业、上传老师批阅后自动点评；已有未忽略的点评时只打开详情，不重复请求
    if (savedMode === 'complete' || savedMode === 'review') {
      if (!aiAvailable(data)) return
      void runReview(record, { auto: true })
    }
  }

  const removeHomework = async (item: StudyHomework) => {
    const ok = await confirm({
      title: `删除「${item.title}」？`,
      message: '这项作业的相关图片会一起清理。',
      confirmText: '删除作业',
      tone: 'danger',
      icon: '📚'
    })
    if (!ok) return
    actions.deleteStudyHomework(item.id)
  }

  /** 点周条或月历里的某天：直接切到「按天」，定位那一天 */
  const selectDay = (date: string) => {
    setView('homework')
    setTimeView('day')
    setPeriodAnchor(date)
  }

  const removeScore = async (item: StudyScore) => {
    const ok = await confirm({
      title: `删除「${item.examName} · ${item.subject}」的成绩？`,
      message: '删除后这门成绩不再计入统计和曲线。',
      confirmText: '删除成绩',
      tone: 'danger',
      icon: '📊'
    })
    if (!ok) return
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
    <div className={`study-page study-page--${mode}`}>
      <header className="study-hero">
        <span className="study-hero-glow" aria-hidden="true" />
        <div className="study-hero-main">
          <span className="study-hero-icon" aria-hidden="true">
            📚
          </span>
          <div className="study-hero-text">
            <div className="study-hero-title">
              <h2>
                学习 <span className="study-hero-name">{activeChild.name}</span>
              </h2>
              <span className="study-stage-badge">{profileBadge}</span>
            </div>
            <p>作业、成绩和知识点掌握，都在这里慢慢积累</p>
          </div>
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
      </header>

      <DailyQuote childId={activeChild.id} slot={0} variant="study" />

      {needsProfile && (
        <div className="study-profile-tip">
          <span className="study-profile-tip-icon" aria-hidden="true">
            🎓
          </span>
          <div className="study-profile-tip-text">
            <strong>补充宝贝的年级，学科自动匹配</strong>
            <p>填写年级或生日后，记作业、记成绩会自动列出对应的学科；没有填写时会先按小学低年级处理。</p>
          </div>
          {mode === 'parent' ? (
            <button
              type="button"
              className="btn btn-primary small"
              onClick={() => setProfileOpen(true)}
            >
              去补充
            </button>
          ) : (
            <span className="study-profile-tip-note">请爸爸妈妈在家长中心补充</span>
          )}
        </div>
      )}

      <div className="study-segmented" role="tablist" aria-label="学习分区">
        <button
          type="button"
          className={view === 'homework' ? 'active' : ''}
          onClick={() => setView('homework')}
        >
          <Icon name="checkCircle" size={16} />
          <span>作业</span>
        </button>
        {mode === 'parent' && (
          <button
            type="button"
            className={view === 'scores' ? 'active' : ''}
            onClick={() => setView('scores')}
          >
            <Icon name="medal" size={16} />
            <span>成绩</span>
          </button>
        )}
        <button
          type="button"
          className={view === 'stats' ? 'active' : ''}
          onClick={() => setView('stats')}
        >
          <Icon name="sprout" size={16} />
          <span>学情</span>
        </button>
      </div>

      {view === 'homework' && (
        <section className="study-section">
          <div className="study-summary">
            <div className="study-stat-tile tone-mint">
              <span className="study-stat-emoji" aria-hidden="true">
                ✅
              </span>
              <div className="study-stat-body">
                <b>
                  {week.done}
                  <em>/{week.total}</em>
                </b>
                <span>本周完成</span>
              </div>
              <div className="study-stat-meter" aria-hidden="true">
                <i style={{ width: `${weekRate}%` }} />
              </div>
            </div>
            <div className="study-stat-tile tone-sky">
              <span className="study-stat-emoji" aria-hidden="true">
                📈
              </span>
              <div className="study-stat-body">
                <b>
                  {avgRate === null ? '—' : avgRate}
                  {avgRate !== null && <em>%</em>}
                </b>
                <span>平均得分率</span>
              </div>
              <div className="study-stat-meter" aria-hidden="true">
                <i style={{ width: `${avgRate ?? 0}%` }} />
              </div>
            </div>
            <div
              className={`study-stat-tile tone-sun${dueCards.length > 0 ? ' clickable' : ''}`}
              role={dueCards.length > 0 ? 'button' : undefined}
              tabIndex={dueCards.length > 0 ? 0 : undefined}
              onClick={openFirstDueReview}
              onKeyDown={(event) => {
                if (dueCards.length > 0 && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  openFirstDueReview()
                }
              }}
            >
              <span className="study-stat-emoji" aria-hidden="true">
                🌱
              </span>
              <div className="study-stat-body">
                <b>
                  {summary.dueCount}
                  <em>个</em>
                </b>
                <span>待复习知识点</span>
              </div>
              <span className="study-stat-note">
                {dueCards.length > 0 ? '点此开始复习' : '今天没有到期的复习'}
              </span>
            </div>
          </div>

          <div className="study-filters">
            <div className="study-filter-row">
              <div className="study-chips study-view-chips" role="group" aria-label="作业时间视图">
                {TIME_VIEWS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`study-chip ${timeView === option.value ? 'active' : ''}`}
                    aria-pressed={timeView === option.value}
                    onClick={() => {
                      setTimeView(option.value)
                      setPeriodAnchor(today)
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <span className="study-filter-count">{filtered.length} 条作业</span>
            </div>

            {timeView !== 'all' && (
              <div className="study-period" aria-label="作业时间范围">
                <button
                  type="button"
                  className="study-period-nav"
                  aria-label={`查看上一${PERIOD_WORD[timeView]}`}
                  onClick={() => setPeriodAnchor((current) => shiftHomeworkPeriod(timeView, current, -1))}
                >
                  ‹
                </button>
                <div className="study-period-text">
                  <strong>{periodLabel(period, today)}</strong>
                  <span>
                    {periodRangeLabel(period)} · 已完成 {periodStats.done} 条
                  </span>
                </div>
                <button
                  type="button"
                  className="study-period-nav"
                  aria-label={`查看下一${PERIOD_WORD[timeView]}`}
                  onClick={() => setPeriodAnchor((current) => shiftHomeworkPeriod(timeView, current, 1))}
                >
                  ›
                </button>
                {!isCurrentPeriod && (
                  <button
                    type="button"
                    className="study-period-jump"
                    onClick={() => setPeriodAnchor(today)}
                  >
                    回到{TIME_VIEWS.find((option) => option.value === timeView)?.jump}
                  </button>
                )}
              </div>
            )}

            <div className="study-filter-row study-filter-line">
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
              <span className="study-filter-divider" aria-hidden="true" />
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
          </div>

          {(timeView === 'day' || timeView === 'week' || timeView === 'month') && (
            <div className="study-day-panel">
              <div className="study-day-panel-head">
                <strong className="study-day-panel-title">
                  {timeView === 'month' ? '本月每天' : timeView === 'day' ? '所在周' : '本周每天'}
                </strong>
                <div className="study-day-legend" aria-hidden="true">
                  <span className="done">✓ 全部完成</span>
                  <span className="partial">1/3 完成中</span>
                  <span className="empty">— 没有作业</span>
                  <span className="hint">点任意一天查看当天作业</span>
                </div>
              </div>

              {(timeView === 'week' || timeView === 'day') && (
                <StudyWeekStrip
                  days={weekDayStats}
                  activeDate={timeView === 'day' ? period.start : undefined}
                  today={today}
                  onSelect={selectDay}
                />
              )}

              {timeView === 'month' && monthCalendar && (
                <StudyMonthBoard
                  days={monthCalendar.days}
                  stats={monthDayStats}
                  activeDate={undefined}
                  today={today}
                  onSelect={selectDay}
                />
              )}
            </div>
          )}

          {filtered.length === 0 ? (
            <EmptyState
              emoji="📚"
              title={
                homework.length === 0
                  ? '还没有作业记录'
                  : hasFilter
                    ? '这个周期没有符合条件的作业'
                    : timeView === 'day'
                      ? '这一天没有作业'
                      : '这个周期还没有作业'
              }
              hint={
                homework.length === 0
                  ? '先记一条今天布置的作业，完成后还能让 AI 帮忙点评'
                  : hasFilter
                    ? '换个学科、状态或时间范围再看看'
                    : timeView === 'day'
                      ? '点上面的日历换一天，或者记一条这一天的作业'
                      : '这个时间段还没有记录，可以往前翻一翻，或者记一条新的作业'
              }
            >
              <button
                type="button"
                className="btn btn-primary small"
                onClick={() => setHomeworkModal({ mode: 'create' })}
              >
                ＋ 记一条作业
              </button>
              {timeView !== 'all' && !isCurrentPeriod && (
                <button
                  type="button"
                  className="btn btn-ghost small"
                  onClick={() => setPeriodAnchor(today)}
                >
                  回到{TIME_VIEWS.find((option) => option.value === timeView)?.jump}
                </button>
              )}
            </EmptyState>
          ) : (
            <ul className="study-list">
              {filtered.map((item) => {
                const reviewInsight = data.insights.find(
                  (insight) =>
                    insight.kind === 'studyReview' && insight.refId === item.id && !insight.dismissed
                )
                const briefInsight = data.insights.find(
                  (insight) =>
                    insight.kind === 'studyBrief' && insight.refId === item.id && !insight.dismissed
                )
                const dueToday = item.status === 'assigned' && item.dueDate === today
                const overdue =
                  item.status === 'assigned' && Boolean(item.dueDate) && item.dueDate! < today
                return (
                  <li
                    key={item.id}
                    className={`study-card study-hw-card tone-${subjectTone(item.subject)} status-${item.status}${
                      dueToday || overdue ? ' is-due' : ''
                    }`}
                    role="button"
                    tabIndex={0}
                    aria-label={`查看作业详情：${item.title}`}
                    onClick={() => setDetail(item)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        setDetail(item)
                      }
                    }}
                  >
                    <div className="study-card-main">
                      <span className="study-subject-emoji">{subjectEmoji(item.subject)}</span>
                      <div className="study-card-info">
                        <div className="study-card-title">
                          <strong>{item.title}</strong>
                          <span className={`study-status ${item.status}`}>
                            <i aria-hidden="true" />
                            {STATUS_LABEL[item.status]}
                          </span>
                          {dueToday && <span className="study-due-flag">今天到期</span>}
                          {overdue && <span className="study-due-flag late">已逾期</span>}
                          {briefInsight && <span className="study-ai-flag">✦ AI 解读</span>}
                        </div>
                        <div className="study-card-meta">
                          <span className="study-meta-subject">{item.subject}</span>
                          <span>{formatCN(item.date)}</span>
                          {item.dueDate && <span>截止 {formatCN(item.dueDate)}</span>}
                          {item.teacherGrade && (
                            <span className="study-grade">{GRADE_LABEL[item.teacherGrade]}</span>
                          )}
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
                            {item.completedImages!.length > 3 && (
                              <span className="study-thumb-more">
                                +{item.completedImages!.length - 3}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                    <div
                      className="study-card-actions"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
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
                          onClick={() => setDetail(item)}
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
            <span className="study-score-count">共 {sortedScores.length} 条成绩</span>
          </div>
          {sortedScores.length === 0 ? (
            <EmptyState
              emoji="📄"
              title="还没有成绩记录"
              hint="可以手动录入，也可以拍一张成绩单让小芽自动识别"
            >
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
                手动录入
              </button>
            </EmptyState>
          ) : (
            <ul className="study-list">
              {sortedScores.map((item) => {
                const rate = Math.round(scoreRate(item) * 100)
                const level = masteryLevel(scoreRate(item))
                return (
                  <li
                    key={item.id}
                    className={`study-card study-score-card tone-${subjectTone(item.subject)}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`查看成绩详情：${item.examName}`}
                    onClick={() => setScoreDetail(item)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        setScoreDetail(item)
                      }
                    }}
                  >
                    <span className="study-subject-emoji">{subjectEmoji(item.subject)}</span>
                    <div className="study-card-info">
                      <div className="study-card-title">
                        <strong>{item.examName}</strong>
                        <span className="study-score-tag">{item.subject}</span>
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
                    <div className="study-score-side">
                      <span
                        className="study-rate-ring"
                        style={{ '--rate': `${rate}%` } as CSSProperties}
                      >
                        <b>{rate}</b>
                        <em>%</em>
                      </span>
                      <span className={`study-rate ${level}`}>{MASTERY_LABEL[level]}</span>
                    </div>
                    <div
                      className="study-card-actions"
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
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
                )
              })}
            </ul>
          )}
        </section>
      )}

      {view === 'stats' && (
        <section className="study-section">
          <StudyWeeklyReportCard report={weekly} />
          <div className="study-filters">
            <div className="study-filter-row">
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
              <span className="study-filter-count">{stats.length} 个学科</span>
            </div>
          </div>

          <StudyKnowledgeHeatmap
            heat={
              statSubject === 'all'
                ? heat
                : buildKnowledgeHeat(cards, { today, subject: statSubject })
            }
            onReview={(target) => setReviewTarget(target)}
          />

          {stats.length === 0 && heat.counts.total === 0 ? (
            <EmptyState
              emoji="🌱"
              title="学情还是空的"
              hint="记录作业和成绩后，这里会自动生成本地学情统计"
            >
              <button
                type="button"
                className="btn btn-secondary small"
                onClick={() => setHomeworkModal({ mode: 'create' })}
              >
                ＋ 记一条作业
              </button>
            </EmptyState>
          ) : (
            <div className="study-stats">
              {stats.map((item) => {
                const tone = subjectTone(item.subject)
                const completion = Math.round(item.completionRate * 100)
                const avg = item.avgScoreRate === null ? null : Math.round(item.avgScoreRate * 100)
                return (
                  <article key={item.subject} className={`study-stat-card tone-${tone}`}>
                    <header className="study-stat-head">
                      <span className="study-stat-emoji">{subjectEmoji(item.subject)}</span>
                      <div className="study-stat-head-text">
                        <strong>{item.subject}</strong>
                        <span>
                          作业 {item.done}/{item.assigned}
                          {avg !== null ? ` · 平均 ${avg}%` : ''}
                        </span>
                      </div>
                      <span className={`study-stat-trend ${item.trend}`}>
                        {item.trend === 'up' ? '↑ 上升' : item.trend === 'down' ? '↓ 回落' : '— 持平'}
                      </span>
                    </header>
                    <div className="study-progress-row">
                      <div className="study-progress">
                        <span style={{ width: `${completion}%` }} />
                      </div>
                      <em>完成率 {completion}%</em>
                    </div>
                    {item.knowledge.length > 0 ? (
                      <ul className="study-knowledge-list">
                        {item.knowledge.map((point) => {
                          const card = cards.find(
                            (entry) => entry.subject === item.subject && entry.name === point.name
                          )
                          const level = masteryLevel(point.mastery)
                          return (
                            <li key={point.name} className="study-knowledge-item">
                              <div className="study-knowledge-head">
                                <span>{point.name}</span>
                                <em className={`study-mastery-tag tone-${MASTERY_TONE[level]}`}>
                                  {MASTERY_LABEL[level]}
                                </em>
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
                                  ↻ 复习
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
                )
              })}
            </div>
          )}
          <p className="study-privacy">
            <span aria-hidden="true">🔒</span> 学情统计完全在本机计算，不会上传到任何服务器。
          </p>
        </section>
      )}

      {homeworkModal && (
        <StudyHomeworkModal
          mode={homeworkModal.mode}
          homework={homeworkModal.item}
          by={mode}
          onSaved={handleHomeworkSaved}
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
      {detail && (
        <StudyHomeworkDetail
          homework={detail}
          insights={data.insights}
          cards={cards}
          by={mode}
          reviewing={reviewingId === detail.id}
          aiReady={aiAvailable(data)}
          onAiReview={() => void runReview(detail, { refresh: true })}
          onAiBrief={() => void runBrief(detail, { refresh: true })}
          onComplete={() => {
            const item = detail
            setDetail(null)
            setHomeworkModal({ mode: 'complete', item })
          }}
          onEdit={() => {
            const item = detail
            setDetail(null)
            setHomeworkModal({ mode: 'edit', item })
          }}
          onUploadReview={() => {
            const item = detail
            setDetail(null)
            setHomeworkModal({ mode: 'review', item })
          }}
          onDelete={() => {
            const item = detail
            setDetail(null)
            removeHomework(item)
          }}
          onPreview={(src, alt) => setPreview({ src, alt })}
          onClose={() => setDetail(null)}
        />
      )}
      {scoreDetail && (
        <StudyScoreDetail
          score={scoreDetail}
          onEdit={() => {
            const item = scoreDetail
            setScoreDetail(null)
            setScoreModal({ item })
          }}
          onDelete={() => {
            const item = scoreDetail
            setScoreDetail(null)
            removeScore(item)
          }}
          onPreview={(src, alt) => setPreview({ src, alt })}
          onClose={() => setScoreDetail(null)}
        />
      )}
      {preview &&
        createPortal(
          <div className="study-lightbox" onMouseDown={() => setPreview(null)}>
            <img src={preview.src} alt={preview.alt} onMouseDown={(e) => e.stopPropagation()} />
            <button
              type="button"
              className="study-lightbox-close"
              onClick={() => setPreview(null)}
              aria-label="关闭图片"
            >
              ✕
            </button>
          </div>,
          document.body
        )}
      {reviewTarget && (
        <Modal
          title="复习知识点"
          subtitle="回想一遍，再选刚才的感觉"
          icon="🌱"
          variant="study"
          onClose={() => setReviewTarget(null)}
        >
          <div className="study-review-point">
            <div className="study-review-point-head">
              <span className="study-subject-emoji">{subjectEmoji(reviewTarget.subject)}</span>
              <div className="study-review-point-text">
                <strong>{reviewTarget.name}</strong>
                <span>
                  {reviewTarget.subject}
                  {reviewTarget.card ? ` · ${dueLabel(reviewTarget.card)}` : ' · 第一次复习'}
                </span>
              </div>
            </div>
            <p className="study-rating-tip">
              先在心里回想一遍这个知识点，再选择刚才的感觉，小芽会据此安排下次复习。
            </p>
            <div className="study-rating-grid">
              {RATING_OPTIONS.map((option) => (
                <button
                  key={option.rating}
                  type="button"
                  className={`study-rating-btn rating-${option.rating}`}
                  onClick={() => reviewKnowledge(reviewTarget, option.rating)}
                >
                  <em aria-hidden="true">{option.emoji}</em>
                  <b>{option.label}</b>
                  <span>{option.hint}</span>
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}
      {profileOpen && (
        <ChildProfileModal child={activeChild} onClose={() => setProfileOpen(false)} />
      )}
    </div>
  )
}
