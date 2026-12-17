/**
 * 学习周报：把一周的作业、成绩、复习摊成一张家长看得懂的卡。
 *
 * 全部本地计算、可复现（同一天同一份数据永远得到同一段话），
 * AI 只负责在别处换措辞，这里不生成也不敢生成没算过的数字。
 */
import type { StudyHomework, StudyKnowledgeCard, StudyScore } from './study'
import { homeworkOf, knowledgeOf, scoresOf, scoreRate } from './study-logic'
import { addDays, localDayKey, startOfWeek } from './date'
import { buildKnowledgeHeat } from './study-knowledge'

export interface StudyReportSubject {
  subject: string
  assigned: number
  done: number
  /** 0–1 */
  completionRate: number
  /** 本周平均得分率 0–1；没有成绩时为 null */
  avgScoreRate: number | null
  /** 相对上周的变化（-1–1）；没有可比数据时为 null */
  scoreDelta: number | null
  /** 同比回落的薄弱知识点名，最多 3 个 */
  weakPoints: string[]
}

export interface StudyWeeklyReport {
  childId: string
  weekStart: string
  weekEnd: string
  prevStart: string
  prevEnd: string
  homework: {
    assigned: number
    done: number
    /** 0–1 */
    completionRate: number
    /** 布置在更早、到周末仍没完成的条数 */
    overdue: number
    /** 本周有作业的天数 */
    activeDays: number
  }
  scores: {
    count: number
    avgRate: number | null
    delta: number | null
    best: { subject: string; rate: number } | null
    worst: { subject: string; rate: number } | null
  }
  review: {
    /** 本周复习过的知识点数（按卡片 lastReview 落在本周统计） */
    reps: number
    /** 到周末仍待复习的知识点组数 */
    dueGroups: number
    /** 扎实 / 基本掌握 / 待巩固 的知识点组数 */
    solid: number
    ok: number
    weak: number
  }
  subjects: StudyReportSubject[]
  /** 一句话焦点建议；数据太少时为 null */
  focus: { tone: 'great' | 'steady' | 'cautious'; title: string; detail: string } | null
  /** 值得说一句的亮点，最多 2 条 */
  highlights: string[]
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function inRange(date: string | undefined, start: string, end: string): boolean {
  if (!date) return false
  return date >= start && date <= end
}

/** 本周与上周的日期边界（周一为一周起点） */
export function weekWindow(anchor: string): {
  weekStart: string
  weekEnd: string
  prevStart: string
  prevEnd: string
} {
  const weekStart = startOfWeek(anchor)
  const weekEnd = addDays(weekStart, 6)
  return {
    weekStart,
    weekEnd,
    prevStart: addDays(weekStart, -7),
    prevEnd: addDays(weekStart, -1)
  }
}

function weakPointsOf(
  homework: StudyHomework[],
  cards: StudyKnowledgeCard[],
  subject: string
): string[] {
  const names: string[] = []
  const push = (name: string) => {
    if (!names.includes(name) && names.length < 3) names.push(name)
  }
  const subjectCards = cards.filter((card) => card.subject === subject)
  for (const card of subjectCards) {
    if (card.lapses > 0 && card.stability < 10) push(card.name)
  }
  for (const item of homework) {
    if (item.subject !== subject) continue
    if (item.status === 'assigned' && item.knowledgePoints?.length) {
      item.knowledgePoints.forEach(push)
    }
  }
  return names
}

/**
 * 生成学习周报。
 * @param input 全量学习数据（内部按孩子过滤）
 * @param childId 孩子 id
 * @param anchor 周内任意一天，决定统计哪一周
 */
export function buildStudyWeeklyReport(
  input: {
    homework?: StudyHomework[]
    scores?: StudyScore[]
    knowledge?: StudyKnowledgeCard[]
  },
  childId: string,
  anchor: string
): StudyWeeklyReport {
  const { weekStart, weekEnd, prevStart, prevEnd } = weekWindow(anchor)
  const homework = homeworkOf(input.homework, childId)
  const scores = scoresOf(input.scores, childId)
  const cards = knowledgeOf(input.knowledge, childId)

  const weekHomework = homework.filter((item) => inRange(item.date, weekStart, weekEnd))
  const weekScores = scores.filter((item) => inRange(item.date, weekStart, weekEnd))
  const prevScores = scores.filter((item) => inRange(item.date, prevStart, prevEnd))

  const done = weekHomework.filter((item) => item.status !== 'assigned').length
  const assigned = weekHomework.length
  const overdue = homework.filter(
    (item) => item.status === 'assigned' && Boolean(item.date) && item.date < weekStart
  ).length
  const activeDays = new Set(weekHomework.map((item) => item.date)).size

  const weekRates = weekScores.map(scoreRate)
  const prevRates = prevScores.map(scoreRate)
  const avgRate = mean(weekRates)
  const prevAvg = mean(prevRates)
  const delta = avgRate !== null && prevAvg !== null ? avgRate - prevAvg : null

  const best = weekScores.reduce<{ subject: string; rate: number } | null>((current, item) => {
    const rate = scoreRate(item)
    if (!current || rate > current.rate) return { subject: item.subject, rate }
    return current
  }, null)
  const worst = weekScores.reduce<{ subject: string; rate: number } | null>((current, item) => {
    const rate = scoreRate(item)
    if (!current || rate < current.rate) return { subject: item.subject, rate }
    return current
  }, null)

  const heat = buildKnowledgeHeat(cards, { today: weekEnd })
  const reps = cards.filter((card) =>
    inRange(card.lastReview ? localDayKey(card.lastReview) : '', weekStart, weekEnd)
  ).length
  const dueGroups = heat.subjects.reduce(
    (sum, subject) => sum + subject.groups.filter((group) => group.dueCount > 0).length,
    0
  )

  const subjectNames: string[] = []
  const ensure = (subject: string) => {
    if (subject && !subjectNames.includes(subject)) subjectNames.push(subject)
  }
  weekHomework.forEach((item) => ensure(item.subject))
  weekScores.forEach((item) => ensure(item.subject))

  const subjects: StudyReportSubject[] = subjectNames.map((subject) => {
    const subjectWeek = weekHomework.filter((item) => item.subject === subject)
    const subjectDone = subjectWeek.filter((item) => item.status !== 'assigned').length
    const subjectRates = weekScores.filter((item) => item.subject === subject).map(scoreRate)
    const subjectPrevRates = prevScores
      .filter((item) => item.subject === subject)
      .map(scoreRate)
    const subjectAvg = mean(subjectRates)
    const subjectPrevAvg = mean(subjectPrevRates)
    return {
      subject,
      assigned: subjectWeek.length,
      done: subjectDone,
      completionRate: subjectWeek.length > 0 ? subjectDone / subjectWeek.length : 0,
      avgScoreRate: subjectAvg,
      scoreDelta:
        subjectAvg !== null && subjectPrevAvg !== null ? subjectAvg - subjectPrevAvg : null,
      weakPoints: weakPointsOf(weekHomework, cards, subject)
    }
  })
  subjects.sort((a, b) => {
    if (b.completionRate !== a.completionRate) return a.completionRate - b.completionRate
    return b.assigned - a.assigned
  })

  const focus = buildFocus({
    assigned,
    done,
    overdue,
    dueGroups,
    delta,
    subjects
  })
  const highlights = buildHighlights({
    assigned,
    done,
    overdue,
    best,
    delta,
    reps,
    weekScores: weekScores.length
  })

  return {
    childId,
    weekStart,
    weekEnd,
    prevStart,
    prevEnd,
    homework: {
      assigned,
      done,
      completionRate: assigned > 0 ? done / assigned : 0,
      overdue,
      activeDays
    },
    scores: {
      count: weekScores.length,
      avgRate,
      delta,
      best,
      worst
    },
    review: {
      reps,
      dueGroups,
      solid: heat.counts.solid,
      ok: heat.counts.ok,
      weak: heat.counts.weak
    },
    subjects,
    focus,
    highlights
  }
}

/** 焦点建议：只挑一件最该盯的事，按「逾期 > 完成率 > 成绩回落 > 复习积压」排序 */
function buildFocus(input: {
  assigned: number
  done: number
  overdue: number
  dueGroups: number
  delta: number | null
  subjects: StudyReportSubject[]
}): StudyWeeklyReport['focus'] {
  const { assigned, done, overdue, dueGroups, delta, subjects } = input
  if (assigned === 0 && delta === null && dueGroups === 0 && overdue === 0) return null

  if (overdue >= 2) {
    const names = subjects
      .filter((item) => item.assigned > 0)
      .slice(0, 2)
      .map((item) => item.subject)
    return {
      tone: 'cautious',
      title: `先补 ${overdue} 条逾期作业`,
      detail: names.length
        ? `本周先把积压清掉，${names.join('、')}的节奏就能跟上。`
        : '本周先把积压清掉，再去开新的。'
    }
  }

  const lowest = subjects.filter((item) => item.assigned > 0).sort((a, b) => a.completionRate - b.completionRate)[0]
  if (lowest && assigned >= 3 && lowest.completionRate < 0.8) {
    const missing = lowest.assigned - lowest.done
    return {
      tone: 'cautious',
      title: `盯一下${lowest.subject}的完成`,
      detail:
        missing === 1
          ? `这周${lowest.subject}还有 1 条没过手，先陪他把这条做完，比多刷题有用。`
          : `这周${lowest.subject}还有 ${missing} 条没过手，先陪他一条条清掉，比多刷题有用。`
    }
  }

  const drop = subjects
    .filter((item) => item.scoreDelta !== null && item.scoreDelta <= -0.05)
    .sort((a, b) => (a.scoreDelta ?? 0) - (b.scoreDelta ?? 0))[0]
  if (drop) {
    return {
      tone: 'steady',
      title: `${drop.subject}这次有点回落`,
      detail: `比上周低了约 ${Math.round(Math.abs(drop.scoreDelta ?? 0) * 100)} 个百分点，翻一下这周的错题，看是哪一类没吃透。`
    }
  }

  if (dueGroups >= 5) {
    return {
      tone: 'steady',
      title: `有 ${dueGroups} 个知识点该复习了`,
      detail: '一天复习三四个就够，别攒到周末一次补。'
    }
  }

  if (delta !== null && delta >= 0.05) {
    return {
      tone: 'great',
      title: '这周比上周更稳',
      detail: `平均得分率涨了约 ${Math.round(delta * 100)} 个百分点，保持现在的节奏就好。`
    }
  }

  if (assigned > 0 && done === assigned) {
    return {
      tone: 'great',
      title: '这周的作业全清了',
      detail: '完成节奏很稳，可以把省下来的时间留一点给复习。'
    }
  }

  return {
    tone: 'steady',
    title: '保持现在的节奏',
    detail: assigned > 0 ? '完成情况正常，下周继续按天推进就行。' : '这周没有新作业，复习一下旧知识点就好。'
  }
}

function buildHighlights(input: {
  assigned: number
  done: number
  overdue: number
  best: { subject: string; rate: number } | null
  delta: number | null
  reps: number
  weekScores: number
}): string[] {
  const highlights: string[] = []
  if (input.assigned > 0 && input.done === input.assigned && input.overdue === 0) {
    highlights.push(`${input.assigned} 条作业全部完成，没有逾期`)
  }
  if (input.delta !== null && input.delta >= 0.05) {
    highlights.push(`平均得分率比上周高 ${Math.round(input.delta * 100)} 个百分点`)
  }
  if (input.best && input.best.rate >= 0.9) {
    highlights.push(`${input.best.subject}拿到 ${Math.round(input.best.rate * 100)}%，这次状态很好`)
  }
  if (input.reps >= 5) {
    highlights.push(`这周复习了 ${input.reps} 个知识点`)
  }
  return highlights.slice(0, 2)
}
