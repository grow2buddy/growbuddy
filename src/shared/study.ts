import type { ChildStage } from './epic'
import type { ChildGrade, WorkImage } from './types'

export interface StudySubjectOption {
  name: string
  emoji: string
  stages: ChildStage[]
}

/** 学科用中文名直接入库（便于自定义），这里只做选择建议 */
export const STUDY_SUBJECTS: StudySubjectOption[] = [
  { name: '语文', emoji: '📖', stages: ['lower', 'middle', 'upper', 'junior'] },
  { name: '数学', emoji: '🔢', stages: ['lower', 'middle', 'upper', 'junior'] },
  { name: '英语', emoji: '🔤', stages: ['lower', 'middle', 'upper', 'junior'] },
  { name: '科学', emoji: '🔬', stages: ['lower', 'middle', 'upper'] },
  { name: '道德与法治', emoji: '⚖️', stages: ['lower', 'middle', 'upper'] },
  { name: '历史', emoji: '🏛️', stages: ['upper', 'junior'] },
  { name: '地理', emoji: '🌏', stages: ['upper', 'junior'] },
  { name: '生物', emoji: '🧬', stages: ['junior'] },
  { name: '物理', emoji: '⚡', stages: ['junior'] },
  { name: '化学', emoji: '🧪', stages: ['junior'] },
  { name: '信息科技', emoji: '💻', stages: ['middle', 'upper', 'junior'] },
  { name: '音乐', emoji: '🎵', stages: ['lower', 'middle', 'upper', 'junior'] },
  { name: '美术', emoji: '🎨', stages: ['lower', 'middle', 'upper', 'junior'] },
  { name: '体育', emoji: '🏃', stages: ['lower', 'middle', 'upper', 'junior'] },
  { name: '劳动', emoji: '🧹', stages: ['lower', 'middle', 'upper', 'junior'] }
]

export const STUDY_STAGE_LABELS: Record<ChildStage, string> = {
  lower: '小学低年级',
  middle: '小学中年级',
  upper: '小学高年级',
  junior: '初中'
}

export const CHILD_GRADE_LABELS: Record<ChildGrade, string> = {
  1: '一年级',
  2: '二年级',
  3: '三年级',
  4: '四年级',
  5: '五年级',
  6: '六年级',
  7: '初一',
  8: '初二',
  9: '初三'
}

/** 年级 → 学段：一/二年级为低年级，三/四年级中年级，五/六年级高年级，七至九年级初中 */
export function stageFromGrade(grade: ChildGrade | null | undefined): ChildStage | null {
  if (!grade || grade < 1 || grade > 9) return null
  if (grade <= 2) return 'lower'
  if (grade <= 4) return 'middle'
  if (grade <= 6) return 'upper'
  return 'junior'
}

/** 按「6 岁上一年级」估算年级；学龄前返回 null */
export function gradeFromAge(age: number | null): ChildGrade | null {
  if (age === null || !Number.isFinite(age)) return null
  const grade = age - 5
  if (grade < 1) return null
  return Math.min(9, grade) as ChildGrade
}

/** 由生日（YYYY-MM-DD）计算周岁；没有填写或格式不对时返回 null */
export function ageFromBirthday(birthday: string | undefined, today: string): number | null {
  if (!birthday) return null
  const birth = birthday.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null
  const [birthYear, birthMonth, birthDay] = birth.split('-').map(Number)
  const [todayYear, todayMonth, todayDay] = today.slice(0, 10).split('-').map(Number)
  if (!birthYear || !todayYear) return null
  let age = todayYear - birthYear
  if (todayMonth < birthMonth || (todayMonth === birthMonth && todayDay < birthDay)) age -= 1
  if (age < 0 || age > 120) return null
  return age
}

export interface ChildStageInfo {
  /** 可用于匹配学科的学段；null 表示信息不足 */
  stage: ChildStage | null
  /** 年级；由生日推算时是估算值 */
  grade: ChildGrade | null
  /** 周岁 */
  age: number | null
  /** grade=填写的年级，birthday=按生日推算，stage=沿用旧档案学段 */
  source: 'grade' | 'birthday' | 'stage' | null
}

/** 解析孩子档案对应的学段：优先年级，其次生日推算，最后沿用档案里已有的学段 */
export function resolveChildStage(
  child: { stage?: ChildStage | null; grade?: ChildGrade | null; birthday?: string },
  today: string
): ChildStageInfo {
  const age = ageFromBirthday(child.birthday, today)
  if (child.grade) {
    return { stage: stageFromGrade(child.grade), grade: child.grade, age, source: 'grade' }
  }
  const estimated = gradeFromAge(age)
  if (estimated) {
    return { stage: stageFromGrade(estimated), grade: estimated, age, source: 'birthday' }
  }
  if (child.stage) {
    return { stage: child.stage, grade: null, age, source: 'stage' }
  }
  return { stage: null, grade: null, age, source: null }
}

export type StudyHomeworkStatus = 'assigned' | 'done' | 'reviewed'
export type StudyTeacherGrade = 'excellent' | 'good' | 'pass' | 'improve'

/** 知识点复习评分，与 ts-fsrs 的 Rating 一一对应 */
export type StudyRating = 'again' | 'hard' | 'good' | 'easy'

export interface StudyHomework {
  id: string
  childId: string
  stage: ChildStage
  /** 学科中文名，允许自定义 */
  subject: string
  title: string
  /** 作业要求/题目文字 */
  content?: string
  /** 拍照录入的题目或老师布置，最多 3 张 */
  assignedImages?: WorkImage[]
  /** 布置日期 YYYY-MM-DD */
  date: string
  dueDate?: string
  status: StudyHomeworkStatus
  completedAt?: string
  completedNote?: string
  /** 完成后拍照记录，最多 3 张 */
  completedImages?: WorkImage[]
  /** 老师批阅照片，最多 3 张 */
  teacherImages?: WorkImage[]
  teacherNote?: string
  teacherGrade?: StudyTeacherGrade
  /** 知识点标签，最多 8 个 */
  knowledgePoints?: string[]
  at: string
  by: 'child' | 'parent'
  createdAt: string
  updatedAt: string
}

export interface StudyScore {
  id: string
  childId: string
  stage: ChildStage
  subject: string
  examName: string
  date: string
  score: number
  fullScore: number
  rank?: number
  classSize?: number
  /** 成绩单照片，最多 3 张 */
  images?: WorkImage[]
  knowledgePoints?: string[]
  note?: string
  at: string
  by: 'child' | 'parent'
  createdAt: string
  updatedAt: string
}

/**
 * 知识点记忆卡片：字段与 ts-fsrs Card 对齐，时间为 ISO 字符串。
 * 掌握度与下次复习时间由 ts-fsrs 调度，页面与 store 不直接依赖库细节。
 */
export interface StudyKnowledgeCard {
  id: string
  childId: string
  subject: string
  name: string
  /** 下次复习时间 ISO */
  due: string
  stability: number
  difficulty: number
  elapsedDays: number
  scheduledDays: number
  reps: number
  lapses: number
  /** 0=New 1=Learning 2=Review 3=Relearning */
  state: number
  /** 上次复习时间 ISO */
  lastReview: string
  createdAt: string
  updatedAt: string
}

/** 知识点名称去重与长度清洗：最多 8 个，单个 ≤16 字 */
export function normalizeKnowledgePoints(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of input) {
    if (typeof item !== 'string') continue
    const name = item.trim().slice(0, 16)
    if (!name || seen.has(name)) continue
    seen.add(name)
    result.push(name)
    if (result.length >= 8) break
  }
  return result
}
