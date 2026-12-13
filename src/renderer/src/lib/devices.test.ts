import { describe, expect, it } from 'vitest'
import type { MiCameraDevice, MiDevice, RtspPublic, TvCastDevice } from '@shared/types'
import {
  buildDeviceRows,
  filterDeviceRows,
  filterDeviceSourcesByHome,
  groupDeviceRowsByRoom,
  splitAvailableRows,
  splitDeviceRows,
  statusOfManualCamera,
  statusOfMiCamera,
  statusOfMiDevice
} from './devices'

function manual(overrides: Partial<RtspPublic> = {}): RtspPublic {
  return {
    id: 'rtsp_1',
    label: '客厅摄像头',
    url: 'rtsp://192.168.1.10/stream',
    passwordSet: false,
    enabled: true,
    ...overrides
  }
}

function miCamera(overrides: Partial<MiCameraDevice> = {}): MiCameraDevice {
  return {
    id: 'mi:1',
    label: '书房摄像头',
    model: 'chuangmi.camera',
    ip: '192.168.1.20',
    online: true,
    sameNetwork: true,
    url: '',
    passwordSet: false,
    ...overrides
  }
}

function miDevice(overrides: Partial<MiDevice> = {}): MiDevice {
  return {
    id: 'did-1',
    name: '小爱音箱',
    model: 'LX01',
    ...overrides
  }
}

function castDevice(overrides: Partial<TvCastDevice> = {}): TvCastDevice {
  return {
    id: 'cast-1',
    name: '客厅电视',
    model: 'Xiaomi TV',
    host: '192.168.1.30',
    location: 'http://192.168.1.30/desc.xml',
    controlUrl: 'http://192.168.1.30/control',
    ...overrides
  }
}

describe('设备状态判定', () => {
  it('手动 RTSP 摄像头：启用为状态未知，停用为不可用', () => {
    expect(statusOfManualCamera(manual())).toBe('unknown')
    expect(statusOfManualCamera(manual({ enabled: false }))).toBe('unavailable')
  })

  it('米家摄像头：离线优先，其次跨网段不可用', () => {
    expect(statusOfMiCamera(miCamera({ online: false }))).toBe('offline')
    expect(statusOfMiCamera(miCamera({ online: true, sameNetwork: false }))).toBe('unavailable')
    expect(statusOfMiCamera(miCamera({ online: true, sameNetwork: true }))).toBe('online')
  })

  it('米家设备：云端没有在线状态时记为未知', () => {
    expect(statusOfMiDevice(miDevice({ online: false }))).toBe('offline')
    expect(statusOfMiDevice(miDevice({ online: true }))).toBe('online')
    expect(statusOfMiDevice(miDevice())).toBe('unknown')
  })
})

describe('buildDeviceRows', () => {
  it('汇总各来源设备并带上来源与详情', () => {
    const rows = buildDeviceRows({
      manualCameras: [manual()],
      miCameras: [miCamera({ online: false, sameNetwork: false })],
      miDevices: [miDevice({ online: true, isTv: true })],
      castDevices: [],
      tvCast: { rendererName: '卧室电视', rendererHost: '192.168.1.40' }
    })

    expect(rows).toHaveLength(4)
    expect(rows[0]).toMatchObject({
      name: '客厅摄像头',
      category: 'camera',
      status: 'unknown',
      meta: '摄像头 · 手动添加'
    })
    expect(rows[1].status).toBe('offline')
    expect(rows[1].detail).toContain('与电脑不在同一网段')
    expect(rows[2]).toMatchObject({ category: 'mi', status: 'online' })
    expect(rows[2].meta).toContain('电视')
    expect(rows[3]).toMatchObject({
      name: '卧室电视',
      category: 'cast',
      status: 'unknown',
      detail: '192.168.1.40'
    })
  })

  it('已选择的电视与扫描结果同名时只保留一条', () => {
    const rows = buildDeviceRows({
      manualCameras: [],
      miCameras: [],
      miDevices: [],
      castDevices: [castDevice({ name: '客厅电视' })],
      tvCast: { rendererName: '客厅电视', rendererHost: '192.168.1.30' }
    })
    expect(rows).toHaveLength(1)
    expect(rows[0].key).toBe('cast:configured')
  })

  it('局域网扫描到的投屏设备按在线展示', () => {
    const rows = buildDeviceRows({
      manualCameras: [],
      miCameras: [],
      miDevices: [],
      castDevices: [castDevice()],
      tvCast: null
    })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      category: 'cast',
      status: 'online',
      meta: '投屏电视 · 局域网'
    })
    expect(rows[0].detail).toContain('192.168.1.30')
  })

  it('同一摄像头重复返回时只保留一条', () => {
    const rows = buildDeviceRows({
      manualCameras: [],
      miCameras: [miCamera({ id: 'mi:1002664557' }), miCamera({ id: 'mi:1002664557' })],
      miDevices: [],
      castDevices: [],
      tvCast: null
    })
    expect(rows).toHaveLength(1)
  })

  it('米家摄像头不再重复出现在米家设备中', () => {
    const rows = buildDeviceRows({
      manualCameras: [],
      miCameras: [miCamera({ id: 'mi:1002664557', label: '观察者' })],
      miDevices: [miDevice({ id: 'uuid-camera', miotDid: '1002664557', name: '观察者' })],
      castDevices: [],
      tvCast: null
    })
    expect(rows).toHaveLength(1)
    expect(rows[0].category).toBe('camera')
  })

  it('音箱 UUID 与云设备 did 重复时只保留一条', () => {
    const rows = buildDeviceRows({
      manualCameras: [],
      miCameras: [],
      miDevices: [
        miDevice({ id: 'uuid-speaker', miotDid: '89169460', name: '小爱音箱' }),
        miDevice({ id: '89169460', name: '小爱音箱' })
      ],
      castDevices: [],
      tvCast: null
    })
    expect(rows).toHaveLength(1)
  })
})

