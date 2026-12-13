import type {
  MiCameraDevice,
  MiDevice,
  MiHome,
  MiHomeRoom,
  RtspPublic,
  TvCastDevice,
  TvCastSettings
} from '@shared/types'

export type DeviceStatus = 'online' | 'offline' | 'unavailable' | 'unknown'

export type DeviceCategory = 'camera' | 'mi' | 'cast'

export interface DeviceRow {
  key: string
  name: string
  category: DeviceCategory
  status: DeviceStatus
  meta: string
  detail: string
  /** 在线但与电脑不在同一局域网，单独折叠展示 */
  offNetwork?: boolean
  /** 所属米家房间，用于按房间分组 */
  roomId?: string
  roomName?: string
}

export const DEVICE_STATUS_LABEL: Record<DeviceStatus, string> = {
  online: '在线',
  offline: '离线',
  unavailable: '不可用',
  unknown: '状态未知'
}

export const DEVICE_CATEGORY_LABEL: Record<DeviceCategory, string> = {
  camera: '摄像头',
  mi: '米家设备',
  cast: '投屏电视'
}

/** 手动添加的 RTSP 摄像头：停用视为不可用，启用但无法探测时显示状态未知 */
export function statusOfManualCamera(device: RtspPublic): DeviceStatus {
  return device.enabled ? 'unknown' : 'unavailable'
}

/** 米家摄像头：优先看在线状态，其次看是否与电脑同网段 */
export function statusOfMiCamera(camera: MiCameraDevice): DeviceStatus {
  if (camera.online === false) return 'offline'
  if (camera.sameNetwork === false) return 'unavailable'
  return 'online'
}

/** 米家设备：云端未返回在线状态时记为未知 */
export function statusOfMiDevice(device: MiDevice): DeviceStatus {
  if (device.online === false) return 'offline'
  if (device.online === true) return 'online'
  return 'unknown'
}

export interface DeviceSources {
  manualCameras: RtspPublic[]
  miCameras: MiCameraDevice[]
  miDevices: MiDevice[]
  castDevices: TvCastDevice[]
  tvCast?: Pick<TvCastSettings, 'rendererName' | 'rendererHost'> | null
  /** 当前选择的家庭，用于补充设备所属房间 */
  home?: MiHome | null
}

/** 把各来源的设备汇总成统一列表，并按主设备 did 去重 */
export function buildDeviceRows(sources: DeviceSources): DeviceRow[] {
  const roomByDevice = new Map<string, { id: string; name: string }>()
  for (const room of sources.home?.rooms ?? []) {
    for (const id of room.deviceIds) {
      roomByDevice.set(baseDeviceId(id), { id: room.id, name: room.name })
    }
  }
  const roomOf = (
    ...candidates: (string | undefined)[]
  ): { id: string; name: string } | undefined => {
    for (const candidate of candidates) {
      if (!candidate) continue
      const raw = candidate.startsWith('mi:') ? candidate.slice(3) : candidate
      const room = roomByDevice.get(baseDeviceId(raw))
      if (room) return room
    }
    return undefined
  }

  const rows: DeviceRow[] = []
  const seen = new Set<string>()
  const push = (key: string, row: DeviceRow): void => {
    if (seen.has(key)) return
    seen.add(key)
    rows.push(row)
  }

  for (const device of sources.manualCameras) {
    push(`rtsp:${device.id ?? device.label}`, {
      key: `rtsp:${device.id ?? device.label}`,
      name: device.label || 'RTSP 摄像头',
      category: 'camera',
      status: statusOfManualCamera(device),
      meta: '摄像头 · 手动添加',
      detail: device.enabled ? '已启用 · RTSP 直连' : '已停用'
    })
  }

  for (const camera of sources.miCameras) {
    const detail = [camera.model, camera.ip].filter(Boolean).join(' · ')
    const room = roomOf(camera.id)
    push(`device:${baseDeviceId(camera.id.slice(3))}`, {
      key: camera.id,
      name: camera.label || '米家摄像头',
      category: 'camera',
      status: statusOfMiCamera(camera),
      meta: '摄像头 · 米家',
      detail: [detail, camera.sameNetwork === false ? '与电脑不在同一网段' : '']
        .filter(Boolean)
        .join(' · '),
      offNetwork: camera.online !== false && camera.sameNetwork === false,
      roomId: room?.id,
      roomName: room?.name
    })
  }

  for (const device of sources.miDevices) {
    // 摄像头已在上面展示，避免同一设备同时出现在摄像头与米家设备中
    const key = `device:${baseDeviceId(device.miotDid || device.id)}`
    const room = roomOf(device.miotDid, device.id)
    push(key, {
      key: `mi:${device.id}`,
      name: device.name || '米家设备',
      category: 'mi',
      status: statusOfMiDevice(device),
      meta: device.isTv ? '米家设备 · 电视' : '米家设备',
      detail: device.model,
      roomId: room?.id,
      roomName: room?.name
    })
  }

  const tvCast = sources.tvCast
  if (tvCast?.rendererName) {
    push('cast:configured', {
      key: 'cast:configured',
      name: tvCast.rendererName,
      category: 'cast',
      status: 'unknown',
      meta: '投屏电视 · 已选择',
      detail: tvCast.rendererHost || '可点击「扫描投屏设备」确认在线状态'
    })
  }

  for (const cast of sources.castDevices) {
    // 已选择的电视与扫描结果同名时只保留一条
    if (rows.some((item) => item.category === 'cast' && item.name === cast.name)) continue
    push(`cast:${cast.id}`, {
      key: `cast:${cast.id}`,
      name: cast.name,
      category: 'cast',
      status: 'online',
      meta: '投屏电视 · 局域网',
      detail: [cast.model, cast.host].filter(Boolean).join(' · ')
    })
  }

  return rows
}

