import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  AssistantReminder,
  AssistantTask,
  AiProviderPublic,
  Insight,
  InsightKind,
  MemoryItem,
  MemoryKind,
  RtspPublic,
  TaskSchedule,
  TaskScheduleType
} from '@shared/types'
import { useApp } from '../store'
import { memoryKindLabel } from '@shared/ai/memory'
import { AI_PROVIDER_PRESETS, findProviderPreset } from '@shared/ai/providers'
import { taskScheduleLabel, taskStepsForDate } from '@shared/ai/task'
import { addDays } from '@shared/ai/time'
import { isDesktop } from '../lib/storage'
import { todayKey, uid } from '../lib/date'
import { runDigestForAll } from '../lib/assistant/engine'
import {
  requestDeskCheck,
  requestHomeworkReview,
  requestSchoolReminder
} from '../lib/assistant/phase2'

type SubTab = 'overview' | 'models' | 'reminders' | 'tasks' | 'memories' | 'insights'

const SUB_TABS: { key: SubTab; label: string; icon: string }[] = [
  { key: 'overview', label: '概览', icon: '📊' },
  { key: 'models', label: '模型', icon: '🧠' },
  { key: 'reminders', label: '提醒', icon: '⏰' },
  { key: 'tasks', label: '任务', icon: '🗂️' },
  { key: 'memories', label: '记忆', icon: '💡' },
  { key: 'insights', label: '洞察', icon: '✨' }
]

const MEMORY_KINDS: MemoryKind[] = ['habit', 'preference', 'interest', 'trait', 'event', 'limit']
const INSIGHT_KINDS: { key: InsightKind | 'all'; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'habitSummary', label: '总结' },
  { key: 'parentSuggestion', label: '建议' },
  { key: 'workReview', label: '作品点评' },
  { key: 'encouragement', label: '鼓励' },
  { key: 'taskPlan', label: '任务建议' }
]
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

interface ProviderDraft {
  id?: string
  presetId: string
  label: string
  baseUrl: string
  model: string
  visionModel: string
  apiKey: string
}

function emptyProvider(): ProviderDraft {
  const preset = AI_PROVIDER_PRESETS[0]
  return {
    presetId: preset.id,
    label: preset.label,
    baseUrl: preset.baseUrl,
    model: preset.model,
    visionModel: preset.visionModel,
    apiKey: ''
  }
}

interface ReminderDraft {
  id?: string
  title: string
  emoji: string
  childId: string
  times: string
  weekdays: number[] | null
  channel: AssistantReminder['channel']
  enabled: boolean
}

function emptyReminder(): ReminderDraft {
  return {
    title: '',
    emoji: '⏰',
    childId: '',
    times: '19:00',
    weekdays: null,
    channel: 'both',
    enabled: true
  }
}

interface TaskDraft {
  id?: string
  title: string
  description: string
  childId: string
  kind: AssistantTask['kind']
  type: TaskScheduleType
  date: string
  time: string
  weekdays: number[]
  steps: string
}

function emptyTask(): TaskDraft {
  return {
    title: '',
    description: '',
    childId: '',
    kind: 'family',
    type: 'daily',
    date: todayKey(),
    time: '19:00',
    weekdays: [1],
    steps: ''
  }
}

interface MemoryDraft {
  id?: string
  kind: MemoryKind
  content: string
  tags: string
}

function emptyMemory(): MemoryDraft {
  return { kind: 'habit', content: '', tags: '' }
}

