import { DEFAULT_VOICEPRINT_SETTINGS, normalizeVoiceprints, type VoiceprintSettings } from './voiceprint'

export type HardwareSafety = 'low' | 'medium'
export type HardwareAssist = 'independent' | 'hint' | 'together' | 'parent'
export type HardwareBuildMode = 'build' | 'noHardware'

export interface HardwarePart {
  id: string
  name: string
  qty: number
  spec?: string
  keyword: string
  priceRange?: [number, number]
  optional?: boolean
  substitute?: string
}

export interface HardwareWire {
  partId: string
  partPin: string
  boardPin: string
  note?: string
}

export interface HardwareStep {
  title: string
  detail: string
  image?: string
  check?: string
}

export interface HardwareEvidenceMetric {
  label: string
  value: number
  unit?: string
}

export interface HardwareTutorial {
  version: string
  board: 'esp32-devkit-v1'
  durationMin: number
  safety: HardwareSafety
  parts: HardwarePart[]
  wires: HardwareWire[]
  steps: HardwareStep[]
  code: {
    /** 应用内逻辑路径，例如 hw/L01/main.py */
    entry: string
    files: string[]
    params?: { name: string; label: string; default: number | string; unit?: string }[]
  }
  codeExplain: {
    runSteps: string[]
    segments: { label: string; role: string; effect: string }[]
    errors: { symptom: string; fix: string }[]
  }
  ai?: {
    mode: 'intent' | 'story' | 'vision' | 'analysis'
    promptId: string
    schema: string
    dailyLimit: number
  }
  oshw?: {
    eda: 'lceda'
    deliverable: 'schematic' | 'pcb' | 'order' | 'solder' | 'remake' | 'publish'
    files: string[]
    license: 'CERN-OHL-P-2.0' | 'CERN-OHL-S-2.0' | 'CC-BY-NC-SA-4.0' | 'MIT' | 'reserved'
    publishChecklist: string[]
  }
  phenomenon: string[]
  troubleshoot: { symptom: string; cause: string; fix: string }[]
  evidence: { photos: number; video?: boolean; note?: string }
  extension: string[]
  noHardwarePath: string
  parentNote?: string
}

/** 实物史诗的依赖规则；minCompleted 只统计非选做主线的已确认关卡 */
export interface HardwarePrerequisites {
  all?: string[]
  any?: string[]
  /** any 中至少需要完成的数量，缺省为 1 */
  anyMin?: number
  minCompleted?: number
  /** 最近连续多少关首次提交即通过（彩蛋） */
  firstTryStreak?: number
}

export interface HardwareDraft {
  id: string
  childId: string
  epicId: string
  stageId: string
  assist: HardwareAssist
  mode: HardwareBuildMode
  completedSteps: number[]
  hintsUsed: number
  attempts: number
  safetyConfirmed: boolean
  parentConfirmed: boolean
  note?: string
  metrics?: HardwareEvidenceMetric[]
  updatedAt: string
}

export type HardwareEventType =
  | 'climate'
  | 'checkin'
  | 'door_motion'
  | 'focus_start'
  | 'focus_done'
  | 'plant'
  | 'button'
  | 'device_online'
  | 'story_request'
  | 'story_stop'
  | 'voice_command'
  | 'plant_check'
  | 'rule_candidate'

export interface HardwareDevice {
  id: string
  name: string
  kind: 'light' | 'sensor' | 'display' | 'actuator' | 'mixed'
  ip: string
  /** 只保存 SHA-256，原始 token 仅在配对响应出现一次 */
  tokenHash: string
  caps: string[]
  lastSeen?: string
  enabled: boolean
}

export type HardwareDevicePublic = Omit<HardwareDevice, 'tokenHash'>

/** 小芽说过的一轮话（只存文本，不留音频）：家长端对话记录用 */
export interface VoiceTurnRecord {
  id: number
  deviceId: string
  childName?: string
  transcript: string
  reply: string
  emotion?: string
  latencyMs?: number
  audioMs?: number
  createdAt: string
}

export interface VoiceTurnsResult {
  ok: boolean
  turns: VoiceTurnRecord[]
  error?: string
}

