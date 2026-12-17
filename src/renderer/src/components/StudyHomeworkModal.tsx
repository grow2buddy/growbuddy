import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChildStage } from '@shared/epic'
import {
  STUDY_STAGE_LABELS,
  STUDY_SUBJECTS,
  type StudyHomework,
  type StudyTeacherGrade
} from '@shared/study'
import {
  MAX_REPEAT_DAYS,
  recentHomeworkTemplates,
  repeatHomeworkDates,
  repeatLabel,
  shiftRepeatDueDate
} from '@shared/study-template'
import type { WorkImage } from '@shared/types'
import { useApp } from '../store'
import { nowISO, todayKey, uid } from '../lib/date'
import { prepareImage, persistWorkImage, workImageSrc, type PreparedImage } from '../lib/image'
import { resolveChildStage, subjectEmoji, subjectsForStage } from '../lib/study'
import { useDictation } from '../lib/useDictation'
import { aiAvailable } from '../lib/assistant/engine'
import CameraCapture from './CameraCapture'
import Modal from './Modal'

const MAX_IMAGES = 3

/** 连续布置的快捷档位：多数作业是按天连布的，给三个常用值就够了 */
const REPEAT_OPTIONS = [1, 3, 5, 7]

function appendDictation(current: string, text: string, max: number): string {
  const clean = text.trim()
  if (!clean) return current
  const base = current.trim()
  if (!base) return clean.slice(0, max)
  return `${base}${clean}`.slice(0, max)
}

const GRADE_LABEL: Record<StudyTeacherGrade, string> = {
  excellent: '优',
  good: '良',
  pass: '合格',
  improve: '待改进'
}

type ImageTarget = 'assigned' | 'completed' | 'teacher'

interface Props {
  mode: 'create' | 'edit' | 'complete' | 'review'
  homework?: StudyHomework
  by?: 'child' | 'parent'
  onClose: () => void
  /** 保存成功回调：用于自动触发 AI 解读/点评并打开详情 */
  onSaved?: (record: StudyHomework, mode: 'create' | 'edit' | 'complete' | 'review') => void
}

