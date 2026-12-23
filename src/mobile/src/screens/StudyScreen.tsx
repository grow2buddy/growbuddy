import { useEffect, useMemo, useRef, useState } from 'react'
import type { Insight, WorkImage } from '@shared/types'
import type { ChildStage } from '@shared/epic'
import { localDayKey, weekdayShort } from '@shared/date'
import {
  STUDY_STAGE_LABELS,
  normalizeKnowledgePoints,
  type StudyHomework,
  type StudyHomeworkStatus,
  type StudyRating
} from '@shared/study'
import { studyActionsOf, type StudyHomeworkReviewResult } from '@shared/ai/study'
import {
  homeworkDayStats,
  homeworkInPeriod,
  homeworkMonthCalendar,
  homeworkOf,
  homeworkPeriod,
  masteryLevel,
  periodCompactLabel,
  periodHomeworkStats,
  periodLabel,
  resolveChildStage,
  shiftHomeworkPeriod,
  stageLabelOf,
  subjectEmoji,
  subjectsForStage,
  summarizeStudy,
  weekHomeworkStats,
  type HomeworkDayStat,
  type HomeworkTimeView,
  type MasteryLevel
} from '@shared/study-logic'
import Sheet from '../components/Sheet'
import PhotoPicker from '../components/PhotoPicker'
import EmptyState from '../components/EmptyState'
import ConnectionBadge from '../components/ConnectionBadge'
import ChildSwitch from '../components/ChildSwitch'
import MobileDailyQuote from '../components/MobileDailyQuote'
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
          return (
            <button
              key={day.date}
              type="button"
              className={`study-month-day ${state}${day.date === today ? ' today' : ''}${
                day.date === activeDate ? ' active' : ''
              }${day.date > today ? ' future' : ''}`}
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
  const [timeView, setTimeView] = useState<HomeworkTimeView>('all')
  const [periodAnchor, setPeriodAnchor] = useState(today)

  const [createOpen, setCreateOpen] = useState(false)
  const [filterOpen, setFilterOpen] = useState(false)
  /** 列表末尾的「记一条作业」露出来时就不必再飘一个按钮，避免同屏三个入口 */
  const addBlockRef = useRef<HTMLButtonElement | null>(null)
  const [fabVisible, setFabVisible] = useState(false)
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

  const period = useMemo(
    () => homeworkPeriod(timeView, periodAnchor),
    [timeView, periodAnchor]
  )
  const periodItems = useMemo(() => homeworkInPeriod(homework, period), [homework, period])
  const periodStats = useMemo(
    () => periodHomeworkStats(homework, period),
    [homework, period]
  )
  const currentPeriod = homeworkPeriod(timeView, today)
  const isCurrentPeriod = timeView !== 'all' && period.key === currentPeriod.key

  const filteredHomework = useMemo(() => {
    return periodItems
      .filter((item) => (statusFilter === 'all' ? true : item.status === statusFilter))
      .filter((item) => (subjectFilter === 'all' ? true : item.subject === subjectFilter))
      .sort((a, b) => (a.date === b.date ? b.at.localeCompare(a.at) : b.date.localeCompare(a.date)))
  }, [periodItems, statusFilter, subjectFilter])

  const boardHomework = useMemo(
    () =>
      homework
        .filter((item) => (statusFilter === 'all' ? true : item.status === statusFilter))
        .filter((item) => (subjectFilter === 'all' ? true : item.subject === subjectFilter)),
    [homework, statusFilter, subjectFilter]
  )
  const boardWeek = useMemo(() => homeworkPeriod('week', periodAnchor), [periodAnchor])
  const weekDayStats = useMemo(
    () => homeworkDayStats(boardHomework, boardWeek.start, boardWeek.end),
    [boardHomework, boardWeek]
  )
  const monthCalendar = useMemo(
    () => (timeView === 'month' ? homeworkMonthCalendar(periodAnchor) : null),
    [timeView, periodAnchor]
  )
  const monthDayStats = useMemo(
    () => (monthCalendar ? homeworkDayStats(boardHomework, monthCalendar.start, monthCalendar.end) : []),
    [boardHomework, monthCalendar]
  )

  if (!parts || !childId) {
    return (
      <div className="screen">
        <EmptyState emoji="⏳" title="正在准备数据" />
      </div>
    )
  }

  const pct = (value: number | null | undefined) =>
    value == null ? 0 : Math.round(Math.max(0, Math.min(1, value)) * 100)

  const selectDay = (date: string) => {
    setView('homework')
    setTimeView('day')
    setPeriodAnchor(date)
  }

  /** 记作业：在学情页也能直接记，先回到作业页再开弹层 */
  const openCreate = () => {
    setView('homework')
    setCreateOpen(true)
  }

  const filterActive = statusFilter !== 'all' || subjectFilter !== 'all'
  const filterSummary =
    [statusFilter === 'all' ? '' : STATUS_LABELS[statusFilter], subjectFilter === 'all' ? '' : subjectFilter]
      .filter(Boolean)
      .join(' · ') || '筛选'

  useEffect(() => {
    const node = addBlockRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setFabVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => setFabVisible(!entry.isIntersecting),
      { rootMargin: '0px 0px -48px 0px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [view, filteredHomework.length])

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

      <MobileDailyQuote childId={childId} slot={0} />

      <div className="study-action-row">
        <div className="study-segmented segmented">
          <button type="button" className={view === 'homework' ? 'active' : ''} onClick={() => setView('homework')}>
            📚 作业
          </button>
          <button type="button" className={view === 'stats' ? 'active' : ''} onClick={() => setView('stats')}>
            📈 学情
          </button>
        </div>
        <button type="button" className="study-add-top" onClick={openCreate}>
          <span aria-hidden="true">＋</span>
          记作业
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
            <div className="study-view-line">
              <div className="chip-row scroll study-view-row" role="group" aria-label="作业时间视图">
                {TIME_VIEWS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`chip ${timeView === option.value ? 'active' : ''}`}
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
              <button
                type="button"
                className={`study-filter-btn ${filterActive ? 'on' : ''}`}
                onClick={() => setFilterOpen(true)}
                aria-label={filterActive ? `筛选：${filterSummary}` : '筛选作业'}
              >
                <span aria-hidden="true">☰</span>
                <em>{filterSummary}</em>
              </button>
            </div>

            {timeView !== 'all' && (
              <div className="study-period-bar">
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
                    {periodCompactLabel(period)} · 已完成 {periodStats.done} 条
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
              title={
                homework.length
                  ? statusFilter !== 'all' || subjectFilter !== 'all'
                    ? '没有符合条件的作业'
                    : timeView === 'day'
                      ? '这一天没有作业'
                      : '这个周期还没有作业'
                  : '还没有作业'
              }
              hint={
                homework.length
                  ? statusFilter !== 'all' || subjectFilter !== 'all'
                    ? '换个筛选条件或时间范围看看'
                    : timeView === 'day'
                      ? '点上面的日历换一天看看'
                      : '往前翻一翻时间范围，或者点下面的「记一条作业」'
                  : '点下面的「记一条作业」，或者页头的「＋ 记作业」'
              }
            />
          )}

          <button type="button" className="study-add-block" ref={addBlockRef} onClick={openCreate}>
            <span className="study-add-plus" aria-hidden="true">
              ＋
            </span>
            <span className="study-add-text">
              <strong>记一条作业</strong>
              <small>今天的、明天的，顺手就能记下</small>
            </span>
            <span className="study-add-arrow" aria-hidden="true">
              ›
            </span>
          </button>

          <button
            type="button"
            className={`study-fab ${fabVisible ? 'show' : ''}`}
            onClick={openCreate}
            aria-label="记作业"
            tabIndex={fabVisible ? 0 : -1}
          >
            <span aria-hidden="true">＋</span>
            记作业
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

      <Sheet open={filterOpen} title="筛选作业" onClose={() => setFilterOpen(false)}>
        <div className="study-filter-sheet">
          <p className="study-filter-label">完成状态</p>
          <div className="chip-row wrap">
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
            <>
              <p className="study-filter-label">学科</p>
              <div className="chip-row wrap">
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
            </>
          )}

          <div className="study-filter-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setStatusFilter('all')
                setSubjectFilter('all')
              }}
            >
              清空筛选
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setFilterOpen(false)}>
              看结果
            </button>
          </div>
        </div>
      </Sheet>

      <CreateHomeworkSheet
        open={createOpen}
        stage={childStage}
        defaultDate={timeView === 'day' ? period.start : today}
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
  defaultDate,
  onClose,
  onSaved
}: {
  open: boolean
  stage: ChildStage
  /** 布置日期初值：按天视图取正在看的那天，其余视图取今天 */
  defaultDate: string
  onClose: () => void
  onSaved: () => void
}) {
  const [formStage, setFormStage] = useState<ChildStage>(stage)
  const [date, setDate] = useState(defaultDate || todayKey())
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
      setDate(defaultDate || todayKey())
      setDueDate('')
      setSubject('')
      setCustomSubject('')
      setTitle('')
      setContent('')
      setImages([])
      setError(null)
    }
  }, [open, stage, defaultDate])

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
  const actions = studyActionsOf(review)

  const photos =
    target.status !== 'assigned'
      ? (target.completedImages ?? [])
      : (target.assignedImages ?? [])
  const photoTitle = target.status !== 'assigned' ? '完成照片' : '题目照片'
  const emptyReviewHint =
    target.status === 'assigned'
      ? '完成作业后，电脑会自动点评，结果会同步到这里。'
      : '电脑端开启 AI 后会自动点评这份作业，结果同步到这里；也可以稍等或在电脑上手动重试。'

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
            {(actions.explain || actions.drills.length > 0) && (
              <div className="hd-review-actions">
                {actions.explain && (
                  <div className="hd-review-explain">
                    <span aria-hidden="true">💡</span>
                    <p>{actions.explain}</p>
                  </div>
                )}
                {actions.drills.length > 0 && (
                  <div className="hd-review-drills">
                    <p className="hd-review-group-title">
                      <span aria-hidden="true">🎲</span> 口头练习
                      <small>3 分钟，不用纸笔</small>
                    </p>
                    <ol>
                      {actions.drills.map((item, index) => (
                        <li key={`drill-${index}`}>{item}</li>
                      ))}
                    </ol>
                  </div>
                )}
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
