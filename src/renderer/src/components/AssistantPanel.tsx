import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type {
  AssistantReminder,
  AssistantTask,
  AiProviderPublic,
  CameraFirewallStatus,
  Insight,
  InsightKind,
  MemoryItem,
  MemoryKind,
  MiCameraDevice,
  RtspPublic,
  TaskSchedule,
  TaskScheduleType,
  TokenUsageRecord
} from '@shared/types'
import Modal from './Modal'
import CameraCapture from './CameraCapture'
import AssistantChat from './AssistantChat'
import { useApp } from '../store'
import { memoryKindLabel } from '@shared/ai/memory'
import { buildAssistantNudges } from '@shared/ai/nudge'
import { AI_PROVIDER_PRESETS, findProviderPreset } from '@shared/ai/providers'
import { taskScheduleLabel, taskStepsForDate } from '@shared/ai/task'
import { addDays } from '@shared/ai/time'
import { isDesktop } from '../lib/storage'
import { confirm } from '../lib/confirm'
import { todayKey, uid } from '../lib/date'
import { enhanceImage } from '../lib/imaging'
import { prepareImage } from '../lib/image'
import {
  USAGE_RANGES,
  formatTokens,
  summarizeTokenUsage,
  type UsageRange
} from '../lib/tokenUsage'
import { runDigestForAll } from '../lib/assistant/engine'
import { insightClosure } from '../lib/insightPolicy'
import {
  requestDeskCheck,
  requestHomeworkReview,
  requestSchoolReminder
} from '../lib/assistant/phase2'

type SubTab =
  | 'chat'
  | 'overview'
  | 'models'
  | 'reminders'
  | 'tasks'
  | 'memories'
  | 'insights'
  | 'cameras'

