import { useCallback, useEffect, useMemo, useState, type JSX } from 'react'
import type { MiCameraDevice, MiDevice, MiHome, RtspPublic, TvCastDevice } from '@shared/types'
import { useApp } from '../store'
import ClientLogPanel from './ClientLogPanel'
import TerminalPanel from './TerminalPanel'
import {
  DEVICE_STATUS_LABEL,
  buildDeviceRows,
  filterDeviceRows,
  filterDeviceSourcesByHome,
  groupDeviceRowsByRoom,
  splitAvailableRows,
  splitDeviceRows,
  type DeviceRow
} from '../lib/devices'

function timeLabel(value: string): string {
  return new Date(value).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

export default function DevicesPage(): JSX.Element {
  const { data } = useApp()
  const [manualCameras, setManualCameras] = useState<RtspPublic[]>([])
  const [miCameras, setMiCameras] = useState<MiCameraDevice[]>([])
  const [miDevices, setMiDevices] = useState<MiDevice[]>([])
  const [homes, setHomes] = useState<MiHome[]>([])
  const [homeId, setHomeId] = useState('')
  const [castDevices, setCastDevices] = useState<TvCastDevice[]>([])
  const [miLoggedIn, setMiLoggedIn] = useState(true)
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState('')
  const [query, setQuery] = useState('')
  const [groupMode, setGroupMode] = useState<'status' | 'room'>('status')
  const [offlineOpen, setOfflineOpen] = useState(false)
  const [offNetworkOpen, setOffNetworkOpen] = useState(false)
  const [miOpen, setMiOpen] = useState(false)

  const load = useCallback(async () => {
    const api = window.babyAPI
    if (!api) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [manual, miCameraResult, miList, miState, miHomeList] = await Promise.all([
        api.cameraListDevices?.() ?? Promise.resolve([] as RtspPublic[]),
        api.cameraListMiDevices?.() ??
          Promise.resolve({ ok: true, devices: [] as MiCameraDevice[] }),
        api.miListAllDevices?.() ?? Promise.resolve([] as MiDevice[]),
        api.miGetState?.() ?? Promise.resolve(null),
        api.miListHomes?.() ?? Promise.resolve([] as MiHome[])
      ])
      setManualCameras(manual)
      setMiCameras(miCameraResult.devices ?? [])
      setMiDevices(miList)
      setMiLoggedIn(Boolean(miState?.loggedIn))
      setHomes(miHomeList)
      setHomeId((current) =>
        current && !miHomeList.some((home) => home.id === current) ? '' : current
      )
      if (!miCameraResult.ok && miCameraResult.error) setError(miCameraResult.error)
      setUpdatedAt(new Date().toISOString())
    } catch {
      setError('读取设备失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const scanCast = useCallback(async () => {
    const api = window.babyAPI
    if (!api?.tvCastScan) return
    setScanning(true)
    try {
      setCastDevices(await api.tvCastScan())
      setUpdatedAt(new Date().toISOString())
    } catch {
      setError('扫描局域网投屏设备失败')
    } finally {
      setScanning(false)
    }
  }, [])

  const selectedHome = useMemo(
    () => homes.find((home) => home.id === homeId) ?? null,
    [homes, homeId]
  )
  const homeSources = useMemo(
    () => filterDeviceSourcesByHome({ miDevices, miCameras }, selectedHome),
    [miDevices, miCameras, selectedHome]
  )

  const rows = useMemo<DeviceRow[]>(
    () =>
      buildDeviceRows({
        manualCameras,
        miCameras: homeSources.miCameras,
        miDevices: homeSources.miDevices,
        castDevices,
        tvCast: data?.settings.tvCast,
        home: selectedHome
      }),
    [manualCameras, homeSources, castDevices, data, selectedHome]
  )

  const keyword = query.trim()
  const filtered = useMemo(() => filterDeviceRows(rows, query), [rows, query])
  const {
    available: onlineRows,
    offNetwork: offNetworkRows,
    unavailable: offlineRows
  } = splitDeviceRows(filtered)
  const showOffline = Boolean(keyword) || offlineOpen
  const showOffNetwork = Boolean(keyword) || offNetworkOpen
  const { primary: primaryRows, mi: miRows } = useMemo(
    () => splitAvailableRows(onlineRows),
    [onlineRows]
  )
  // 走进搜索时自动展开米家分组，否则搜到的设备藏在折叠里看不到
  const showMi = Boolean(keyword) || miOpen
  const roomMode = groupMode === 'room' && Boolean(selectedHome?.rooms?.length)
  const roomGroups = useMemo(
    () => groupDeviceRowsByRoom(filtered, selectedHome?.rooms ?? []),
    [filtered, selectedHome]
  )

  const renderRow = (row: DeviceRow): JSX.Element => (
    <li key={row.key} className="device-item">
      <span className={`device-icon device-icon-${row.category}`}>
        {row.category === 'camera' ? '📷' : row.category === 'mi' ? '🏠' : '📺'}
      </span>
      <div className="device-info">
        <strong>{row.name}</strong>
        <p>
          {row.meta}
          {row.detail ? ` · ${row.detail}` : ''}
        </p>
      </div>
      <span className={`device-status device-status-${row.status}`}>
        {DEVICE_STATUS_LABEL[row.status]}
      </span>
    </li>
  )

  return (
    <>
    <section className="panel-section">
      <div className="panel-section-head">
        <div>
          <h3>设备</h3>
          <p>摄像头、米家设备与投屏电视的清单及在线状态</p>
        </div>
        <div className="panel-section-actions">
          {homes.length > 0 && (
            <select
              className="device-search"
              value={homeId}
              onChange={(event) => setHomeId(event.target.value)}
              aria-label="选择米家家庭"
            >
              <option value="">全部家庭</option>
              {homes.map((home) => (
                <option key={home.id} value={home.id}>
                  {home.name}
                </option>
              ))}
            </select>
          )}
          {selectedHome && selectedHome.rooms && selectedHome.rooms.length > 0 && (
            <select
              className="device-search"
              value={groupMode}
              onChange={(event) => setGroupMode(event.target.value === 'room' ? 'room' : 'status')}
              aria-label="设备分组方式"
            >
              <option value="status">按状态分组</option>
              <option value="room">按房间分组</option>
            </select>
          )}
          <input
            className="device-search device-search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索设备名称或型号"
            aria-label="搜索设备"
          />
          <button
            type="button"
            className="btn btn-secondary small"
            onClick={() => void scanCast()}
            disabled={scanning || loading}
          >
            {scanning ? '扫描中…' : '扫描投屏设备'}
          </button>
          <button
            type="button"
            className="btn btn-ghost small"
            onClick={() => void load()}
            disabled={loading}
          >
            {loading ? '刷新中…' : '刷新'}
          </button>
        </div>
      </div>

      {!miLoggedIn ? (
        <div className="device-notice">
          <span className="device-notice-icon" aria-hidden="true">
            🏠
          </span>
          <div>
            <strong>还没连接米家账号</strong>
            <p>米家设备与米家摄像头暂时不会出现在清单里，到「小芽助手 → 摄像头」登录后刷新即可。</p>
          </div>
        </div>
      ) : (
        error && <p className="panel-note">{error}</p>
      )}
      {selectedHome && selectedHome.deviceIds.length === 0 && (
        <p className="panel-note">
          「{selectedHome.name}」暂未返回设备归属信息，先显示全部米家设备。
        </p>
      )}

      <div className="device-summary">
        <span className="device-summary-chip">
          共 <b>{filtered.length}</b> 台
        </span>
        <span className="device-summary-chip online">
          可用 <b>{onlineRows.length}</b>
        </span>
        <span className="device-summary-chip">
          非同一局域网 <b>{offNetworkRows.length}</b>
        </span>
        <span className="device-summary-chip">
          离线或不可用 <b>{offlineRows.length}</b>
        </span>
        {updatedAt && <span className="device-summary-time">更新于 {timeLabel(updatedAt)}</span>}
      </div>

      {roomMode ? (
        <div className="device-rooms">
          {roomGroups.map((group) => (
            <div key={group.key} className="device-group">
              <div className="device-group-head device-room-head">
                <span>🏠 {group.name}</span>
                <em>{group.rows.length}</em>
              </div>
              <ul className="device-list">{group.rows.map(renderRow)}</ul>
            </div>
          ))}
        </div>
      ) : (
        <>
          {primaryRows.length > 0 && (
            <ul className="device-list">{primaryRows.map(renderRow)}</ul>
          )}

          {miRows.length > 0 && (
            <div className="device-group">
              <button
                type="button"
                className="device-group-head"
                onClick={() => setMiOpen((open) => !open)}
                aria-expanded={showMi}
              >
                <span>
                  {showMi ? '▾' : '▸'} 米家设备
                </span>
                <em>{miRows.length}</em>
              </button>
              {showMi && <ul className="device-list">{miRows.map(renderRow)}</ul>}
            </div>
          )}

          {offNetworkRows.length > 0 && (
            <div className="device-group">
              <button
                type="button"
                className="device-group-head"
                onClick={() => setOffNetworkOpen((open) => !open)}
                aria-expanded={showOffNetwork}
              >
                <span>
                  {showOffNetwork ? '▾' : '▸'} 非同一局域网设备
                </span>
                <em>{offNetworkRows.length}</em>
              </button>
              {showOffNetwork && (
                <ul className="device-list">{offNetworkRows.map(renderRow)}</ul>
              )}
            </div>
          )}

          {offlineRows.length > 0 && (
            <div className="device-group">
              <button
                type="button"
                className="device-group-head"
                onClick={() => setOfflineOpen((open) => !open)}
                aria-expanded={showOffline}
              >
                <span>
                  {showOffline ? '▾' : '▸'} 离线与不可用设备
                </span>
                <em>{offlineRows.length}</em>
              </button>
              {showOffline && <ul className="device-list">{offlineRows.map(renderRow)}</ul>}
            </div>
          )}
        </>
      )}

      {!loading && filtered.length === 0 && (
        <div className="device-empty">
          <span aria-hidden="true">🛰️</span>
          <div>
            <strong>{keyword ? '没有匹配的设备' : '还没有发现设备'}</strong>
            <p>
              {keyword
                ? '换个名称或型号再搜一次'
                : '先到「小芽助手 → 摄像头」添加摄像头，或在米家账号里同步设备'}
            </p>
          </div>
        </div>
      )}
    </section>

    <TerminalPanel />
    <ClientLogPanel />
    </>
  )
}