describe('filterDeviceSourcesByHome', () => {
  const sources = {
    miDevices: [
      miDevice({ id: 'did-1', name: '客厅音箱' }),
      miDevice({ id: 'did-2', name: '卧室音箱' })
    ],
    miCameras: [
      miCamera({ id: 'mi:did-1', label: '客厅摄像头' }),
      miCamera({ id: 'mi:did-3', label: '阳台摄像头' })
    ]
  }

  it('未选择家庭时保留全部设备', () => {
    expect(filterDeviceSourcesByHome(sources, null)).toBe(sources)
  })

  it('家庭没有设备归属信息时不过滤', () => {
    expect(filterDeviceSourcesByHome(sources, { id: 'h1', name: '家', deviceIds: [] })).toBe(
      sources
    )
  })

  it('按家庭设备 did 过滤，并兼容摄像头 mi: 前缀', () => {
    const filtered = filterDeviceSourcesByHome(sources, {
      id: 'h1',
      name: '家',
      deviceIds: ['did-1']
    })
    expect(filtered.miDevices.map((device) => device.id)).toEqual(['did-1'])
    expect(filtered.miCameras.map((camera) => camera.id)).toEqual(['mi:did-1'])
  })

  it('音箱用 miotDID、云端子设备后缀也能匹配到家庭', () => {
    const mixed = {
      miDevices: [
        miDevice({ id: 'uuid-a', miotDid: '89169460', name: '小爱音箱' }),
        miDevice({ id: 'uuid-b', miotDid: '330738677', name: '家庭屏' })
      ],
      miCameras: [miCamera({ id: 'mi:1002664557', label: '主卧摄像头' })]
    }
    const filtered = filterDeviceSourcesByHome(mixed, {
      id: 'h1',
      name: 'home',
      deviceIds: ['89169460', '1002664557.s2']
    })
    expect(filtered.miDevices.map((device) => device.name)).toEqual(['小爱音箱'])
    expect(filtered.miCameras.map((camera) => camera.label)).toEqual(['主卧摄像头'])
  })

  it('没有匹配设备时返回空列表', () => {
    const filtered = filterDeviceSourcesByHome(sources, {
      id: 'h2',
      name: '另一个家',
      deviceIds: ['did-9']
    })
    expect(filtered.miDevices).toHaveLength(0)
    expect(filtered.miCameras).toHaveLength(0)
  })
})

