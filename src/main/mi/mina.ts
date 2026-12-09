import type { MiDevice } from '../../shared/types'
import { minaRequest } from './account'
import { listIotDevices } from './tv'
import log from '../logger'

const logger = log.scope('mi')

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

/** 根据名称与型号判断是否为电视，用于分离播报音箱与可关机设备 */
export function looksLikeTv(name: string, model: string): boolean {
  const text = `${name} ${model}`
  // 名字里带“电视”的插座、开关、摄像头、投影、盒子不是电视
  if (/plug|socket|switch|camera|projector|tvbox/i.test(model)) return false
  if (/(^|[.\-])tv([.\-]|$)/i.test(model)) return true
  if (/^MITV/i.test(model)) return true
  // 小米/红米电视常见型号：L55M5-5A、L65M7-EA、L43R8-A 等
  // 注意 L17A（Sound Pro）、LX01（小爱音箱）不是电视
  if (/^L\d{2}[A-Z]\d/i.test(model)) return true
  // 没有型号信息时，只能退回按名称判断
  return !model && /电视|\btv\b/i.test(text)
}

function mapDevice(item: MinaDevice): MiDevice | null {
  if (typeof item.deviceID !== 'string' || !item.deviceID) return null
  const model = item.hardware || ''
  const name = item.alias || item.name || model || '米家设备'
  const miotDid = item.miotDID || item.deviceID
  return {
    id: item.deviceID,
    name,
    model,
    miotDid,
    isTv: looksLikeTv(name, model)
  }
}

async function fetchDevices(): Promise<MiDevice[]> {
  const raw = await minaRequest('/admin/v2/device_list?master=0')
  const list = Array.isArray(raw) ? (raw as MinaDevice[]) : []
  return list.map(mapDevice).filter((item): item is MiDevice => Boolean(item))
}

/** 拉取账号下可用于语音播报的小爱音箱 */
export async function listDevices(): Promise<MiDevice[]> {
  const mapped = await fetchDevices()
  const speakers = mapped.filter((item) => !item.isTv)
  return speakers.length > 0 ? speakers : mapped
}

/** 拉取账号下全部米家设备（含电视），用于选择到点自动关机的电视 */
export async function listAllDevices(): Promise<MiDevice[]> {
  const merged = new Map<string, MiDevice>()
  for (const item of await fetchDevices()) merged.set(item.id, item)
  // 音箱接口用 UUID 作为 id，米家云用 did；用 miotDID 关联，避免同一设备出现两条
  const byMiotDid = new Map<string, MiDevice>()
  for (const item of merged.values()) {
    if (item.miotDid) byMiotDid.set(item.miotDid, item)
  }
  try {
    for (const item of await listIotDevices()) {
      const did = item.did === undefined || item.did === null ? '' : String(item.did)
      if (!did) continue
      const existing = merged.get(did) ?? byMiotDid.get(did)
      if (existing) {
        // 音箱接口没有在线状态，用米家云设备列表补齐
        if (item.isOnline !== undefined) existing.online = item.isOnline
        continue
      }
      const model = item.model || ''
      const name = item.name || model || '米家设备'
      merged.set(did, {
        id: did,
        name,
        model,
        miotDid: did,
        isTv: looksLikeTv(name, model),
        online: item.isOnline
      })
    }
  } catch (error) {
    logger.error('拉取米家云设备列表失败', error)
  }
  return Array.from(merged.values())
}

/** 单次播报的时间上限：超过就交给本地响铃兜底，不再无限等 */
const SPEAK_TIMEOUT_MS = 3000

/** 播报超时（区别于设备真的报错），调用方据此决定是否兜底 */
export class SpeakTimeoutError extends Error {
  constructor() {
    super('小爱音箱 3 秒内没有响应')
    this.name = 'SpeakTimeoutError'
  }
}

function withTimeout<T>(task: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new SpeakTimeoutError()), ms)
    task.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

/** 让小爱音箱播报一句话，单次最长 100 字 */
export async function textToSpeech(deviceId: string, text: string): Promise<void> {
  const content = clip(text, 100)
  if (!content) return

  // 音箱响应慢时服务端会返回 "request timed out"，但设备往往仍能收到指令，这种情况再试一次；
  // 真正的 3 秒硬超时不重试，否则提醒会被推到 6 秒以上，本地兜底也就失去意义了。
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const result = (await withTimeout(
      minaRequest('/remote/ubus', {
        deviceId,
        method: 'text_to_speech',
        path: 'mibrain',
        message: JSON.stringify({ text: content })
      }),
      SPEAK_TIMEOUT_MS
    )) as UbusResult | null

    if (result && typeof result.code === 'number' && result.code !== 0) {
      const message = result.message || '小爱音箱没有响应，请检查设备是否在线'
      if (attempt === 0 && /timed out/i.test(message)) continue
      throw new Error(message)
    }
    return
  }
}
