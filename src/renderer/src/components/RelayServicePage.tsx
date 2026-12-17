import { useEffect, useState } from 'react'
import type { CloudSyncState } from '@shared/sync/types'
import { todayKey } from '@shared/date'
import { useCloudSync } from '../lib/cloudsync/useCloudSync'
import { generateQuickFamilyAccount } from '../lib/cloudsync/quickAccount'
import { useApp } from '../store'
import { Icon } from './Icon'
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

/** 服务器地址太长，只留主机名给卡片用 */
function shortHost(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

export default function RelayServicePage() {
  const api = window.babyAPI
  const { data } = useApp()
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
  const [newAccount, setNewAccount] = useState<{
    serverUrl: string
    email: string
    password: string
  } | null>(null)
  const [showNewAccount, setShowNewAccount] = useState(false)
  const [copied, setCopied] = useState(false)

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

  /* 小芽的云端对话是唯一有每日次数的免费能力，其余不限量；
   * 数字直接读设备端计数，跟终端那边用的是同一份。 */
  const aiSettings = data?.settings.hardware.ai
  const dailyLimit = Number.isFinite(aiSettings?.dailyLimit)
    ? Math.max(0, Math.floor(aiSettings?.dailyLimit as number))
    : 20
  const usage = data?.hardwareAiUsage
  const used = usage && usage.date === todayKey() ? usage.count : 0
  const left = Math.max(0, dailyLimit - used)
  const usedPercent = dailyLimit > 0 ? Math.min(100, Math.round((used / dailyLimit) * 100)) : 100
  const devices = (state?.devices ?? []).filter((device) => !device.revoked)
  const mobiles = devices.filter((device) => device.kind === 'mobile')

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

  /** 不填邮箱密码，直接生成家庭账号并注册上线 */
  const quickRegister = async () => {
    const url = serverUrl.trim()
    if (!url || cloud.busy) return
    const account = generateQuickFamilyAccount()
    const result = await cloud.register({
      serverUrl: url,
      email: account.email,
      password: account.password,
      familyName: familyName.trim() || '我的家',
      inviteCode: inviteCode.trim() || undefined
    })
    if (!result.ok) return
    setEmail(account.email)
    setPassword(account.password)
    setCopied(false)
    setNewAccount({ serverUrl: url, ...account })
    setShowNewAccount(true)
  }

  const copyAccount = async () => {
    if (!newAccount) return
    const text = [
      'GrowBuddy 家庭账号',
      `账号：${newAccount.email}`,
      `密码：${newAccount.password}`,
      `服务器：${newAccount.serverUrl}`
    ].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      const area = document.createElement('textarea')
      area.value = text
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      area.remove()
      setCopied(true)
    }
  }

  return (
    <section className="panel-section relay-section">
      <div className="panel-section-head">
        <div>
          <h3>中转服务</h3>
          <p>云端已经提供哪些能力、今天用掉多少，都在这一页看清楚</p>
        </div>
      </div>

      <div className="relay-hero">
        <div className="relay-hero-text">
          <span className="relay-hero-pill">
            <Icon name="sparkle" size={14} />已默认开通
          </span>
          <h4>
            小芽的云端对话与家庭数据中转，
            <br />
            都已在现有服务里，不必另外开通
          </h4>
          <p>
            对话与语音由官方服务器提供，手机和平板用它和家里这台电脑保持同步；现阶段无需额外订阅，家庭数量和流量都没有上限。
          </p>
          <div className="relay-hero-chips">
            <span>端到端加密</span>
            <span>孩子数据不落盘</span>
            <span>以后调整提前公告</span>
          </div>
        </div>
        <dl className="relay-hero-stats">
          <div>
            <dt>今日小芽对话</dt>
            <dd>
              {used}
              <small>/{dailyLimit} 次</small>
            </dd>
          </div>
          <div>
            <dt>已接入设备</dt>
            <dd>
              {connected ? devices.length : '—'}
              <small> 台</small>
            </dd>
          </div>
          <div>
            <dt>中转开销</dt>
            <dd>
              ¥0<small>/月</small>
            </dd>
          </div>
        </dl>
      </div>

      <div className="relay-cap-grid">
        <article className="relay-cap">
          <div className="relay-cap-head">
            <span className="relay-cap-icon tone-leaf">
              <Icon name="sprout" size={17} />
            </span>
            <h5>小芽的云端对话</h5>
            <span className="relay-cap-tag">已开通</span>
          </div>
          <p>本机答不上的问题（编故事、看图说话、作业点评）改由云端模型回答，只发这一问的内容，不打包家庭数据。</p>
          <div className="relay-meter" aria-hidden="true">
            <i style={{ width: `${usedPercent}%` }} />
          </div>
          <p className="relay-cap-usage">
            今天已用 <strong>{used}</strong> / {dailyLimit} 次，还剩 <strong>{left}</strong> 次
          </p>
          <p className="relay-cap-note">这 {dailyLimit} 次用完后，当天自动改回本机答案，第二天照常恢复。</p>
        </article>

        <article className="relay-cap">
          <div className="relay-cap-head">
            <span className="relay-cap-icon tone-sky">
              <Icon name="mic" size={17} />
            </span>
            <h5>听孩子说话、替小芽发声</h5>
            <span className="relay-cap-tag">不限次</span>
          </div>
          <p>终端上的语音识别和语音合成走云端，说得慢、有口音也认得；这项不计入上面那 {dailyLimit} 次。</p>
          <p className="relay-cap-usage">
            状态：<strong>随终端在线自动可用</strong>
          </p>
          <p className="relay-cap-note">唤醒词「小芽小芽」由终端本地识别，不联网也能唤醒。</p>
        </article>

        <article className="relay-cap">
          <div className="relay-cap-head">
            <span className="relay-cap-icon tone-sand">
              <Icon name="cloud" size={17} />
            </span>
            <h5>家庭数据加密中转</h5>
            <span className={`relay-cap-tag ${connected ? 'ok' : ''}`}>
              {connected ? (state?.lanRunning ? '局域网直连中' : STATUS_TEXT[state!.status]) : '未登录'}
            </span>
          </div>
          <p>孩子的打卡、账单、照片只在这台电脑和手机之间转发，服务器不存内容；换网络也能同步。</p>
          <p className="relay-cap-usage">
            服务器：<strong>{shortHost(state?.serverUrl || DEFAULT_SERVER_URL)}</strong>
          </p>
          <p className="relay-cap-note">不限容量、不限流量，自建服务器时把地址换成自己的即可。</p>
        </article>

        <article className="relay-cap">
          <div className="relay-cap-head">
            <span className="relay-cap-icon tone-plum">
              <Icon name="phone" size={17} />
            </span>
            <h5>手机与平板</h5>
            <span className="relay-cap-tag">{connected ? `${mobiles.length} 台` : '待接入'}</span>
          </div>
          <p>家长在手机上打卡、发零钱、看作品，回家后同一 Wi-Fi 优先直连，不绕云。</p>
          <p className="relay-cap-usage">
            上次连接：<strong>{relative(state?.lastConnectedAt ?? null)}</strong>
          </p>
          <p className="relay-cap-note">在「设置 · 手机与平板」生成配对码即可加入这个家庭。</p>
        </article>
      </div>

      <div className="relay-trust">
        <div>
          <Icon name="lock" size={15} />
          <span>只转发不落盘：打卡、照片、成绩不存服务器</span>
        </div>
        <div>
          <Icon name="database" size={15} />
          <span>账号与家庭标识只用于配对和路由</span>
        </div>
        <div>
          <Icon name="coin" size={15} />
          <span>不设家庭数与流量上限；后续如有调整会提前告知</span>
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
        <div className="settings-card relay-account">
          <div className="settings-card-head">
            <h4>家庭账号</h4>
            <span className={`settings-badge ${badgeTone}`}>
              {state.lanRunning ? '局域网直连中' : STATUS_TEXT[state.status]}
            </span>
          </div>

          <div className="relay-account-grid">
            <div className="cloud-sync-info">
              <div>
                <span>账号</span>
                <strong>{state.email}</strong>
              </div>
              <div>
                <span>家庭 ID</span>
                <strong>{state.familyId.slice(0, 8)}</strong>
              </div>
              <div className="cloud-sync-wide">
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

            <div className="relay-account-side">
              <p className="relay-account-hint">
                手机与平板在「设置 · 手机与平板」里生成配对码后加入这个家庭；同一 Wi-Fi 下会优先走局域网直连，不经过中转服务器。
              </p>
              <div className="relay-account-actions">
                <button
                  type="button"
                  className="btn btn-primary small"
                  onClick={() => void cloud.syncNow()}
                  disabled={cloud.busy}
                >
                  {cloud.busy ? '请稍候…' : '重新连接'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost small"
                  onClick={() => void cloud.logout()}
                  disabled={cloud.busy}
                >
                  退出登录
                </button>
                {newAccount && state.email === newAccount.email && (
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    onClick={() => {
                      setCopied(false)
                      setShowNewAccount(true)
                    }}
                  >
                    查看账号密码
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="settings-card relay-account">
          <div className="settings-card-head">
            <h4>家庭账号</h4>
            <span className="settings-badge">未登录</span>
          </div>

          <p className="relay-login-lead">
            登录后自动开启：家庭数据加密中转 · 手机与平板接入 · 小芽的云端对话。现阶段无需额外订阅，也不绑卡。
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
            className="cloud-sync-form relay-login-form"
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
              已默认填入官方中转服务器；家里自建服务器时改成自己的地址即可。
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

            {mode === 'register' && (
              <div className="relay-quick">
                <div className="relay-quick-head">
                  <div>
                    <strong>不想填邮箱密码？</strong>
                    <p className="hint">
                      直接生成家庭账号并上线，家庭名称和邀请码沿用上面的填写。
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary small"
                    onClick={() => void quickRegister()}
                    disabled={cloud.busy || !serverUrl.trim()}
                    aria-label="一键注册并上线"
                  >
                    {cloud.busy ? '请稍候…' : '一键注册'}
                  </button>
                </div>
                <p className="hint relay-quick-note">
                  账号密码不会保存到电脑上，请现在截图保存；暂不支持邮箱找回密码。
                </p>
              </div>
            )}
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
      {newAccount && showNewAccount && (
        <Modal
          title="家庭账号已创建"
          onClose={() => setShowNewAccount(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowNewAccount(false)}
              >
                我已保存
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void copyAccount()}
              >
                {copied ? '已复制' : '复制账号密码'}
              </button>
            </>
          }
        >
          <p>
            电脑已经上线。请把下面的账号密码保存好，以后换电脑或重装系统都要用它登录。
          </p>
          <div className="relay-cred">
            <div>
              <span>账号</span>
              <code>{newAccount.email}</code>
            </div>
            <div>
              <span>密码</span>
              <code>{newAccount.password}</code>
            </div>
          </div>
          <p className="hint">
            密码不会保存到电脑上，关掉应用后就不再显示，建议现在截图或复制保存。目前还没有找回密码的入口。
          </p>
        </Modal>
      )}
    </section>
  )
}