describe('按房间分组', () => {
  const home = {
    id: 'h1',
    name: '家',
    deviceIds: ['100', '200', '300'],
    rooms: [
      { id: 'r1', name: '客厅', deviceIds: ['100'] },
      { id: 'r2', name: '卧室', deviceIds: ['200'] }
    ]
  }

  it('为设备补充所属房间', () => {
    const rows = buildDeviceRows({
      manualCameras: [],
      miCameras: [miCamera({ id: 'mi:100', label: '客厅摄像头' })],
      miDevices: [
        miDevice({ id: 'uuid-bedroom', miotDid: '200', name: '卧室音箱' }),
        miDevice({ id: '300', name: '网关' })
      ],
      castDevices: [],
      tvCast: null,
      home
    })
    expect(rows.find((row) => row.name === '客厅摄像头')?.roomName).toBe('客厅')
    expect(rows.find((row) => row.name === '卧室音箱')?.roomName).toBe('卧室')
    expect(rows.find((row) => row.name === '网关')?.roomName).toBeUndefined()
  })

  it('房间顺序跟随家庭配置，未分房间的设备排在最后', () => {
    const rows = buildDeviceRows({
      manualCameras: [manual({ label: '手动摄像头' })],
      miCameras: [],
      miDevices: [
        miDevice({ id: '300', name: '网关' }),
        miDevice({ id: 'uuid-bedroom', miotDid: '200', name: '卧室音箱' })
      ],
      castDevices: [],
      tvCast: null,
      home
    })
    const groups = groupDeviceRowsByRoom(rows, home.rooms)
    expect(groups.map((group) => group.name)).toEqual([
      '卧室',
      '未分房间与其他设备'
    ])
    expect(groups[0].rows.map((row) => row.name)).toEqual(['卧室音箱'])
    expect(groups[1].rows.map((row) => row.name).sort()).toEqual(['手动摄像头', '网关'].sort())
  })

  it('没有房间信息时全部归入未分房间', () => {
    const rows = buildDeviceRows({
      manualCameras: [manual()],
      miCameras: [],
      miDevices: [],
      castDevices: [],
      tvCast: null,
      home: null
    })
    const groups = groupDeviceRowsByRoom(rows, [])
    expect(groups).toHaveLength(1)
    expect(groups[0].name).toBe('未分房间与其他设备')
  })
})

describe('filterDeviceRows 与 splitDeviceRows', () => {
  const rows = buildDeviceRows({
    manualCameras: [manual({ label: '客厅摄像头' })],
    miCameras: [miCamera({ label: '书房摄像头', online: false })],
    miDevices: [miDevice({ name: '小爱音箱', model: 'LX01' })],
    castDevices: [],
    tvCast: null
  })

  it('按名称、型号与分类搜索且忽略大小写', () => {
    expect(filterDeviceRows(rows, '书房')).toHaveLength(1)
    expect(filterDeviceRows(rows, 'lx01')).toHaveLength(1)
    expect(filterDeviceRows(rows, '摄像头')).toHaveLength(2)
    expect(filterDeviceRows(rows, '   ')).toHaveLength(rows.length)
    expect(filterDeviceRows(rows, '不存在')).toHaveLength(0)
  })

  it('离线与不可用设备单独分组', () => {
    const { available, unavailable } = splitDeviceRows(rows)
    expect(available.map((row) => row.name)).toEqual(['客厅摄像头', '小爱音箱'])
    expect(unavailable.map((row) => row.name)).toEqual(['书房摄像头'])
  })

  it('可用设备里米家设备单独拆出，摄像头与电视留在主列表', () => {
    const { available } = splitDeviceRows(rows)
    const { primary, mi } = splitAvailableRows(available)
    expect(primary.map((row) => row.name)).toEqual(['客厅摄像头'])
    expect(mi.map((row) => row.name)).toEqual(['小爱音箱'])
  })

  it('在线但不在同一局域网的设备单独分组', () => {
    const crossNetwork = buildDeviceRows({
      manualCameras: [],
      miCameras: [miCamera({ label: '阳台摄像头', online: true, sameNetwork: false })],
      miDevices: [],
      castDevices: [],
      tvCast: null
    })
    const { available, offNetwork, unavailable } = splitDeviceRows(crossNetwork)
    expect(available).toHaveLength(0)
    expect(unavailable).toHaveLength(0)
    expect(offNetwork.map((row) => row.name)).toEqual(['阳台摄像头'])
  })

  it('离线设备优先归入离线组，不重复计入非同一局域网', () => {
    const offlineCrossNetwork = buildDeviceRows({
      manualCameras: [],
      miCameras: [miCamera({ label: '旧摄像头', online: false, sameNetwork: false })],
      miDevices: [],
      castDevices: [],
      tvCast: null
    })
    const { offNetwork, unavailable } = splitDeviceRows(offlineCrossNetwork)
    expect(offNetwork).toHaveLength(0)
    expect(unavailable.map((row) => row.name)).toEqual(['旧摄像头'])
  })
})
