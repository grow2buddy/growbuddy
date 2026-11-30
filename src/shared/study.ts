import type { ChildStage } from './epic'
import type { WorkImage } from './types'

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
