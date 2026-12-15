import { createHash, createHmac, randomBytes } from 'crypto'
import type { MiHome, MiHomeRoom, MiScene } from '../../shared/types'
import { ensureIotAuth, getAuth, MI_UA, refreshIotToken, type MiIotAuth } from './account'

const IOT_BASE = 'https://api.io.mi.com/app'

interface IotResponse {
  code?: number
  message?: string
  result?: unknown
}

/** 带米家错误码的异常，便于上层区分「设备没接住指令」与「网络抖动」 */
export class MiIotError extends Error {
  readonly code: number

  constructor(code: number, message: string) {
    super(message)
    this.name = 'MiIotError'
    this.code = code
  }
}

function generateNonce(): string {
  const buf = Buffer.alloc(12)
  randomBytes(8).copy(buf, 0)
  buf.writeUInt32BE(Math.floor(Date.now() / 60000), 8)
  return buf.toString('base64')
}

function signedNonceOf(ssecurity: string, nonce: string): string {
  return createHash('sha256')
    .update(Buffer.from(ssecurity, 'base64'))
    .update(Buffer.from(nonce, 'base64'))
    .digest('base64')
}

function signatureOf(path: string, signedNonce: string, nonce: string, data: string): string {
  // 米家 App 的签名规则：path&signedNonce&nonce&data=<json>
  return createHmac('sha256', Buffer.from(signedNonce, 'base64'))
    .update(`${path}&${signedNonce}&${nonce}&data=${data}`)
    .digest('base64')
}

async function iotRequest(
  path: string,
  payload: Record<string, unknown>,
  allowRetry = true
): Promise<unknown> {
  let auth: MiIotAuth
  try {
    auth = await ensureIotAuth()
  } catch (error) {
    throw error instanceof Error ? error : new Error('米家控制凭证获取失败')
  }

  const nonce = generateNonce()
  const signedNonce = signedNonceOf(auth.ssecurity, nonce)
  const data = JSON.stringify(payload)
  const signature = signatureOf(path, signedNonce, nonce, data)
  const body = new URLSearchParams({ _nonce: nonce, data, signature }).toString()

  const response = await fetch(`${IOT_BASE}${path}`, {
    method: 'POST',
    headers: {
      'User-Agent': MI_UA,
      'Content-Type': 'application/x-www-form-urlencoded',
      'x-xiaomi-protocal-flag-cli': 'PROTOCAL-HTTP2',
      Cookie: [
        `cUserId=${auth.cUserId}`,
        `serviceToken=${auth.serviceToken}`,
        `yetAnotherServiceToken=${auth.serviceToken}`,
        'countryCode=CN',
        'locale=zh_CN',
        'timezone_id=Asia/Shanghai',
        'timezone=GMT+08:00',
        'is_daylight=0',
        'dst_offset=0',
        `PassportDeviceId=${getAuth()?.deviceId ?? auth.cUserId}`,
        'channel=MI_APP_STORE'
      ].join('; ')
    },
    body
  })

  if ((response.status === 401 || response.status === 403) && allowRetry) {
    await refreshIotToken()
    return iotRequest(path, payload, false)
  }

  const json = (await response.json().catch(() => null)) as IotResponse | null
  if (!json) throw new Error(`米家服务返回异常（${response.status}）`)
  if (json.code !== 0) {
    const code = typeof json.code === 'number' ? json.code : -1
    const message = json.message || `米家服务请求失败（${code === -1 ? response.status : code}）`
    if (allowRetry && /auth|token|login|expire|invalid/i.test(message)) {
      await refreshIotToken()
      return iotRequest(path, payload, false)
    }
    throw new MiIotError(code, message)
  }
  return json.result
}

interface IotHomeDevice {
  did?: string | number
  name?: string
  model?: string
  room_name?: string
  localip?: string
  isOnline?: boolean
}

/** 拉取米家云上的全部设备（含电视），音箱接口看不到这些设备 */
export async function listIotDevices(): Promise<IotHomeDevice[]> {
  const result = await iotRequest('/home/device_list', {
    getVirtualModel: true,
    getHuamiDevices: 1
  })
  const list = (result as { list?: IotHomeDevice[] } | null)?.list
  return Array.isArray(list) ? list : []
}