export default function StudyHomeworkModal({ mode, homework, by = 'child', onClose, onSaved }: Props) {
  const { data, activeChild, actions } = useApp()
  const child = data?.children.find((item) => item.id === homework?.childId) ?? activeChild
  const childStage = child ? resolveChildStage(child, todayKey()).stage : null
  const [stage, setStage] = useState<ChildStage>(homework?.stage ?? childStage ?? 'lower')
  const [subject, setSubject] = useState(homework?.subject ?? '')
  const [customSubject, setCustomSubject] = useState('')
  const [title, setTitle] = useState(homework?.title ?? '')
  const [content, setContent] = useState(homework?.content ?? '')
  const [date, setDate] = useState(homework?.date ?? todayKey())
  const [dueDate, setDueDate] = useState(homework?.dueDate ?? '')
  const [assignedExisting, setAssignedExisting] = useState<WorkImage[]>(
    homework?.assignedImages ?? []
  )
  const [assignedNew, setAssignedNew] = useState<PreparedImage[]>([])
  const [completedNote, setCompletedNote] = useState(homework?.completedNote ?? '')
  const [completedExisting, setCompletedExisting] = useState<WorkImage[]>(
    homework?.completedImages ?? []
  )
  const [completedNew, setCompletedNew] = useState<PreparedImage[]>([])
  const [knowledgePoints, setKnowledgePoints] = useState<string[]>(
    homework?.knowledgePoints ?? []
  )
  const [pointInput, setPointInput] = useState('')
  const [teacherExisting, setTeacherExisting] = useState<WorkImage[]>(
    homework?.teacherImages ?? []
  )
  const [teacherNew, setTeacherNew] = useState<PreparedImage[]>([])
  const [teacherNote, setTeacherNote] = useState(homework?.teacherNote ?? '')
  const [teacherGrade, setTeacherGrade] = useState<StudyTeacherGrade | ''>(
    homework?.teacherGrade ?? ''
  )
  const [alsoCheckin, setAlsoCheckin] = useState(true)
  const [repeatDays, setRepeatDays] = useState(1)
  const [cameraTarget, setCameraTarget] = useState<ImageTarget | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const pendingTarget = useRef<ImageTarget>('assigned')

  const subjectOptions = subjectsForStage(stage)
  const chosenSubject = subject || subjectOptions[0]?.name || '语文'
  const total = (existing: WorkImage[], fresh: PreparedImage[]) => existing.length + fresh.length

  const templates = useMemo(
    () =>
      data
        ? recentHomeworkTemplates(data.studyHomework, child?.id ?? '', {
            subject: chosenSubject,
            limit: 4
          })
        : [],
    [data, child?.id, chosenSubject]
  )

  const applyTemplate = (template: (typeof templates)[number]) => {
    if (template.subject) {
      setSubject(template.subject)
      setCustomSubject('')
    }
    setTitle(template.title)
    if (template.content) setContent(template.content)
    if (template.knowledgePoints.length > 0) setKnowledgePoints(template.knowledgePoints.slice(0, 8))
    setError('')
  }

  // 语音输入：只说一遍就能填进标题/要求，省掉每天手打同一句话
  const titleDictation = useDictation({
    onText: (text) => setTitle((current) => appendDictation(current, text, 40))
  })
  const contentDictation = useDictation({
    onText: (text) => setContent((current) => appendDictation(current, text, 2000))
  })

  const addFiles = async (target: ImageTarget, files: File[]) => {
    if (files.length === 0) return
    const existingCount =
      target === 'assigned'
        ? total(assignedExisting, assignedNew)
        : target === 'completed'
          ? total(completedExisting, completedNew)
          : total(teacherExisting, teacherNew)
    const remaining = MAX_IMAGES - existingCount
    if (remaining <= 0) {
      setError('每组最多 3 张图片，先移除一张再添加吧')
      return
    }
    setBusy(true)
    try {
      const prepared: PreparedImage[] = []
      for (const file of files.slice(0, remaining)) prepared.push(await prepareImage(file))
      const setter =
        target === 'assigned'
          ? setAssignedNew
          : target === 'completed'
            ? setCompletedNew
            : setTeacherNew
      setter((current) => [...current, ...prepared].slice(0, MAX_IMAGES))
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片处理失败，请换一张试试')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (mode === 'review') return
    const onPaste = (event: ClipboardEvent) => {
      const files: File[] = []
      for (const item of Array.from(event.clipboardData?.items ?? [])) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) files.push(file)
        }
      }
      if (files.length > 0) {
        event.preventDefault()
        void addFiles(mode === 'complete' ? 'completed' : 'assigned', files)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  if (!data || !child) return null

  const addPoint = () => {
    const name = pointInput.trim().slice(0, 16)
    if (!name) return
    if (knowledgePoints.includes(name)) {
      setPointInput('')
      return
    }
    if (knowledgePoints.length >= 8) {
      setError('知识点最多 8 个')
      return
    }
    setKnowledgePoints((current) => [...current, name])
    setPointInput('')
  }

  const pickSubject = (name: string) => {
    setSubject(name)
    setCustomSubject('')
  }

  const persistAll = async (items: PreparedImage[]): Promise<WorkImage[]> => {
    const saved: WorkImage[] = []
    for (const item of items) saved.push(await persistWorkImage(item))
    return saved
  }

  const submit = async () => {
    if (busy) return
    if (!title.trim()) {
      setError('给作业起一个名字，方便以后查找')
      return
    }
    if (mode === 'create' || mode === 'edit') {
      if (!chosenSubject.trim()) {
        setError('请选择或填写学科')
        return
      }
    }
    setBusy(true)
    setError('')
    const saved: WorkImage[] = []
    try {
      const assigned = [...assignedExisting, ...(await persistAll(assignedNew))]
      saved.push(...assigned.slice(assignedExisting.length))
      const completed = [...completedExisting, ...(await persistAll(completedNew))]
      saved.push(...completed.slice(completedExisting.length))
      const teacher = [...teacherExisting, ...(await persistAll(teacherNew))]
      saved.push(...teacher.slice(teacherExisting.length))

      const at = nowISO()
      const completedAt =
        mode === 'complete'
          ? at
          : mode === 'review'
            ? homework?.completedAt ?? at
            : homework?.completedAt
      const status =
        mode === 'complete'
          ? 'done'
          : mode === 'review'
            ? 'reviewed'
            : (homework?.status ?? 'assigned')
      const record: StudyHomework = {
        id: homework?.id ?? uid('hw'),
        childId: homework?.childId ?? child.id,
        stage,
        subject: chosenSubject.trim().slice(0, 12),
        title: title.trim().slice(0, 40),
        content: content.trim().slice(0, 2000) || undefined,
        assignedImages: assigned.length > 0 ? assigned : undefined,
        date,
        dueDate: dueDate || undefined,
        status,
        completedAt,
        completedNote: completedNote.trim().slice(0, 500) || undefined,
        completedImages: completed.length > 0 ? completed : undefined,
        teacherImages: teacher.length > 0 ? teacher : undefined,
        teacherNote: teacherNote.trim().slice(0, 500) || undefined,
        teacherGrade: teacherGrade || undefined,
        knowledgePoints,
        at: homework?.at ?? at,
        by: mode === 'review' ? 'parent' : by,
        createdAt: homework?.createdAt ?? at,
        updatedAt: at
      }
      // 连续布置：第一条带照片和完整信息，后面几天只复制文字，避免多份记录共用同一批图片
      const repeatDates =
        mode === 'create' ? repeatHomeworkDates(record.date, repeatDays) : [record.date]
      const repeats: StudyHomework[] = repeatDates.slice(1).map((day, index) => ({
        ...record,
        id: uid('hw'),
        date: day,
        dueDate: shiftRepeatDueDate(record.dueDate, index + 1),
        status: 'assigned',
        assignedImages: undefined,
        completedImages: undefined,
        teacherImages: undefined,
        completedAt: undefined,
        completedNote: undefined,
        teacherNote: undefined,
        teacherGrade: undefined,
        at,
        createdAt: at,
        updatedAt: at
      }))

      let allSaved = true
      for (const item of [record, ...repeats]) {
        if (!actions.saveStudyHomework(item)) allSaved = false
      }
      if (!allSaved) {
        for (const image of saved) {
          if (!image.path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(image.path)
        }
        setBusy(false)
        return
      }

      if (mode === 'complete') {
        for (const point of knowledgePoints) {
          actions.reviewStudyKnowledge({
            childId: record.childId,
            subject: record.subject,
            name: point,
            rating: 'good',
            at
          })
        }
        if (by === 'child' && alsoCheckin && date === todayKey()) {
          actions.checkin('act_homework', date, 'child')
        }
      }
      if (repeats.length > 0) {
        actions.showToast(`已连续布置 ${repeatDates.length} 天`)
      }
      onSaved?.(record, mode)
      onClose()
    } catch (err) {
      for (const image of saved) {
        if (!image.path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(image.path)
      }
      setError(err instanceof Error ? err.message : '保存失败，请稍后再试')
      setBusy(false)
    }
  }

  const titleText =
    mode === 'create'
      ? '记一条作业'
      : mode === 'complete'
        ? '完成作业'
        : mode === 'review'
          ? '上传老师批阅'
          : '编辑作业'

  const subtitle =
    mode === 'create'
      ? '把老师今天布置的内容记下来'
      : mode === 'complete'
        ? homework?.title ?? '记录完成情况和知识点'
        : mode === 'review'
          ? homework?.title ?? '把老师的批语和等级留下来'
          : '修改后会同步到作业列表'

  const headIcon = mode === 'create' ? '✍️' : mode === 'complete' ? '✅' : mode === 'review' ? '🖍️' : '📝'

  const renderImages = (
    target: ImageTarget,
    existing: WorkImage[],
    fresh: PreparedImage[],
    setExisting: (value: WorkImage[]) => void,
    setFresh: (value: PreparedImage[]) => void
  ) => {
    const count = existing.length + fresh.length
    return (
      <div className="study-image-field">
        <div className="study-image-grid">
          {existing.map((image, index) => (
            <div className="study-image-item" key={`exist-${image.path}-${index}`}>
              <img src={workImageSrc(image)} alt="已保存的图片" />
              <button
                type="button"
                className="study-image-remove"
                onClick={() => setExisting(existing.filter((_, i) => i !== index))}
                disabled={busy}
                title="移除"
              >
                ×
              </button>
            </div>
          ))}
          {fresh.map((preview, index) => (
            <div className="study-image-item" key={`new-${index}`}>
              <img src={preview.dataUrl} alt="待保存的图片" />
              <button
                type="button"
                className="study-image-remove"
                onClick={() => setFresh(fresh.filter((_, i) => i !== index))}
                disabled={busy}
                title="移除"
              >
                ×
              </button>
            </div>
          ))}
          {count < MAX_IMAGES && (
            <>
              <button
                type="button"
                className="study-image-add"
                disabled={busy}
                onClick={() => setCameraTarget(target)}
              >
                <em aria-hidden="true">📷</em>
                <span>拍照</span>
              </button>
              <button
                type="button"
                className="study-image-add"
                disabled={busy}
                onClick={() => {
                  pendingTarget.current = target
                  fileRef.current?.click()
                }}
              >
                <em aria-hidden="true">🖼️</em>
                <span>选择图片</span>
              </button>
            </>
          )}
        </div>
        <p className="study-image-hint">
          {count}/{MAX_IMAGES} 张 · 支持拍照、选图或直接粘贴
        </p>
      </div>
    )
  }

  return (
    <Modal
      title={titleText}
      subtitle={subtitle}
      icon={headIcon}
      variant="study"
      wide
      onClose={() => {
        if (!busy && !cameraTarget) onClose()
      }}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void submit()}
            disabled={busy}
          >
            {busy ? '保存中…' : '保存'}
          </button>
        </>
      }
    >
      <div className="study-modal">
        {(mode === 'create' || mode === 'edit') && (
          <>
            <section className="study-form-block">
              <div className="study-form-block-head">
                <span className="study-form-block-icon" aria-hidden="true">
                  🗓️
                </span>
                <div>
                  <strong>基础信息</strong>
                  <span>学段和布置时间，用来归档和统计</span>
                </div>
              </div>
              <div className="study-row">
                <label className="form-field">
                  <span>学段</span>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as ChildStage)}
                  >
                    {(Object.keys(STUDY_STAGE_LABELS) as ChildStage[]).map((key) => (
                      <option key={key} value={key}>
                        {STUDY_STAGE_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  <span>布置日期</span>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </label>
                <label className="form-field">
                  <span>截止日期（可选）</span>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </label>
              </div>
              <div className="form-field">
                <span>连续布置</span>
                <div className="study-chips">
                  {REPEAT_OPTIONS.map((days) => (
                    <button
                      key={days}
                      type="button"
                      className={`study-chip ${repeatDays === days ? 'active' : ''}`}
                      onClick={() => setRepeatDays(days)}
                    >
                      {days === 1 ? '只今天' : `${days} 天`}
                    </button>
                  ))}
                </div>
                <p className="form-hint">
                  {repeatDays > 1
                    ? `${repeatLabel(repeatHomeworkDates(date, repeatDays))}，每天一条同样的作业，完成情况分开记`
                    : '同一份作业要连做几天时选「3 天」这类档位，省得每天重新录一遍'}
                </p>
              </div>
            </section>

            <section className="study-form-block">
              <div className="study-form-block-head">
                <span className="study-form-block-icon" aria-hidden="true">
                  📖
                </span>
                <div>
                  <strong>学科与内容</strong>
                  <span>选一个学科，写清作业要求</span>
                </div>
              </div>
              <div className="form-field">
                <span>学科</span>
                <div className="study-chips">
                  {subjectOptions.map((option) => (
                    <button
                      key={option.name}
                      type="button"
                      className={`study-chip ${chosenSubject === option.name ? 'active' : ''}`}
                      onClick={() => pickSubject(option.name)}
                    >
                      {option.emoji} {option.name}
                    </button>
                  ))}
                  {STUDY_SUBJECTS.filter(
                    (option) => !subjectOptions.some((item) => item.name === option.name)
                  )
                    .slice(0, 4)
                    .map((option) => (
                      <button
                        key={option.name}
                        type="button"
                        className={`study-chip ${chosenSubject === option.name ? 'active' : ''}`}
                        onClick={() => pickSubject(option.name)}
                      >
                        {option.emoji} {option.name}
                      </button>
                    ))}
                </div>
                <input
                  value={customSubject}
                  maxLength={12}
                  placeholder="其他学科，如 书法 / 编程"
                  onChange={(e) => {
                    setCustomSubject(e.target.value)
                    setSubject(e.target.value)
                  }}
                />
              </div>

              {mode === 'create' && templates.length > 0 && (
                <div className="form-field">
                  <span>常用作业</span>
                  <div className="study-chips study-template-chips">
                    {templates.map((template) => (
                      <button
                        key={`${template.subject}-${template.title}`}
                        type="button"
                        className="study-chip"
                        onClick={() => applyTemplate(template)}
                        title={`${template.lastDate}${template.times > 1 ? ` · 布置过 ${template.times} 次` : ''}`}
                      >
                        {subjectEmoji(template.subject)} {template.title}
                      </button>
                    ))}
                  </div>
                  <p className="form-hint">点一下就把学科、要求、知识点填回来</p>
                </div>
              )}

              <label className="form-field">
                <span>
                  作业标题
                  {titleDictation.available && (
                    <button
                      type="button"
                      className={`study-mic ${titleDictation.recording ? 'recording' : ''}`}
                      onClick={(event) => {
                        event.preventDefault()
                        titleDictation.toggle()
                      }}
                      title="语音输入标题"
                    >
                      {titleDictation.recording ? `● ${titleDictation.seconds.toFixed(1)}s` : '🎤 语音'}
                    </button>
                  )}
                </span>
                <input
                  value={title}
                  maxLength={40}
                  placeholder="例如：数学口算第 12 页"
                  onChange={(e) => setTitle(e.target.value)}
                />
                {titleDictation.error && <p className="form-hint form-hint-warn">{titleDictation.error}</p>}
              </label>

              <label className="form-field">
                <span>
                  作业要求 / 题目（可选）
                  {contentDictation.available && (
                    <button
                      type="button"
                      className={`study-mic ${contentDictation.recording ? 'recording' : ''}`}
                      onClick={(event) => {
                        event.preventDefault()
                        contentDictation.toggle()
                      }}
                      title="语音输入作业要求"
                    >
                      {contentDictation.recording ? `● ${contentDictation.seconds.toFixed(1)}s` : '🎤 语音'}
                    </button>
                  )}
                </span>
                <textarea
                  value={content}
                  rows={3}
                  maxLength={2000}
                  placeholder="把老师布置的内容写下来，或拍照记录"
                  onChange={(e) => setContent(e.target.value)}
                />
                {contentDictation.error && (
                  <p className="form-hint form-hint-warn">{contentDictation.error}</p>
                )}
              </label>
            </section>

            <section className="study-form-block">
              <div className="study-form-block-head">
                <span className="study-form-block-icon" aria-hidden="true">
                  📷
                </span>
                <div>
                  <strong>题目照片</strong>
                  <span>拍下作业纸或老师布置的黑板</span>
                </div>
              </div>
              {renderImages(
                'assigned',
                assignedExisting,
                assignedNew,
                setAssignedExisting,
                setAssignedNew
              )}
            </section>
          </>
        )}

        {mode === 'complete' && (
          <>
            <div className="study-complete-head">
              <span className="study-subject-emoji">{homework?.subject ?? chosenSubject}</span>
              <div>
                <strong>{homework?.title ?? title}</strong>
                <span>{homework?.date ?? date}</span>
              </div>
            </div>
            <section className="study-form-block">
              <div className="study-form-block-head">
                <span className="study-form-block-icon" aria-hidden="true">
                  ✏️
                </span>
                <div>
                  <strong>完成说明</strong>
                  <span>今天做得怎么样，有没有遇到难题</span>
                </div>
              </div>
              <label className="form-field">
                <span>写几句（可选）</span>
                <textarea
                  value={completedNote}
                  rows={3}
                  maxLength={500}
                  placeholder="今天完成得怎么样？有没有遇到难题？"
                  onChange={(e) => setCompletedNote(e.target.value)}
                />
              </label>
            </section>
            <section className="study-form-block">
              <div className="study-form-block-head">
                <span className="study-form-block-icon" aria-hidden="true">
                  📷
                </span>
                <div>
                  <strong>完成照片</strong>
                  <span>拍下写好的作业，方便之后 AI 点评</span>
                </div>
              </div>
              {renderImages(
                'completed',
                completedExisting,
                completedNew,
                setCompletedExisting,
                setCompletedNew
              )}
            </section>
            <section className="study-form-block">
              <div className="study-form-block-head">
                <span className="study-form-block-icon" aria-hidden="true">
                  🧠
                </span>
                <div>
                  <strong>知识点</strong>
                  <span>今天练到了什么，小芽会安排复习</span>
                </div>
              </div>
              {knowledgePoints.length > 0 && (
                <div className="study-chips">
                  {knowledgePoints.map((point) => (
                    <button
                      key={point}
                      type="button"
                      className="study-chip active"
                      onClick={() => setKnowledgePoints((list) => list.filter((item) => item !== point))}
                    >
                      {point} <em aria-hidden="true">×</em>
                    </button>
                  ))}
                </div>
              )}
              <div className="study-point-add">
                <input
                  value={pointInput}
                  maxLength={16}
                  placeholder="如 两位数进位、拼音声调"
                  onChange={(e) => setPointInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addPoint()
                    }
                  }}
                />
                <button type="button" className="btn btn-secondary small" onClick={addPoint}>
                  添加
                </button>
              </div>
            </section>
            {by === 'child' && date === todayKey() && (
              <label className="study-checkbox">
                <input
                  type="checkbox"
                  checked={alsoCheckin}
                  onChange={(e) => setAlsoCheckin(e.target.checked)}
                />
                <span className="study-checkbox-emoji" aria-hidden="true">
                  ✍️
                </span>
                <span>同时完成今天的「写作业」打卡</span>
              </label>
            )}
          </>
        )}

        {mode === 'review' && (
          <>
            <div className="study-complete-head">
              <span className="study-subject-emoji">{homework?.subject ?? chosenSubject}</span>
              <div>
                <strong>{homework?.title ?? title}</strong>
                <span>老师批阅后，把结果记录下来</span>
              </div>
            </div>
            <section className="study-form-block">
              <div className="study-form-block-head">
                <span className="study-form-block-icon" aria-hidden="true">
                  📷
                </span>
                <div>
                  <strong>批阅照片</strong>
                  <span>拍下老师批改过的作业本</span>
                </div>
              </div>
              {renderImages(
                'teacher',
                teacherExisting,
                teacherNew,
                setTeacherExisting,
                setTeacherNew
              )}
            </section>
            <section className="study-form-block">
              <div className="study-form-block-head">
                <span className="study-form-block-icon" aria-hidden="true">
                  💬
                </span>
                <div>
                  <strong>老师评语</strong>
                  <span>把老师的原话记下来，之后回看很方便</span>
                </div>
              </div>
              <label className="form-field">
                <span>评语（可选）</span>
                <textarea
                  value={teacherNote}
                  rows={3}
                  maxLength={500}
                  onChange={(e) => setTeacherNote(e.target.value)}
                  placeholder="例如：计算很仔细，注意书写工整"
                />
              </label>
              <div className="form-field">
                <span>等级（可选）</span>
                <div className="study-chips study-grade-chips">
                  {(Object.keys(GRADE_LABEL) as StudyTeacherGrade[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={`study-chip ${teacherGrade === key ? 'active' : ''}`}
                      onClick={() => setTeacherGrade(teacherGrade === key ? '' : key)}
                    >
                      {GRADE_LABEL[key]}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={(e) => {
            void addFiles(pendingTarget.current, Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        {mode !== 'review' && mode !== 'complete' && (
          <p className="study-tip">
            <span aria-hidden="true">🔒</span>
            图片只保存在这台电脑上，可以在完成后用于 AI 点评。
          </p>
        )}
        {mode === 'create' && aiAvailable(data) && (
          <p className="study-tip study-tip-ai">
            <span aria-hidden="true">✦</span>
            已配置 AI：保存后小芽会自动解读这次作业，结果可以直接在详情窗口里查看。
          </p>
        )}
        {error && <p className="form-error">{error}</p>}
      </div>

      {cameraTarget && (
        <CameraCapture
          title="拍下作业"
          hint="把作业纸放正、光线亮一点，拍清楚再保存"
          guide="document"
          enhance="document"
          onClose={() => setCameraTarget(null)}
          onCapture={async (image) => {
            const target = cameraTarget
            const setter =
              target === 'assigned'
                ? setAssignedNew
                : target === 'completed'
                  ? setCompletedNew
                  : setTeacherNew
            setter((current) => [...current, image].slice(0, MAX_IMAGES))
            setCameraTarget(null)
          }}
        />
      )}
    </Modal>
  )
}