export interface VoiceTurnClearResult {
  ok: boolean
  removed: number
  error?: string
}

/** 正在给孩子录声音的进度（孩子在终端上说一句、加一段） */
export interface VoiceprintRegistration {
  childId: string
  collected: number
  total: number
  startedAt: number
}

export interface VoiceprintState {
  /** 模型与运行时是否就绪；false 时整块功能不可用 */
  ready: boolean
  enabled: boolean
  /** 认人阈值（家长端可调），灰区下界 = 阈值 - 0.2 */
  threshold: number
  /** 灰区下界，低于它就算完全不认识 */
  uncertainFloor: number
  registration: VoiceprintRegistration | null
  profiles: Array<{ childId: string; samples: number; updatedAt: string }>
}

export interface HardwareEvent {
  id: string
  deviceId: string
  type: HardwareEventType
  at: string
  payload: Record<string, string | number>
}

export interface HardwareAiUsage {
  /** 本地日期 YYYY-MM-DD */
  date: string
  count: number
}

export interface HardwareSettings {
  bridgeEnabled: boolean
  port: number
  devices: HardwareDevice[]
  allowAnnounce: boolean
  allowCamera: boolean
  allowCast: boolean
  cameraRetentionDays: number
  /** 小芽每一轮对话的文本要不要记到家长端（默认开，只记文本不留音频） */
  voiceLogEnabled?: boolean
  /** RFID UID 与孩子的绑定只能由家长配置 */
  rfidBindings: Record<string, string>
  /** 书桌终端：展示、提醒与语音 */
  terminal: HardwareTerminalSettings
  ai: {
    enabled: boolean
    dailyLimit: number
    allowStory: boolean
    allowVision: boolean
    allowAnalysis: boolean
  }
}

/** 第一阶段桌面终端：只做展示和提醒，不参与作业/阅读/打卡 */
export type TerminalClip =
  | 'homework'
  | 'read'
  | 'out'
  | 'break'
  | 'water'
  | 'sleep'
  | 'timeup'
  | 'custom'
  | 'none'

export type TerminalVoiceRoute = 'auto' | 'device' | 'mi' | 'off'
/**
 * 终端合成引擎：auto 按 settings.voice.tts.chain 走；
 * sherpa 优先离线语音包；sapi 优先系统语音。旧的 edge 从未实现，已删除。
 */
export type TerminalVoiceProvider = 'auto' | 'sherpa' | 'sapi'

export interface TerminalReminder {
  id: string
  /** HH:mm，24 小时制 */
  time: string
  /** 0=周日 … 6=周六；空数组=每天；date 有值时忽略 */
  weekdays: number[]
  /** YYYY-MM-DD；有值=单次提醒 */
  date: string
  /** 屏上文案，≤30 字 */
  text: string
  clip: TerminalClip
  voice: boolean
  enabled: boolean
}

export interface HardwareTerminalSettings {
  /** 空或孩子已删除时回退第一个孩子 */
  defaultChildId: string
  /** 空则跟随 assistant.schoolReminder.city */
  city: string
  weatherEnabled: boolean
  voice: {
    /** 关闭后电脑不再生成/下发语音，设备固定短语仍按设备开关执行 */
    enabled: boolean
    route: TerminalVoiceRoute
    provider: TerminalVoiceProvider
  }
  /**
   * 终端语音小芽的音色：孩子 id → 腾讯云 VoiceType。
   * 没配的孩子用服务端默认音色，这样换人说话能听出区别。
   */
  voiceTypes: Record<string, number>
  /** 声纹认人：认出来用这个孩子的数据，认不准就问一句，认不出走默认孩子 */
  voiceprint: VoiceprintSettings
  reminders: TerminalReminder[]
}

/** 家长中心可选的音色（都是腾讯云语音合成的 VoiceType，支持 16k） */
export interface TerminalVoiceOption {
  id: number
  name: string
  note: string
}