/**
 * 关闭小米/红米电视。
 * 小米电视规范里 siid=2（television）的 piid=1 是 input-control（输入源），
 * 关机是 action：siid=2、aiid=1（urn:...:action:turn-off:...），无入参。
 */
export async function turnOffTv(did: string): Promise<void> {
  await tvPowerAction(did, 1, '还没有选择要关闭的电视')
}

/**
 * 打开小米/红米电视。
 * 多数电视规范里 siid=2 的 aiid=2 是 turn-on；不支持远程唤醒的机型会报错，
 * 调用方应回退到家长配置的米家场景。
 */
export async function turnOnTv(did: string): Promise<void> {
  await tvPowerAction(did, 2, '还没有选择要打开的电视')
}

/** 只读 miot 属性；参数在进入签名与网络请求前做严格白名单校验。 */
export async function getDeviceProps(
  did: string,
  props: { siid: number; piid: number }[]
): Promise<{ siid: number; piid: number; value: unknown; code: number }[]> {
  if (typeof did !== 'string' || !/^[A-Za-z0-9_.:-]{1,100}$/.test(did)) {
    throw new Error('米家设备 did 不正确')
  }
  if (!Array.isArray(props) || props.length < 1 || props.length > 20) {
    throw new Error('米家属性数量必须为 1 到 20 个')
  }
  const seen = new Set<string>()
  for (const prop of props) {
    if (!prop || typeof prop !== 'object' || Array.isArray(prop) ||
        Object.keys(prop).length !== 2 || !Object.hasOwn(prop, 'siid') || !Object.hasOwn(prop, 'piid') ||
        !Number.isInteger(prop.siid) || prop.siid < 1 || prop.siid > 65535 ||
        !Number.isInteger(prop.piid) || prop.piid < 1 || prop.piid > 65535) {
      throw new Error('米家属性参数不正确')
    }
    const key = `${prop.siid}:${prop.piid}`
    if (seen.has(key)) throw new Error('米家属性不能重复')
    seen.add(key)
  }
  const result = await iotRequest('/miotspec/prop/get', {
    params: props.map(({ siid, piid }) => ({ did, siid, piid }))
  })
  if (!Array.isArray(result) || result.length !== props.length) throw new Error('米家属性返回格式异常')
  return result.map((item) => {
    if (!item || typeof item !== 'object' || !Number.isInteger(item.siid) ||
        !Number.isInteger(item.piid) || typeof item.code !== 'number') {
      throw new Error('米家属性返回格式异常')
    }
    return { siid: item.siid, piid: item.piid, value: item.value, code: item.code }
  })
}

async function tvPowerAction(did: string, aiid: number, missing: string): Promise<void> {
  if (!did) throw new Error(missing)
  // 注意：action 接口的 params 是单个对象（prop/get、prop/set 才是数组）
  const result = await iotRequest('/miotspec/action', {
    params: { did, siid: 2, aiid, in: [] }
  })
  const item = (result as { code?: number; message?: string } | null) ?? null
  if (item && typeof item.code === 'number' && item.code !== 0) {
    throw new MiIotError(item.code, item.message || `电视没有响应（${item.code}）`)
  }
}

interface IotHomeRoom {
  id?: string | number
  name?: string
  dids?: Array<string | number>
}

interface IotHome {
  id?: string | number
  name?: string
  /** 家庭下未分房间的设备 did */
  dids?: Array<string | number>
  /** 家庭下的房间，房间内的 dids 才是设备归属的主要来源 */
  roomlist?: IotHomeRoom[]
}

interface IotScene {
  scene_id?: string | number
  name?: string
}

/** 米家场景 id 通常是整数，按原类型回传，避免服务端类型校验失败 */
function sceneIdPayload(value: string): string | number {
  if (!/^\d+$/.test(value)) return value
  const num = Number(value)
  return Number.isSafeInteger(num) ? num : value
}