export default function AssistantPanel() {
  const { data, actions } = useApp()
  const [sub, setSub] = useState<SubTab>('overview')
  const [providers, setProviders] = useState<AiProviderPublic[]>([])
  const [providerDraft, setProviderDraft] = useState<ProviderDraft>(emptyProvider)
  const [providerMsg, setProviderMsg] = useState('')
  const [reminderDraft, setReminderDraft] = useState<ReminderDraft | null>(null)
  const [taskDraft, setTaskDraft] = useState<TaskDraft | null>(null)
  const [memoryDraft, setMemoryDraft] = useState<MemoryDraft | null>(null)
  const [memoryChild, setMemoryChild] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [insightKind, setInsightKind] = useState<InsightKind | 'all'>('all')
  const [busy, setBusy] = useState(false)
  const [digestError, setDigestError] = useState('')
  const [toolBusy, setToolBusy] = useState<'' | 'homework' | 'desk' | 'school'>('')
  const [toolMsg, setToolMsg] = useState('')
  const [homework, setHomework] = useState({
    subject: '语文',
    grade: '',
    note: '',
    images: [] as string[]
  })
  const [cameraDevices, setCameraDevices] = useState<RtspPublic[]>([])
  const [cameraReady, setCameraReady] = useState(false)
  const [deviceId, setDeviceId] = useState(data?.settings.assistant?.deskCheck?.deviceId ?? '')
  const [cameraDraft, setCameraDraft] = useState({
    label: '',
    url: '',
    username: '',
    password: ''
  })

  const ai = data?.settings.ai
  const assistant = data?.settings.assistant
  const desktop = isDesktop()

  const refreshProviders = useCallback(async () => {
    const api = window.babyAPI
    if (!api?.aiListProviders) return
    try {
      setProviders(await api.aiListProviders())
    } catch {
      setProviders([])
    }
  }, [])

  useEffect(() => {
    void refreshProviders()
  }, [refreshProviders])

  useEffect(() => {
    const api = window.babyAPI
    if (!api?.cameraListDevices) return
    void api
      .cameraListDevices()
      .then((devices) => {
        setCameraDevices(devices)
        const preferred = data?.settings.assistant?.deskCheck?.deviceId
        if (!preferred && devices[0]?.id) setDeviceId(devices[0].id)
      })
      .catch(() => setCameraDevices([]))
    void api
      .cameraHasFfmpeg?.()
      .then(setCameraReady)
      .catch(() => setCameraReady(false))
  }, [data?.settings.assistant?.deskCheck?.deviceId])

  const activeProvider = providers.find((item) => item.id === ai?.activeProviderId)

  const recentInsights = useMemo(
    () =>
      [...(data?.insights ?? [])]
        .filter((item) => !item.dismissed)
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 7),
    [data?.insights]
  )

  const filteredMemories = useMemo(() => {
    const childId = memoryChild || data?.activeChildId || ''
    return [...(data?.memories ?? [])]
      .filter((item) => (!childId || item.childId === childId) && (showArchived || item.status === 'active'))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
  }, [data?.memories, data?.activeChildId, memoryChild, showArchived])

  const filteredInsights = useMemo(
    () =>
      [...(data?.insights ?? [])]
        .filter(
          (item) =>
            !item.dismissed && (insightKind === 'all' || item.kind === insightKind)
        )
        .sort((a, b) => b.at.localeCompare(a.at)),
    [data?.insights, insightKind]
  )

  if (!data || !assistant || !ai) return null

  const selectPreset = (presetId: string): void => {
    const preset = findProviderPreset(presetId)
    if (!preset) return
    setProviderDraft((draft) => ({
      ...draft,
      presetId,
      label: preset.label,
      baseUrl: preset.baseUrl,
      model: preset.model,
      visionModel: preset.visionModel
    }))
  }

  const editProvider = (provider: AiProviderPublic): void => {
    setProviderDraft({
      id: provider.id,
      presetId: provider.presetId,
      label: provider.label,
      baseUrl: provider.baseUrl,
      model: provider.model,
      visionModel: provider.visionModel,
      apiKey: ''
    })
  }

  const saveProvider = async (): Promise<void> => {
    const api = window.babyAPI
    if (!api?.aiSaveProvider) return
    setProviderMsg('')
    const result = await api.aiSaveProvider({
      id: providerDraft.id,
      presetId: providerDraft.presetId,
      label: providerDraft.label,
      baseUrl: providerDraft.baseUrl,
      model: providerDraft.model,
      visionModel: providerDraft.visionModel,
      apiKey: providerDraft.apiKey || undefined
    })
    if (!result.ok) {
      setProviderMsg(result.error ?? '保存失败')
      return
    }
    setProviderMsg('已加密保存，API Key 不会写入数据库')
    setProviderDraft(emptyProvider())
    await refreshProviders()
    if (result.id) actions.updateAiSettings({ activeProviderId: result.id })
  }

  const removeProvider = async (id: string): Promise<void> => {
    if (!window.babyAPI?.aiDeleteProvider) return
    if (!window.confirm('删除这个模型配置？已加密的 API Key 也会一并移除。')) return
    await window.babyAPI.aiDeleteProvider(id)
    if (ai.activeProviderId === id) actions.updateAiSettings({ activeProviderId: '' })
    await refreshProviders()
  }

  const testProvider = async (id: string): Promise<void> => {
    if (!window.babyAPI?.aiTestProvider) return
    setProviderMsg('正在测试连接…')
    const result = await window.babyAPI.aiTestProvider(id)
    setProviderMsg(
      result.ok
        ? `连接成功，用时 ${result.latencyMs ?? 0} ms`
        : `连接失败：${result.error ?? '未知错误'}`
    )
  }

  const generateDigest = async (): Promise<void> => {
    setBusy(true)
    setDigestError('')
    const result = await runDigestForAll(data, actions, 'daily')
    setBusy(false)
    if (result.error) setDigestError(result.error)
    else actions.showToast(result.usedAI ? '成长总结已生成' : '已生成本地统计总结')
  }

  const pickHomeworkImages = async (files: FileList | null): Promise<void> => {
    if (!files || files.length === 0) return
    const urls: string[] = []
    for (const file of Array.from(files).slice(0, 2)) {
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result ?? ''))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(file)
      })
      if (url) urls.push(url)
    }
    setHomework((draft) => ({ ...draft, images: urls }))
  }

  const runHomework = async (): Promise<void> => {
    if (!homework.subject.trim()) {
      setToolMsg('请填写学科')
      return
    }
    setToolBusy('homework')
    setToolMsg('')
    const result = await requestHomeworkReview(
      data,
      {
        subject: homework.subject.trim(),
        grade: homework.grade.trim() || undefined,
        note: homework.note.trim() || undefined,
        imageDataUrls: homework.images
      },
      actions.saveInsight
    )
    setToolBusy('')
    setToolMsg(result.ok ? '作业检查已生成，可在下方洞察中查看' : result.error ?? '检查失败')
    if (result.ok) setHomework({ subject: '语文', grade: '', note: '', images: [] })
  }

  const runDeskCheck = async (): Promise<void> => {
    setToolBusy('desk')
    setToolMsg('')
    const result = await requestDeskCheck(data, deviceId, actions.saveInsight)
    setToolBusy('')
    setToolMsg(result.ok ? '书桌检查已完成，可在下方洞察中查看' : result.error ?? '检查失败')
  }

  const runSchoolReminder = async (): Promise<void> => {
    setToolBusy('school')
    setToolMsg('')
    const result = await requestSchoolReminder(data, actions.saveInsight)
    setToolBusy('')
    setToolMsg(result.ok ? '今日上学提醒已生成' : result.error ?? '生成失败')
  }

  const selectDevice = (id: string): void => {
    setDeviceId(id)
    actions.updateAssistantSettings({
      deskCheck: { ...assistant.deskCheck, deviceId: id }
    })
  }

  const addCamera = async (): Promise<void> => {
    const api = window.babyAPI
    if (!api?.cameraSaveDevice) return
    if (!cameraDraft.label.trim() || !cameraDraft.url.trim()) {
      actions.showToast('请填写摄像头名称和 RTSP 地址')
      return
    }
    const saved = await api.cameraSaveDevice({
      label: cameraDraft.label.trim(),
      url: cameraDraft.url.trim(),
      username: cameraDraft.username.trim() || undefined,
      password: cameraDraft.password || undefined
    })
    const devices = await api.cameraListDevices()
    setCameraDevices(devices)
    setCameraDraft({ label: '', url: '', username: '', password: '' })
    if (!deviceId && saved.id) selectDevice(saved.id)
    actions.showToast('摄像头已保存')
  }

  const removeCamera = async (id: string): Promise<void> => {
    const api = window.babyAPI
    if (!api?.cameraDeleteDevice) return
    if (!window.confirm('删除这个摄像头配置？已加密的密码也会一并移除。')) return
    await api.cameraDeleteDevice(id)
    setCameraDevices(await api.cameraListDevices())
    if (deviceId === id) selectDevice('')
  }

  const parseList = (text: string): string[] =>
    text
      .split(/[，,、\n]+/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 10)

  const saveReminder = (): void => {
    if (!reminderDraft) return
    const title = reminderDraft.title.trim()
    if (!title) {
      actions.showToast('请填写提醒内容')
      return
    }
    const times = reminderDraft.times
      .split(/[，,、\s]+/)
      .map((item) => item.trim())
      .filter((item) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(item))
    if (times.length === 0) {
      actions.showToast('请填写 HH:mm 格式的时间')
      return
    }
    const reminder: AssistantReminder = {
      id: reminderDraft.id ?? uid('rem'),
      title: title.slice(0, 30),
      emoji: reminderDraft.emoji || '⏰',
      childId: reminderDraft.childId || null,
      times,
      weekdays: reminderDraft.weekdays,
      channel: reminderDraft.channel,
      enabled: reminderDraft.enabled,
      createdAt: new Date().toISOString()
    }
    const exists = assistant.reminders.some((item) => item.id === reminder.id)
    actions.updateAssistantSettings({
      reminders: exists
        ? assistant.reminders.map((item) => (item.id === reminder.id ? reminder : item))
        : [...assistant.reminders, reminder]
    })
    setReminderDraft(null)
    actions.showToast(exists ? '提醒已更新' : '提醒已添加')
  }

  const toggleReminder = (reminder: AssistantReminder): void => {
    actions.updateAssistantSettings({
      reminders: assistant.reminders.map((item) =>
        item.id === reminder.id ? { ...item, enabled: !item.enabled } : item
      )
    })
  }

  const removeReminder = (id: string): void => {
    actions.updateAssistantSettings({
      reminders: assistant.reminders.filter((item) => item.id !== id)
    })
  }

  const saveTask = (): void => {
    if (!taskDraft) return
    const title = taskDraft.title.trim()
    if (!title) {
      actions.showToast('请填写任务名称')
      return
    }
    const schedule: TaskSchedule = {
      type: taskDraft.type,
      time: taskDraft.time || undefined,
      date: taskDraft.type === 'once' ? taskDraft.date : undefined,
      weekdays: taskDraft.type === 'weekly' ? taskDraft.weekdays : undefined
    }
    const existing = taskDraft.id
      ? data.assistantTasks.find((item) => item.id === taskDraft.id)
      : undefined
    const existingSteps = existing ? taskStepsForDate(existing, new Date()) : []
    const stepTitles = taskDraft.steps
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 5)
    const task: AssistantTask = {
      id: taskDraft.id ?? uid('task'),
      childId: taskDraft.childId || null,
      title: title.slice(0, 40),
      description: taskDraft.description.trim() || undefined,
      kind: taskDraft.kind,
      status: existing?.status ?? 'active',
      schedule,
      steps:
        stepTitles.length > 0
          ? stepTitles.map((step, index) => ({
              id: existingSteps[index]?.id ?? uid('step'),
              title: step,
              done: existingSteps[index]?.done ?? false,
              doneAt: existingSteps[index]?.doneAt
            }))
          : [],
      source: existing?.source ?? 'parent',
      tags: existing?.tags ?? [],
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastRunAt: existing?.lastRunAt,
      doneAt: existing?.doneAt
    }
    if (actions.saveAssistantTask(task)) setTaskDraft(null)
  }

  const editTask = (task: AssistantTask): void => {
    setTaskDraft({
      id: task.id,
      title: task.title,
      description: task.description ?? '',
      childId: task.childId ?? '',
      kind: task.kind,
      type: task.schedule.type,
      date: task.schedule.date ?? todayKey(),
      time: task.schedule.time ?? '19:00',
      weekdays: task.schedule.weekdays ?? [1],
      steps: task.steps.map((step) => step.title).join('\n')
    })
  }

  const saveMemory = (): void => {
    if (!memoryDraft) return
    const tags = memoryDraft.tags
      .split(/[，,、\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .slice(0, 6)
    if (
      actions.saveMemory({
        id: memoryDraft.id,
        kind: memoryDraft.kind,
        content: memoryDraft.content,
        tags
      })
    ) {
      setMemoryDraft(null)
    }
  }

  const adoptIdea = (insight: Insight): void => {
    const idea = insight.data as
      | { title?: string; reason?: string; steps?: string[]; schedule?: TaskSchedule }
      | undefined
    if (!idea?.title) return
    actions.adoptTaskIdea({
      title: idea.title,
      reason: idea.reason,
      steps: idea.steps ?? [],
      schedule: idea.schedule ?? { type: 'daily', time: '19:00' }
    })
    actions.dismissInsight(insight.id)
  }

  return (
    <section className="panel-section assistant-panel">
      <div className="panel-section-head">
        <div>
          <h3>智能助手</h3>
          <p>记忆沉淀、模型网关与主动提醒；AI 调用只在桌面端进行</p>
        </div>
        <label className="assistant-switch">
          <input
            type="checkbox"
            checked={assistant.enabled}
            onChange={(event) => actions.updateAssistantSettings({ enabled: event.target.checked })}
          />
          <span>主动智能</span>
        </label>
      </div>

      <div className="assistant-subtabs">
        {SUB_TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`assistant-subtab ${sub === item.key ? 'active' : ''}`}
            onClick={() => setSub(item.key)}
          >
            <span>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>

      {sub === 'overview' && (
        <div className="assistant-stack">
          <div className="settings-card">
            <div className="settings-row">
              <div>
                <strong>AI 状态</strong>
                <p>
                  {!desktop
                    ? '浏览器/Android 仅支持本地统计与提醒，AI 功能仅桌面端可用'
                    : ai.enabled
                      ? `已开启 · ${activeProvider ? activeProvider.label : '未选择模型'}`
                      : '未开启，记忆与提醒仍可本地运行'}
                </p>
              </div>
              <button
                type="button"
                className={`btn ${busy ? 'disabled' : ''}`}
                disabled={busy}
                onClick={() => void generateDigest()}
              >
                {busy ? '生成中…' : '立即生成总结'}
              </button>
            </div>
            <div className="settings-row">
              <div>
                <strong>最近一次总结</strong>
                <p>{assistant.lastDigestDate || '还没有生成过'}</p>
              </div>
              <div className="assistant-actions">
                <label>
                  每日
                  <input
                    type="time"
                    value={assistant.digestTime}
                    onChange={(event) => actions.updateAssistantSettings({ digestTime: event.target.value })}
                  />
                </label>
                <label>
                  每周
                  <select
                    value={assistant.weeklyDigestDay}
                    onChange={(event) =>
                      actions.updateAssistantSettings({ weeklyDigestDay: Number(event.target.value) })
                    }
                  >
                    {WEEKDAYS.map((day, index) => (
                      <option key={day} value={index}>周{day}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
            {digestError && <p className="assistant-error">{digestError}</p>}
          </div>

          <div className="settings-card">
            <strong>今日提醒</strong>
            <ul className="assistant-list">
              {assistant.reminders.map((reminder) => (
                <li key={reminder.id}>
                  <span className="assistant-emoji">{reminder.emoji}</span>
                  <div>
                    <strong>{reminder.title}</strong>
                    <p>
                      {reminder.times.join('、')}
                      {reminder.childId
                        ? ` · ${data.children.find((child) => child.id === reminder.childId)?.name ?? ''}`
                        : ' · 全家'}
                      {reminder.enabled ? '' : ' · 已关闭'}
                    </p>
                  </div>
                </li>
              ))}
              {assistant.reminders.length === 0 && <li className="assistant-muted">还没有提醒</li>}
            </ul>
          </div>

          <div className="settings-card">
            <strong>最近洞察</strong>
            <ul className="assistant-list">
              {recentInsights.map((insight) => (
                <li key={insight.id}>
                  <div>
                    <strong>{insight.title}</strong>
                    <p className="assistant-clamp">{insight.content}</p>
                  </div>
                </li>
              ))}
              {recentInsights.length === 0 && (
                <li className="assistant-muted">还没有洞察，点「立即生成总结」试试</li>
              )}
            </ul>
          </div>
        </div>
      )}

      {sub === 'models' && (
        <div className="assistant-stack">
          {!desktop && (
            <div className="assistant-note">模型网关仅桌面端可用；当前可以使用本地记忆、任务与提醒。</div>
          )}
          <div className="settings-card">
            <div className="settings-row">
              <div>
                <strong>启用 AI</strong>
                <p>关闭后所有 AI 功能降级为本地统计与本地提醒</p>
              </div>
              <input
                type="checkbox"
                checked={ai.enabled}
                disabled={!desktop}
                onChange={(event) => actions.updateAiSettings({ enabled: event.target.checked })}
              />
            </div>
            <div className="settings-row">
              <div>
                <strong>展示后自动 AI 点评</strong>
                <p>作品「展示给家人」后自动调用模型点评，会产生模型调用费用，默认关闭</p>
              </div>
              <input
                type="checkbox"
                checked={assistant.autoWorkReview}
                disabled={!desktop}
                onChange={(event) =>
                  actions.updateAssistantSettings({ autoWorkReview: event.target.checked })
                }
              />
            </div>
            <div className="settings-row">
              <div>
                <strong>作品图片上送</strong>
                <p>开启后作品评价会把作品图发送到所选模型厂商，默认关闭</p>
              </div>
              <input
                type="checkbox"
                checked={assistant.allowImageToCloud}
                disabled={!desktop}
                onChange={(event) => {
                  if (
                    event.target.checked &&
                    !window.confirm('开启后，作品图片会发送到所选模型厂商，仅用于本次点评。确定开启吗？')
                  ) {
                    return
                  }
                  actions.updateAssistantSettings({ allowImageToCloud: event.target.checked })
                }}
              />
            </div>
            <div className="assistant-grid">
              <label>
                温度
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="2"
                  value={ai.temperature}
                  onChange={(event) =>
                    actions.updateAiSettings({ temperature: Number(event.target.value) || 0 })
                  }
                />
              </label>
              <label>
                最大输出 token
                <input
                  type="number"
                  min="128"
                  max="8000"
                  value={ai.maxTokens}
                  onChange={(event) =>
                    actions.updateAiSettings({ maxTokens: Number(event.target.value) || 1200 })
                  }
                />
              </label>
            </div>
          </div>

          <div className="settings-card">
            <strong>{providerDraft.id ? '编辑模型配置' : '添加模型配置'}</strong>
            <div className="assistant-grid">
              <label>
                厂商
                <select
                  value={providerDraft.presetId}
                  onChange={(event) => selectPreset(event.target.value)}
                >
                  {AI_PROVIDER_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                显示名称
                <input
                  value={providerDraft.label}
                  onChange={(event) =>
                    setProviderDraft({ ...providerDraft, label: event.target.value })
                  }
                />
              </label>
              <label>
                模型名
                <input
                  value={providerDraft.model}
                  onChange={(event) =>
                    setProviderDraft({ ...providerDraft, model: event.target.value })
                  }
                />
              </label>
              <label>
                视觉模型（可选）
                <input
                  value={providerDraft.visionModel}
                  onChange={(event) =>
                    setProviderDraft({ ...providerDraft, visionModel: event.target.value })
                  }
                />
              </label>
              <label>
                API Key
                <input
                  type="password"
                  autoComplete="off"
                  placeholder={providerDraft.id ? '留空表示保持不变' : '粘贴 API Key'}
                  value={providerDraft.apiKey}
                  onChange={(event) =>
                    setProviderDraft({ ...providerDraft, apiKey: event.target.value })
                  }
                />
              </label>
            </div>
            {providerDraft.presetId === 'custom' ? (
              <label className="assistant-field">
                接口地址（Base URL）
                <input
                  value={providerDraft.baseUrl}
                  placeholder="https://example.com/v1"
                  onChange={(event) =>
                    setProviderDraft({ ...providerDraft, baseUrl: event.target.value })
                  }
                />
              </label>
            ) : (
              <details className="assistant-advanced">
                <summary>高级设置</summary>
                <label className="assistant-field">
                  Base URL（由厂商预设，通常无需修改）
                  <input value={providerDraft.baseUrl} readOnly />
                </label>
              </details>
            )}
            <p className="assistant-muted">
              API Key 使用系统安全存储加密保存，不会写入数据库，也不提供明文查看。
            </p>
            {providerMsg && <p className="assistant-muted">{providerMsg}</p>}
            <div className="assistant-actions">
              <button type="button" className="btn" onClick={() => void saveProvider()}>
                保存配置
              </button>
              {providerDraft.id && (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setProviderDraft(emptyProvider())}
                >
                  取消
                </button>
              )}
            </div>
          </div>

          <div className="settings-card">
            <strong>已配置模型</strong>
            <ul className="assistant-list">
              {providers.map((provider) => (
                <li key={provider.id}>
                  <div>
                    <strong>
                      {provider.label}
                      {ai.activeProviderId === provider.id ? ' · 当前启用' : ''}
                    </strong>
                    <p>
                      {provider.model}
                      {provider.hasKey ? ' · 已加密保存 Key' : ' · 缺少 API Key'}
                    </p>
                  </div>
                  <div className="assistant-actions">
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => actions.updateAiSettings({ activeProviderId: provider.id })}
                    >
                      启用
                    </button>
                    <button type="button" className="btn ghost" onClick={() => void testProvider(provider.id)}>
                      测试
                    </button>
                    <button type="button" className="btn ghost" onClick={() => editProvider(provider)}>
                      编辑
                    </button>
                    <button type="button" className="btn ghost" onClick={() => void removeProvider(provider.id)}>
                      删除
                    </button>
                  </div>
                </li>
              ))}
              {providers.length === 0 && <li className="assistant-muted">还没有配置模型</li>}
            </ul>
          </div>

          <div className="settings-card">
            <h4>上学提醒</h4>
            <div className="settings-row">
              <div>
                <strong>每天自动生成</strong>
                <p>到点后结合天气生成书包清单，写入洞察并发送通知</p>
              </div>
              <input
                type="checkbox"
                checked={assistant.schoolReminder.enabled}
                disabled={!desktop}
                onChange={(event) =>
                  actions.updateAssistantSettings({
                    schoolReminder: {
                      ...assistant.schoolReminder,
                      enabled: event.target.checked
                    }
                  })
                }
              />
            </div>
            <div className="assistant-grid">
              <label>
                提醒时间
                <input
                  type="time"
                  value={assistant.schoolReminder.time}
                  disabled={!desktop}
                  onChange={(event) =>
                    actions.updateAssistantSettings({
                      schoolReminder: { ...assistant.schoolReminder, time: event.target.value }
                    })
                  }
                />
              </label>
              <label>
                城市（用于天气）
                <input
                  defaultValue={assistant.schoolReminder.city}
                  placeholder="如 杭州"
                  disabled={!desktop}
                  onBlur={(event) =>
                    actions.updateAssistantSettings({
                      schoolReminder: {
                        ...assistant.schoolReminder,
                        city: event.target.value.trim()
                      }
                    })
                  }
                />
              </label>
            </div>
            <div className="assistant-actions">
              {WEEKDAYS.map((label, day) => (
                <label key={label}>
                  <input
                    type="checkbox"
                    checked={assistant.schoolReminder.weekdays.includes(day)}
                    onChange={(event) => {
                      const current = assistant.schoolReminder.weekdays
                      const next = event.target.checked
                        ? [...new Set([...current, day])].sort((a, b) => a - b)
                        : current.filter((item) => item !== day)
                      actions.updateAssistantSettings({
                        schoolReminder: { ...assistant.schoolReminder, weekdays: next }
                      })
                    }}
                  />
                  周{label}
                </label>
              ))}
            </div>
            <label>
              额外清单（用逗号分隔）
              <input
                defaultValue={assistant.schoolReminder.customItems.join('、')}
                placeholder="如 跳绳、美术袋"
                disabled={!desktop}
                onBlur={(event) =>
                  actions.updateAssistantSettings({
                    schoolReminder: {
                      ...assistant.schoolReminder,
                      customItems: parseList(event.target.value)
                    }
                  })
                }
              />
            </label>

            <h4>书桌检查</h4>
            <label>
              需要看到的物品（用逗号分隔）
              <input
                defaultValue={assistant.deskCheck.checklist.join('、')}
                disabled={!desktop}
                onBlur={(event) =>
                  actions.updateAssistantSettings({
                    deskCheck: {
                      ...assistant.deskCheck,
                      checklist: parseList(event.target.value)
                    }
                  })
                }
              />
            </label>
            <p className="assistant-muted">
              {cameraReady
                ? 'ffmpeg 已就绪，可进行抓帧检查'
                : '内置 ffmpeg 未就绪，请运行 npm run fetch:ffmpeg'}
            </p>

            <h4>摄像头</h4>
            <ul className="assistant-list">
              {cameraDevices.map((device) => (
                <li key={device.id} className="assistant-task-item">
                  <div className="assistant-task-main">
                    <strong>{device.label}</strong>
                    <p className="assistant-muted">
                      {device.url}
                      {device.passwordSet ? ' · 已保存密码' : ''}
                    </p>
                  </div>
                  <div className="assistant-actions">
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => selectDevice(device.id ?? '')}
                    >
                      {deviceId === device.id ? '已选用' : '选用'}
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => void removeCamera(device.id ?? '')}
                    >
                      删除
                    </button>
                  </div>
                </li>
              ))}
              {cameraDevices.length === 0 && (
                <li className="assistant-muted">还没有摄像头</li>
              )}
            </ul>
            <div className="assistant-grid">
              <label>
                名称
                <input
                  value={cameraDraft.label}
                  placeholder="书桌摄像头"
                  onChange={(event) =>
                    setCameraDraft({ ...cameraDraft, label: event.target.value })
                  }
                />
              </label>
              <label>
                RTSP 地址
                <input
                  value={cameraDraft.url}
                  placeholder="rtsp://192.168.1.10:554/stream1"
                  onChange={(event) => setCameraDraft({ ...cameraDraft, url: event.target.value })}
                />
              </label>
              <label>
                用户名（可选）
                <input
                  value={cameraDraft.username}
                  onChange={(event) =>
                    setCameraDraft({ ...cameraDraft, username: event.target.value })
                  }
                />
              </label>
              <label>
                密码（可选）
                <input
                  type="password"
                  value={cameraDraft.password}
                  onChange={(event) =>
                    setCameraDraft({ ...cameraDraft, password: event.target.value })
                  }
                />
              </label>
            </div>
            <div className="assistant-actions">
              <button
                type="button"
                className="btn"
                disabled={!desktop}
                onClick={() => void addCamera()}
              >
                添加摄像头
              </button>
            </div>
          </div>
        </div>
      )}

      {sub === 'reminders' && (
        <div className="assistant-stack">
          <div className="assistant-actions">
            <button type="button" className="btn" onClick={() => setReminderDraft(emptyReminder())}>
              新建提醒
            </button>
            {[
              { title: '吃维生素 D', emoji: '💊', time: '19:00' },
              { title: '护眼休息', emoji: '👀', time: '20:30' },
              { title: '喝水', emoji: '💧', time: '10:00' }
            ].map((template) => (
              <button
                key={template.title}
                type="button"
                className="btn ghost"
                onClick={() =>
                  setReminderDraft({
                    ...emptyReminder(),
                    title: template.title,
                    emoji: template.emoji,
                    times: template.time
                  })
                }
              >
                {template.emoji} {template.title}
              </button>
            ))}
          </div>

          {reminderDraft && (
            <div className="settings-card">
              <strong>{reminderDraft.id ? '编辑提醒' : '新建提醒'}</strong>
              <div className="assistant-grid">
                <label>
                  内容
                  <input
                    value={reminderDraft.title}
                    onChange={(event) =>
                      setReminderDraft({ ...reminderDraft, title: event.target.value })
                    }
                  />
                </label>
                <label>
                  图标
                  <input
                    value={reminderDraft.emoji}
                    maxLength={2}
                    onChange={(event) =>
                      setReminderDraft({ ...reminderDraft, emoji: event.target.value })
                    }
                  />
                </label>
                <label>
                  时间（多个用逗号分隔）
                  <input
                    value={reminderDraft.times}
                    placeholder="19:00"
                    onChange={(event) =>
                      setReminderDraft({ ...reminderDraft, times: event.target.value })
                    }
                  />
                </label>
                <label>
                  绑定孩子
                  <select
                    value={reminderDraft.childId}
                    onChange={(event) =>
                      setReminderDraft({ ...reminderDraft, childId: event.target.value })
                    }
                  >
                    <option value="">全家</option>
                    {data.children.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  渠道
                  <select
                    value={reminderDraft.channel}
                    onChange={(event) =>
                      setReminderDraft({
                        ...reminderDraft,
                        channel: event.target.value as AssistantReminder['channel']
                      })
                    }
                  >
                    <option value="system">系统通知</option>
                    <option value="mi">小爱音箱</option>
                    <option value="both">通知 + 音箱</option>
                  </select>
                </label>
              </div>
              <div className="assistant-actions">
                <button type="button" className="btn" onClick={saveReminder}>
                  保存
                </button>
                <button type="button" className="btn ghost" onClick={() => setReminderDraft(null)}>
                  取消
                </button>
              </div>
            </div>
          )}

          <div className="settings-card">
            <ul className="assistant-list">
              {assistant.reminders.map((reminder) => (
                <li key={reminder.id}>
                  <span className="assistant-emoji">{reminder.emoji}</span>
                  <div>
                    <strong>{reminder.title}</strong>
                    <p>
                      {reminder.times.join('、')} ·{' '}
                      {reminder.childId
                        ? data.children.find((child) => child.id === reminder.childId)?.name ?? '孩子'
                        : '全家'}{' '}
                      ·{' '}
                      {reminder.channel === 'both'
                        ? '通知 + 音箱'
                        : reminder.channel === 'mi'
                          ? '音箱'
                          : '系统通知'}
                    </p>
                  </div>
                  <div className="assistant-actions">
                    <button type="button" className="btn ghost" onClick={() => toggleReminder(reminder)}>
                      {reminder.enabled ? '关闭' : '开启'}
                    </button>
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() =>
                        setReminderDraft({
                          id: reminder.id,
                          title: reminder.title,
                          emoji: reminder.emoji,
                          childId: reminder.childId ?? '',
                          times: reminder.times.join(','),
                          weekdays: reminder.weekdays,
                          channel: reminder.channel,
                          enabled: reminder.enabled
                        })
                      }
                    >
                      编辑
                    </button>
                    <button type="button" className="btn ghost" onClick={() => removeReminder(reminder.id)}>
                      删除
                    </button>
                  </div>
                </li>
              ))}
              {assistant.reminders.length === 0 && <li className="assistant-muted">还没有提醒</li>}
            </ul>
          </div>
        </div>
      )}

      {sub === 'tasks' && (
        <div className="assistant-stack">
          <div className="assistant-actions">
            <button type="button" className="btn" onClick={() => setTaskDraft(emptyTask())}>
              新建家庭任务
            </button>
          </div>

          {taskDraft && (
            <div className="settings-card">
              <strong>{taskDraft.id ? '编辑任务' : '新建家庭任务'}</strong>
              <div className="assistant-grid">
                <label>
                  任务名称
                  <input
                    value={taskDraft.title}
                    onChange={(event) => setTaskDraft({ ...taskDraft, title: event.target.value })}
                  />
                </label>
                <label>
                  绑定孩子
                  <select
                    value={taskDraft.childId}
                    onChange={(event) => setTaskDraft({ ...taskDraft, childId: event.target.value })}
                  >
                    <option value="">全家</option>
                    {data.children.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  任务类型
                  <select
                    value={taskDraft.kind}
                    onChange={(event) =>
                      setTaskDraft({
                        ...taskDraft,
                        kind: event.target.value as AssistantTask['kind']
                      })
                    }
                  >
                    <option value="family">家庭任务</option>
                    <option value="smart">智能任务</option>
                  </select>
                </label>
                <label>
                  周期
                  <select
                    value={taskDraft.type}
                    onChange={(event) =>
                      setTaskDraft({ ...taskDraft, type: event.target.value as TaskScheduleType })
                    }
                  >
                    <option value="daily">每天</option>
                    <option value="weekly">每周</option>
                    <option value="once">单次</option>
                  </select>
                </label>
                <label>
                  提醒时间
                  <input
                    value={taskDraft.time}
                    placeholder="19:00"
                    onChange={(event) => setTaskDraft({ ...taskDraft, time: event.target.value })}
                  />
                </label>
                {taskDraft.type === 'once' && (
                  <label>
                    日期
                    <input
                      type="date"
                      value={taskDraft.date}
                      onChange={(event) => setTaskDraft({ ...taskDraft, date: event.target.value })}
                    />
                  </label>
                )}
              </div>
              {taskDraft.type === 'weekly' && (
                <div className="assistant-weekdays">
                  {WEEKDAYS.map((label, index) => (
                    <label key={label}>
                      <input
                        type="checkbox"
                        checked={taskDraft.weekdays.includes(index)}
                        onChange={(event) =>
                          setTaskDraft({
                            ...taskDraft,
                            weekdays: event.target.checked
                              ? [...taskDraft.weekdays, index]
                              : taskDraft.weekdays.filter((day) => day !== index)
                          })
                        }
                      />
                      {label}
                    </label>
                  ))}
                </div>
              )}
              <label className="assistant-field">
                步骤（每行一个，最多 5 个）
                <textarea
                  rows={3}
                  value={taskDraft.steps}
                  onChange={(event) => setTaskDraft({ ...taskDraft, steps: event.target.value })}
                />
              </label>
              <div className="assistant-actions">
                <button type="button" className="btn" onClick={saveTask}>
                  保存
                </button>
                <button type="button" className="btn ghost" onClick={() => setTaskDraft(null)}>
                  取消
                </button>
              </div>
            </div>
          )}

          <div className="settings-card">
            <ul className="assistant-list">
              {data.assistantTasks.map((task) => {
                const now = new Date()
                const today = todayKey()
                const steps = taskStepsForDate(task, now)
                const done = steps.filter((step) => step.done).length
                const runs = data.taskRuns.filter(
                  (run) =>
                    run.taskId === task.id && run.date >= addDays(today, -6) && run.date <= today
                )
                const completedToday = runs.some(
                  (run) => run.date === today && run.status === 'done'
                )
                return (
                  <li key={task.id} className="assistant-task-item">
                    <div className="assistant-task-main">
                      <strong>
                        {task.kind === 'smart' ? '🤖 ' : '🏠 '}
                        {task.title}
                      </strong>
                      <p>
                        {taskScheduleLabel(task.schedule)} ·{' '}
                        {steps.length > 0 ? `${done}/${steps.length} 步` : '无步骤'} · 近 7 天完成{' '}
                        {runs.filter((run) => run.status === 'done').length} 次
                        {completedToday ? ' · 今天已完成' : ''}
                      </p>
                      {steps.length > 0 && (
                        <div className="assistant-steps">
                          {steps.map((step) => (
                            <label key={step.id}>
                              <input
                                type="checkbox"
                                checked={step.done}
                                onChange={(event) =>
                                  actions.toggleTaskStep(task.id, step.id, event.target.checked)
                                }
                              />
                              {step.title}
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="assistant-actions">
                      {steps.length === 0 && task.status === 'active' && (
                        <button
                          type="button"
                          className="btn"
                          onClick={() => actions.recordTaskRun(task.id, 'done')}
                        >
                          {completedToday ? '再次完成' : '完成今天'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn ghost"
                        onClick={() => actions.recordTaskRun(task.id, 'skipped')}
                      >
                        今天跳过
                      </button>
                      <button type="button" className="btn ghost" onClick={() => editTask(task)}>
                        编辑
                      </button>
                      <button
                        type="button"
                        className="btn ghost"
                        onClick={() => actions.deleteAssistantTask(task.id)}
                      >
                        删除
                      </button>
                    </div>
                  </li>
                )
              })}
              {data.assistantTasks.length === 0 && (
                <li className="assistant-muted">还没有任务，可以新建，或在「洞察」采纳 AI 的任务建议</li>
              )}
            </ul>
          </div>
        </div>
      )}

      {sub === 'memories' && (
        <div className="assistant-stack">
          <div className="assistant-actions">
            <select value={memoryChild} onChange={(event) => setMemoryChild(event.target.value)}>
              <option value="">当前孩子</option>
              {data.children.map((child) => (
                <option key={child.id} value={child.id}>
                  {child.name}
                </option>
              ))}
            </select>
            <label className="assistant-inline-check">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(event) => setShowArchived(event.target.checked)}
              />
              显示已归档
            </label>
            <button type="button" className="btn" onClick={() => setMemoryDraft(emptyMemory())}>
              添加记忆
            </button>
          </div>
          <p className="assistant-muted">
            记忆只保存在本地，用于 AI 决策参考；你可以随时核对、纠正或归档每一条。
          </p>

          {memoryDraft && (
            <div className="settings-card">
              <strong>{memoryDraft.id ? '编辑记忆' : '添加记忆'}</strong>
              <div className="assistant-grid">
                <label>
                  类型
                  <select
                    value={memoryDraft.kind}
                    onChange={(event) =>
                      setMemoryDraft({ ...memoryDraft, kind: event.target.value as MemoryKind })
                    }
                  >
                    {MEMORY_KINDS.map((kind) => (
                      <option key={kind} value={kind}>
                        {memoryKindLabel(kind)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  标签（空格或逗号分隔）
                  <input
                    value={memoryDraft.tags}
                    onChange={(event) => setMemoryDraft({ ...memoryDraft, tags: event.target.value })}
                  />
                </label>
              </div>
              <label className="assistant-field">
                内容（一句话，最多 80 字）
                <textarea
                  rows={2}
                  maxLength={80}
                  value={memoryDraft.content}
                  onChange={(event) => setMemoryDraft({ ...memoryDraft, content: event.target.value })}
                />
              </label>
              <div className="assistant-actions">
                <button type="button" className="btn" onClick={saveMemory}>
                  保存
                </button>
                <button type="button" className="btn ghost" onClick={() => setMemoryDraft(null)}>
                  取消
                </button>
              </div>
            </div>
          )}

          <div className="assistant-memory-grid">
            {filteredMemories.map((memory: MemoryItem) => (
              <div key={memory.id} className={`assistant-memory-card ${memory.status === 'archived' ? 'archived' : ''}`}>
                <div className="assistant-memory-head">
                  <span className="assistant-tag">{memoryKindLabel(memory.kind)}</span>
                  {memory.pinned && <span className="assistant-tag pinned">置顶</span>}
                  <span className="assistant-muted">
                    {memory.source === 'manual' ? '家长手记' : 'AI 提炼'} ·{' '}
                    {Math.round(memory.confidence * 100)}%
                  </span>
                </div>
                <p className="assistant-memory-content">{memory.content}</p>
                {memory.tags.length > 0 && (
                  <div className="assistant-tags">
                    {memory.tags.map((tag) => (
                      <span key={tag} className="assistant-tag">
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
                {memory.evidence.length > 0 && (
                  <p className="assistant-muted">依据：{memory.evidence.join('；')}</p>
                )}
                <p className="assistant-muted">
                  最近出现：
                  {new Date(memory.lastSeenAt ?? memory.updatedAt).toLocaleString('zh-CN', {
                    hour12: false
                  })}
                </p>
                <div className="assistant-actions">
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => actions.pinMemory(memory.id, !memory.pinned)}
                  >
                    {memory.pinned ? '取消置顶' : '置顶'}
                  </button>
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() =>
                      setMemoryDraft({
                        id: memory.id,
                        kind: memory.kind,
                        content: memory.content,
                        tags: memory.tags.join(' ')
                      })
                    }
                  >
                    编辑
                  </button>
                  {memory.status === 'active' && (
                    <button type="button" className="btn ghost" onClick={() => actions.archiveMemory(memory.id)}>
                      归档
                    </button>
                  )}
                </div>
              </div>
            ))}
            {filteredMemories.length === 0 && (
              <p className="assistant-muted">还没有记忆，生成总结后会自动沉淀，也可以手动添加。</p>
            )}
          </div>
        </div>
      )}

      {sub === 'insights' && (
        <div className="assistant-stack">
          <div className="settings-card">
            <h4>AI 工具</h4>
            {!desktop && (
              <p className="assistant-note">作业检查、书桌检查与天气提醒仅桌面端可用。</p>
            )}
            <div className="settings-row">
              <div>
                <strong>作业检查</strong>
                <p>上传作业照片，AI 给出鼓励式批改与改进建议</p>
              </div>
            </div>
            <div className="assistant-actions">
              <input
                value={homework.subject}
                placeholder="学科"
                onChange={(event) =>
                  setHomework((draft) => ({ ...draft, subject: event.target.value }))
                }
              />
              <input
                value={homework.grade}
                placeholder="年级（可选）"
                onChange={(event) =>
                  setHomework((draft) => ({ ...draft, grade: event.target.value }))
                }
              />
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(event) => void pickHomeworkImages(event.target.files)}
              />
              <button
                type="button"
                className="btn"
                disabled={!desktop || toolBusy !== ''}
                onClick={() => void runHomework()}
              >
                {toolBusy === 'homework' ? '检查中…' : '开始检查'}
              </button>
            </div>
            <textarea
              value={homework.note}
              placeholder="孩子的一句话说明（可选）"
              onChange={(event) =>
                setHomework((draft) => ({ ...draft, note: event.target.value }))
              }
            />
            {homework.images.length > 0 && (
              <p className="assistant-muted">已选择 {homework.images.length} 张图片（最多 2 张）</p>
            )}

            <div className="settings-row">
              <div>
                <strong>书桌检查</strong>
                <p>从摄像头抓一帧，核对：{assistant.deskCheck.checklist.join('、')}</p>
              </div>
            </div>
            <div className="assistant-actions">
              <select value={deviceId} onChange={(event) => selectDevice(event.target.value)}>
                <option value="">选择摄像头</option>
                {cameraDevices.map((device) => (
                  <option key={device.id} value={device.id}>
                    {device.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn"
                disabled={!desktop || !cameraReady || !deviceId || toolBusy !== ''}
                onClick={() => void runDeskCheck()}
              >
                {toolBusy === 'desk' ? '检查中…' : '检查书桌'}
              </button>
            </div>
            {!cameraReady && (
              <p className="assistant-muted">内置 ffmpeg 未就绪，请运行 npm run fetch:ffmpeg</p>
            )}
            {cameraDevices.length === 0 && (
              <p className="assistant-muted">还没有摄像头，请在「模型」页添加 RTSP 设备</p>
            )}

            <div className="settings-row">
              <div>
                <strong>上学提醒</strong>
                <p>
                  按天气与星期生成书包清单；城市：
                  {assistant.schoolReminder.city || '未设置'}
                </p>
              </div>
            </div>
            <div className="assistant-actions">
              <button
                type="button"
                className="btn"
                disabled={!desktop || toolBusy !== ''}
                onClick={() => void runSchoolReminder()}
              >
                {toolBusy === 'school' ? '生成中…' : '生成今日提醒'}
              </button>
            </div>
            {!assistant.allowImageToCloud && (
              <p className="assistant-muted">
                提示：作业图片与书桌画面需要先在「模型」页开启「作品图片上送」
              </p>
            )}
            {toolMsg && <p className="assistant-muted">{toolMsg}</p>}
          </div>
          <div className="assistant-actions">
            <select
              value={insightKind}
              onChange={(event) => setInsightKind(event.target.value as InsightKind | 'all')}
            >
              {INSIGHT_KINDS.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <ul className="assistant-list">
            {filteredInsights.map((insight) => (
              <li key={insight.id} className="assistant-insight-item">
                <div>
                  <strong>
                    {insight.title}
                    {insight.audience === 'child' ? ' · 给孩子的鼓励' : ''}
                  </strong>
                  <p className="assistant-clamp">{insight.content}</p>
                  <p className="assistant-muted">
                    {insight.date}
                    {insight.model ? ` · ${insight.model}` : ''}
                  </p>
                </div>
                <div className="assistant-actions">
                  {insight.kind === 'taskPlan' && (
                    <button type="button" className="btn" onClick={() => adoptIdea(insight)}>
                      采纳为任务
                    </button>
                  )}
                  {!insight.read && (
                    <button
                      type="button"
                      className="btn ghost"
                      onClick={() => actions.markInsightRead(insight.id)}
                    >
                      标为已读
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => actions.dismissInsight(insight.id)}
                  >
                    忽略
                  </button>
                </div>
              </li>
            ))}
            {filteredInsights.length === 0 && (
              <li className="assistant-muted">还没有洞察，生成总结后会出现在这里</li>
            )}
          </ul>
        </div>
      )}
    </section>
  )
}
