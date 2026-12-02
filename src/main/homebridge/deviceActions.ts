import type { AppData } from '../../shared/types'
import type { HardwareActionResult, HardwareDeviceActionInput } from '../../shared/hardware'
import { isPrivateAddress } from './server'

interface DeviceActionDependencies {
  getData: () => AppData | null
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

const FIELDS: Record<HardwareDeviceActionInput['action'], string[]> = {
  alert: ['deviceId', 'action'],
  calm: ['deviceId', 'action'],
  message: ['deviceId', 'action', 'text'],
  light: ['deviceId', 'action', 'color', 'bright'],
  story: ['deviceId', 'action', 'mood'],
  water: ['deviceId', 'action', 'seconds']
}

function validate(input: HardwareDeviceActionInput): void {
  if (!input || typeof input !== 'object' || !Object.hasOwn(FIELDS, input.action)) {
    throw new Error('设备动作不允许')
  }
  const fields = FIELDS[input.action]
  const keys = Object.keys(input)
  if (keys.length !== fields.length || keys.some((key) => !fields.includes(key))) {
    throw new Error('设备动作含未知或缺失字段')
  }
  if (typeof input.deviceId !== 'string' || !/^[A-Za-z0-9_.:-]{1,64}$/.test(input.deviceId)) {
    throw new Error('设备 ID 不正确')
  }
  if (input.action === 'message' &&
      (typeof input.text !== 'string' || !input.text.trim() || input.text.length > 32 || /[\0\r\n]/.test(input.text))) {
    throw new Error('消息必须为 1 到 32 字且不能包含换行')
  }
  if (input.action === 'light') {
    if (!['red', 'green', 'blue', 'warm', 'off'].includes(input.color) ||
        typeof input.bright !== 'number' || !Number.isFinite(input.bright) || input.bright < 0 || input.bright > 1) {
      throw new Error('灯光颜色或亮度不合规')
    }
  }
  if (input.action === 'story' && !['calm', 'happy', 'curious'].includes(input.mood)) {
    throw new Error('故事情绪不合规')
  }
  if (input.action === 'water' &&
      (!Number.isInteger(input.seconds) || input.seconds < 1 || input.seconds > 5)) {
    throw new Error('浇水时长必须为 1 到 5 的整数秒')
  }
}

export async function executeHardwareDeviceAction(
  input: HardwareDeviceActionInput,
  deps: DeviceActionDependencies
): Promise<HardwareActionResult> {
  try {
    validate(input)
    const device = deps.getData()?.settings.hardware.devices.find((item) => item.id === input.deviceId)
    if (!device || !device.enabled) return { ok: false, error: '设备不存在或已禁用' }
    if (!isPrivateAddress(device.ip)) return { ok: false, error: '设备地址不在私网' }

    const host = device.ip.includes(':') ? `[${device.ip}]` : device.ip
    const url = new URL(`http://${host}`)
    let method = 'GET'
    let body: string | undefined
    if (input.action === 'alert' || input.action === 'calm') {
      url.pathname = `/${input.action}`
    } else if (input.action === 'message') {
      url.pathname = '/msg'
      method = 'POST'
      body = input.text
    } else if (input.action === 'light') {
      url.pathname = '/cmd'
      url.search = new URLSearchParams({ color: input.color, bright: String(input.bright) }).toString()
    } else if (input.action === 'story') {
      url.pathname = '/scene'
      url.search = new URLSearchParams({ mood: input.mood, bright: '0.8' }).toString()
    } else if (input.action === 'water') {
      url.pathname = '/water'
      url.search = new URLSearchParams({ sec: String(input.seconds) }).toString()
    } else {
      return { ok: false, error: '设备动作不允许' }
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), deps.timeoutMs ?? 3000)
    try {
      const response = await (deps.fetchImpl ?? fetch)(url, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'text/plain; charset=utf-8' },
        body,
        redirect: 'error',
        cache: 'no-store',
        signal: controller.signal
      })
      if (!response.ok) return { ok: false, error: `设备返回 ${response.status}` }
      return { ok: true }
    } finally {
      clearTimeout(timer)
    }
  } catch (error) {
    if (error instanceof Error && ['设备动作不允许', '设备动作含未知或缺失字段', '设备 ID 不正确',
      '消息必须为 1 到 32 字且不能包含换行', '灯光颜色或亮度不合规', '故事情绪不合规',
      '浇水时长必须为 1 到 5 的整数秒'].includes(error.message)) {
      return { ok: false, error: error.message }
    }
    return { ok: false, error: '设备连接失败' }
  }
}