/** 拉取米家家庭列表，场景按家庭分组存放 */
async function listHomes(): Promise<IotHome[]> {
  const result = await iotRequest('/v2/homeroom/gethome_merged', {
    fg: true,
    fetch_share: true,
    fetch_share_dev: true,
    limit: 300,
    app_ver: 7
  })
  const list = (result as { homelist?: IotHome[] } | null)?.homelist
  return Array.isArray(list) ? list : []
}

/** 云端 did 可能带 .s2 这类子设备后缀，归一到主设备 did */
function baseDeviceId(value: unknown): string {
  const text = String(value ?? '').trim()
  if (!text) return ''
  return text.split('.')[0]
}

/** 家庭设备 = 未分房间的 dids + 各房间内的 dids */
function homeDeviceIdsOf(home: IotHome): string[] {
  const ids = new Set<string>()
  const add = (value: unknown): void => {
    const id = baseDeviceId(value)
    if (id) ids.add(id)
  }
  if (Array.isArray(home.dids)) home.dids.forEach(add)
  for (const room of Array.isArray(home.roomlist) ? home.roomlist : []) {
    if (Array.isArray(room.dids)) room.dids.forEach(add)
  }
  return Array.from(ids)
}

/** 汇总家庭下的房间及其设备 did */
function homeRoomsOf(home: IotHome): MiHomeRoom[] {
  const rooms: MiHomeRoom[] = []
  for (const room of Array.isArray(home.roomlist) ? home.roomlist : []) {
    const ids = Array.from(
      new Set(
        (Array.isArray(room.dids) ? room.dids : [])
          .map((did) => baseDeviceId(did))
          .filter(Boolean)
      )
    )
    if (ids.length === 0) continue
    rooms.push({
      id: room.id === undefined || room.id === null ? `room_${rooms.length}` : String(room.id),
      name: (room.name ?? '').trim() || `房间 ${rooms.length + 1}`,
      deviceIds: ids
    })
  }
  return rooms
}

/** 拉取米家家庭列表及家庭下的设备 did，用于设备页按家庭筛选 */
export async function listMiHomes(): Promise<MiHome[]> {
  const homes = await listHomes()
  const result: MiHome[] = []
  for (const home of homes) {
    if (home.id === undefined || home.id === null || home.id === '') continue
    result.push({
      id: String(home.id),
      name: (home.name ?? '').trim() || '未命名家庭',
      deviceIds: homeDeviceIdsOf(home),
      rooms: homeRoomsOf(home)
    })
  }
  return result
}

/** 拉取米家 App「手动控制」里创建的全部手动场景 */
export async function listMiScenes(): Promise<MiScene[]> {
  const homes = await listHomes()
  const scenes: MiScene[] = []
  for (const home of homes) {
    if (home.id === undefined || home.id === null || home.id === '') continue
    const homeId = String(home.id)
    try {
      const result = await iotRequest(
        '/appgateway/miot/appsceneservice/AppSceneService/GetSceneList',
        { home_id: sceneIdPayload(homeId) }
      )
      const list = (result as { scene_info_list?: IotScene[] } | null)?.scene_info_list
      for (const item of list ?? []) {
        if (item?.scene_id === undefined || item.scene_id === null) continue
        if (typeof item.name !== 'string' || !item.name.trim()) continue
        scenes.push({
          id: String(item.scene_id),
          name: item.name.trim(),
          homeId,
          homeName: home.name ?? ''
        })
      }
    } catch {
      // 共享家庭等场景可能无权限读取，跳过即可
    }
  }
  return scenes
}

/** 执行米家的手动场景，例如「打开电视」 */
export async function runMiScene(sceneId: string): Promise<void> {
  if (!sceneId) throw new Error('还没有选择米家场景')
  const result = await iotRequest(
    '/appgateway/miot/appsceneservice/AppSceneService/RunScene',
    { scene_id: sceneIdPayload(sceneId), trigger_key: 'user.click' }
  )
  const item = (result as { code?: number; message?: string } | null) ?? null
  if (item && typeof item.code === 'number' && item.code !== 0) {
    throw new MiIotError(item.code, item.message || `场景执行失败（${item.code}）`)
  }
}