export const TERMINAL_VOICE_OPTIONS: readonly TerminalVoiceOption[] = [
  { id: 502007, name: '智小虎', note: '聊天童声（默认）' },
  { id: 101015, name: '智萌', note: '男童声' },
  { id: 101016, name: '智甜', note: '女童声' },
  { id: 502006, name: '智小悟', note: '聊天男声' },
  { id: 501003, name: '智宇', note: '阅读男声' },
  { id: 501002, name: '智菊', note: '阅读女声' }
]

/** 某个孩子该用什么音色；没配就返回 undefined，交给服务端默认值 */
export function terminalVoiceFor(
  settings: HardwareTerminalSettings | undefined,
  childId: string | null | undefined
): number | undefined {
  if (!settings || !childId) return undefined
  const value = settings.voiceTypes?.[childId]
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined
}

export const TERMINAL_LIMITS = {
  reminders: 20,
  text: 30,
  /** 语音播报文案上限：与 720KB / 约 15 秒的 WAV 上限对齐（50 字≈13 秒） */
  voiceText: 50,
  weekdays: [0, 1, 2, 3, 4, 5, 6]
} as const

export const DEFAULT_HARDWARE_SETTINGS: HardwareSettings = {
  bridgeEnabled: false,
  port: 8787,
  devices: [],
  allowAnnounce: true,
  allowCamera: false,
  allowCast: true,
  cameraRetentionDays: 30,
  voiceLogEnabled: true,
  rfidBindings: {},
  terminal: {
    defaultChildId: '',
    city: '',
    weatherEnabled: true,
    voice: {
      enabled: true,
      route: 'auto',
      provider: 'auto'
    },
    voiceTypes: {},
    voiceprint: { ...DEFAULT_VOICEPRINT_SETTINGS, profiles: {} },
    reminders: []
  },
  ai: {
    enabled: true,
    dailyLimit: 20,
    allowStory: true,
    allowVision: false,
    allowAnalysis: true
  }
}

/** 把旧数据/渲染层输入收敛成可用的终端设置；不做业务校验以外的推测。 */
function normalizeReminderTime(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) return '00:00'
  const [hour, minute] = value.split(':').map(Number)
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 ? value : '00:00'
}

function normalizeReminderDate(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? value
    : ''
}

/** 音色映射：只留合法的「孩子 id → 正整数」，脏值直接丢，别让它进云端参数 */
function normalizeVoiceTypes(input: unknown): Record<string, number> {
  if (!input || typeof input !== 'object') return {}
  const result: Record<string, number> = {}
  let count = 0
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (count >= 12) break
    if (typeof key !== 'string' || !key || key.length > 80) continue
    const voice = Number(value)
    if (!Number.isInteger(voice) || voice <= 0 || voice > 999999) continue
    result[key] = voice
    count += 1
  }
  return result
}