/** 云端 did 可能带 .s2 这类子设备后缀，归一到主设备 did */
function baseDeviceId(value: string): string {
  const text = value.trim()
  if (!text) return ''
  return text.split('.')[0]
}

/** 按米家家庭筛选米家设备与摄像头；家庭没有归属信息时不过滤 */
export function filterDeviceSourcesByHome(
  sources: { miDevices: MiDevice[]; miCameras: MiCameraDevice[] },
  home?: MiHome | null
): { miDevices: MiDevice[]; miCameras: MiCameraDevice[] } {
  if (!home || home.deviceIds.length === 0) return sources
  const ids = new Set(home.deviceIds.map(baseDeviceId).filter(Boolean))
  const matches = (...candidates: (string | undefined)[]): boolean => {
    for (const candidate of candidates) {
      if (!candidate) continue
      const id = baseDeviceId(candidate)
      if (!id) continue
      if (ids.has(id)) return true
      // 摄像头 id 形如 mi:<did>
      if (id.startsWith('mi:') && ids.has(baseDeviceId(id.slice(3)))) return true
    }
    return false
  }
  return {
    // 音箱接口的 id 是 UUID，需要用 miotDID 关联家庭 did
    miDevices: sources.miDevices.filter((device) => matches(device.id, device.miotDid)),
    miCameras: sources.miCameras.filter((camera) => matches(camera.id))
  }
}

/** 按名称、来源与型号搜索设备（忽略大小写） */
export function filterDeviceRows(rows: DeviceRow[], query: string): DeviceRow[] {
  const keyword = query.trim().toLowerCase()
  if (!keyword) return rows
  return rows.filter((row) =>
    `${row.name} ${row.meta} ${row.detail} ${DEVICE_CATEGORY_LABEL[row.category]}`
      .toLowerCase()
      .includes(keyword)
  )
}

/** 拆成可用、非同一局域网与离线/不可用三组，后两组默认折叠 */
export function splitDeviceRows(rows: DeviceRow[]): {
  available: DeviceRow[]
  offNetwork: DeviceRow[]
  unavailable: DeviceRow[]
} {
  return {
    available: rows.filter((row) => row.status !== 'offline' && row.status !== 'unavailable'),
    offNetwork: rows.filter((row) => row.offNetwork),
    unavailable: rows.filter(
      (row) => (row.status === 'offline' || row.status === 'unavailable') && !row.offNetwork
    )
  }
}

export interface DeviceRoomGroup {
  key: string
  name: string
  rows: DeviceRow[]
}

/** 把可用设备拆成「其他设备」与「米家设备」；米家设备通常几十台，列表默认折叠 */
export function splitAvailableRows(rows: DeviceRow[]): {
  primary: DeviceRow[]
  mi: DeviceRow[]
} {
  return {
    primary: rows.filter((row) => row.category !== 'mi'),
    mi: rows.filter((row) => row.category === 'mi')
  }
}

/** 按米家房间分组，房间顺序跟随家庭配置，未归房间的设备放在最后 */
export function groupDeviceRowsByRoom(
  rows: DeviceRow[],
  rooms: MiHomeRoom[] = []
): DeviceRoomGroup[] {
  const groups = new Map<string, DeviceRoomGroup>()
  for (const row of rows) {
    const key = row.roomId ? `room:${row.roomId}` : 'room:other'
    const name = row.roomId ? row.roomName || '未命名房间' : '未分房间与其他设备'
    const group = groups.get(key) ?? { key, name, rows: [] }
    group.rows.push(row)
    groups.set(key, group)
  }

  const ordered: DeviceRoomGroup[] = []
  for (const room of rooms) {
    const group = groups.get(`room:${room.id}`)
    if (!group) continue
    ordered.push(group)
    groups.delete(`room:${room.id}`)
  }

  const rest = Array.from(groups.values())
  const others = rest.filter((group) => group.key === 'room:other')
  ordered.push(
    ...rest
      .filter((group) => group.key !== 'room:other')
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
  )
  ordered.push(...others)
  return ordered
}
