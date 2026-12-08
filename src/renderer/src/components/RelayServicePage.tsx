import { useEffect, useState } from 'react'
import type { CloudSyncState } from '@shared/sync/types'
import { useCloudSync } from '../lib/cloudsync/useCloudSync'
import Modal from './Modal'

/** 官方免费中转服务器，注册页默认填入；用户可以改成自建地址 */
const DEFAULT_SERVER_URL = 'https://growbuddy.xin-lai.com'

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

export default function RelayServicePage() {
  const api = window.babyAPI
  const cloud = useCloudSync()
  const state = cloud.state

  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER_URL)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [familyName, setFamilyName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [pendingLogin, setPendingLogin] = useState<{
    serverUrl: string
    email: string
    password: string
  } | null>(null)

  useEffect(() => {
    if (!state) return
    setServerUrl((value) => (state.serverUrl ? state.serverUrl : value))
    setEmail((value) => value || state.email)
  }, [state])

  const connected = Boolean(state?.enabled && state?.familyId)
  const badgeOk = Boolean(
    state && (state.status === 'connected' || state.lanRunning)
  )
  const badgeTone = state && (state.status === 'error' || (!state.lanRunning && state.status === 'disconnected')) ? 'warn' : badgeOk ? 'ok' : ''

  const submitAuth = async () => {
    if (!serverUrl.trim() || !email.trim() || password.length < 8) return
    if (mode === 'login') {
      const result = await cloud.login({
        serverUrl: serverUrl.trim(),
        email,
        password
      })
      if (!result.ok && result.code === 'desktop_exists') {
        // 弹出接管确认对话框，等待用户确认后再带 takeover: true 重试
        setPendingLogin({ serverUrl: serverUrl.trim(), email, password })
      }
    } else {
      await cloud.register({
        serverUrl: serverUrl.trim(),
        email,
        password,
        familyName: familyName.trim() || '我的家',
        inviteCode: inviteCode.trim() || undefined
      })
    }
  }

  const confirmTakeover = async () => {
    if (!pendingLogin) return
    await cloud.login({ ...pendingLogin, takeover: true })
    setPendingLogin(null)
  }

  return (
    <section className="panel-section relay-section">
      <div className="panel-section-head">
        <div>
          <h3>中转服务</h3>
          <p>家庭账号、登录注册与同步服务器，都在这一页统一管理</p>
        </div>
      </div>

      <div className="settings-card relay-intro-card">
        <div className="settings-row">
          <div>
            <strong>只做加密中转，不存储任何家庭数据</strong>
            <p>
              服务器只负责把端到端加密后的数据在家庭设备之间转发，孩子的打卡、照片、成绩等内容不会落盘保存；账号与家庭标识仅用于配对和路由。
            </p>
          </div>
          <span className="settings-badge ok">当前免费</span>
        </div>
        <div className="settings-row sub">
          <div>
            <strong>现在完全免费</strong>
            <p>注册、登录与数据中转都不收费，也没有家庭数量或流量限制；若以后调整会提前在更新日志里说明。</p>
          </div>
        </div>
      </div>

      {!api?.cloudSyncGetState ? (
        <div className="settings-card">
          <div className="settings-card-head">
            <h4>家庭账号</h4>
          </div>
          <p className="hint">请在电脑端打开本应用后再配置中转服务。</p>
        </div>
      ) : !state ? (
        <div className="settings-card">
          <div className="settings-card-head">
            <h4>家庭账号</h4>
          </div>
          <p className="hint">正在读取同步状态…</p>
        </div>
      ) : connected ? (
        <div className="settings-card">
          <div className="settings-card-head">
            <h4>家庭账号</h4>
            <span className={`settings-badge ${badgeTone}`}>
              {state.lanRunning ? '局域网直连中' : STATUS_TEXT[state.status]}
            </span>
          </div>

          <div className="cloud-sync-info">
            <div>
              <span>账号</span>
              <strong>{state.email}</strong>
            </div>
            <div>
              <span>家庭 ID</span>
              <strong>{state.familyId.slice(0, 8)}</strong>
            </div>
            <div>
              <span>中转服务器</span>
              <strong>{state.serverUrl}</strong>
            </div>
            <div>
              <span>这台电脑</span>
              <strong>{state.deviceName}</strong>
            </div>
            <div>
              <span>上次连接</span>
              <strong>{relative(state.lastConnectedAt)}</strong>
            </div>
          </div>

          <div className="settings-row sub">
            <div>
              <p>
                手机与平板在「设置 · 手机与平板」里生成配对码后加入这个家庭；同一 Wi-Fi 下会优先走局域网直连，不经过中转服务器。
              </p>
            </div>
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
        </div>
      ) : (
        <div className="settings-card">
          <div className="settings-card-head">
            <h4>家庭账号</h4>
            <span className="settings-badge">未登录</span>
          </div>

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
                placeholder={DEFAULT_SERVER_URL}
                spellCheck={false}
                autoComplete="off"
                inputMode="url"
              />
            </label>
            <p className="hint relay-server-note">
              已默认填入官方免费中转服务器；家里自建服务器时改成自己的地址即可。
              {serverUrl !== DEFAULT_SERVER_URL && (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setServerUrl(DEFAULT_SERVER_URL)}
                >
                  恢复默认
                </button>
              )}
            </p>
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

          <p className="hint">
            登录后，手机和平板在「设置 · 手机与平板」生成配对码即可加入这个家庭。
          </p>
        </div>
      )}

      {state?.error && <p className="hint mobile-link-error">{state.error}</p>}
      {cloud.notice && (
        <p className={`hint ${cloud.notice.tone === 'error' ? 'mobile-link-error' : 'mobile-link-note'}`}>
          {cloud.notice.text}
        </p>
      )}

      {pendingLogin && (
        <Modal
          title="接管主电脑"
          onClose={() => setPendingLogin(null)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPendingLogin(null)}
                disabled={cloud.busy}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void confirmTakeover()}
                disabled={cloud.busy}
              >
                {cloud.busy ? '请稍候…' : '确认接管'}
              </button>
            </>
          }
        >
          <p>
            这个家庭已经有一台主电脑在使用。确认接管后，原来的主电脑会被注销，这台电脑将成为新的主电脑。
          </p>
          <p className="hint">
            请确认原来的主电脑已经不再使用本家庭账号，否则接管后它将无法正常同步。
          </p>
        </Modal>
      )}
    </section>
  )
}