export function normalizeTerminalSettings(input: unknown): HardwareTerminalSettings {  const source = input && typeof input === 'object' ? (input as Partial<HardwareTerminalSettings>) : {}
  const voice: Partial<HardwareTerminalSettings['voice']> =
    source.voice && typeof source.voice === 'object' ? source.voice : {}
  const route: TerminalVoiceRoute[] = ['auto', 'device', 'mi', 'off']
  const provider: TerminalVoiceProvider[] = ['auto', 'sherpa', 'sapi']
  const clips: TerminalClip[] = [
    'homework', 'read', 'out', 'break', 'water', 'sleep', 'timeup', 'custom', 'none'
  ]
  return {
    defaultChildId: typeof source.defaultChildId === 'string' ? source.defaultChildId.slice(0, 80) : '',
    city: typeof source.city === 'string' ? source.city.trim().slice(0, 40) : '',
    weatherEnabled: source.weatherEnabled !== false,
    voice: {
      enabled: voice.enabled !== false,
      route: route.includes(voice.route as TerminalVoiceRoute)
        ? (voice.route as TerminalVoiceRoute)
        : 'auto',
      provider: provider.includes(voice.provider as TerminalVoiceProvider)
        ? (voice.provider as TerminalVoiceProvider)
        : 'auto'
    },
    voiceTypes: normalizeVoiceTypes(source.voiceTypes),
    voiceprint: normalizeVoiceprints(source.voiceprint),
    reminders: Array.isArray(source.reminders)
      ? source.reminders
          .filter((item): item is TerminalReminder => Boolean(item) && typeof item === 'object')
          .slice(0, TERMINAL_LIMITS.reminders)
          .map((item) => ({
            id: typeof item.id === 'string' ? item.id.slice(0, 40) : '',
            time: normalizeReminderTime(item.time),
            weekdays: Array.isArray(item.weekdays)
              ? [...new Set(item.weekdays.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort()
              : [],
            date: normalizeReminderDate(item.date),
            text: typeof item.text === 'string' ? item.text.trim().slice(0, TERMINAL_LIMITS.text) : '',
            clip: clips.includes(item.clip) ? item.clip : 'break',
            voice: item.voice !== false,
            enabled: item.enabled !== false
          }))
          .filter((item) => item.id && item.text)
      : []
  }
}

export interface HardwareBridgeState {
  enabled: boolean
  running: boolean
  port: number
  /**
   * 发现服务实际绑在哪个 UDP 端口。
   * 生产固定 8788；测试或多实例传 discoveryPort: 0 时是系统随机分配的那个，
   * 用例要照着实测端口发 hello，不能再写死一个全局端口——写死就会跟残留进程
   * 抢同一个端口，包被对端吞掉（排查 2026-12-25 断连时踩过这个坑）。
   */
  discoveryPort?: number
  error?: string
  devices: HardwareDevicePublic[]
  pair?: { code: string; expiresAt: string }
  /**
   * 最近来敲过门、但没接上的终端（十分钟内）。
   * 现场最常见的一种：设备认得出、令牌对不上，于是它每 6 秒喊一次 hello 却永远连不上语音，
   * 家长只看到「按了没反应」。界面上必须把这件事说出来，并指向「添加设备」这一个动作。
   */
  knocks?: HardwareBridgeKnock[]
}

export interface HardwareBridgeKnock {
  deviceId: string
  ip: string
  at: string
  /** token：设备认得出来但令牌对不上；unknown：电脑端根本没有这台设备 */
  reason: 'token' | 'unknown'
}

export interface HardwareAiAudit {
  at: string
  mode: NonNullable<HardwareTutorial['ai']>['mode']
  model?: string
  durationMs: number
  valid: boolean
  offline: boolean
  result: 'ok' | 'rejected' | 'fallback' | 'cancelled'
}

export type HardwareDeviceActionInput =
  | { deviceId: string; action: 'alert' | 'calm' }
  | { deviceId: string; action: 'message'; text: string }
  | { deviceId: string; action: 'light'; color: HardwareIntent['color']; bright: number }
  | { deviceId: string; action: 'story'; mood: HardwareStory['segments'][number]['mood'] }
  | { deviceId: string; action: 'water'; seconds: number }

export interface HardwareActionResult {
  ok: boolean
  error?: string
}

export type HardwareIntent = { color: 'red' | 'green' | 'blue' | 'warm' | 'off'; bright: number }
export type HardwareStory = {
  title: string
  segments: { text: string; mood: 'calm' | 'happy' | 'curious' }[]
}
export type HardwareVision = {
  problem: 'healthy' | 'dry' | 'overwatered' | 'pests' | 'light' | 'unclear'
  confidence: number
  action: 'none' | 'water' | 'check' | 'retake'
}
export type HardwareAnalysis = {
  suggestions: {
    condition: string
    action: 'announce' | 'light' | 'record'
    expected: string
    risk: 'low' | 'medium'
  }[]
}

export type HardwareAiResult =
  | { mode: 'intent'; ok: true; offline: boolean; data: HardwareIntent; audit: HardwareAiAudit }
  | { mode: 'story'; ok: true; offline: boolean; data: HardwareStory; audit: HardwareAiAudit }
  | { mode: 'vision'; ok: true; offline: boolean; data: HardwareVision; audit: HardwareAiAudit }
  | { mode: 'analysis'; ok: true; offline: boolean; data: HardwareAnalysis; audit: HardwareAiAudit }
  | { mode: HardwareAiAudit['mode']; ok: false; offline: boolean; error: string; audit: HardwareAiAudit }
