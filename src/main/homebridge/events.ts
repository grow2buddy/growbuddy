import type { HardwareEvent, HardwareEventType } from '../../shared/hardware'

export const HARDWARE_EVENT_TYPES = new Set<HardwareEventType>([
  'climate',
  'checkin',
  'door_motion',
  'focus_start',
  'focus_done',
  'plant',
  'button',
  'device_online',
  'story_request',
  'story_stop',
  'voice_command',
  'plant_check',
  'rule_candidate'
])

type Payload = Record<string, string | number>
type Rule = (value: unknown) => boolean

const text = (max: number): Rule => (value) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max
const optionalText = (max: number): Rule => (value) =>
  typeof value === 'string' && value.length <= max
const number = (min: number, max: number): Rule => (value) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
const oneOf = (values: string[]): Rule => (value) =>
  typeof value === 'string' && values.includes(value)

const RULES: Record<HardwareEventType, Record<string, Rule>> = {
  climate: {
    t: number(-40, 85),
    temperature: number(-40, 85),
    h: number(0, 100),
    humidity: number(0, 100)
  },
  checkin: {
    uid: text(64),
    activityId: text(80),
    minutes: number(1, 600),
    childId: optionalText(80),
    note: optionalText(160)
  },
  door_motion: { cameraId: text(100) },
  focus_start: { minutes: number(1, 120) },
  focus_done: { minutes: number(0, 240) },
  plant: {
    moisture: number(0, 100),
    temperature: number(-40, 85),
    light: number(0, 200_000)
  },
  button: {
    action: oneOf(['announce', 'cast', 'scene']),
    message: optionalText(120),
    sceneId: text(100)
  },
  device_online: {},
  story_request: { theme: optionalText(100) },
  story_stop: {},
  voice_command: { text: text(100) },
  plant_check: { cameraId: text(100) },
  rule_candidate: { summary: text(500) }
}

const REQUIRED: Partial<Record<HardwareEventType, string[]>> = {
  checkin: ['uid'],
  button: ['action'],
  voice_command: ['text'],
  rule_candidate: ['summary']
}

function exactFields(
  value: Record<string, unknown>,
  rules: Record<string, Rule>,
  required: string[] = []
): boolean {
  const keys = Object.keys(value)
  if (keys.some((key) => !Object.hasOwn(rules, key))) return false
  if (required.some((key) => !Object.hasOwn(value, key))) return false
  return keys.every((key) => rules[key](value[key]))
}

export function parseHardwareEvent(input: unknown, now: number): Omit<HardwareEvent, 'deviceId'> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('事件格式不正确')
  const body = input as Record<string, unknown>
  const allowed = new Set(['id', 'type', 'at', 'timestamp', 'payload'])
  if (Object.keys(body).some((key) => !allowed.has(key))) throw new Error('事件含未知字段')
  if (typeof body.id !== 'string' || !/^[A-Za-z0-9_.:-]{1,80}$/.test(body.id)) {
    throw new Error('事件 ID 不正确')
  }
  if (typeof body.type !== 'string' || !HARDWARE_EVENT_TYPES.has(body.type as HardwareEventType)) {
    throw new Error('事件类型不允许')
  }
  if (Object.hasOwn(body, 'at') === Object.hasOwn(body, 'timestamp')) {
    throw new Error('事件必须且只能包含一个时间戳')
  }
  const rawTime = body.at ?? body.timestamp
  const time =
    typeof rawTime === 'number' && Number.isFinite(rawTime)
      ? rawTime < 10_000_000_000
        ? rawTime * 1000
        : rawTime
      : typeof rawTime === 'string'
        ? Date.parse(rawTime)
        : Number.NaN
  if (!Number.isFinite(time) || Math.abs(now - time) > 5 * 60_000) {
    throw new Error('事件时间戳无效')
  }
  if (!body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) {
    throw new Error('事件 payload 不正确')
  }
  const type = body.type as HardwareEventType
  const payload = body.payload as Record<string, unknown>
  if (!exactFields(payload, RULES[type], REQUIRED[type])) throw new Error('事件 payload 不允许')
  if (type === 'climate' && Object.keys(payload).length === 0) throw new Error('气候数据为空')
  if (type === 'button') {
    if (payload.action === 'scene' && typeof payload.sceneId !== 'string') {
      throw new Error('场景按钮缺少 sceneId')
    }
    if (payload.action !== 'scene' && Object.hasOwn(payload, 'sceneId')) {
      throw new Error('场景参数与按钮动作不匹配')
    }
  }
  return {
    id: body.id,
    type,
    at: new Date(time).toISOString(),
    payload: payload as Payload
  }
}

export function publicDevice(device: {
  id: string
  name: string
  kind: 'light' | 'sensor' | 'display' | 'actuator' | 'mixed'
  ip: string
  caps: string[]
  lastSeen?: string
  enabled: boolean
}) {
  return {
    id: device.id,
    name: device.name,
    kind: device.kind,
    ip: device.ip,
    caps: [...device.caps],
    lastSeen: device.lastSeen,
    enabled: device.enabled
  }
}
