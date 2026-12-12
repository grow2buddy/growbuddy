import type { AppData, Child } from '../../shared/types'
import { childrenForChannel } from '../../shared/childChannels'
import { STUDY_STAGE_LABELS, STUDY_SUBJECTS } from '../../shared/study'
import type {
  TvStudyHomeworkItem,
  TvStudyPayload,
  TvStudyScoreItem,
  TvStudySubjectStat
} from '../../shared/tv'
import { dateKeyOf } from '../tvcast/board'

const STATUS_LABELS: Record<string, string> = {
  assigned: '待完成',
  done: '已完成',
  reviewed: '已批阅'
}

const GRADE_LABELS: Record<string, string> = {
  excellent: '优',
  good: '良',
  pass: '合格',
  improve: '待改进'
}

const SUBJECT_EMOJI = new Map(STUDY_SUBJECTS.map((item) => [item.name, item.emoji]))

function emojiOf(subject: string): string {
  return SUBJECT_EMOJI.get(subject) ?? '📚'
}

/** 电视端可用的孩子：把在电视上关掉展示的孩子排除掉 */
function tvChildrenOf(data: AppData): Child[] {
  return childrenForChannel(data.children, 'tv')
}

function resolveChild(data: AppData, childId: string | null): Child | undefined {
  const visible = tvChildrenOf(data)
  return (
    (childId ? visible.find((child) => child.id === childId) : undefined) ??
    visible.find((child) => child.id === data.activeChildId) ??
    visible[0]
  )
}

/** 本周一（含）的日期键 */
function weekStartKey(today: Date): string {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const weekday = (start.getDay() + 6) % 7
  start.setDate(start.getDate() - weekday)
  return dateKeyOf(start)
}

function dayKey(value: string | undefined): string {
  return (value ?? '').slice(0, 10)
}

/** 电视「学习」频道：作业清单、学科完成情况、知识点待复习与近期成绩 */
export function buildStudyPayload(data: AppData, childId: string | null): TvStudyPayload | null {
  const child = resolveChild(data, childId)
  if (!child) return null

  const now = new Date()
  const today = dateKeyOf(now)
  const weekStart = weekStartKey(now)
  const monthStart = dateKeyOf(new Date(now.getFullYear(), now.getMonth() - 1, now.getDate()))

  const all = (data.studyHomework ?? []).filter((item) => item.childId === child.id)
  const homework: TvStudyHomeworkItem[] = all
    .slice()
    .sort((a, b) => dayKey(b.date).localeCompare(dayKey(a.date)) || b.at.localeCompare(a.at))
    .slice(0, 8)
    .map((item) => ({
      id: item.id,
      subject: item.subject,
      emoji: emojiOf(item.subject),
      title: item.title,
      status: item.status,
      statusLabel: STATUS_LABELS[item.status] ?? '待完成',
      date: dayKey(item.date),
      dueLabel: item.dueDate ? dayKey(item.dueDate) : '',
      overdue: item.status === 'assigned' && Boolean(item.dueDate) && dayKey(item.dueDate) < today,
      teacherGradeLabel: item.teacherGrade ? GRADE_LABELS[item.teacherGrade] ?? '' : '',
      knowledgePoints: (item.knowledgePoints ?? []).slice(0, 4)
    }))

  const dueDayOf = (item: { date: string; dueDate?: string }): string =>
    dayKey(item.dueDate ?? item.date)
  const doneOf = (status: string): boolean => status === 'done' || status === 'reviewed'

  const todayItems = all.filter((item) => dueDayOf(item) === today)
  const weekItems = all.filter((item) => dayKey(item.date) >= weekStart)
  const monthItems = all.filter((item) => dayKey(item.date) >= monthStart)
  const monthDone = monthItems.filter((item) => doneOf(item.status)).length

  const subjectMap = new Map<string, TvStudySubjectStat>()
  for (const item of monthItems) {
    const entry = subjectMap.get(item.subject) ?? {
      subject: item.subject,
      emoji: emojiOf(item.subject),
      total: 0,
      done: 0
    }
    entry.total += 1
    if (doneOf(item.status)) entry.done += 1
    subjectMap.set(item.subject, entry)
  }
  const subjects = [...subjectMap.values()].sort(
    (a, b) => b.total - a.total || a.subject.localeCompare(b.subject)
  )

  const scoresSource = (data.studyScores ?? []).filter((item) => item.childId === child.id)
  const scores: TvStudyScoreItem[] = scoresSource
    .slice()
    .sort((a, b) => dayKey(b.date).localeCompare(dayKey(a.date)))
    .slice(0, 5)
    .map((item) => ({
      id: item.id,
      subject: item.subject,
      emoji: emojiOf(item.subject),
      examName: item.examName,
      date: dayKey(item.date),
      score: item.score,
      fullScore: item.fullScore,
      rankLabel:
        item.rank && item.classSize
          ? `班级 ${item.rank}/${item.classSize}`
          : item.rank
            ? `班级第 ${item.rank}`
            : ''
    }))

  const reviewDue = (data.studyKnowledge ?? []).filter(
    (card) => card.childId === child.id && dayKey(card.due) <= today
  ).length

  const latest = scoresSource
    .slice()
    .sort((a, b) => dayKey(b.date).localeCompare(dayKey(a.date)))[0]

  return {
    child: {
      id: child.id,
      name: child.name,
      avatar: child.avatar,
      color: child.color,
      stageLabel: STUDY_STAGE_LABELS[child.stage ?? 'lower'] ?? '小学低年级'
    },
    children: tvChildrenOf(data).map((item) => ({
      id: item.id,
      name: item.name,
      avatar: item.avatar
    })),
    todayLabel: today,
    stats: {
      todayTotal: todayItems.length,
      todayDone: todayItems.filter((item) => doneOf(item.status)).length,
      weekTotal: weekItems.length,
      weekDone: weekItems.filter((item) => doneOf(item.status)).length,
      pending: all.filter((item) => item.status === 'assigned').length,
      overdue: all.filter(
        (item) => item.status === 'assigned' && Boolean(item.dueDate) && dayKey(item.dueDate) < today
      ).length,
      reviewDue,
      monthRate: monthItems.length
        ? Math.round((monthDone / monthItems.length) * 100)
        : null,
      ...(latest
        ? {
            lastScore: {
              subject: latest.subject,
              score: latest.score,
              fullScore: latest.fullScore,
              date: dayKey(latest.date)
            }
          }
        : {})
    },
    homework,
    subjects,
    scores
  }
}