const SUB_TABS: { key: SubTab; label: string; icon: string }[] = [
  { key: 'chat', label: '对话', icon: '💬' },
  { key: 'overview', label: '概览', icon: '📊' },
  { key: 'models', label: '模型', icon: '🧠' },
  { key: 'reminders', label: '提醒', icon: '⏰' },
  { key: 'tasks', label: '任务', icon: '🗂️' },
  { key: 'memories', label: '记忆', icon: '💡' },
  { key: 'insights', label: '洞察', icon: '✨' },
  { key: 'cameras', label: '摄像头', icon: '📷' }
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

interface CameraForm {
  id?: string
  source: 'mi' | 'manual'
  label: string
  url: string
  username: string
  password: string
  passwordSet: boolean
}

function Card({
  icon,
  title,
  desc,
  tone,
  actions,
  children
}: {
  icon: string
  title: string
  desc?: string
  tone?: 'mint' | 'sun' | 'sky' | 'pink'
  actions?: ReactNode
  children: ReactNode
}): JSX.Element {
  return (
    <section className="settings-card assistant-card">
      <div className="assistant-card-head">
        <span className={`assistant-card-icon ${tone ? `tone-${tone}` : ''}`}>{icon}</span>
        <div className="assistant-card-title">
          <h4>{title}</h4>
          {desc && <p>{desc}</p>}
        </div>
        {actions && <div className="assistant-actions">{actions}</div>}
      </div>
      {children}
    </section>
  )
}

function Empty({ icon, children }: { icon: string; children: ReactNode }): JSX.Element {
  return (
    <div className="assistant-empty">
      <span>{icon}</span>
      {children}
    </div>
  )
}

function TokenUsageCard(): JSX.Element {
  const [range, setRange] = useState<UsageRange>('today')
  const [records, setRecords] = useState<TokenUsageRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const api = window.babyAPI
    if (!api?.aiTokenUsage) {
      setRecords([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
      setRecords(await api.aiTokenUsage(since))
    } catch {
      setError('读取 Token 用量失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const summary = useMemo(() => summarizeTokenUsage(records, range), [records, range])

  return (
    <Card
      icon="📊"
      tone="mint"
      title="Token 用量"
      desc="统计本机模型调用的输入、输出与总消耗"
      actions={
        <button
          type="button"
          className="btn btn-ghost small"
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? '读取中…' : '刷新'}
        </button>
      }
    >
      <div className="token-usage-ranges">
        {USAGE_RANGES.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`token-usage-range ${range === item.key ? 'active' : ''}`}
            onClick={() => setRange(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {error && <p className="assistant-error">{error}</p>}
      <div className="token-usage-grid">
        <div>
          <span>总 Token</span>
          <strong>{formatTokens(summary.totals.total)}</strong>
        </div>
        <div>
          <span>输入</span>
          <strong>{formatTokens(summary.totals.input)}</strong>
        </div>
        <div>
          <span>输出</span>
          <strong>{formatTokens(summary.totals.output)}</strong>
        </div>
        <div>
          <span>调用次数</span>
          <strong>{summary.totals.calls} 次</strong>
        </div>
      </div>
      {summary.models.length > 0 ? (
        <ul className="token-usage-models">
          {summary.models.slice(0, 5).map((item) => (
            <li key={item.model}>
              <span>{item.model}</span>
              <em>
                {item.calls} 次 · {formatTokens(item.total)}
              </em>
            </li>
          ))}
        </ul>
      ) : (
        <p className="assistant-muted">
          {loading ? '正在读取用量…' : '这个时间段还没有模型调用记录'}
        </p>
      )}
    </Card>
  )
}

export default function AssistantPanel() {
  const { data, actions } = useApp()
  const [sub, setSub] = useState<SubTab>('chat')
  const [chatSeed, setChatSeed] = useState('')
  const [providers, setProviders] = useState<AiProviderPublic[]>([])
  const [providerDraft, setProviderDraft] = useState<ProviderDraft>(emptyProvider)
  const [providerMsg, setProviderMsg] = useState('')
  const [providerTest, setProviderTest] = useState<{
    id: string
    state: 'running' | 'ok' | 'fail'
    text: string
  } | null>(null)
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
  const [homeworkCameraOpen, setHomeworkCameraOpen] = useState(false)
  const [cameraDevices, setCameraDevices] = useState<RtspPublic[]>([])
  const [miCameras, setMiCameras] = useState<MiCameraDevice[]>([])
  const [miCameraError, setMiCameraError] = useState('')
  const [go2rtcReady, setGo2rtcReady] = useState(true)
  const [firewallStatus, setFirewallStatus] = useState<CameraFirewallStatus>('unsupported')
  const [firewallTipOpen, setFirewallTipOpen] = useState(false)
  const [firewallBusy, setFirewallBusy] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [deviceId, setDeviceId] = useState(data?.settings.assistant?.deskCheck?.deviceId ?? '')
  const [cameraForm, setCameraForm] = useState<CameraForm | null>(null)
  const [cameraTesting, setCameraTesting] = useState('')
  const [cameraPreview, setCameraPreview] = useState<{
    id: string
    label: string
    image?: string
    error?: string
  } | null>(null)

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

  const refreshCameras = useCallback(async (): Promise<{
    manual: RtspPublic[]
    mi: MiCameraDevice[]
  }> => {
    const api = window.babyAPI
    if (!api) return { manual: [], mi: [] }
    try {
      const [manual, mi, ready, firewall] = await Promise.all([
        api.cameraListDevices?.() ?? Promise.resolve([]),
        api.cameraListMiDevices?.() ??
          Promise.resolve({ ok: true, devices: [] as MiCameraDevice[] }),
        api.cameraHasFfmpeg?.() ?? Promise.resolve(false),
        api.cameraFirewallStatus?.() ?? Promise.resolve('unsupported' as CameraFirewallStatus)
      ])
      setCameraDevices(manual)
      setMiCameras(mi.devices ?? [])
      setMiCameraError(mi.ok ? '' : mi.error ?? '获取米家摄像头失败')
      setGo2rtcReady(mi.go2rtc !== false)
      setCameraReady(Boolean(ready))
      setFirewallStatus(firewall)
      return { manual, mi: mi.devices ?? [] }
    } catch {
      setCameraDevices([])
      setMiCameras([])
      setMiCameraError('获取摄像头失败，请稍后重试')
      setCameraReady(false)
      return { manual: [], mi: [] }
    }
  }, [])

  useEffect(() => {
    let alive = true
    void (async () => {
      const cameras = await refreshCameras()
      if (!alive) return
      const preferred = data?.settings.assistant?.deskCheck?.deviceId
      const ids = [
        ...cameras.mi.map((item) => item.id),
        ...cameras.manual.map((item) => item.id ?? '')
      ]
      if (!preferred || !ids.includes(preferred)) {
        // 优先选同网段在线的米家摄像头，其次任意米家设备，最后才是手动 RTSP
        const usable = cameras.mi.find(
          (item) => item.online && item.sameNetwork !== false
        )?.id
        const first = usable ?? cameras.mi[0]?.id ?? cameras.manual[0]?.id ?? ''
        if (first) setDeviceId(first)
      }
    })()
    return () => {
      alive = false
    }
  }, [data?.settings.assistant?.deskCheck?.deviceId, refreshCameras])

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

  const closure = useMemo(
    () => insightClosure(data?.insights ?? [], data?.assistantTasks ?? [], data?.taskRuns ?? []),
    [data?.insights, data?.assistantTasks, data?.taskRuns]
  )
  const doneTaskIds = useMemo(() => {
    const ids = new Set<string>()
    for (const task of data?.assistantTasks ?? []) {
      if (task.status === 'done' || task.doneAt) ids.add(task.id)
    }
    for (const run of data?.taskRuns ?? []) {
      if (run.status === 'done') ids.add(run.taskId)
    }
    return ids
  }, [data?.assistantTasks, data?.taskRuns])

  const allCameras = useMemo(
    () => [
      ...miCameras.map((item) => ({
        id: item.id,
        label: item.label,
        hint: item.ip || '米家摄像头',
        source: 'mi' as const
      })),
      ...cameraDevices
        .filter((item) => item.id)
        .map((item) => ({
          id: item.id as string,
          label: item.label,
          hint: item.url,
          source: 'manual' as const
        }))
    ],
    [miCameras, cameraDevices]
  )

  const activeCamera = allCameras.find((item) => item.id === deviceId)

  // 同一网段且在线的摄像头才可能本地直连，其余折叠起来避免干扰
  const miUsable = useMemo(
    () => miCameras.filter((item) => item.online && item.sameNetwork !== false),
    [miCameras]
  )
  const miUnusable = useMemo(
    () => miCameras.filter((item) => !item.online || item.sameNetwork === false),
    [miCameras]
  )
  const enabledReminders = (data?.settings.assistant?.reminders ?? []).filter(
    (item) => item.enabled
  ).length
  const unreadInsights = (data?.insights ?? []).filter(
    (item) => !item.dismissed && !item.read
  ).length
  const activeMemories = (data?.memories ?? []).filter((item) => item.status === 'active').length
  const nudges = useMemo(
    () =>
      data
        ? buildAssistantNudges(
            data,
            data.activeChildId ?? data.children[0]?.id ?? '',
            todayKey()
          )
        : [],
    [data]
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
    const ok = await confirm({
      title: '删除这个模型配置？',
      message: '已加密保存的 API Key 会一并移除。',
      confirmText: '删除配置',
      tone: 'danger'
    })
    if (!ok) return
    await window.babyAPI.aiDeleteProvider(id)
    if (ai.activeProviderId === id) actions.updateAiSettings({ activeProviderId: '' })
    await refreshProviders()
  }

  const testProvider = async (id: string): Promise<void> => {
    if (!window.babyAPI?.aiTestProvider) return
    if (providerTest?.id === id && providerTest.state === 'running') return
    setProviderTest({ id, state: 'running', text: '正在测试连接，最长约 20 秒…' })
    try {
      const result = await window.babyAPI.aiTestProvider(id)
      setProviderTest({
        id,
        state: result.ok ? 'ok' : 'fail',
        text: result.ok
          ? `连接成功，用时 ${result.latencyMs ?? 0} ms`
          : `连接失败：${result.error ?? '未知错误'}`
      })
    } catch (error) {
      setProviderTest({
        id,
        state: 'fail',
        text: `连接失败：${error instanceof Error ? error.message : '未知错误'}`
      })
    }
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
    try {
      const images: string[] = []
      for (const file of Array.from(files).slice(0, 2)) {
        const prepared = await enhanceImage(await prepareImage(file), 'document')
        images.push(prepared.dataUrl)
      }
      setHomework((draft) => ({ ...draft, images }))
    } catch (error) {
      setToolMsg(error instanceof Error ? error.message : '图片处理失败，请换一张试试')
    }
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

  const openNewCamera = (): void => {
    setCameraForm({
      source: 'manual',
      label: '',
      url: '',
      username: '',
      password: '',
      passwordSet: false
    })
  }

  const openManualCamera = (device: RtspPublic): void => {
    setCameraForm({
      id: device.id,
      source: 'manual',
      label: device.label,
      url: device.url,
      username: device.username ?? '',
      password: '',
      passwordSet: device.passwordSet
    })
  }

  const saveCamera = async (): Promise<void> => {
    const api = window.babyAPI
    if (!cameraForm || !api?.cameraSaveDevice) return
    if (!cameraForm.label.trim() || !cameraForm.url.trim()) {
      actions.showToast('请填写摄像头名称和 RTSP 地址')
      return
    }
    const saved = await api.cameraSaveDevice({
      id: cameraForm.id,
      label: cameraForm.label.trim(),
      url: cameraForm.url.trim(),
      username: cameraForm.username.trim() || undefined,
      password: cameraForm.password || undefined
    })
    setCameraForm(null)
    await refreshCameras()
    if (!deviceId && saved.id) selectDevice(saved.id)
    actions.showToast('摄像头已保存')
  }

  const removeCamera = async (id: string): Promise<void> => {
    const api = window.babyAPI
    if (!api?.cameraDeleteDevice) return
    const ok = await confirm({
      title: '删除这个摄像头配置？',
      message: '已加密保存的密码会一并移除。',
      confirmText: '删除配置',
      tone: 'danger'
    })
    if (!ok) return
    await api.cameraDeleteDevice(id)
    await refreshCameras()
    if (deviceId === id) selectDevice('')
  }

  const authorizeCamera = async (): Promise<void> => {
    const api = window.babyAPI
    if (!api?.cameraAuthorizeFirewall) {
      actions.showToast('当前环境不支持摄像头授权')
      return
    }
    setFirewallBusy(true)
    try {
      const result = await api.cameraAuthorizeFirewall()
      if (result.ok) {
        setFirewallStatus('granted')
        setFirewallTipOpen(false)
        actions.showToast('摄像头已启用，可以测试画面了')
        return
      }
      if (result.canceled) {
        actions.showToast('已取消授权，需要时再点「启用摄像头直连」')
        return
      }
      actions.showToast(result.error ?? '授权失败，请稍后重试')
    } finally {
      setFirewallBusy(false)
    }
  }

  const testCamera = async (id: string, label: string): Promise<void> => {
    const api = window.babyAPI
    if (!api?.cameraCapture) return
    setCameraTesting(id)
    setCameraPreview(null)
    const result = await api.cameraCapture(id)
    setCameraTesting('')
    setCameraPreview({
      id,
      label,
      image: result.ok ? result.preview : undefined,
      error: result.ok
        ? result.preview
          ? undefined
          : '抓帧成功，但这次没有生成预览图'
        : result.error ?? '抓帧失败'
    })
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
    actions.adoptInsightIdea(insight.id, {
      title: idea.title,
      reason: idea.reason,
      steps: idea.steps ?? [],
      schedule: idea.schedule ?? { type: 'daily', time: '19:00' }
    })
  }

  const homeworkToTask = (insight: Insight): void => {
    const review = insight.data as { mistakes?: string[]; tips?: string[] } | undefined
    if (!review) return
    const subject = insight.title.replace(/^作业检查：/, '').trim() || '作业'
    const steps = (review.tips?.length ? review.tips : review.mistakes ?? []).slice(0, 3)
    actions.adoptInsightIdea(insight.id, {
      title: `练习：${subject}`,
      reason: review.mistakes?.length ? review.mistakes.join('；') : '根据作业检查结果安排的练习',
      steps: steps.length > 0 ? steps : ['完成一次练习'],
      schedule: { type: 'once', date: todayKey(), time: '19:00' }
    })
  }

  const deskToTask = (insight: Insight): void => {
    const check = insight.data as { missing?: string[] } | undefined
    const missing = check?.missing ?? []
    if (missing.length === 0) return
    actions.adoptInsightIdea(insight.id, {
      title: '整理书桌',
      reason: '书桌检查中还有物品没有出现在画面里',
      steps: missing.map((item) => `把${item}放回原位`).slice(0, 5),
      schedule: { type: 'once', date: todayKey(), time: '19:00' }
    })
  }

  const schoolToReminder = (): void => {
    const reminder: AssistantReminder = {
      id: uid('rem'),
      title: '上学准备',
      emoji: '🎒',
      childId: null,
      times: [assistant.schoolReminder.time || '07:20'],
      weekdays: assistant.schoolReminder.weekdays,
      channel: 'system',
      enabled: true,
      createdAt: new Date().toISOString()
    }
    actions.updateAssistantSettings({ reminders: [...assistant.reminders, reminder] })
    actions.showToast('已设为每日上学提醒')
  }

  const renderMiCamera = (camera: MiCameraDevice): JSX.Element => (
    <div
      key={camera.id}
      className={`assistant-camera ${deviceId === camera.id ? 'selected' : ''}`}
    >
      <span className="assistant-camera-icon">🎥</span>
      <div className="assistant-camera-main">
        <strong>{camera.label}</strong>
        <p>
          {camera.model}
          {camera.ip ? ` · ${camera.ip}` : ' · 未获取到局域网地址'}
        </p>
        <div className="assistant-camera-tags">
          <span className={`assistant-status ${camera.online ? '' : 'off'}`}>
            {camera.online ? '在线' : '离线'}
          </span>
          {camera.sameNetwork === false && (
            <span className="assistant-status other">不同网段</span>
          )}
          <span className="assistant-status">本地直连</span>
          {deviceId === camera.id && (
            <span className="assistant-status picked">检查设备</span>
          )}
        </div>
      </div>
      <div className="assistant-actions">
        <button
          type="button"
          className="btn btn-ghost small"
          onClick={() => selectDevice(camera.id)}
        >
          {deviceId === camera.id ? '已选用' : '选用'}
        </button>
        <button
          type="button"
          className="btn btn-ghost small"
          disabled={!cameraReady || !go2rtcReady || cameraTesting !== ''}
          onClick={() => void testCamera(camera.id, camera.label)}
        >
          {cameraTesting === camera.id ? '连接中…' : '测试画面'}
        </button>
      </div>
    </div>
  )

  return (
    <section className="panel-section assistant-panel">
      <div className="panel-section-head">
        <div>
          <h3>小芽助手</h3>
          <p>记忆沉淀、模型网关与主动提醒；AI 调用只在桌面端进行</p>
        </div>
        <label className="assistant-toggle">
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

      {sub === 'chat' && (
        <AssistantChat
          onOpenModels={() => setSub('models')}
          seedPrompt={chatSeed}
          onSeedConsumed={() => setChatSeed('')}
        />
      )}

      {sub === 'overview' && (
        <div className="assistant-stack">
          <Card
            icon="🌤️"
            tone="sun"
            title="小芽的今日建议"
            desc="根据最近记录本地生成，不调用模型；点「问问小芽」可直接带到对话里"
          >
            {nudges.length === 0 ? (
              <Empty icon="🌱">最近状态不错，暂无特别提醒</Empty>
            ) : (
              <ul className="assistant-nudge-list">
                {nudges.map((nudge) => (
                  <li key={nudge.id} className="assistant-nudge-item">
                    <span className="assistant-nudge-icon">{nudge.icon}</span>
                    <div>
                      <strong>{nudge.title}</strong>
                      <p>{nudge.detail}</p>
                    </div>
                    {nudge.prompt ? (
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => {
                          setChatSeed(nudge.prompt)
                          setSub('chat')
                        }}
                      >
                        问问小芽
                      </button>
                    ) : nudge.id === 'city_missing' ? (
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => setSub('insights')}
                      >
                        去设置
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => setSub('models')}
                      >
                        去设置
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="assistant-quick-actions">
            <button type="button" className="btn btn-primary small" onClick={() => setSub('chat')}>
              💬 问问小芽
            </button>
            <button
              type="button"
              className="btn btn-ghost small"
              disabled={busy}
              onClick={() => void generateDigest()}
            >
              📊 立即生成总结
            </button>
            <button type="button" className="btn btn-ghost small" onClick={() => setSub('insights')}>
              🎒 上学提醒 / 作业检查
            </button>
          </div>

          <div className="assistant-stat-grid">
            <div className="assistant-stat">
              <span>AI 状态</span>
              <strong>
                {!desktop ? '仅本地' : ai.enabled ? '已开启' : '未开启'}
              </strong>
              <small>
                {!desktop
                  ? '浏览器/Android 仅支持统计与提醒'
                  : ai.enabled
                    ? activeProvider?.label ?? '未选择模型'
                    : '记忆与提醒仍可本地运行'}
              </small>
            </div>
            <div className="assistant-stat">
              <span>启用中的提醒</span>
              <strong>{enabledReminders}</strong>
              <small>共 {assistant.reminders.length} 条</small>
            </div>
            <div className="assistant-stat">
              <span>长期记忆</span>
              <strong>{activeMemories}</strong>
              <small>只保存在本机</small>
            </div>
            <div className="assistant-stat">
              <span>未读洞察</span>
              <strong>{unreadInsights}</strong>
              <small>默认保留最近 30 天</small>
            </div>
          </div>

          <Card
            icon="🌱"
            tone="mint"
            title="成长总结"
            desc="按天汇总打卡、作品与勋章，生成后会写入洞察"
            actions={
              <button
                type="button"
                className="btn btn-primary small"
                disabled={busy}
                onClick={() => void generateDigest()}
              >
                {busy ? '生成中…' : '立即生成总结'}
              </button>
            }
          >
            <div className="assistant-grid">
              <label>
                每日总结时间
                <input
                  type="time"
                  value={assistant.digestTime}
                  onChange={(event) =>
                    actions.updateAssistantSettings({ digestTime: event.target.value })
                  }
                />
              </label>
              <label>
                每周总结日
                <select
                  value={assistant.weeklyDigestDay}
                  onChange={(event) =>
                    actions.updateAssistantSettings({
                      weeklyDigestDay: Number(event.target.value)
                    })
                  }
                >
                  {WEEKDAYS.map((day, index) => (
                    <option key={day} value={index}>
                      周{day}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                最近一次总结
                <input readOnly value={assistant.lastDigestDate || '还没有生成过'} />
              </label>
            </div>
            {digestError && <p className="assistant-error">{digestError}</p>}
          </Card>

          <Card
            icon="⏰"
            tone="sun"
            title="今日提醒"
            desc="到点后通过系统通知或小爱音箱提醒"
            actions={
              <button
                type="button"
                className="btn btn-ghost small"
                onClick={() => setSub('reminders')}
              >
                管理提醒
              </button>
            }
          >
            {assistant.reminders.length === 0 ? (
              <Empty icon="⏰">还没有提醒，去「提醒」页建一条吧</Empty>
            ) : (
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
              </ul>
            )}
          </Card>

          <Card
            icon="✨"
            tone="pink"
            title="最近洞察"
            desc="总结、建议、作业与书桌检查的结果都会汇总在这里"
            actions={
              <button
                type="button"
                className="btn btn-ghost small"
                onClick={() => setSub('insights')}
              >
                查看全部
              </button>
            }
          >
            {recentInsights.length === 0 ? (
              <Empty icon="✨">还没有洞察，点「立即生成总结」试试</Empty>
            ) : (
              <ul className="assistant-list">
                {recentInsights.map((insight) => (
                  <li key={insight.id}>
                    <div>
                      <strong>{insight.title}</strong>
                      <p className="assistant-clamp">{insight.content}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {sub === 'models' && (
        <div className="assistant-stack">
          {!desktop && (
            <div className="assistant-note">模型网关仅桌面端可用；当前可以使用本地记忆、任务与提醒。</div>
          )}
          <TokenUsageCard />
          <Card
            icon="🧠"
            tone="sky"
            title="AI 开关与隐私"
            desc="关闭后所有 AI 功能降级为本地统计与本地提醒"
          >
            <div className="settings-row">
              <div>
                <strong>启用 AI</strong>
                <p>关闭后所有 AI 功能降级为本地统计与本地提醒</p>
              </div>
              <label className="assistant-toggle">
                <input
                  type="checkbox"
                  checked={ai.enabled}
                  disabled={!desktop}
                  onChange={(event) => actions.updateAiSettings({ enabled: event.target.checked })}
                />
              </label>
            </div>
            <div className="settings-row">
              <div>
                <strong>展示后自动 AI 点评</strong>
                <p>作品「展示给家人」后自动调用模型点评，会产生模型调用费用，默认关闭</p>
              </div>
              <label className="assistant-toggle">
                <input
                  type="checkbox"
                  checked={assistant.autoWorkReview}
                  disabled={!desktop}
                  onChange={(event) =>
                    actions.updateAssistantSettings({ autoWorkReview: event.target.checked })
                  }
                />
              </label>
            </div>
            <div className="settings-row">
              <div>
                <strong>图片上送</strong>
                <p>开启后作品点评、作业检查、书桌检查和成长档案拍照识别会把图片发送到所选模型厂商，默认关闭</p>
              </div>
              <label className="assistant-toggle">
                <input
                  type="checkbox"
                  checked={assistant.allowImageToCloud}
                  disabled={!desktop}
                  onChange={async (event) => {
                    const checked = event.target.checked
                    if (checked) {
                      const ok = await confirm({
                        title: '开启图片上送？',
                        message: '作品与成长档案图片会发送到所选模型厂商，仅用于本次识别。',
                        detail: '可以随时在这里关闭。',
                        confirmText: '确认开启',
                        tone: 'warn',
                        icon: '📤'
                      })
                      if (!ok) {
                        event.target.checked = false
                        return
                      }
                    }
                    actions.updateAssistantSettings({ allowImageToCloud: checked })
                  }}
                />
              </label>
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
          </Card>

          <Card
            icon="🔌"
            tone="sun"
            title={providerDraft.id ? '编辑模型配置' : '添加模型配置'}
            desc="厂商预设会自动填写接口地址，API Key 只在保存时写入"
          >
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
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void saveProvider()}
              >
                保存配置
              </button>
              {providerDraft.id && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setProviderDraft(emptyProvider())}
                >
                  取消
                </button>
              )}
            </div>
          </Card>

          <Card
            icon="📦"
            tone="mint"
            title="已配置模型"
            desc="同一时间只启用一个模型，Key 缺失时会提示"
          >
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
                    {providerTest?.id === provider.id && (
                      <p
                        className={
                          providerTest.state === 'fail' ? 'assistant-error' : 'assistant-muted'
                        }
                      >
                        {providerTest.text}
                      </p>
                    )}
                  </div>
                  <div className="assistant-actions">
                    {ai.activeProviderId === provider.id ? (
                      <button type="button" className="btn btn-secondary small" disabled>
                        已启用
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary small"
                        onClick={() => {
                          actions.updateAiSettings({ activeProviderId: provider.id })
                          actions.showToast(`已启用：${provider.label}`)
                        }}
                      >
                        启用
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      disabled={providerTest?.id === provider.id && providerTest.state === 'running'}
                      onClick={() => void testProvider(provider.id)}
                    >
                      {providerTest?.id === provider.id && providerTest.state === 'running'
                        ? '测试中…'
                        : '测试'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      onClick={() => editProvider(provider)}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger small"
                      onClick={() => void removeProvider(provider.id)}
                    >
                      删除
                    </button>
                  </div>
                </li>
              ))}
              {providers.length === 0 && (
                <li className="assistant-list-empty">
                  <Empty icon="🧠">还没有配置模型，先在上方添加一个</Empty>
                </li>
              )}
            </ul>
          </Card>
        </div>
      )}

      {sub === 'reminders' && (
        <div className="assistant-stack">
          <div className="assistant-actions assistant-toolbar">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setReminderDraft(emptyReminder())}
            >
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
                className="btn btn-ghost small"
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
            <Card
              icon={reminderDraft.id ? '✏️' : '➕'}
              tone="sun"
              title={reminderDraft.id ? '编辑提醒' : '新建提醒'}
              desc="时间可以填多个，用逗号分隔"
            >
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
                <button type="button" className="btn btn-primary" onClick={saveReminder}>
                  保存
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setReminderDraft(null)}
                >
                  取消
                </button>
              </div>
            </Card>
          )}

          <Card
            icon="⏰"
            tone="mint"
            title="提醒列表"
            desc={`共 ${assistant.reminders.length} 条，关闭后不会通知`}
          >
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
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      onClick={() => toggleReminder(reminder)}
                    >
                      {reminder.enabled ? '关闭' : '开启'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost small"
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
                    <button
                      type="button"
                      className="btn btn-danger small"
                      onClick={() => removeReminder(reminder.id)}
                    >
                      删除
                    </button>
                  </div>
                </li>
              ))}
              {assistant.reminders.length === 0 && (
                <li className="assistant-list-empty">
                  <Empty icon="⏰">还没有提醒，用上面的模板快速建一条</Empty>
                </li>
              )}
            </ul>
          </Card>
        </div>
      )}

      {sub === 'tasks' && (
        <div className="assistant-stack">
          <div className="assistant-toolbar">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setTaskDraft(emptyTask())}
            >
              新建家庭任务
            </button>
          </div>

          {taskDraft && (
            <Card
              icon={taskDraft.id ? '✏️' : '➕'}
              tone="sun"
              title={taskDraft.id ? '编辑任务' : '新建家庭任务'}
              desc="按周期生成今日任务，步骤最多 5 个"
            >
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
                <button type="button" className="btn btn-primary" onClick={saveTask}>
                  保存
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setTaskDraft(null)}
                >
                  取消
                </button>
              </div>
            </Card>
          )}

          <Card
            icon="🗂️"
            tone="mint"
            title="任务列表"
            desc="勾选步骤即完成；周期任务每天自动复位"
          >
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
                          className="btn btn-primary small"
                          onClick={() => actions.recordTaskRun(task.id, 'done')}
                        >
                          {completedToday ? '再次完成' : '完成今天'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => actions.recordTaskRun(task.id, 'skipped')}
                      >
                        今天跳过
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => editTask(task)}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger small"
                        onClick={() => actions.deleteAssistantTask(task.id)}
                      >
                        删除
                      </button>
                    </div>
                  </li>
                )
              })}
              {data.assistantTasks.length === 0 && (
                <li className="assistant-list-empty">
                  <Empty icon="🗂️">还没有任务，可以新建，或在「洞察」采纳 AI 的任务建议</Empty>
                </li>
              )}
            </ul>
          </Card>
        </div>
      )}

      {sub === 'memories' && (
        <div className="assistant-stack">
          <div className="assistant-actions assistant-toolbar">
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
            <button
              type="button"
              className="btn btn-primary small"
              onClick={() => setMemoryDraft(emptyMemory())}
            >
              添加记忆
            </button>
          </div>
          <p className="assistant-hint">
            记忆只保存在本地，用于 AI 决策参考；你可以随时核对、纠正或归档每一条。
          </p>

          {memoryDraft && (
            <Card
              icon={memoryDraft.id ? '✏️' : '➕'}
              tone="pink"
              title={memoryDraft.id ? '编辑记忆' : '添加记忆'}
              desc="用一句话记录孩子的习惯、偏好或重要事件"
            >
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
                <button type="button" className="btn btn-primary" onClick={saveMemory}>
                  保存
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setMemoryDraft(null)}
                >
                  取消
                </button>
              </div>
            </Card>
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
                    className="btn btn-ghost small"
                    onClick={() => actions.pinMemory(memory.id, !memory.pinned)}
                  >
                    {memory.pinned ? '取消置顶' : '置顶'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost small"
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
                    <button
                      type="button"
                      className="btn btn-secondary small"
                      onClick={() => actions.archiveMemory(memory.id)}
                    >
                      归档
                    </button>
                  )}
                </div>
              </div>
            ))}
            {filteredMemories.length === 0 && (
              <Empty icon="💡">还没有记忆，生成总结后会自动沉淀，也可以手动添加</Empty>
            )}
          </div>
        </div>
      )}

      {sub === 'insights' && (
        <div className="assistant-stack">
          <Card
            icon="🛠️"
            tone="sky"
            title="AI 工具"
            desc="作业与书桌画面会上送模型，需先开启「图片上送」"
          >
            {!desktop && (
              <p className="assistant-note">作业检查、书桌检查与天气提醒仅桌面端可用。</p>
            )}

            <div className="assistant-tool">
              <div className="assistant-tool-head">
                <span className="assistant-card-icon tone-pink">📚</span>
                <div>
                  <h5>作业检查</h5>
                  <p>上传作业照片，AI 给出鼓励式批改与改进建议</p>
                </div>
              </div>
              <div className="assistant-grid">
                <label>
                  学科
                  <input
                    value={homework.subject}
                    placeholder="如 语文"
                    onChange={(event) =>
                      setHomework((draft) => ({ ...draft, subject: event.target.value }))
                    }
                  />
                </label>
                <label>
                  年级（可选）
                  <input
                    value={homework.grade}
                    placeholder="如 二年级"
                    onChange={(event) =>
                      setHomework((draft) => ({ ...draft, grade: event.target.value }))
                    }
                  />
                </label>
                <label>
                  作业照片（最多 2 张）
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(event) => void pickHomeworkImages(event.target.files)}
                  />
                </label>
              </div>
              <textarea
                rows={2}
                value={homework.note}
                placeholder="孩子的一句话说明（可选）"
                onChange={(event) =>
                  setHomework((draft) => ({ ...draft, note: event.target.value }))
                }
              />
              <div className="assistant-actions">
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={!desktop || toolBusy !== '' || homework.images.length >= 2}
                  onClick={() => setHomeworkCameraOpen(true)}
                >
                  📷 用摄像头拍照
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!desktop || toolBusy !== ''}
                  onClick={() => void runHomework()}
                >
                  {toolBusy === 'homework' ? '检查中…' : '开始检查'}
                </button>
                {homework.images.length > 0 && (
                  <span className="assistant-hint">已选择 {homework.images.length} 张图片</span>
                )}
              </div>
            </div>

            <div className="assistant-tool">
              <div className="assistant-tool-head">
                <span className="assistant-card-icon tone-mint">🪑</span>
                <div>
                  <h5>书桌检查</h5>
                  <p>从摄像头抓一帧，核对：{assistant.deskCheck.checklist.join('、')}</p>
                </div>
              </div>
              <div className="assistant-actions">
                <select value={deviceId} onChange={(event) => selectDevice(event.target.value)}>
                  <option value="">选择摄像头</option>
                  {allCameras.map((camera) => (
                    <option key={camera.id} value={camera.id}>
                      {camera.label}
                      {camera.source === 'mi' ? '（米家）' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!desktop || !cameraReady || !deviceId || toolBusy !== ''}
                  onClick={() => void runDeskCheck()}
                >
                  {toolBusy === 'desk' ? '检查中…' : '检查书桌'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setSub('cameras')}
                >
                  管理摄像头
                </button>
              </div>
              {!cameraReady && (
                <p className="assistant-hint">ffmpeg 未就绪，首次使用会自动下载视频组件</p>
              )}
              {allCameras.length === 0 && (
                <p className="assistant-hint">还没有摄像头，去「摄像头」页获取米家设备或手动添加</p>
              )}
            </div>

            <div className="assistant-tool">
              <div className="assistant-tool-head">
                <span className="assistant-card-icon tone-sun">🎒</span>
                <div>
                  <h5>上学提醒</h5>
                  <p>
                    按天气与星期生成书包清单；城市：
                    {assistant.schoolReminder.city || '未设置'}
                  </p>
                </div>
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
              </div>
              <div className="assistant-weekdays">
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
              <div className="assistant-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!desktop || toolBusy !== ''}
                  onClick={() => void runSchoolReminder()}
                >
                  {toolBusy === 'school' ? '生成中…' : '生成今日提醒'}
                </button>
              </div>
            </div>

            {!assistant.allowImageToCloud && (
              <p className="assistant-hint">
                提示：作业图片与书桌画面需要先在「模型」页开启「图片上送」
              </p>
            )}
            {toolMsg && <p className="assistant-hint">{toolMsg}</p>}
          </Card>

          <div className="assistant-filter">
            <strong>成长洞察</strong>
            <span className="assistant-closure">
              已采纳 {closure.adopted}/{closure.total} · 已完成 {closure.completed}
            </span>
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
                  <div className="assistant-insight-head">
                    <span className="assistant-insight-kind">
                      {INSIGHT_KINDS.find((item) => item.key === insight.kind)?.label ?? '洞察'}
                    </span>
                    <strong>
                      {insight.title}
                      {insight.audience === 'child' ? ' · 给孩子的鼓励' : ''}
                    </strong>
                  </div>
                  <p className="assistant-clamp">{insight.content}</p>
                  <p className="assistant-muted">
                    {insight.date}
                    {insight.model ? ` · ${insight.model}` : ''}
                  </p>
                </div>
                <div className="assistant-actions">
                  {insight.adoptedTaskId ? (
                    <span
                      className={`assistant-insight-state${
                        doneTaskIds.has(insight.adoptedTaskId) ? ' done' : ''
                      }`}
                    >
                      {doneTaskIds.has(insight.adoptedTaskId) ? '✓ 任务已完成' : '已采纳为任务'}
                    </span>
                  ) : (
                    <>
                      {insight.kind === 'taskPlan' && (
                        <button
                          type="button"
                          className="btn btn-primary small"
                          onClick={() => adoptIdea(insight)}
                        >
                          采纳为任务
                        </button>
                      )}
                      {insight.kind === 'homeworkReview' && (
                        <button
                          type="button"
                          className="btn btn-primary small"
                          onClick={() => homeworkToTask(insight)}
                        >
                          转为练习任务
                        </button>
                      )}
                      {insight.kind === 'deskCheck' &&
                        ((insight.data as { missing?: string[] } | undefined)?.missing?.length ?? 0) >
                          0 && (
                          <button
                            type="button"
                            className="btn btn-primary small"
                            onClick={() => deskToTask(insight)}
                          >
                            建立整理任务
                          </button>
                        )}
                    </>
                  )}
                  {insight.kind === 'schoolReminder' && (
                    <button
                      type="button"
                      className="btn btn-secondary small"
                      onClick={schoolToReminder}
                    >
                      设为每日提醒
                    </button>
                  )}
                  {!insight.read && (
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      onClick={() => actions.markInsightRead(insight.id)}
                    >
                      标为已读
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    onClick={() => actions.dismissInsight(insight.id)}
                  >
                    忽略
                  </button>
                </div>
              </li>
            ))}
            {filteredInsights.length === 0 && (
              <li className="assistant-list-empty">
                <Empty icon="✨">还没有洞察，生成总结后会出现在这里</Empty>
              </li>
            )}
          </ul>
        </div>
      )}

      {homeworkCameraOpen && (
        <CameraCapture
          title="拍下作业照片"
          hint="把作业本放平、光线亮一点，字迹拍清楚再保存"
          guide="document"
          enhance="document"
          onClose={() => setHomeworkCameraOpen(false)}
          onCapture={(image) => {
            setHomework((draft) => ({
              ...draft,
              images: [...draft.images, image.dataUrl].slice(0, 2)
            }))
            setHomeworkCameraOpen(false)
          }}
        />
      )}

      {sub === 'cameras' && (
        <div className="assistant-stack">
          {desktop && (
            <Card
              icon="🛡️"
              tone="sun"
              title="摄像头访问授权"
              desc="米家摄像头需要 Windows 放行本机取流组件，画面才能在局域网内回传"
              actions={
                firewallStatus === 'granted' ? (
                  <span className="assistant-status">已授权</span>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary small"
                    disabled={firewallBusy || !go2rtcReady}
                    onClick={() => setFirewallTipOpen(true)}
                  >
                    启用摄像头直连
                  </button>
                )
              }
            >
              {firewallStatus === 'granted' ? (
                <p className="assistant-hint">
                  已放行本机取流组件，选择摄像头后即可测试画面或用于书桌检查。
                </p>
              ) : (
                <p className="assistant-hint">
                  首次启用会弹出一次 Windows 管理员授权，只用于允许本机的 go2rtc
                  接收摄像头画面；授权一次长期有效，不会重复打扰。
                </p>
              )}
            </Card>
          )}
          <Card
            icon="📷"
            tone="mint"
            title="米家摄像头"
            desc="自动读取已登录米家账号下的摄像头，优先用于书桌检查"
            actions={
              <button
                type="button"
                className="btn btn-ghost small"
                onClick={() => void refreshCameras()}
              >
                刷新列表
              </button>
            }
          >
            {miCameraError && <p className="assistant-note">{miCameraError}</p>}
            {!go2rtcReady && (
              <p className="assistant-note">
                go2rtc 未就绪，米家摄像头无法直连。请检查网络后重试，或到发行版页手动下载。
              </p>
            )}
            {miCameras.length === 0 ? (
              <Empty icon="📷">
                {desktop
                  ? '还没有获取到米家摄像头，请先在家长中心 → 设置里登录米家账号'
                  : '摄像头与米家自动获取仅在桌面端可用'}
              </Empty>
            ) : (
              <>
                {miUsable.length === 0 && (
                  <Empty icon="📡">当前没有与电脑同网段且在线的摄像头</Empty>
                )}
                {miUsable.length > 0 && (
                  <div className="assistant-camera-grid">
                    {miUsable.map(renderMiCamera)}
                  </div>
                )}
                {miUnusable.length > 0 && (
                  <details className="assistant-camera-fold">
                    <summary>
                      其他网络 / 离线（{miUnusable.length}）
                    </summary>
                    <p className="assistant-hint">
                      这些摄像头不在电脑所在网段或已离线，本地直连通常不可用。
                    </p>
                    <div className="assistant-camera-grid">
                      {miUnusable.map(renderMiCamera)}
                    </div>
                  </details>
                )}
              </>
            )}
            <p className="assistant-hint">
              米家摄像头通过内置 go2rtc 走小米本地直连协议，不需要在米家 App 里开启
              RTSP，也不需要填写密码。只有与电脑处于同一网段且在线的摄像头会显示在列表上方。
            </p>
          </Card>

          <Card
            icon="🔗"
            tone="sky"
            title="手动 RTSP 摄像头"
            desc="米家之外的网络摄像头可以手动添加，密码加密保存在本机"
            actions={
              <button type="button" className="btn btn-primary small" onClick={openNewCamera}>
                添加摄像头
              </button>
            }
          >
            {cameraDevices.length === 0 ? (
              <Empty icon="🔗">还没有手动添加的摄像头</Empty>
            ) : (
              <div className="assistant-camera-grid">
                {cameraDevices.map((camera) => (
                  <div
                    key={camera.id}
                    className={`assistant-camera ${deviceId === camera.id ? 'selected' : ''}`}
                  >
                    <span className="assistant-camera-icon">📹</span>
                    <div className="assistant-camera-main">
                      <strong>{camera.label}</strong>
                      <p>
                        {camera.url}
                        {camera.passwordSet ? ' · 已保存密码' : ''}
                      </p>
                      {deviceId === camera.id && (
                        <div className="assistant-camera-tags">
                          <span className="assistant-status picked">检查设备</span>
                        </div>
                      )}
                    </div>
                    <div className="assistant-actions">
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => selectDevice(camera.id ?? '')}
                      >
                        {deviceId === camera.id ? '已选用' : '选用'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary small"
                        onClick={() => openManualCamera(camera)}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        disabled={!cameraReady || cameraTesting !== ''}
                        onClick={() => void testCamera(camera.id ?? '', camera.label)}
                      >
                        {cameraTesting === camera.id ? '抓拍中…' : '测试画面'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger small"
                        onClick={() => void removeCamera(camera.id ?? '')}
                      >
                        删除
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {cameraForm && (
              <div className="assistant-tool">
                <div className="assistant-tool-head">
                  <span className="assistant-card-icon tone-sky">➕</span>
                  <div>
                    <h5>{cameraForm.id ? '编辑摄像头' : '添加摄像头'}</h5>
                    <p>支持 RTSP / HTTP 抓帧地址，用户名和密码可留空</p>
                  </div>
                </div>
                <div className="assistant-grid">
                  <label>
                    名称
                    <input
                      value={cameraForm.label}
                      placeholder="书桌摄像头"
                      onChange={(event) =>
                        setCameraForm({ ...cameraForm, label: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    RTSP 地址
                    <input
                      value={cameraForm.url}
                      placeholder="rtsp://192.168.1.10:554/stream1"
                      onChange={(event) =>
                        setCameraForm({ ...cameraForm, url: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    用户名（可选）
                    <input
                      value={cameraForm.username}
                      onChange={(event) =>
                        setCameraForm({ ...cameraForm, username: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    密码（可选）
                    <input
                      type="password"
                      autoComplete="off"
                      placeholder={cameraForm.passwordSet ? '留空表示保持不变' : '输入密码'}
                      value={cameraForm.password}
                      onChange={(event) =>
                        setCameraForm({ ...cameraForm, password: event.target.value })
                      }
                    />
                  </label>
                </div>
                <div className="assistant-actions">
                  <button type="button" className="btn btn-primary" onClick={() => void saveCamera()}>
                    保存配置
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setCameraForm(null)}
                  >
                    取消
                  </button>
                </div>
              </div>
            )}
          </Card>

          <Card
            icon="🖼️"
            tone="pink"
            title="画面测试"
            desc="抓取一帧确认摄像头可用，画面仅在本机查看"
          >
            {cameraPreview ? (
              <div className="assistant-preview">
                <div className="assistant-preview-actions">
                  <strong>{cameraPreview.label}</strong>
                  <span className={`assistant-status ${cameraPreview.error ? 'off' : ''}`}>
                    {cameraPreview.error ? '抓拍失败' : '抓拍成功'}
                  </span>
                </div>
                {cameraPreview.image && (
                  <img src={cameraPreview.image} alt={`${cameraPreview.label} 抓拍画面`} />
                )}
                {cameraPreview.error && <p className="assistant-error">{cameraPreview.error}</p>}
              </div>
            ) : (
              <Empty icon="🖼️">在上方点「测试画面」，成功后这里会显示抓拍结果</Empty>
            )}
            <p className="assistant-hint">
              {cameraReady
                ? 'ffmpeg 已就绪，可以直接抓帧'
                : 'ffmpeg 未就绪，首次抓帧会自动下载视频组件，也可设置 FFMPEG_PATH'}
            </p>
          </Card>

          <Card
            icon="🧹"
            tone="sun"
            title="书桌检查清单"
            desc="书桌检查时让 AI 核对这些物品是否出现在画面中"
          >
            <label className="assistant-field">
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
            <p className="assistant-hint">
              当前检查设备：{activeCamera ? `${activeCamera.label}（${activeCamera.hint}）` : '未选择'}
            </p>
          </Card>

          {firewallTipOpen && (
            <Modal
              title="启用摄像头前的温馨提示"
              onClose={() => {
                if (!firewallBusy) setFirewallTipOpen(false)
              }}
              footer={
                <>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={firewallBusy}
                    onClick={() => setFirewallTipOpen(false)}
                  >
                    暂不启用
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={firewallBusy}
                    onClick={() => void authorizeCamera()}
                  >
                    {firewallBusy ? '等待授权…' : '去授权'}
                  </button>
                </>
              }
            >
              <div className="firewall-tip">
                <p>
                  为了让米家摄像头通过家里的 Wi-Fi 把画面传到这台电脑，需要放行内置的取流组件
                  go2rtc。
                </p>
                <ul>
                  <li>点「去授权」后，Windows 会弹出「用户账户控制」窗口，请选择「是」。</li>
                  <li>只需授权一次，之后测试画面和书桌检查都不会再弹窗。</li>
                  <li>
                    规则只允许摄像头画面进入本机，不会把画面发送到外网，抓拍记录也只保存在本地。
                  </li>
                  <li>如果这次点了「否」，随时可以回来重新授权。</li>
                </ul>
              </div>
            </Modal>
          )}
        </div>
      )}
    </section>
  )
}
