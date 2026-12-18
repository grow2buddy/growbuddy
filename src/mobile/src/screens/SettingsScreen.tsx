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
import { confirm } from '../lib/confirm'
import {
  checkAppUpdate,
  downloadAppUpdate,
  installAppUpdate,
  openAppInstallPermission,
  useAppUpdate
} from '../lib/appUpdate'
import { MOBILE_THEMES, mobileThemeOption, type MobileThemeId } from '../lib/theme'

function updateStatusText(update: ReturnType<typeof useAppUpdate>): string {
  if (!update.supported) return '当前环境不支持应用内更新'
  if (update.status === 'checking') return '正在检查最新发行版…'
  if (update.status === 'available') return `发现新版本 v${update.latestVersion}`
  if (update.status === 'downloading') return `正在下载 v${update.latestVersion}`
  if (update.status === 'ready') return `新版本 v${update.latestVersion} 已就绪`
  if (update.status === 'installing') return '正在打开系统安装界面…'
  if (update.status === 'error') return update.error ?? '更新失败，请重试'
  return update.lastCheckedAt ? '当前已是最新版本' : '启动后自动检查，每 6 小时再次检查'
}

export default function SettingsScreen({
  theme,
  onThemeChange
}: {
  theme: MobileThemeId
  onThemeChange: (id: MobileThemeId) => void
}) {
  const state = useMobileStore()
  const update = useAppUpdate()
  const config = state.config
  const activeTheme = mobileThemeOption(theme)
  const { enabled, device, devices } = useScreenTimeTarget()
  const versionMismatch =
    Boolean(state.desktopVersion) && state.desktopVersion !== mobileVersion()
  const [truthBusy, setTruthBusy] = useState(false)
  const [truthNote, setTruthNote] = useState<string | null>(null)
  const [overlay, setOverlay] = useState<OverlayStatus>({
    supported: false,
    canDrawOverlays: false,
    notificationsGranted: false
  })
  const [diag, setDiag] = useState<{ status: 'idle' | 'uploading' | 'done' | 'error'; message?: string }>({
    status: 'idle'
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

  // 打开设置页就向服务端核对一次家庭名称，服务端改名后不用等下一次周期同步
  useEffect(() => {
    void syncEngine.refreshFamilyInfo(true)
  }, [])

  if (!config) {
    return (
      <div className="screen">
        <EmptyState emoji="🔗" title="还没有配对" hint="请先回到欢迎页完成配对" />
      </div>
    )
  }

  const unpair = async () => {
    const ok = await confirm({
      title: '退出与电脑的配对？',
      message: '退出后需要重新输入配对码，手机上的缓存也会清空。',
      confirmText: '退出配对',
      cancelText: '留在配对',
      tone: 'danger',
      icon: '🔗'
    })
    if (!ok) return
    void syncEngine.unpair()
  }

  const uploadDiagnostics = async () => {
    setDiag({ status: 'uploading' })
    const result = await syncEngine.uploadDiagnostics()
    if (result.ok) {
      setDiag({ status: 'done', message: `已上报 ${result.count ?? 0} 条诊断日志` })
    } else {
      setDiag({ status: 'error', message: result.error })
    }
  }

  const updateBusy = update.status === 'checking' || update.status === 'downloading' || update.status === 'installing'
  const updatePercent = update.totalBytes
    ? Math.min(100, Math.round((update.downloadedBytes / update.totalBytes) * 100))
    : 0
  const sprout = state.parts?.meta.settings.sprout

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
            <span>手机版本</span>
            <strong>v{mobileVersion()}</strong>
          </div>
          <div className="settings-row">
            <span>电脑版本</span>
            <strong>
              {state.desktopVersion
                ? `v${state.desktopVersion}`
                : state.desktopOnline
                  ? '旧版电脑端未上报'
                  : '等待电脑上报'}
            </strong>
          </div>
          {versionMismatch && (
            <div className="settings-row settings-alert-row">
              <span>版本不一致</span>
              <strong className="ellipsis">
                手机包 v{mobileVersion()} 与电脑 v{state.desktopVersion} 不同，数据以电脑为准
              </strong>
            </div>
          )}
          {versionMismatch && (
            <button
              type="button"
              className="btn btn-primary settings-truth-btn"
              disabled={truthBusy || state.syncing}
              onClick={() => {
                setTruthBusy(true)
                setTruthNote(null)
                void syncEngine.acceptDesktopTruth().then((result) => {
                  setTruthBusy(false)
                  setTruthNote(result.ok ? '已按电脑端重新同步' : result.error ?? '同步失败，稍后再试')
                })
              }}
            >
              {truthBusy ? '正在按电脑端同步…' : '以电脑为准，重新同步'}
            </button>
          )}
          {truthNote && <p className="settings-truth-note">{truthNote}</p>}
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
          {!state.desktopOnline && (
            <div className="settings-row settings-alert-row">
              <span>状态说明</span>
              <strong className="ellipsis">
                {state.error || '电脑未连接，记录已保存在手机，电脑上线后会自动同步'}
              </strong>
            </div>
          )}
        </section>

        <div className="settings-side">
          <section className="card settings-card settings-theme">
            <header className="settings-card-head compact">
              <span className="settings-head-icon" aria-hidden="true">
                🎨
              </span>
              <div>
                <h2>主题皮肤</h2>
                <p>换一种世界，不影响打卡数据</p>
              </div>
              <span className="settings-theme-current">{activeTheme.name}</span>
            </header>
            <div className="theme-grid" role="radiogroup" aria-label="选择主题">
              {MOBILE_THEMES.map((option) => {
                const active = option.id === theme
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`${option.name}，${option.tagline}`}
                    className={`theme-tile ${active ? 'active' : ''}`}
                    onClick={() => onThemeChange(option.id)}
                  >
                    <span className="theme-thumb">
                      <img src={option.cover} alt="" loading="lazy" />
                    </span>
                    <span className="theme-info">
                      <strong>{option.name}</strong>
                      <small>{option.tagline}</small>
                    </span>
                    <span className="theme-check" aria-hidden="true">
                      ✓
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="theme-note">只改变本机外观；同一家庭的不同设备可以各选各的。</p>
          </section>

          <section className="card settings-card settings-voice">
            <div className="settings-card-head">
              <h2>🎙️ 声音与免打扰</h2>
              <span>家长设置</span>
            </div>
            <ul className="settings-voice-list">
              <li>
                <span>静音</span>
                <strong>{sprout?.muted ? '已静音' : '正常出声'}</strong>
              </li>
              <li>
                <span>免打扰</span>
                <strong>
                  {sprout ? `${sprout.sleepFrom} – ${sprout.sleepTo}` : '21:30 – 07:00'}
                </strong>
              </li>
              <li>
                <span>角色声音</span>
                <strong>
                  小芽 {sprout?.voiceRoles?.sprout === false ? '关' : '开'} · 伙伴{' '}
                  {sprout?.voiceRoles?.pet === false ? '关' : '开'} · 植物{' '}
                  {sprout?.voiceRoles?.plant === false ? '关' : '开'}
                </strong>
              </li>
              <li>
                <span>音量</span>
                <strong>{Math.round((sprout?.voiceVolume ?? 0.9) * 100)}%</strong>
              </li>
            </ul>
            <p className="settings-voice-note">
              孩子的主动回听不受免打扰限制；静音与角色开关会同时作用于小芽和养成物。需要修改请到电脑端家长中心。
            </p>
          </section>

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

          <section className="card settings-card mobile-update-card">
            <header className="settings-card-head compact">
              <div>
                <h2>应用更新</h2>
                <p>当前 v{update.currentVersion || mobileVersion()} · {updateStatusText(update)}</p>
              </div>
              <button
                type="button"
                className="btn btn-ghost settings-grant"
                onClick={() => void checkAppUpdate(true)}
                disabled={updateBusy}
              >
                {update.status === 'checking' ? '检查中…' : '检查更新'}
              </button>
            </header>
            {(update.status === 'downloading' || update.status === 'ready') && (
              <div className="mobile-update-card-progress">
                <div className="mobile-update-progress" aria-label={`下载进度 ${updatePercent}%`}>
                  <span style={{ width: `${updatePercent}%` }} />
                </div>
                <small>
                  {updatePercent}% · {(update.downloadedBytes / 1024 / 1024).toFixed(1)} MB
                  {update.totalBytes ? ` / ${(update.totalBytes / 1024 / 1024).toFixed(1)} MB` : ''}
                </small>
              </div>
            )}
            {update.permissionRequired && (
              <p className="mobile-update-warning">需要允许本应用安装未知应用，授权返回后再次点击安装。</p>
            )}
            {update.error && (
              <p className={update.installLaunched ? 'mobile-update-info' : 'mobile-update-error'}>{update.error}</p>
            )}
            {update.lastCheckedAt && (
              <p className="mobile-update-checked">最近检查：{new Date(update.lastCheckedAt).toLocaleString()}</p>
            )}
            {update.notes && (
              <details className="mobile-update-details">
                <summary>查看发行说明</summary>
                <div className="mobile-update-notes">{update.notes}</div>
              </details>
            )}
            <div className="mobile-update-card-actions">
              {(update.status === 'available' || (update.status === 'error' && update.latestVersion)) && (
                <button type="button" className="btn btn-soft" onClick={() => void downloadAppUpdate()}>
                  {update.status === 'error' ? '重试下载' : '立即下载'}
                </button>
              )}
              {update.status === 'ready' && update.permissionRequired && (
                <button type="button" className="btn btn-soft" onClick={() => void openAppInstallPermission().catch(() => undefined)}>
                  去授权安装
                </button>
              )}
              {update.status === 'ready' && (
                <button type="button" className="btn btn-primary" onClick={() => void installAppUpdate()}>
                  安装更新
                </button>
              )}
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
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void uploadDiagnostics()}
              disabled={diag.status === 'uploading'}
            >
              {diag.status === 'uploading' ? '正在上报…' : '上传临时诊断日志'}
            </button>
            <button type="button" className="btn btn-ghost settings-unpair" onClick={unpair}>
              退出配对
            </button>
            <p className="settings-actions-hint">退出后会清空本机缓存，需要重新输入家长电脑上的配对码。</p>
            {diag.status === 'done' && <p className="banner ok">{diag.message}</p>}
            {diag.status === 'error' && <p className="banner warn">{diag.message}</p>}
          </div>

          {state.error && <p className="banner warn">{state.error}</p>}

          <p className="settings-footnote">
            宝贝快长大 · 手机版 v{mobileVersion()}
            <br />
            目标、养成物、游戏和史诗通关请在电脑端使用。
          </p>
        </div>
      </div>
    </div>
  )
}
