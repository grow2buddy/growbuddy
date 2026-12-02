import { useCallback, useEffect, useState } from 'react'
import ConnectionBadge from '../components/ConnectionBadge'
import EmptyState from '../components/EmptyState'
import { syncEngine, useMobileStore } from '../lib/store'
import { relativeTime } from '../lib/format'
import { onAppResume } from '../lib/native'
import {
  getOverlayStatus,
  isOverlaySupported,
  requestNotificationPermission,
  requestOverlayPermission,
  type OverlayStatus
} from '../lib/overlay'
import { useScreenTimeTarget } from '../lib/useScreenTime'
import { mobileVersion } from '../lib/version'

export default function SettingsScreen() {
  const state = useMobileStore()
  const config = state.config
  const { enabled, device, devices } = useScreenTimeTarget()
  const [overlay, setOverlay] = useState<OverlayStatus>({
    supported: false,
    canDrawOverlays: false,
    notificationsGranted: false
  })

  const refreshOverlay = useCallback(async () => {
    if (!isOverlaySupported()) return
    const status = await getOverlayStatus()
    setOverlay(status)
  }, [])

  useEffect(() => {
    if (!isOverlaySupported()) return
    void refreshOverlay()
    const off = onAppResume(() => void refreshOverlay())
    return off
  }, [refreshOverlay])

  if (!config) {
    return (
      <div className="screen">
        <EmptyState emoji="🔗" title="还没有配对" hint="请先回到欢迎页完成配对" />
      </div>
    )
  }

  const unpair = () => {
    if (!window.confirm('退出配对后需要重新输入配对码，手机上的缓存也会清空。确定吗？')) return
    void syncEngine.unpair()
  }

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <p className="screen-kicker">手机与电脑</p>
          <h1 className="screen-title">设置</h1>
        </div>
        <ConnectionBadge
          channel={state.channel}
          channelLabel={state.channelLabel}
          syncing={state.syncing}
          pending={state.pending}
          desktopOnline={state.desktopOnline}
        />
      </header>

      <div className="settings-layout">
        <section className="card settings-card settings-overview">
          <header className="settings-card-head">
            <span className="settings-head-icon" aria-hidden="true">
              🏠
            </span>
            <div>
              <h2>家庭连接</h2>
              <p>账号、设备与同步概况</p>
            </div>
            <span className={`settings-state ${state.desktopOnline ? 'online' : 'offline'}`}>
              {state.desktopOnline ? '同步正常' : '等待电脑'}
            </span>
          </header>
          <div className="settings-row">
            <span>家庭</span>
            <strong>{config.familyName || '我的家'}</strong>
          </div>
          <div className="settings-row">
            <span>服务器</span>
            <strong className="ellipsis">{config.serverUrl}</strong>
          </div>
          <div className="settings-row">
            <span>本机</span>
            <strong>{config.deviceName}</strong>
          </div>
          <div className="settings-row">
            <span>当前通道</span>
            <strong>{state.channelLabel}</strong>
          </div>
          <div className="settings-row">
            <span>最近同步</span>
            <strong>{relativeTime(state.lastSyncAt)}</strong>
          </div>
          <div className="settings-row">
            <span>待同步</span>
            <strong>{state.pending} 条</strong>
          </div>
        </section>

        <div className="settings-side">
          <section className="card settings-card settings-lan">
            <header className="settings-card-head compact">
              <span className="settings-head-icon mint" aria-hidden="true">
                📶
              </span>
              <div>
                <h2>局域网直连</h2>
                <p>同一 Wi-Fi 下更快，也更省流量</p>
              </div>
              <button
                type="button"
                className={`switch ${config.lanEnabled ? 'on' : ''}`}
                role="switch"
                aria-checked={config.lanEnabled}
                aria-label="局域网直连"
                onClick={() => void syncEngine.setLanEnabled(!config.lanEnabled)}
              >
                <span />
              </button>
            </header>
            <div className="settings-row settings-lan-note">
              <p>和电脑在同一 Wi-Fi 时直接连接，不经过服务器。外出时仍会自动使用云端同步。</p>
            </div>
          </section>

          <section className="card settings-card settings-screen-time">
            <header className="settings-card-head compact">
              <span className="settings-head-icon mint" aria-hidden="true">
                ⏳
              </span>
              <div>
                <h2>屏幕时间提醒</h2>
                <p>兑换平板时间后，本机显示倒计时</p>
              </div>
              <button
                type="button"
                className={`switch ${enabled ? 'on' : ''}`}
                role="switch"
                aria-checked={enabled}
                aria-label="屏幕时间提醒"
                onClick={() => void syncEngine.setScreenTimeSettings({ enabled: !enabled })}
              >
                <span />
              </button>
            </header>
            <div className="settings-row">
              <span>本机对应设备</span>
              <select
                className="settings-select"
                value={device}
                aria-label="本机对应的屏幕时间设备"
                onChange={(event) =>
                  void syncEngine.setScreenTimeSettings({ device: event.target.value })
                }
              >
                {devices.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>
            <div className="settings-row">
              <span>悬浮窗权限</span>
              {!isOverlaySupported() ? (
                <strong className="muted">安装版可用</strong>
              ) : overlay.canDrawOverlays ? (
                <strong>已授权</strong>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost settings-grant"
                  onClick={() => void requestOverlayPermission()}
                >
                  去授权
                </button>
              )}
            </div>
            <div className="settings-row">
              <span>到点通知</span>
              {!isOverlaySupported() ? (
                <strong className="muted">安装版可用</strong>
              ) : overlay.notificationsGranted ? (
                <strong>已开启</strong>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost settings-grant"
                  onClick={() => {
                    void (async () => {
                      await requestNotificationPermission()
                      await refreshOverlay()
                    })()
                  }}
                >
                  开启通知
                </button>
              )}
            </div>
            <div className="settings-row settings-lan-note">
              <p>
                电脑端兑换「{device}」后，本机同步到计时就会显示悬浮倒计时；到点会震动提醒。
                未授权悬浮窗时，只在打开小花园时显示倒计时。
              </p>
            </div>
          </section>

          <div className="settings-actions">
            <p className="settings-actions-title">同步与配对</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void syncEngine.sync()}
              disabled={state.syncing}
            >
              {state.syncing ? '正在同步…' : '立即同步'}
            </button>
            <button type="button" className="btn btn-ghost settings-unpair" onClick={unpair}>
              退出配对
            </button>
            <p className="settings-actions-hint">退出后会清空本机缓存，需要重新输入家长电脑上的配对码。</p>
          </div>

          {state.error && <p className="banner warn">{state.error}</p>}

          <p className="settings-footnote">
            宝贝快长大 · 手机版 v{mobileVersion()}
            <br />
            勋章、目标、兑换等完整能力请在电脑端使用。
          </p>
        </div>
      </div>
    </div>
  )
}
