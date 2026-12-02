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
  /** RFID UID 与孩子的绑定只能由家长配置 */
  rfidBindings: Record<string, string>
  ai: {
    enabled: boolean
    dailyLimit: number
    allowStory: boolean
    allowVision: boolean
    allowAnalysis: boolean
  }
}

export const DEFAULT_HARDWARE_SETTINGS: HardwareSettings = {
  bridgeEnabled: false,
  port: 8787,
  devices: [],
  allowAnnounce: true,
  allowCamera: false,
  allowCast: true,
  cameraRetentionDays: 30,
  rfidBindings: {},
  ai: {
    enabled: true,
    dailyLimit: 20,
    allowStory: true,
    allowVision: false,
    allowAnalysis: true
  }
}

export interface HardwareBridgeState {
  enabled: boolean
  running: boolean
  port: number
  error?: string
  devices: HardwareDevicePublic[]
  pair?: { code: string; expiresAt: string }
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
