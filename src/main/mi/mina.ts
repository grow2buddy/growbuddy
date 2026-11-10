import type { MiDevice } from '../../shared/types'
import { minaRequest } from './account'

interface MinaDevice {
  deviceID?: string
  name?: string
  alias?: string
  hardware?: string
  miotDID?: string
}

interface UbusResult {
  code?: number
  message?: string
}

function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max - 1)}…`
}

/** 拉取账号下可用于语音播报的小爱音箱 */
export async function listDevices(): Promise<MiDevice[]> {
  const raw = await minaRequest('/admin/v2/device_list?master=0')
  const list = Array.isArray(raw) ? (raw as MinaDevice[]) : []
  const mapped = list
    .filter((item) => typeof item.deviceID === 'string' && item.deviceID)
    .map((item) => ({
      id: item.deviceID as string,
      name: item.alias || item.name || item.hardware || '小爱音箱',
      model: item.hardware || ''
    }))
  const speakers = mapped.filter((item) => !/tv/i.test(item.model))
  return speakers.length > 0 ? speakers : mapped
}

/** 让小爱音箱播报一句话，单次最长 100 字 */
export async function textToSpeech(deviceId: string, text: string): Promise<void> {
  const content = clip(text, 100)
  if (!content) return

  // 音箱响应慢时服务端会返回 "request timed out"，但设备往往仍能收到指令，自动重试一次
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const result = (await minaRequest('/remote/ubus', {
      deviceId,
      method: 'text_to_speech',
      path: 'mibrain',
      message: JSON.stringify({ text: content })
    })) as UbusResult | null

    if (result && typeof result.code === 'number' && result.code !== 0) {
      const message = result.message || '小爱音箱没有响应，请检查设备是否在线'
      if (attempt === 0 && /timed out/i.test(message)) continue
      throw new Error(message)
    }
    return
  }
}
