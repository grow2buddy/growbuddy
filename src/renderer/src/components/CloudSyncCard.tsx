import { useEffect, useState } from 'react'
import type { CloudSyncDevice, CloudSyncState } from '@shared/sync/types'
import { useCloudSync } from '../lib/cloudsync/useCloudSync'

const STATUS_TEXT: Record<CloudSyncState['status'], string> = {
  disabled: '未开启',
  disconnected: '等待连接',
  connecting: '连接中…',
  connected: '云端已连接',
  error: '连接异常'
}

function relative(value: string | null): string {
  if (!value) return '还没连接'
  const diff = Date.now() - new Date(value).getTime()
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  return new Date(value).toLocaleDateString('zh-CN')
}

function deviceLabel(device: CloudSyncDevice): string {
  return device.kind === 'desktop' ? '电脑' : '手机 / 平板'
}

export default function CloudSyncCard() {
  const api = window.babyAPI
  const cloud = useCloudSync()
  const state = cloud.state

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [serverUrl, setServerUrl] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [familyName, setFamilyName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    if (!state) return
    setServerUrl((value) => value || state.serverUrl)
    setEmail((value) => value || state.email)
  }, [state])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  if (!api?.cloudSyncGetState) {
    return (
      <div className="settings-card mobile-link-card">
        <div className="settings-card-head">
          <h4>手机与平板</h4>
        </div>
        <p className="hint">请在电脑端打开本应用后配置云端同步。</p>
      </div>
    )
  }

  if (!state) {
    return (
      <div className="settings-card mobile-link-card">
        <div className="settings-card-head">
          <h4>手机与平板</h4>
        </div>
        <p className="hint">正在读取同步状态…</p>
      </div>
    )
  }

  const connected = state.enabled && Boolean(state.familyId)
  const codeExpires = state.pairingCodeExpiresAt ? new Date(state.pairingCodeExpiresAt).getTime() : 0
  const remain = codeExpires > now ? Math.max(0, Math.ceil((codeExpires - now) / 1000)) : 0
  const percent = Math.min(100, Math.round((remain / 300) * 100))
  const badgeOk = state.status === 'connected' || state.lanRunning

  const submitAuth = () => {
    if (!serverUrl.trim() || !email.trim() || password.length < 8) {
      return
    }
    if (mode === 'login') {
      void cloud.login({ serverUrl, email, password })
    } else {
      void cloud.register({
        serverUrl,
        email,
        password,
        familyName: familyName.trim() || '我的家',
        inviteCode: inviteCode.trim() || undefined
      })
    }
  }

  return (
    <div className="settings-card mobile-link-card">
      <div className="settings-card-head">
        <h4>手机与平板</h4>
        <span className={`settings-badge ${badgeOk ? 'ok' : ''}`}>
          {state.lanRunning ? '局域网直连中' : STATUS_TEXT[state.status]}
        </span>
      </div>

      {!connected ? (
        <>
          <p className="hint">
            手机与平板通过云端服务器同步数据，在家时优先走局域网直连。先在服务器部署好程序，再用同一账号登录这里和手机。
          </p>

          <div className="cloud-sync-tabs" role="tablist" aria-label="账号方式">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`cloud-sync-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => setMode('login')}
            >
              登录已有家庭
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`cloud-sync-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => setMode('register')}
            >
              注册新家庭
            </button>
          </div>

          <form
            className="cloud-sync-form"
            onSubmit={(event) => {
              event.preventDefault()
              submitAuth()
            }}
          >
            <label className="cloud-sync-field">
              <span>服务器地址</span>
              <input
                type="url"
                value={serverUrl}
                onChange={(event) => setServerUrl(event.target.value)}
                placeholder="https://sync.example.com"
                spellCheck={false}
                autoComplete="off"
                inputMode="url"
              />
            </label>
            <label className="cloud-sync-field">
              <span>邮箱</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="parent@example.com"
                spellCheck={false}
                autoComplete="username"
              />
            </label>
            <label className="cloud-sync-field">
              <span>密码</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="至少 8 位"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </label>
            {mode === 'register' && (
              <>
                <label className="cloud-sync-field">
                  <span>家庭名称</span>
                  <input
                    type="text"
                    value={familyName}
                    onChange={(event) => setFamilyName(event.target.value)}
                    placeholder="我的家"
                    autoComplete="off"
                  />
                </label>
                <label className="cloud-sync-field">
                  <span>邀请码（可选）</span>
                  <input
                    type="text"
                    value={inviteCode}
                    onChange={(event) => setInviteCode(event.target.value)}
                    placeholder="服务器开启注册限制时填写"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
              </>
            )}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={cloud.busy || !serverUrl.trim() || !email.trim() || password.length < 8}
            >
              {cloud.busy ? '请稍候…' : mode === 'login' ? '登录并上线' : '注册并上线'}
            </button>
          </form>
        </>
      ) : (
        <>
          <div className="cloud-sync-info">
            <div>
              <span>账号</span>
              <strong>{state.email}</strong>
            </div>
            <div>
              <span>服务器</span>
              <strong>{state.serverUrl}</strong>
            </div>
            <div>
              <span>这台电脑</span>
              <strong>{state.deviceName}</strong>
            </div>
          </div>

          <div className="mobile-link-code">
            <div className="mobile-link-code-value">
              {state.pairingCode ? (
                state.pairingCode
              ) : (
                <span className="mobile-link-code-empty">还没有配对码</span>
              )}
            </div>
            <div className="mobile-link-code-side">
              {state.pairingCode && (
                <button
                  type="button"
                  className="btn btn-ghost small"
                  onClick={() => {
                    void navigator.clipboard?.writeText(state.pairingCode ?? '')
                  }}
                >
                  复制
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary small"
                onClick={() => void cloud.newPairCode()}
                disabled={cloud.busy}
              >
                {state.pairingCode ? '刷新' : '生成配对码'}
              </button>
            </div>
          </div>

          {state.pairingCode ? (
            <div className="mobile-link-countdown">
              <div className="mobile-link-countdown-bar">
                <span style={{ width: `${percent}%` }} />
              </div>
              <small>{remain > 0 ? `${remain} 秒内有效` : '已过期，点击刷新'}</small>
            </div>
          ) : (
            <p className="hint">
              在手机或平板上输入这 6 位配对码即可加入这个家庭。电脑需要保持联网。
            </p>
          )}

          <div className="mobile-link-devices">
            <h5>已连接设备{state.devices.length > 0 ? ` · ${state.devices.length} 台` : ''}</h5>
            {state.devices.length > 0 ? (
              state.devices.map((device) => (
                <div key={device.id} className="mobile-link-device">
                  <span className="mobile-link-avatar" aria-hidden="true">
                    {device.name.slice(0, 1).toUpperCase() || '?'}
                  </span>
                  <div className="mobile-link-device-text">
                    <strong>
                      {device.name}
                      <em className="cloud-sync-device-kind">{deviceLabel(device)}</em>
                    </strong>
                    <small>最近在线：{relative(device.lastSeenAt)}</small>
                  </div>
                  {device.kind === 'mobile' ? (
                    <button
                      type="button"
                      className="link-btn mobile-link-unlink"
                      onClick={() => void cloud.revokeDevice(device.id)}
                      disabled={cloud.busy}
                    >
                      解绑
                    </button>
                  ) : (
                    <span className="cloud-sync-device-self">本机</span>
                  )}
                </div>
              ))
            ) : (
              <p className="hint">还没有手机连接，生成配对码后在手机上输入。</p>
            )}
          </div>

          <div className="settings-row sub">
            <div>
              <strong>局域网直连</strong>
              <p>手机与电脑在同一 Wi-Fi 时直接连接，不经过服务器，速度更快也更省流量。</p>
            </div>
            <button
              type="button"
              className={`switch ${state.lanEnabled ? 'on' : ''}`}
              role="switch"
              aria-checked={state.lanEnabled}
              aria-label="局域网直连"
              onClick={() => void cloud.setLanEnabled(!state.lanEnabled)}
            >
              <span />
            </button>
          </div>

          <div className="mobile-link-firewall">
            <div>
              <strong>
                局域网端口 {state.lanRunning ? `已开启 · ${state.lanPort}` : '未开启'}
              </strong>
              <p>
                {state.lanError
                  ? state.lanError
                  : state.lanFirewall === 'granted'
                    ? '防火墙已放行，手机可以发现这台电脑。'
                    : state.lanFirewall === 'unsupported'
                      ? '当前系统无需配置防火墙。'
                      : '如果手机找不到电脑，点右侧授权放行局域网端口。'}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost small"
              onClick={() => void cloud.authorizeFirewall()}
              disabled={cloud.busy || state.lanFirewall === 'granted' || !state.lanEnabled}
            >
              {state.lanFirewall === 'granted' ? '已放行' : '放行防火墙'}
            </button>
          </div>

          <div className="cloud-sync-actions">
            <button
              type="button"
              className="btn btn-ghost small"
              onClick={() => void cloud.syncNow()}
              disabled={cloud.busy}
            >
              重新连接
            </button>
            <button
              type="button"
              className="btn btn-ghost small"
              onClick={() => void cloud.logout()}
              disabled={cloud.busy}
            >
              退出登录
            </button>
          </div>
        </>
      )}

      {state.error && <p className="hint mobile-link-error">{state.error}</p>}
      {cloud.notice && (
        <p className={`hint ${cloud.notice.tone === 'error' ? 'mobile-link-error' : 'mobile-link-note'}`}>
          {cloud.notice.text}
        </p>
      )}
    </div>
  )
}
