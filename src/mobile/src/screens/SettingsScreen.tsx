import ConnectionBadge from '../components/ConnectionBadge'
import EmptyState from '../components/EmptyState'
import { syncEngine, useMobileStore } from '../lib/store'
import { relativeTime } from '../lib/format'

const VERSION = '1.0.0'

export default function SettingsScreen() {
  const state = useMobileStore()
  const config = state.config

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
            宝贝快长大 · 手机版 v{VERSION}
            <br />
            勋章、目标、兑换等完整能力请在电脑端使用。
          </p>
        </div>
      </div>
    </div>
  )
}
