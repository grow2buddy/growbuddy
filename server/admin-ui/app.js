/* GrowBuddy 管理后台（只读查询 + 信息编辑）原生实现，无构建链 */
'use strict'

const app = document.getElementById('app')
let token = sessionStorage.getItem('gb_admin_token') || ''
let metricsResizeTimer = null
const state = {
  view: 'list',
  admin: null,
  overview: null,
  families: [],
  total: 0,
  page: 1,
  pageSize: 20,
  q: '',
  detail: null,
  /* 家庭用量（服务端只读计数：录音条数 / 小芽对话轮次等） */
  usage: null,
  error: '',
  config: null,
  metrics: null,
  obs: null,
  speech: null,
  voice: null,
  actions: {
    items: [],
    total: 0,
    page: 1,
    pageSize: 20,
    action: '',
    admin: '',
    targetType: '',
    targetId: '',
    from: '',
    to: '',
    actionNames: []
  },
  diag: { items: [], total: 0, page: 1, pageSize: 20, familyId: '', level: '', topic: '', deviceId: '', q: '' },
  /* 设备搜索：单一真实接口 /admin/api/devices，服务端搜索 + 分页 */
  devices: {
    q: '',
    kind: '',
    status: '',
    items: [],
    total: 0,
    page: 1,
    pageSize: 20,
    maxPageSize: 50,
    loading: false,
    searched: false,
    error: '',
    rateLimited: false
  },
  /* 备份与恢复：只读取 /admin/api/backups 的展示数据 */
  backup: null,
  backupLoading: false,
  /* 云资源用量：服务端 4 个语音入口的计量与计价配置 */
  cloudUsage: {
    data: null,
    settings: null,
    loading: false,
    error: '',
    from: '',
    to: '',
    resource: '',
    familyKey: '',
    familyLabel: ''
  }
}

function setToken(value) {
  token = value
  if (value) sessionStorage.setItem('gb_admin_token', value)
  else sessionStorage.removeItem('gb_admin_token')
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) }
  if (token) headers.Authorization = `Bearer ${token}`
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(path, { ...options, headers, credentials: 'same-origin' })
  let data = {}
  try { data = await res.json() } catch { /* 空响应 */ }
  if (res.status === 401) {
    setToken('')
    state.admin = null
    /* 会话失效时清掉可能残留的家庭 / 设备 / 日志缓存，避免继续显示上一次的敏感信息 */
    state.overview = null
    state.families = []
    state.total = 0
    state.detail = null
    state.usage = null
    state.config = null
    state.metrics = null
    state.obs = null
    state.speech = null
    state.voice = null
    state.actions.items = []
    state.actions.total = 0
    state.diag.items = []
    state.diag.total = 0
    state.devices.items = []
    state.devices.total = 0
    state.devices.page = 1
    state.devices.searched = false
    state.backup = null
    state.cloudUsage.data = null
    state.cloudUsage.settings = null
    state.cloudUsage.error = ''
    state.view = 'list'
    state.error = data.error || '未登录或会话已过期'
    setTimeout(() => {
      if (!token) renderLogin()
    }, 0)
    throw new Error(state.error)
  }
  if (!res.ok) {
    const error = new Error(data.error || `请求失败 ${res.status}`)
    error.status = res.status
    throw error
  }
  return data
}

/* ---------- 基础工具 ---------- */

function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]))
}

function formatTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('zh-CN', { hour12: false })
}

function formatRelative(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const diff = Date.now() - d.getTime()
  if (diff < 0) return `${formatTime(value)}（未来时间）`
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return '刚刚'
  if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`
  if (diff < day) return `${Math.floor(diff / hour)} 小时前`
  if (diff < day * 30) return `${Math.floor(diff / day)} 天前`
  return formatTime(value)
}

function formatCount(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return number.toLocaleString('zh-CN')
}

function formatBytes(bytes) {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value < 0) return '—'
  if (value < 1024) return `${Math.round(value)} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let size = value / 1024
  let index = 0
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024
    index += 1
  }
  return `${size.toFixed(size >= 10 ? 1 : 2)} ${units[index]}`
}

function percentText(value) {
  const number = Number(value)
  return Number.isFinite(number) ? `${number}%` : '—'
}

function platformLabel(value) {
  const map = {
    windows: 'Windows',
    macos: 'macOS',
    linux: 'Linux',
    android: 'Android',
    ios: 'iOS',
    web: '浏览器'
  }
  if (!value) return '—'
  return map[value.toLowerCase()] || value
}

function kindLabel(kind) {
  return kind === 'desktop' ? '电脑' : '手机 / 平板'
}

function versionText(value) {
  return value ? `v${escapeHtml(value)}` : '<span class="muted">未上报</span>'
}

function shortId(value, max = 8) {
  if (!value) return '—'
  return value.length > max ? `${value.slice(0, max)}…` : value
}

/* ---------- 内联图标（无外部图标库） ---------- */

const ICON_PATHS = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
  users: '<path d="M16 19v-1.6a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V19"/><circle cx="9" cy="7" r="3.2"/><path d="M22 19v-1.6a4 4 0 0 0-3-3.87"/><path d="M16.4 4.3a3.2 3.2 0 0 1 0 5.9"/>',
  device: '<rect x="2.5" y="4" width="13" height="10" rx="1.6"/><path d="M6 18h6"/><rect x="17" y="9" width="4.5" height="11" rx="1.2"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.4 4.4"/>',
  activity: '<path d="M3 12h4l2.6-6 3.8 12L16 12h5"/>',
  chart: '<path d="M4 20v-9"/><path d="M10 20V5"/><path d="M16 20v-6"/><path d="M2 20h20"/>',
  archive: '<rect x="3" y="4" width="18" height="4.4" rx="1.2"/><path d="M5 8.4V19a1.4 1.4 0 0 0 1.4 1.4h11.2A1.4 1.4 0 0 0 19 19V8.4"/><path d="M10 12.4h4"/>',
  shield: '<path d="M12 3l7 3v5.4c0 4.2-2.9 7.7-7 9.6-4.1-1.9-7-5.4-7-9.6V6z"/><path d="m9 11.8 2 2 4-4"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v3"/>',
  wave: '<path d="M2.5 12h2.3l1.7-4.6L9.4 17l2.2-6.4 1.6 3.4h2.1l1.5-2.6 1.2 2.6h3"/>',
  settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.6v2.1M12 19.3v2.1M4.4 4.4l1.5 1.5M18.1 18.1l1.5 1.5M2.6 12h2.1M19.3 12h2.1M4.4 19.6l1.5-1.5M18.1 5.9l1.5-1.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4.5 12.5 5 5 10-11"/>',
  alert: '<path d="M12 4.5 2.8 20h18.4z"/><path d="M12 10v4.4"/><path d="M12 17.4h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.8h.01"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.6 6.4"/><path d="M20 4.5V11h-6.2"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m11 18-6-6 6-6"/>',
  chevronRight: '<path d="m9 5 7 7-7 7"/>',
  logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h9"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8"/><path d="m16 7 2 2"/><path d="m19 4 2 2"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3.2 2"/>',
  database: '<ellipse cx="12" cy="6" rx="8" ry="3.2"/><path d="M4 6v6c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2V6"/><path d="M4 12v6c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2v-6"/>',
  family: '<path d="M4 11.5 12 4l8 7.5"/><path d="M6 10.2V20h12v-9.8"/><path d="M10 20v-6h4v6"/>',
  server: '<rect x="3" y="4" width="18" height="6" rx="2"/><rect x="3" y="14" width="18" height="6" rx="2"/><path d="M7 7h.01M7 17h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  filter: '<path d="M3 5h18l-7 8v6l-4-2v-4z"/>'
}

function icon(name, className = '') {
  const paths = ICON_PATHS[name] || ''
  return `<svg class="icon ${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
    focusable="false">${paths}</svg>`
}

/* ---------- Toast ---------- */

function toastRegion() {
  let region = document.getElementById('toast-region')
  if (!region) {
    region = document.createElement('div')
    region.id = 'toast-region'
    region.className = 'toast-region'
    region.setAttribute('role', 'status')
    region.setAttribute('aria-live', 'polite')
    region.setAttribute('aria-relevant', 'additions')
    document.body.appendChild(region)
  }
  return region
}

const TOAST_ICON = { success: 'check', error: 'alert', warn: 'alert', info: 'info' }

function toast(message, tone = 'info', timeout = 4200) {
  const region = toastRegion()
  const item = document.createElement('div')
  item.className = `toast toast--${tone}`
  item.innerHTML = `
    <span class="toast__icon">${icon(TOAST_ICON[tone] || 'info')}</span>
    <span class="toast__body">${escapeHtml(message)}</span>
    <button type="button" class="toast__close" aria-label="关闭提示">×</button>`
  region.appendChild(item)
  const remove = () => {
    if (!item.isConnected) return
    item.remove()
  }
  item.querySelector('.toast__close').addEventListener('click', remove)
  setTimeout(remove, timeout)
}

/* ---------- 弹窗基础：焦点回收 + Tab 循环 + Esc 关闭 ---------- */

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function openModal({ id, title, description, body, footer, wide, onMount, initialFocus }) {
  const previous = document.activeElement
  const labelId = `${id}-title`
  const mask = document.createElement('div')
  mask.id = id
  mask.className = 'modal-mask'
  mask.innerHTML = `
    <div class="modal${wide ? ' modal--wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="${labelId}">
      <div class="modal__head">
        <div>
          <h2 class="modal__title" id="${labelId}">${escapeHtml(title)}</h2>
          ${description ? `<div class="modal__sub">${escapeHtml(description)}</div>` : ''}
        </div>
        <button type="button" class="modal-close" data-modal-close aria-label="关闭">×</button>
      </div>
      <div class="modal__body">${body || ''}</div>
      ${footer ? `<div class="modal__foot">${footer}</div>` : ''}
    </div>`
  document.body.appendChild(mask)

  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    document.removeEventListener('keydown', onKeydown, true)
    mask.remove()
    if (previous && typeof previous.focus === 'function' && previous.isConnected) {
      previous.focus()
    }
  }

  const focusables = () =>
    Array.from(mask.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null)

  const onKeydown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    if (event.key !== 'Tab') return
    const items = focusables()
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  mask.querySelectorAll('[data-modal-close]').forEach((btn) => btn.addEventListener('click', close))
  mask.addEventListener('click', (event) => {
    if (event.target === mask) close()
  })
  document.addEventListener('keydown', onKeydown, true)
  if (onMount) onMount(mask, close)

  const target = initialFocus
    ? mask.querySelector(initialFocus)
    : mask.querySelector('input, select, textarea') || focusables()[0]
  if (target) setTimeout(() => target.focus(), 0)
  return { mask, close }
}

function confirmDialog({ title, message, confirmText = '确定', cancelText = '取消', tone = 'default' }) {
  return new Promise((resolve) => {
    const { mask, close } = openModal({
      id: 'confirm-mask',
      title,
      body: `<p class="modal__message">${message}</p>`,
      footer: `
        <button type="button" class="btn ghost" data-cancel>${escapeHtml(cancelText)}</button>
        <button type="button" class="btn ${tone === 'danger' ? 'btn--danger' : ''}" data-confirm>${escapeHtml(confirmText)}</button>`,
      initialFocus: '[data-cancel]'
    })
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      close()
      resolve(value)
    }
    mask.querySelector('[data-cancel]').addEventListener('click', () => finish(false))
    mask.querySelector('[data-confirm]').addEventListener('click', () => finish(true))
    mask.addEventListener('click', (event) => {
      if (event.target === mask) finish(false)
    })
  })
}

function promptDialog({
  title,
  message,
  label,
  expected,
  placeholder = '',
  confirmText = '确定',
  tone = 'danger'
}) {
  return new Promise((resolve) => {
    let settled = false
    const body = `
      <p class="modal__message">${message}</p>
      <div class="field">
        <label for="prompt-input">${escapeHtml(label)}</label>
        <input id="prompt-input" name="prompt" type="text" autocomplete="off"
          placeholder="${escapeHtml(placeholder)}" aria-describedby="prompt-hint" />
        <div class="field-hint" id="prompt-hint">需与上方提示完全一致，区分大小写与空格。</div>
      </div>
      <div class="error" id="prompt-error" role="alert"></div>`
    const { mask, close } = openModal({
      id: 'prompt-mask',
      title,
      body,
      footer: `
        <button type="button" class="btn ghost" data-cancel>取消</button>
        <button type="button" class="btn ${tone === 'danger' ? 'btn--danger' : ''}" data-confirm>${escapeHtml(confirmText)}</button>`
    })
    const input = mask.querySelector('#prompt-input')
    const error = mask.querySelector('#prompt-error')
    const finish = (value) => {
      if (settled) return
      settled = true
      close()
      resolve(value)
    }
    const submit = () => {
      const typed = input.value.trim()
      if (expected !== undefined && typed !== expected) {
        error.textContent = '输入内容与要求不一致，已取消提交'
        input.focus()
        input.select()
        return
      }
      finish(typed)
    }
    mask.querySelector('[data-cancel]').addEventListener('click', () => finish(null))
    mask.querySelector('[data-confirm]').addEventListener('click', submit)
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        submit()
      }
    })
    mask.addEventListener('click', (event) => {
      if (event.target === mask) finish(null)
    })
  })
}

/* ---------- 应用外壳：侧边导航 + 顶栏 + 面包屑 ---------- */

const NAV_GROUPS = [
  {
    title: '总览',
    items: [
      ['list', '概览与家庭', 'grid'],
      ['devices', '设备搜索', 'search'],
      ['diagnostics', '诊断日志', 'activity']
    ]
  },
  {
    title: '运营',
    items: [
      ['metrics', '运行指标', 'chart'],
      ['usage', '云资源', 'server'],
      ['backup', '备份与恢复', 'archive'],
      ['actions', '审计流水', 'shield']
    ]
  },
  {
    title: '配置',
    items: [
      ['config', '注册设置', 'settings'],
      ['speech', '语音评测', 'mic'],
      ['voice', '语音对话', 'wave']
    ]
  }
]

const PAGE_META = {
  list: { title: '概览与家庭', group: '总览' },
  devices: { title: '设备搜索', group: '总览' },
  diagnostics: { title: '诊断日志', group: '总览' },
  metrics: { title: '运行指标', group: '运营' },
  usage: { title: '云资源', group: '运营' },
  backup: { title: '备份与恢复', group: '运营' },
  actions: { title: '审计流水', group: '运营' },
  config: { title: '注册设置', group: '配置' },
  speech: { title: '语音评测', group: '配置' },
  voice: { title: '语音对话', group: '配置' },
  detail: { title: '家庭详情', group: '总览' }
}

function sidebar(active) {
  const groups = NAV_GROUPS.map((group) => `
    <div class="nav-group">
      <div class="nav-group__title">${escapeHtml(group.title)}</div>
      ${group.items.map(([key, label, iconName]) => `
        <button type="button" class="nav-link${key === active ? ' is-active' : ''}"
          data-nav="${key}" ${key === active ? 'aria-current="page"' : ''}>
          <span class="nav-link__icon">${icon(iconName)}</span>
          <span class="nav-link__label">${escapeHtml(label)}</span>
        </button>`).join('')}
    </div>`).join('')

  return `
    <aside class="sidebar" id="sidebar" aria-label="后台导航">
      <div class="sidebar__brand">
        <span class="brand-mark" aria-hidden="true">GB</span>
        <span class="brand-text">
          <strong>GrowBuddy</strong>
          <span>管理后台 · 云端中继</span>
        </span>
      </div>
      <nav class="sidebar__nav">${groups}</nav>
      <div class="sidebar__foot">
        <div class="foot-row"><span>仅管理员会话可见</span><span class="badge no-dot muted">只读优先</span></div>
        <div class="foot-row"><span>账号与家庭元数据</span></div>
      </div>
    </aside>`
}

function breadcrumb(crumbs) {
  const parts = []
  crumbs.forEach((crumb, index) => {
    const last = index === crumbs.length - 1
    if (index > 0) parts.push('<span class="breadcrumb__sep" aria-hidden="true">/</span>')
    if (last) {
      parts.push(`<span class="breadcrumb__item is-current" aria-current="page">${escapeHtml(crumb.label)}</span>`)
    } else if (crumb.nav) {
      parts.push(`<button type="button" class="breadcrumb__item" data-nav="${crumb.nav}">${escapeHtml(crumb.label)}</button>`)
    } else {
      parts.push(`<span class="breadcrumb__item">${escapeHtml(crumb.label)}</span>`)
    }
  })
  return `<nav class="breadcrumb" aria-label="面包屑">${parts.join('')}</nav>`
}

function pageHead({ title, subtitle, badges = '', actions = '', id = 'page-title' }) {
  return `
    <div class="page-head">
      <div class="page-head__titles">
        <h1 class="page-title" id="${id}">${title}${badges}</h1>
        ${subtitle ? `<p class="page-sub">${subtitle}</p>` : ''}
      </div>
      ${actions ? `<div class="page-head__actions">${actions}</div>` : ''}
    </div>`
}

function shell({ active, crumbs, title, subtitle, badges, actions, body }) {
  return `
    <a class="skip-link" href="#main-content">跳到主要内容</a>
    <div class="app-shell">
      ${sidebar(active)}
      <button type="button" class="sidebar-backdrop" id="sidebar-backdrop" tabindex="-1" aria-label="关闭导航"></button>
      <div class="main">
        <header class="topbar">
          <div class="topbar__left">
            <button type="button" class="icon-btn" id="nav-toggle" aria-label="打开导航" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
            ${breadcrumb(crumbs)}
          </div>
          <div class="topbar__right">
            <span class="who" title="${escapeHtml(state.admin?.email || '')}">${escapeHtml(state.admin?.email || '管理员')}</span>
            <button type="button" class="btn ghost btn--sm" id="change-password">${icon('key')}<span class="btn-label">修改密码</span></button>
            <button type="button" class="btn ghost btn--sm" id="logout">${icon('logout')}<span class="btn-label">退出登录</span></button>
          </div>
        </header>
        <main class="content" id="main-content" tabindex="-1">
          ${pageHead({ title, subtitle, badges, actions })}
          ${body}
        </main>
      </div>
    </div>`
}

function paint(page) {
  app.innerHTML = shell(page)
  bindShell()
  document.title = `${page.title.replace(/<[^>]+>/g, '')} · GrowBuddy 管理后台`
}

let shellKeydownBound = false

function closeSidebar() {
  const sidebarEl = document.getElementById('sidebar')
  const backdrop = document.getElementById('sidebar-backdrop')
  const toggle = document.getElementById('nav-toggle')
  if (sidebarEl) sidebarEl.classList.remove('is-open')
  if (backdrop) backdrop.classList.remove('is-open')
  if (toggle) toggle.setAttribute('aria-expanded', 'false')
}

function bindShell() {
  document.querySelectorAll('[data-nav]').forEach((button) => {
    button.addEventListener('click', () => {
      closeSidebar()
      void navigate(button.dataset.nav)
    })
  })
  const logout = document.getElementById('logout')
  if (logout) {
    logout.addEventListener('click', async () => {
      try { await api('/admin/api/logout', { method: 'POST' }) } catch { /* 忽略 */ }
      setToken('')
      state.admin = null
      state.detail = null
      renderLogin()
      toast('已退出登录', 'success')
    })
  }
  const password = document.getElementById('change-password')
  if (password) password.addEventListener('click', openPasswordDialog)

  const toggle = document.getElementById('nav-toggle')
  const sidebarEl = document.getElementById('sidebar')
  const backdrop = document.getElementById('sidebar-backdrop')
  if (toggle && sidebarEl) {
    toggle.addEventListener('click', () => {
      const open = !sidebarEl.classList.contains('is-open')
      sidebarEl.classList.toggle('is-open', open)
      if (backdrop) backdrop.classList.toggle('is-open', open)
      toggle.setAttribute('aria-expanded', String(open))
      if (open) {
        const first = sidebarEl.querySelector('.nav-link')
        if (first) first.focus()
      }
    })
  }
  if (backdrop) {
    backdrop.addEventListener('click', () => {
      closeSidebar()
      if (toggle) toggle.focus()
    })
  }
  if (!shellKeydownBound) {
    shellKeydownBound = true
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return
      const sidebarEl = document.getElementById('sidebar')
      if (sidebarEl && sidebarEl.classList.contains('is-open')) {
        closeSidebar()
        const toggle = document.getElementById('nav-toggle')
        if (toggle) toggle.focus()
      }
    })
  }
}

function navigate(view) {
  /* 离开当前页就作废指标页待执行的 resize 重绘，避免防抖回调覆盖新页面 */
  clearTimeout(metricsResizeTimer)
  metricsResizeTimer = null
  if (view === 'list') return loadHome()
  if (view === 'config') return openConfig()
  if (view === 'actions') return openActions()
  if (view === 'metrics') return openMetrics()
  if (view === 'usage') return openUsage()
  if (view === 'speech') return openSpeech()
  if (view === 'voice') return openVoice()
  if (view === 'devices') return openDeviceSearch()
  if (view === 'backup') return openBackup()
  if (view === 'diagnostics') {
    state.view = 'diagnostics'
    return refreshDiagnostics()
  }
  return loadHome()
}

/* ---------- 通用小组件 ---------- */

function alertBox(message, tone = 'error') {
  if (!message) return ''
  const iconName = tone === 'error' || tone === 'warn' ? 'alert' : 'info'
  return `<div class="alert alert--${tone}" role="alert">
    <span class="alert__icon">${icon(iconName)}</span>
    <span>${escapeHtml(message)}</span>
  </div>`
}

function emptyState(title, hint = '', iconName = 'info') {
  return `<div class="empty-state">
    <span class="empty-state__icon">${icon(iconName)}</span>
    <div class="empty-state__title">${escapeHtml(title)}</div>
    ${hint ? `<div class="empty-state__hint">${escapeHtml(hint)}</div>` : ''}
  </div>`
}

function skeletonRows(cols, rows = 6) {
  return Array.from({ length: rows }, () => `
    <tr class="skeleton-row">
      ${Array.from({ length: cols }, (_, index) => `
        <td><span class="skeleton skeleton--sm${index === 0 ? ' skeleton--wide' : ''}"></span></td>`).join('')}
    </tr>`).join('')
}

function skeletonStats(count = 5) {
  return `<div class="stat-grid">
    ${Array.from({ length: count }, () => `
      <div class="stat">
        <span class="skeleton skeleton--sm" style="width:38%"></span>
        <span class="skeleton skeleton--lg"></span>
      </div>`).join('')}
  </div>`
}

function statusBadge(online, onLabel = '在线', offLabel = '离线') {
  return `<span class="badge ${online ? 'online' : 'offline'}">${online ? onLabel : offLabel}</span>`
}

function deviceStatusBadge(device) {
  if (device.revoked) return '<span class="badge muted">已撤销</span>'
  return `<span class="badge ${device.online ? 'online' : 'offline'}">${device.online ? '在线' : '离线'}</span>`
}

function pager({ total, page, pageSize, prevId, nextId, metaId, unit = '条' }) {
  const maxPage = Math.max(1, Math.ceil(total / pageSize))
  return `
    <div class="pager">
      <span class="pager__meta" id="${metaId}">共 ${formatCount(total)} ${unit}</span>
      <div class="pager__controls">
        <button type="button" class="btn ghost btn--sm" id="${prevId}" ${page <= 1 ? 'disabled' : ''}>上一页</button>
        <span class="pager__page">第 ${page} / ${maxPage} 页</span>
        <button type="button" class="btn ghost btn--sm" id="${nextId}" ${page * pageSize >= total ? 'disabled' : ''}>下一页</button>
      </div>
    </div>`
}

/* ---------- 登录 ---------- */

function renderLogin() {
  document.title = '登录 · GrowBuddy 管理后台'
  app.innerHTML = `
    <div class="login-screen">
      <section class="login-hero" aria-label="产品简介">
        <div class="login-hero__brand">
          <span class="brand-mark" aria-hidden="true">GB</span>
          <span>
            <strong>GrowBuddy 宝贝快长大</strong>
            <span>云端中继 · 管理后台</span>
          </span>
        </div>
        <div class="login-hero__copy">
          <h2>账号、家庭与设备，一眼看清</h2>
          <p>这里只保存账号、家庭与设备元数据；孩子的打卡、账目与作品始终留在家庭的电脑上。</p>
          <ul class="login-hero__points">
            <li>${icon('check')}家庭与设备在线状态、版本、最近 IP</li>
            <li>${icon('check')}设备吊销与家庭踢线，操作全部落审计</li>
            <li>${icon('check')}注册开关、语音服务密钥集中配置</li>
          </ul>
        </div>
        <div class="page-sub" style="position:relative;z-index:1;color:rgba(253,248,242,0.72)">
          只读优先 · 不做物理删除 · 不展示业务数据
        </div>
      </section>
      <section class="login-side">
        <div class="login-compact">
          <span class="brand-mark" aria-hidden="true">GB</span>
          <span class="brand-text">
            <strong>GrowBuddy</strong>
            <span>管理后台 · 云端中继</span>
          </span>
        </div>
        <div class="login-card">
          <h1>GrowBuddy 管理后台</h1>
          <p class="sub">登录成功后，此浏览器 180 天内免登录</p>
          <form id="login-form" class="login-form" novalidate>
            <div class="field">
              <label for="email">邮箱</label>
              <input id="email" name="email" type="email" autocomplete="username"
                inputmode="email" placeholder="admin@example.com" required />
            </div>
            <div class="field">
              <label for="password">密码</label>
              <input id="password" name="password" type="password"
                autocomplete="current-password" placeholder="请输入管理员密码" required />
            </div>
            <div class="error" id="login-error" role="alert">${escapeHtml(state.error)}</div>
            <button class="btn btn--block" type="submit" id="login-submit">登录</button>
          </form>
          <div class="login-meta">
            <span>会话保存在本标签页</span>
            <span>需 HTTPS 或本机访问</span>
          </div>
        </div>
      </section>
    </div>`

  const form = document.getElementById('login-form')
  const submit = document.getElementById('login-submit')
  const error = document.getElementById('login-error')
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    state.error = ''
    error.textContent = ''
    const email = document.getElementById('email').value.trim()
    const password = document.getElementById('password').value
    if (!email || !password) {
      error.textContent = '请填写邮箱与密码'
      ;(email ? document.getElementById('password') : document.getElementById('email')).focus()
      return
    }
    submit.disabled = true
    submit.innerHTML = '<span class="btn__spinner" aria-hidden="true"></span>正在登录'
    try {
      const data = await api('/admin/api/login', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      })
      setToken(data.token)
      state.admin = data.admin || null
      state.error = ''
      await loadHome()
    } catch (err) {
      state.error = err.message
      renderLogin()
      const next = document.getElementById('login-error')
      if (next) next.textContent = err.message
      const input = document.getElementById('password')
      if (input) input.focus()
    }
  })
}

/* ---------- 概览与家庭列表 ---------- */

async function loadHome() {
  state.view = 'list'
  state.error = ''
  renderFamiliesPage({ loading: true })
  try {
    await Promise.all([loadOverview(), loadFamilies()])
  } catch (err) {
    state.error = err.message
  }
  renderFamiliesPage()
}

async function loadOverview() {
  const data = await api('/admin/api/overview')
  state.overview = data.stats
}

async function loadFamilies() {
  const params = new URLSearchParams({ page: String(state.page), pageSize: String(state.pageSize) })
  if (state.q) params.set('q', state.q)
  const data = await api(`/admin/api/families?${params}`)
  state.families = data.items
  state.total = data.total
}

/** 诊断 / 设备搜索等页面需要家庭名称，单独兜底拉一页（走同一接口） */
async function ensureFamilies() {
  if (state.families.length) return
  try {
    await loadFamilies()
  } catch { /* 名称解析失败不影响主流程 */ }
}

function overviewStats() {
  const s = state.overview || {}
  const deviceTotal = Number(s.devices) || 0
  const onlineDevices = Number(s.onlineDevices) || 0
  const ratio = deviceTotal > 0 ? Math.min(100, Math.round((onlineDevices / deviceTotal) * 100)) : 0
  return { s, deviceTotal, onlineDevices, ratio }
}

function renderFamiliesPage({ loading = false } = {}) {
  const { s, ratio } = overviewStats()
  const isOpen = Boolean(s.registrationOpen)
  const stats = loading
    ? skeletonStats(5)
    : `<div class="stat-grid">
        ${[
          { label: '家庭数', value: formatCount(s.families ?? 0), icon: 'family', hint: '已完成注册的家庭' },
          { label: '账号数', value: formatCount(s.users ?? 0), icon: 'users', hint: '主账号与成员账号' },
          { label: '设备数', value: formatCount(s.devices ?? 0), icon: 'device', hint: '不含已吊销设备' },
          { label: '在线家庭', value: formatCount(s.onlineFamilies ?? 0), icon: 'activity', hint: '当前有电脑连接' },
          {
            label: '在线设备',
            value: formatCount(s.onlineDevices ?? 0),
            icon: 'server',
            hint: `占设备总数 ${ratio}%`,
            meter: ratio
          }
        ].map((card) => `
          <div class="stat">
            <div class="stat__top">
              <span class="stat__label">${card.label}</span>
              <span class="stat__icon">${icon(card.icon)}</span>
            </div>
            <div class="stat__value">${card.value}</div>
            ${card.meter !== undefined
              ? `<span class="meter" role="img" aria-label="在线设备占比 ${card.meter}%"><span class="meter__fill" style="width:${card.meter}%"></span></span>`
              : ''}
            <div class="stat__hint">${card.hint}</div>
          </div>`).join('')}
      </div>`

  const rows = loading
    ? skeletonRows(6, 7)
    : (state.families.length
      ? state.families.map((f) => `
        <tr class="clickable" data-id="${escapeHtml(f.id)}" tabindex="0"
          aria-label="查看家庭 ${escapeHtml(f.name)} 的详情">
          <td class="sticky-col">
            <div class="cell-stack">
              <span class="cell-strong">${escapeHtml(f.name)}</span>
              <small class="mono">${escapeHtml(shortId(f.id))}</small>
            </div>
          </td>
          <td>${escapeHtml(f.ownerEmail || '—')}</td>
          <td class="cell-num">${formatCount(f.deviceCount)}</td>
          <td>${statusBadge(f.online, '在线', '离线')}</td>
          <td class="cell-nowrap">${formatTime(f.createdAt)}</td>
          <td class="cell-actions">
            <button type="button" class="link" data-open-family="${escapeHtml(f.id)}"
              aria-label="查看 ${escapeHtml(f.name)} 详情">查看</button>
          </td>
        </tr>`).join('')
      : `<tr><td colspan="6">${emptyState('还没有家庭', state.q ? '换个关键词再试试，或清空搜索条件。' : '家庭在电脑端完成注册后会出现在这里。', 'family')}</td></tr>`)

  paint({
    active: 'list',
    crumbs: [{ label: '管理后台', nav: 'list' }, { label: '概览与家庭' }],
    title: '概览与家庭',
    subtitle: '家庭、账号与设备的总览。点击任意一行查看设备、配对码与用量明细。',
    badges: loading ? '' : `<span class="badge ${isOpen ? 'online' : 'offline'}">注册${isOpen ? '开放' : '已关闭'}</span>`,
    actions: `<button type="button" class="btn ghost btn--sm" id="families-refresh">${icon('refresh')}刷新</button>`,
    body: `
      ${alertBox(state.error)}
      ${stats}
      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">家庭列表 <span class="count">${loading ? '' : `共 ${formatCount(state.total)} 个`}</span></div>
          <span class="badge no-dot ${isOpen ? 'online' : 'muted'}">${isOpen ? '注册开放中' : '注册已关闭'}</span>
        </div>
        <div class="toolbar">
          <label class="sr-only" for="search">搜索家庭名称或邮箱</label>
          <input id="search" type="search" placeholder="搜索家庭名称或主账号邮箱" value="${escapeHtml(state.q)}"
            autocomplete="off" ${loading ? 'disabled' : ''} />
          <button type="button" class="btn" id="search-btn" ${loading ? 'disabled' : ''}>${icon('search')}搜索</button>
          ${state.q && !loading ? '<button type="button" class="btn ghost btn--sm" id="search-clear">清除搜索</button>' : ''}
          <span class="spacer"></span>
          <span class="hint">按创建时间倒序排列</span>
        </div>
        <div class="table-wrap table-wrap--tall">
          <table class="data-table data-table--families">
            <caption class="sr-only">家庭列表：名称、主账号、设备数、电脑在线状态与创建时间</caption>
            <thead>
              <tr>
                <th scope="col" class="sticky-col">家庭</th>
                <th scope="col">主账号</th>
                <th scope="col" class="cell-num">设备</th>
                <th scope="col">电脑状态</th>
                <th scope="col">创建时间</th>
                <th scope="col" class="cell-actions">操作</th>
              </tr>
            </thead>
            <tbody id="rows">${rows}</tbody>
          </table>
        </div>
        ${loading
          ? '<div class="pager"><span class="skeleton skeleton--sm" style="width:120px"></span></div>'
          : pager({ total: state.total, page: state.page, pageSize: state.pageSize, prevId: 'prev', nextId: 'next', metaId: 'count', unit: '个家庭' })}
      </div>`
  })

  if (loading) return

  const refreshButton = document.getElementById('families-refresh')
  if (refreshButton) refreshButton.addEventListener('click', () => void loadHome())

  document.getElementById('search-btn').addEventListener('click', () => {
    state.q = document.getElementById('search').value.trim()
    state.page = 1
    void loadHome()
  })
  document.getElementById('search').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      document.getElementById('search-btn').click()
    }
  })
  const clear = document.getElementById('search-clear')
  if (clear) {
    clear.addEventListener('click', () => {
      state.q = ''
      state.page = 1
      void loadHome()
    })
  }

  document.getElementById('prev').addEventListener('click', () => {
    if (state.page > 1) {
      state.page -= 1
      void loadHome()
    }
  })
  document.getElementById('next').addEventListener('click', () => {
    if (state.page * state.pageSize < state.total) {
      state.page += 1
      void loadHome()
    }
  })

  document.querySelectorAll('#rows tr[data-id]').forEach((row) => {
    const open = () => void openDetail(row.dataset.id)
    row.addEventListener('click', open)
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        open()
      }
    })
  })
  document.querySelectorAll('[data-open-family]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.stopPropagation()
      void openDetail(btn.dataset.openFamily)
    })
  })
}

/* ---------- 家庭详情 ---------- */

async function openDetail(id) {
  state.view = 'detail'
  state.detail = null
  state.usage = null
  state.error = ''
  renderDetail({ loading: true })
  try {
    const [data, usageData] = await Promise.all([
      api(`/admin/api/families/${encodeURIComponent(id)}`),
      api(`/admin/api/families/${encodeURIComponent(id)}/usage`).catch(() => null)
    ])
    state.detail = data.family
    state.usage = usageData ? usageData.usage : null
    renderDetail()
  } catch (err) {
    state.error = err.message
    renderDetail({ error: err.message })
  }
}

async function refreshDetail() {
  if (!state.detail) return
  const button = document.getElementById('refresh')
  if (button) {
    button.disabled = true
    button.innerHTML = '<span class="btn__spinner" aria-hidden="true"></span>刷新中'
  }
  try {
    const id = encodeURIComponent(state.detail.id)
    const [data, usageData] = await Promise.all([
      api(`/admin/api/families/${id}`),
      api(`/admin/api/families/${id}/usage`).catch(() => null)
    ])
    state.detail = data.family
    state.usage = usageData ? usageData.usage : null
    state.error = ''
    renderDetail()
    toast('已刷新家庭状态', 'success')
  } catch (err) {
    state.error = err.message
    renderDetail()
    toast(err.message, 'error')
  }
}

/** 用量：全部由家庭详情已有字段推导，不新增接口 */
function familyUsage(family) {
  const devices = family.devices || []
  const platforms = new Map()
  let lastSeen = null
  let online = 0
  let revoked = 0
  let desktops = 0
  for (const device of devices) {
    if (device.online) online += 1
    if (device.revoked) revoked += 1
    if (device.kind === 'desktop') desktops += 1
    const label = device.platform ? platformLabel(device.platform) : '未上报'
    platforms.set(label, (platforms.get(label) || 0) + 1)
    if (device.lastSeenAt) {
      const time = Date.parse(device.lastSeenAt)
      if (Number.isFinite(time) && (!lastSeen || time > lastSeen)) lastSeen = time
    }
  }
  return {
    total: devices.length,
    online,
    offline: devices.length - online - revoked,
    revoked,
    active: devices.length - revoked,
    desktops,
    mobiles: devices.length - desktops,
    platforms: Array.from(platforms.entries()).sort((a, b) => b[1] - a[1]),
    lastSeen,
    pairingCodes: (family.activePairingCodes || []).length
  }
}

function renderServerUsage(usage) {
  if (!usage) {
    return emptyState('暂无用量数据', '家庭用量接口没有返回计数，刷新后再试。', 'activity')
  }
  const items = [
    { label: '最近同步', value: formatTime(usage.lastSyncedAt), hint: usage.lastSyncedAt ? formatRelative(usage.lastSyncedAt) : '尚未同步', text: true },
    { label: '活跃设备', value: formatCount(usage.activeDevices ?? 0), hint: '未吊销的设备' },
    { label: '在线设备', value: formatCount(usage.onlineDevices ?? 0), hint: '手机 / 平板 5 分钟内同步记为在线' },
    { label: '背诵录音', value: formatCount(usage.recordings?.count ?? 0), hint: `${formatBytes(usage.recordings?.bytes ?? 0)} · 每户上限 200 条` },
    { label: '小芽对话', value: formatCount(usage.voiceTurns?.count ?? 0), hint: '已归档的对话轮次' }
  ]
  return `
    <div class="usage-grid">
      ${items.map((item) => `
        <div class="usage">
          <span class="usage__label">${item.label}</span>
          <span class="usage__value"${item.text ? ' style="font-size:var(--fs-md)"' : ''}>${item.value}</span>
          <span class="usage__hint">${escapeHtml(item.hint)}</span>
        </div>`).join('')}
    </div>`
}

function detailCrumbs(family) {
  return [
    { label: '管理后台', nav: 'list' },
    { label: '概览与家庭', nav: 'list' },
    { label: family ? family.name : '家庭详情' }
  ]
}

function renderDetail({ loading = false, error = '' } = {}) {
  const f = state.detail
  if (!f && loading) {
    paint({
      active: 'list',
      crumbs: [{ label: '管理后台', nav: 'list' }, { label: '概览与家庭', nav: 'list' }, { label: '家庭详情' }],
      title: '家庭详情',
      subtitle: '正在读取家庭、设备与配对码…',
      actions: '<span class="skeleton skeleton--sm" style="width:110px;height:30px"></span>',
      body: `
        <div class="row"><button type="button" class="back" id="back">${icon('arrowLeft')}返回家庭列表</button></div>
        <div class="panel">
          <div class="panel__body">
            <span class="skeleton skeleton--lg" style="width:36%"></span>
            <div class="info-grid">
              ${Array.from({ length: 4 }, () => '<span class="skeleton skeleton--wide" style="height:38px"></span>').join('')}
            </div>
          </div>
        </div>
        <div class="panel">
          <div class="table-wrap table-wrap--tall">
            <table class="data-table data-table--devices"><tbody>${skeletonRows(9, 5)}</tbody></table>
          </div>
        </div>`
    })
    document.getElementById('back')?.addEventListener('click', () => void loadHome())
    return
  }
  if (!f) {
    const message = error || state.error || '家庭不存在'
    paint({
      active: 'list',
      crumbs: [{ label: '管理后台', nav: 'list' }, { label: '概览与家庭', nav: 'list' }, { label: '家庭详情' }],
      title: '家庭详情',
      subtitle: '没有找到这个家庭，可能已被删除或链接有误。',
      body: `
        ${alertBox(message)}
        <div class="panel"><div class="panel__body">
          <div class="row"><button type="button" class="back" id="back">${icon('arrowLeft')}返回家庭列表</button></div>
          ${emptyState('无法加载家庭详情', '返回列表后重新选择家庭，或确认服务端数据目录是否正常。', 'family')}
        </div></div>`
    })
    const back = document.getElementById('back')
    if (back) back.addEventListener('click', () => void loadHome())
    return
  }

  const usage = familyUsage(f)
  const ownerId = f.owner ? f.owner.id : ''
  const platformMax = usage.platforms.reduce((max, [, count]) => Math.max(max, count), 0) || 1

  const headerBadges = `
    ${statusBadge(f.online, '电脑在线', '电脑离线')}
    <span class="badge no-dot desktop">${formatCount(usage.active)} 台在用设备</span>`

  const body = `
    ${alertBox(state.error)}
    <div class="row">
      <button type="button" class="back" id="back">${icon('arrowLeft')}返回家庭列表</button>
    </div>

    <div class="panel">
      <div class="panel__head">
        <div class="panel__title">家庭信息</div>
        <button type="button" class="link" id="edit-family">修改名称</button>
      </div>
      <div class="panel__body">
        <div class="info-grid">
          <div class="kv">
            <span class="kv__k">家庭 ID</span>
            <span class="kv__v">
              <span class="mono">${escapeHtml(f.id)}</span>
              <button type="button" class="link-btn" data-copy="${escapeHtml(f.id)}" aria-label="复制家庭 ID">${icon('copy')}复制</button>
            </span>
          </div>
          <div class="kv">
            <span class="kv__k">主账号</span>
            <span class="kv__v">
              ${escapeHtml(f.owner?.email || '—')}
              ${f.owner ? '<button type="button" class="link" id="edit-owner">修改邮箱</button>' : ''}
            </span>
          </div>
          <div class="kv">
            <span class="kv__k">创建时间</span>
            <span class="kv__v">${formatTime(f.createdAt)}</span>
          </div>
          <div class="kv">
            <span class="kv__k">主电脑</span>
            <span class="kv__v mono">${escapeHtml(f.primaryDesktopId || '未设置')}</span>
          </div>
          <div class="kv">
            <span class="kv__k">设备在线</span>
            <span class="kv__v">${formatCount(usage.online)} / ${formatCount(usage.total)}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel__head">
        <div class="panel__title">用量概览 <span class="count">由家庭详情实时推导</span></div>
      </div>
      <div class="panel__body">
        <div class="usage-grid">
          <div class="usage">
            <span class="usage__label">设备总数</span>
            <span class="usage__value">${formatCount(usage.total)}</span>
            <span class="usage__hint">电脑 ${formatCount(usage.desktops)} · 手机 / 平板 ${formatCount(usage.mobiles)}</span>
          </div>
          <div class="usage">
            <span class="usage__label">当前在线</span>
            <span class="usage__value">${formatCount(usage.online)}</span>
            <span class="usage__hint">离线 ${formatCount(usage.offline)}</span>
          </div>
          <div class="usage">
            <span class="usage__label">已吊销</span>
            <span class="usage__value">${formatCount(usage.revoked)}</span>
            <span class="usage__hint">吊销后需重新登录或配对</span>
          </div>
          <div class="usage">
            <span class="usage__label">有效配对码</span>
            <span class="usage__value">${formatCount(usage.pairingCodes)}</span>
            <span class="usage__hint">只显示后 4 位</span>
          </div>
          <div class="usage">
            <span class="usage__label">最近设备活跃</span>
            <span class="usage__value" style="font-size:var(--fs-md)">${usage.lastSeen ? formatRelative(new Date(usage.lastSeen).toISOString()) : '—'}</span>
            <span class="usage__hint">${usage.lastSeen ? formatTime(new Date(usage.lastSeen).toISOString()) : '设备尚未上报'}</span>
          </div>
        </div>
        ${usage.platforms.length ? `
          <div class="bars" aria-label="设备平台分布">
            ${usage.platforms.map(([label, count]) => `
              <div class="bar-row">
                <div class="bar-row__head"><span>${escapeHtml(label)}</span><span class="bar-row__value">${formatCount(count)} 台</span></div>
                <div class="bar-track"><div class="bar-fill bar-fill--sky" style="width:${Math.round((count / platformMax) * 100)}%"></div></div>
              </div>`).join('')}
          </div>` : ''}
        <p class="form-note">用量只反映设备与配对码这些服务端已保存的元数据；打卡、账目、作品等业务数据仍在家庭电脑本地，后台不读取。</p>
      </div>
    </div>

    <div class="panel">
      <div class="panel__head">
        <div class="panel__title">服务端用量 <span class="count">只读计数</span></div>
        <span class="badge no-dot muted">不含文件名与对话正文</span>
      </div>
      <div class="panel__body">
        ${renderServerUsage(state.usage)}
      </div>
      <div class="panel__foot">数据取自家庭用量接口：最近同步时间、活跃与在线设备、背诵录音条数与字节数、小芽对话轮次。</div>
    </div>

    <div class="panel">
      <div class="panel__head">
        <div class="panel__title">设备 <span class="count">${formatCount(usage.total)} 台</span></div>
        <span class="badge no-dot online">${formatCount(usage.online)} 在线</span>
      </div>
      <div class="table-wrap table-wrap--tall">
        <table class="data-table data-table--devices">
          <caption class="sr-only">家庭设备：名称、类型、状态、版本、平台、最近活跃、最近 IP 与令牌前缀</caption>
          <thead>
            <tr>
              <th scope="col" class="sticky-col">名称</th>
              <th scope="col">类型</th>
              <th scope="col">状态</th>
              <th scope="col">版本</th>
              <th scope="col">平台</th>
              <th scope="col">最近活跃</th>
              <th scope="col">最近 IP</th>
              <th scope="col">令牌前缀</th>
              <th scope="col" class="cell-actions">操作</th>
            </tr>
          </thead>
          <tbody>
            ${usage.total
              ? f.devices.map((d) => `
                <tr>
                  <td class="sticky-col">
                    <div class="cell-stack">
                      <span class="row">
                        <span class="cell-strong">${escapeHtml(d.name)}</span>
                        ${d.primary ? '<span class="badge primary no-dot">主电脑</span>' : ''}
                      </span>
                      <small>配对于 ${formatTime(d.pairedAt)}</small>
                    </div>
                  </td>
                  <td><span class="badge no-dot ${d.kind}">${kindLabel(d.kind)}</span></td>
                  <td>
                    ${deviceStatusBadge(d)}
                    ${d.connectedAt ? `<div class="muted small">连接于 ${formatTime(d.connectedAt)}</div>` : ''}
                  </td>
                  <td class="cell-nowrap">${versionText(d.appVersion)}</td>
                  <td>${escapeHtml(platformLabel(d.platform))}</td>
                  <td class="cell-nowrap">
                    <div class="cell-stack">
                      <span>${formatTime(d.lastSeenAt)}</span>
                      ${d.lastSeenAt ? `<small>${formatRelative(d.lastSeenAt)}</small>` : ''}
                    </div>
                  </td>
                  <td class="cell-muted mono">${escapeHtml(d.lastIp || '—')}</td>
                  <td class="cell-muted mono">${escapeHtml(d.tokenHashPrefix)}</td>
                  <td class="cell-actions">
                    <div class="device-ops">
                      <button type="button" class="link" data-edit-device="${escapeHtml(d.id)}"
                        aria-label="修改设备 ${escapeHtml(d.name)} 的名称">改名</button>
                      ${d.revoked ? '' : `<button type="button" class="link danger" data-revoke-device="${escapeHtml(d.id)}"
                        aria-label="吊销设备 ${escapeHtml(d.name)}">吊销</button>`}
                    </div>
                  </td>
                </tr>`).join('')
              : `<tr><td colspan="9">${emptyState('还没有设备', '电脑登录或手机配对成功后，设备会出现在这里。', 'device')}</td></tr>`}
          </tbody>
        </table>
      </div>
      <div class="panel__foot">手机 / 平板最近 5 分钟内有同步记为在线；电脑以 WebSocket 连接为准。版本与平台由客户端上报。</div>
    </div>

    <div class="panel">
      <div class="panel__head">
        <div class="panel__title">有效配对码 <span class="count">${formatCount(usage.pairingCodes)} 个</span></div>
      </div>
      ${usage.pairingCodes
        ? `<div class="table-wrap">
            <table class="data-table">
              <caption class="sr-only">有效配对码（掩码）、用途、过期时间与失败次数</caption>
              <thead>
                <tr>
                  <th scope="col">配对码（掩码）</th>
                  <th scope="col">用途</th>
                  <th scope="col">过期时间</th>
                  <th scope="col" class="cell-num">失败次数</th>
                </tr>
              </thead>
              <tbody>
                ${f.activePairingCodes.map((c) => `
                  <tr>
                    <td class="mono">${escapeHtml(c.code)}</td>
                    <td>${escapeHtml(c.deviceKind)}</td>
                    <td>${formatTime(c.expiresAt)}</td>
                    <td class="cell-num">${formatCount(c.attempts)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="panel__foot">为安全起见后台只显示后 4 位，完整配对码只在生成它的电脑上显示一次。</div>`
        : `<div class="panel__body">${emptyState('暂无有效配对码', '在家庭电脑上生成配对码后，这里会显示掩码与过期时间。', 'key')}</div>`}
    </div>`

  paint({
    active: 'list',
    crumbs: detailCrumbs(f),
    title: escapeHtml(f.name),
    subtitle: `家庭 ID <span class="mono">${escapeHtml(f.id)}</span> · 创建于 ${formatTime(f.createdAt)}`,
    badges: headerBadges,
    actions: `
      <button type="button" class="btn ghost btn--sm" id="refresh">${icon('refresh')}刷新状态</button>
      <button type="button" class="btn ghost btn--sm" id="kick-family">${icon('logout')}断开连接</button>`,
    body
  })

  const back = document.getElementById('back')
  if (back) back.addEventListener('click', () => void loadHome())
  const refresh = document.getElementById('refresh')
  if (refresh) refresh.addEventListener('click', () => void refreshDetail())
  const kick = document.getElementById('kick-family')
  if (kick) kick.addEventListener('click', () => void kickFamily(f))

  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy)
        toast('已复制到剪贴板', 'success', 2200)
      } catch {
        toast('浏览器未允许访问剪贴板，请手动选择复制', 'warn')
      }
    })
  })

  const editFamily = document.getElementById('edit-family')
  if (editFamily) {
    editFamily.addEventListener('click', () => {
      openEditor({
        title: '修改家庭名称',
        fields: [{ name: 'name', label: '家庭名称', value: f.name, placeholder: '最多 40 个字符' }],
        onSubmit: async (values) => {
          await api(`/admin/api/families/${encodeURIComponent(f.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ name: values.name })
          })
        },
        after: refreshDetail,
        success: '家庭名称已更新'
      })
    })
  }

  const editOwner = document.getElementById('edit-owner')
  if (editOwner && f.owner) {
    editOwner.addEventListener('click', () => {
      openEditor({
        title: '修改主账号邮箱',
        hint: '邮箱是家庭登录账号，修改后电脑端需用新邮箱登录。',
        fields: [{ name: 'email', label: '登录邮箱', value: f.owner.email, type: 'email' }],
        onSubmit: async (values) => {
          await api(`/admin/api/users/${encodeURIComponent(ownerId)}`, {
            method: 'PATCH',
            body: JSON.stringify({ email: values.email })
          })
        },
        after: refreshDetail,
        success: '主账号邮箱已更新'
      })
    })
  }

  document.querySelectorAll('[data-edit-device]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const device = f.devices.find((item) => item.id === btn.dataset.editDevice)
      if (!device) return
      openEditor({
        title: '修改设备名称',
        fields: [{ name: 'name', label: '设备名称', value: device.name, placeholder: '最多 40 个字符' }],
        onSubmit: async (values) => {
          await api(`/admin/api/devices/${encodeURIComponent(device.id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ name: values.name })
          })
        },
        after: refreshDetail,
        success: '设备名称已更新'
      })
    })
  })

  document.querySelectorAll('[data-revoke-device]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const device = f.devices.find((item) => item.id === btn.dataset.revokeDevice)
      if (device) void revokeDevice(f, device)
    })
  })
}

async function kickFamily(family) {
  const confirmed = await confirmDialog({
    title: '断开这个家庭的电脑连接？',
    message: `仅断开「<strong>${escapeHtml(family.name)}</strong>」当前的电脑连接，客户端会自动重连，不会删除账号或数据。`,
    confirmText: '断开连接'
  })
  if (!confirmed) return
  try {
    const data = await api(`/admin/api/families/${encodeURIComponent(family.id)}/kick`, {
      method: 'POST',
      body: JSON.stringify({})
    })
    toast(data.kicked ? '已断开当前连接，客户端会自动重连。' : '该家庭当前没有在线的电脑连接。', data.kicked ? 'success' : 'info')
    await refreshDetail()
  } catch (err) {
    toast(err.message, 'error')
  }
}

async function revokeDevice(family, device) {
  const payload = {}
  if (device.primary) {
    const typed = await promptDialog({
      title: '吊销主电脑前需要确认',
      message: `「<strong>${escapeHtml(device.name)}</strong>」是这个家庭的主电脑。吊销后它需要重新登录，孩子端会立即断线。<br />请输入家庭名称 <strong>${escapeHtml(family.name)}</strong> 以确认：`,
      label: '家庭名称',
      placeholder: family.name,
      expected: family.name,
      confirmText: '确认吊销'
    })
    if (typed === null) return
    payload.confirmFamilyName = typed
  } else {
    const confirmed = await confirmDialog({
      title: '吊销这台设备？',
      message: `吊销「<strong>${escapeHtml(device.name)}</strong>」后，该设备需要重新登录或配对，确定吗？`,
      confirmText: '吊销设备',
      tone: 'danger'
    })
    if (!confirmed) return
  }
  try {
    const data = await api(`/admin/api/devices/${encodeURIComponent(device.id)}/revoke`, {
      method: 'POST',
      body: JSON.stringify(payload)
    })
    toast(data.disconnected ? '设备已吊销，在线连接已断开。' : '设备已吊销。', 'success')
    await refreshDetail()
  } catch (err) {
    toast(err.message, 'error')
  }
}

/* ---------- 编辑弹窗（保留 #editor-* 契约） ---------- */

function attachDialogA11y(mask, close) {
  const previous = document.activeElement
  const focusables = () =>
    Array.from(mask.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null)
  const onKeydown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    if (event.key !== 'Tab') return
    const items = focusables()
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
  document.addEventListener('keydown', onKeydown, true)
  return {
    onClose() {
      document.removeEventListener('keydown', onKeydown, true)
      if (previous && typeof previous.focus === 'function' && previous.isConnected) previous.focus()
    }
  }
}

function openEditor({ title, hint, fields, onSubmit, after, success }) {
  const existing = document.getElementById('editor-mask')
  if (existing) existing.remove()

  const mask = document.createElement('div')
  mask.id = 'editor-mask'
  mask.className = 'modal-mask'
  mask.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <div class="modal__head">
        <div>
          <h2 class="modal__title" id="editor-title">${escapeHtml(title)}</h2>
          ${hint ? `<div class="modal__sub">${escapeHtml(hint)}</div>` : ''}
        </div>
        <button type="button" class="modal-close" id="editor-close" aria-label="关闭">×</button>
      </div>
      <form id="editor-form">
        <div class="modal__body">
          ${fields.map((field, index) => `
            <div class="field">
              <label for="editor-field-${index}">${escapeHtml(field.label)}</label>
              <input id="editor-field-${index}" name="${escapeHtml(field.name)}"
                type="${escapeHtml(field.type || 'text')}"
                value="${escapeHtml(field.value ?? '')}" placeholder="${escapeHtml(field.placeholder || '')}"
                ${field.type === 'email' ? 'autocomplete="email"' : 'maxlength="40"'} required />
            </div>`).join('')}
          <div class="error" id="editor-error" role="alert"></div>
        </div>
        <div class="modal__foot">
          <button type="button" class="btn ghost" id="editor-cancel">取消</button>
          <button type="submit" class="btn" id="editor-save">保存</button>
        </div>
      </form>
    </div>`
  document.body.appendChild(mask)

  let closed = false
  const a11y = attachDialogA11y(mask, () => close())
  const close = () => {
    if (closed) return
    closed = true
    a11y.onClose()
    mask.remove()
  }

  const error = mask.querySelector('#editor-error')
  const save = mask.querySelector('#editor-save')

  mask.querySelector('#editor-close').addEventListener('click', close)
  mask.querySelector('#editor-cancel').addEventListener('click', close)
  mask.addEventListener('click', (event) => {
    if (event.target === mask) close()
  })
  mask.querySelector('#editor-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const values = {}
    for (const field of fields) {
      const input = mask.querySelector(`[name="${field.name}"]`)
      values[field.name] = (input?.value || '').trim()
    }
    const first = fields[0]
    if (first && !values[first.name]) {
      error.textContent = '内容不能为空'
      mask.querySelector(`[name="${first.name}"]`)?.focus()
      return
    }
    save.disabled = true
    save.innerHTML = '<span class="btn__spinner" aria-hidden="true"></span>保存中'
    error.textContent = ''
    try {
      await onSubmit(values)
      close()
      if (success) toast(success, 'success')
      if (after) await after()
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
      save.textContent = '保存'
    }
  })
  setTimeout(() => {
    const input = mask.querySelector('input')
    if (!input) return
    input.focus()
    input.select()
  }, 0)
}

/* ---------- 诊断日志 ---------- */

async function loadDiagnostics() {
  const diag = state.diag
  const params = new URLSearchParams({ page: String(diag.page), pageSize: String(diag.pageSize) })
  if (diag.familyId) params.set('familyId', diag.familyId)
  if (diag.level) params.set('level', diag.level)
  if (diag.topic) params.set('topic', diag.topic)
  if (diag.deviceId) params.set('deviceId', diag.deviceId)
  if (diag.q) params.set('q', diag.q)
  const data = await api(`/admin/api/diagnostics/logs?${params}`)
  diag.items = data.items || []
  diag.total = data.total || 0
}

function levelBadge(level) {
  const map = { info: 'info', warn: 'warn', error: 'error' }
  const label = { info: '信息', warn: '警告', error: '错误' }
  const cls = map[level] || 'info'
  return `<span class="badge diag-${cls}">${label[cls] || escapeHtml(level)}</span>`
}

function familyName(familyId) {
  const found = state.families.find((f) => f.id === familyId)
  return found ? found.name : ''
}

function renderDiagnostics() {
  if (!token) return renderLogin()
  const diag = state.diag
  const loading = Boolean(diag.loading)
  const familyOptions = [
    '<option value="">全部家庭</option>',
    ...state.families.map(
      (f) => `<option value="${escapeHtml(f.id)}" ${f.id === diag.familyId ? 'selected' : ''}>${escapeHtml(f.name)}</option>`
    )
  ].join('')

  const rows = loading
    ? skeletonRows(8, 8)
    : (diag.items.length
      ? diag.items.map((log) => {
        const name = log.family_name || familyName(log.family_id)
        return `
        <tr>
          <td class="cell-nowrap cell-muted">${formatTime(log.created_at)}</td>
          <td>
            ${name
              ? `<div class="cell-stack"><span>${escapeHtml(name)}</span><small class="mono">${escapeHtml(shortId(log.family_id))}</small></div>`
              : `<span class="mono cell-muted" title="${escapeHtml(log.family_id)}">${escapeHtml(shortId(log.family_id))}</span>`}
          </td>
          <td>${escapeHtml(log.device_name || '—')}</td>
          <td class="cell-nowrap">${escapeHtml(platformLabel(log.platform))} ${versionText(log.app_version)}</td>
          <td>${levelBadge(log.level)}</td>
          <td>${escapeHtml(log.topic || '—')}</td>
          <td>${escapeHtml(log.message)}</td>
          <td class="cell-muted small diag-extra">${log.extra
            ? `<details><summary>查看</summary><pre>${escapeHtml(log.extra)}</pre></details>`
            : '—'}</td>
        </tr>`
      }).join('')
      : `<tr><td colspan="8">${emptyState('暂无诊断日志', state.diag.familyId ? '这个家庭最近 14 天没有上报日志。' : '手机 / 平板端上报同步、兑换与报错后会出现在这里，保留 14 天。', 'activity')}</td></tr>`)

  paint({
    active: 'diagnostics',
    crumbs: [{ label: '管理后台', nav: 'list' }, { label: '诊断日志' }],
    title: '诊断日志',
    subtitle: '手机 / 平板端临时上报的同步、兑换与报错日志，保留 14 天。只读，不含业务明细。',
    actions: `<button type="button" class="btn ghost btn--sm" id="diag-refresh">${icon('refresh')}刷新</button>`,
    body: `
      ${alertBox(state.error)}
      <div class="panel">
        <div class="toolbar">
          <label class="sr-only" for="diag-family">按家庭筛选</label>
          <select id="diag-family" class="diag-select" ${loading ? 'disabled' : ''}>${familyOptions}</select>
          <label class="sr-only" for="diag-level">按级别筛选</label>
          <select id="diag-level" class="diag-select" ${loading ? 'disabled' : ''}>
            <option value="">全部级别</option>
            ${['info', 'warn', 'error']
              .map((level) => `<option value="${level}" ${level === diag.level ? 'selected' : ''}>${level}</option>`)
              .join('')}
          </select>
          <label class="sr-only" for="diag-topic">按主题筛选</label>
          <input id="diag-topic" placeholder="主题（精确）" value="${escapeHtml(diag.topic)}" ${loading ? 'disabled' : ''} />
          <label class="sr-only" for="diag-device">按设备筛选</label>
          <input id="diag-device" placeholder="设备 ID" value="${escapeHtml(diag.deviceId)}" ${loading ? 'disabled' : ''} />
          <label class="sr-only" for="diag-q">按关键词筛选</label>
          <input id="diag-q" placeholder="消息 / 设备名 / 主题关键词" value="${escapeHtml(diag.q)}" ${loading ? 'disabled' : ''} />
          <button type="button" class="btn" id="diag-refresh-inline" ${loading ? 'disabled' : ''}>${icon('filter')}应用筛选</button>
          <span class="spacer"></span>
          <span class="hint">${diag.familyId ? '只看选中家庭' : '全部家庭'} · 关键词最长 60 字符</span>
        </div>
        <div class="table-wrap table-wrap--tall">
          <table class="data-table data-table--diag">
            <caption class="sr-only">诊断日志：时间、家庭、设备、平台与版本、级别、主题、消息和附加信息</caption>
            <thead>
              <tr>
                <th scope="col">时间</th>
                <th scope="col">家庭</th>
                <th scope="col">设备</th>
                <th scope="col">平台 / 版本</th>
                <th scope="col">级别</th>
                <th scope="col">主题</th>
                <th scope="col">消息</th>
                <th scope="col">附加信息</th>
              </tr>
            </thead>
            <tbody id="diag-rows">${rows}</tbody>
          </table>
        </div>
        ${loading
          ? '<div class="pager"><span class="skeleton skeleton--sm" style="width:120px"></span></div>'
          : pager({ total: diag.total, page: diag.page, pageSize: diag.pageSize, prevId: 'diag-prev', nextId: 'diag-next', metaId: 'diag-count', unit: '条' })}
      </div>`
  })

  if (loading) return

  document.getElementById('diag-refresh').addEventListener('click', () => void refreshDiagnostics())
  const applyFilters = () => {
    diag.familyId = document.getElementById('diag-family').value
    diag.level = document.getElementById('diag-level').value
    diag.topic = document.getElementById('diag-topic').value.trim()
    diag.deviceId = document.getElementById('diag-device').value.trim()
    diag.q = document.getElementById('diag-q').value.trim()
    diag.page = 1
    void refreshDiagnostics()
  }
  document.getElementById('diag-refresh-inline').addEventListener('click', applyFilters)
  for (const id of ['diag-topic', 'diag-device', 'diag-q']) {
    document.getElementById(id).addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault()
        applyFilters()
      }
    })
  }
  document.getElementById('diag-family').addEventListener('change', applyFilters)
  document.getElementById('diag-level').addEventListener('change', applyFilters)
  document.getElementById('diag-prev').addEventListener('click', () => {
    if (diag.page > 1) {
      diag.page -= 1
      void refreshDiagnostics()
    }
  })
  document.getElementById('diag-next').addEventListener('click', () => {
    if (diag.page * diag.pageSize < diag.total) {
      diag.page += 1
      void refreshDiagnostics()
    }
  })
}

async function refreshDiagnostics() {
  state.view = 'diagnostics'
  state.error = ''
  const diag = state.diag
  diag.loading = !diag.items.length
  renderDiagnostics()
  await ensureFamilies()
  try {
    await loadDiagnostics()
  } catch (err) {
    state.error = err.message
  }
  diag.loading = false
  renderDiagnostics()
}

/* ---------- 设备搜索（真实接口 /admin/api/devices：服务端搜索 + 分页） ---------- */

async function loadDevices() {
  const devices = state.devices
  const params = new URLSearchParams({
    page: String(devices.page),
    pageSize: String(devices.pageSize)
  })
  if (devices.q) params.set('q', devices.q)
  const data = await api(`/admin/api/devices?${params}`)
  devices.items = data.items || []
  devices.total = data.total || 0
  devices.pageSize = data.pageSize || devices.pageSize
  devices.maxPageSize = data.maxPageSize || 50
  devices.q = data.q ?? devices.q
}

/** 类型 / 状态是页面内的视图筛选，只作用在当前页的返回结果上（接口只有关键词 q 一个参数） */
function visibleDevices() {
  const devices = state.devices
  return devices.items.filter((device) => {
    if (devices.kind && device.kind !== devices.kind) return false
    if (devices.status === 'online' && !device.online) return false
    if (devices.status === 'offline' && (device.online || device.revoked)) return false
    if (devices.status === 'revoked' && !device.revoked) return false
    if (devices.status === 'primary' && !device.primary) return false
    return true
  })
}

async function openDeviceSearch() {
  state.view = 'devices'
  state.error = ''
  const devices = state.devices
  devices.loading = !devices.items.length
  renderDeviceSearch()
  await refreshDeviceSearch()
}

async function refreshDeviceSearch() {
  const devices = state.devices
  devices.loading = true
  devices.error = ''
  devices.rateLimited = false
  renderDeviceSearch()
  try {
    await loadDevices()
    devices.searched = true
  } catch (err) {
    /* 429 属于降级：保留上一次结果，只提示稍后重试；其他错误照常显示 */
    devices.rateLimited = err.status === 429
    devices.error = devices.rateLimited
      ? '服务端触发限流（300 次/分钟），本次没有更新结果；页面保留上一次的搜索内容，稍后重试即可。'
      : err.message
  }
  devices.loading = false
  renderDeviceSearch()
  if (devices.error) toast(devices.error, devices.rateLimited ? 'warn' : 'error')
}

function emptyDeviceState(devices) {
  if (!devices.searched) {
    return emptyState('输入关键词开始搜索', '留空直接搜索会列出全部设备；类型与状态筛选作用在当前页结果上。', 'search')
  }
  if (devices.items.length) {
    return emptyState('当前页没有符合筛选的设备', '清空类型或状态筛选，或翻到下一页继续查看。', 'filter')
  }
  return devices.q
    ? emptyState('没有匹配的设备', '换个关键词（设备 ID、名称、令牌前缀、IP 或家庭 ID）再试。', 'search')
    : emptyState('还没有设备', '家庭在电脑或手机上完成配对后，设备会出现在这里。', 'device')
}

function renderDeviceSearch() {
  if (!token) return renderLogin()
  const devices = state.devices
  const loading = Boolean(devices.loading)
  const pending = loading && !devices.items.length
  const visible = visibleDevices()
  const filters = [
    ['kind', '', '全部类型'],
    ['kind', 'desktop', '电脑'],
    ['kind', 'mobile', '手机 / 平板']
  ]
  const statusFilters = [
    ['status', '', '全部状态'],
    ['status', 'online', '在线'],
    ['status', 'offline', '离线'],
    ['status', 'revoked', '已撤销'],
    ['status', 'primary', '主电脑']
  ]

  const rows = pending
    ? skeletonRows(9, 6)
    : (visible.length
      ? visible.map((device) => `
        <tr>
          <td class="sticky-col">
            <div class="cell-stack">
              <span class="row">
                <span class="cell-strong">${escapeHtml(device.name)}</span>
                ${device.primary ? '<span class="badge primary no-dot">主电脑</span>' : ''}
              </span>
              <small class="mono">${escapeHtml(shortId(device.id, 10))}</small>
            </div>
          </td>
          <td>
            <div class="cell-stack">
              <span>${escapeHtml(device.familyName || '—')}</span>
              <small>${escapeHtml(device.ownerEmail || '—')}</small>
            </div>
          </td>
          <td><span class="badge no-dot ${device.kind}">${kindLabel(device.kind)}</span></td>
          <td>${deviceStatusBadge(device)}</td>
          <td class="cell-nowrap">${versionText(device.appVersion)}</td>
          <td>${escapeHtml(platformLabel(device.platform))}</td>
          <td class="cell-nowrap">
            <div class="cell-stack">
              <span>${formatTime(device.lastSeenAt)}</span>
              ${device.lastSeenAt ? `<small>${formatRelative(device.lastSeenAt)}</small>` : ''}
            </div>
          </td>
          <td class="cell-muted mono">${escapeHtml(device.lastIp || '—')}</td>
          <td class="cell-actions">
            <button type="button" class="link" data-open-family="${escapeHtml(device.familyId)}"
              aria-label="打开 ${escapeHtml(device.familyName || '该')} 的家庭详情">查看家庭</button>
          </td>
        </tr>`).join('')
      : `<tr><td colspan="9">${emptyDeviceState(devices)}</td></tr>`)

  const matchedCount = visible.length

  paint({
    active: 'devices',
    crumbs: [{ label: '管理后台', nav: 'list' }, { label: '设备搜索' }],
    title: '设备搜索',
    subtitle: '按设备 ID、名称、令牌前缀、IP 或家庭 ID 跨家庭查找设备；服务端搜索与分页，只读。',
    actions: `<button type="button" class="btn ghost btn--sm" id="device-search-refresh" ${loading ? 'disabled' : ''}>${icon('refresh')}刷新</button>`,
    body: `
      ${alertBox(devices.error, devices.rateLimited ? 'warn' : 'error')}
      ${state.error ? alertBox(state.error) : ''}
      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">查找设备
            <span class="count">${devices.searched ? `共 ${formatCount(devices.total)} 台` : ''}</span>
          </div>
          <span class="badge no-dot muted">每页最多 ${formatCount(devices.maxPageSize)} 条 · 关键词最长 64 字符</span>
        </div>
        <div class="toolbar">
          <div class="searchbar">
            <label class="sr-only" for="device-search-input">设备关键词</label>
            <input id="device-search-input" type="search" autocomplete="off"
              placeholder="设备 ID / 名称 / 令牌前缀 / IP / 家庭 ID" value="${escapeHtml(devices.q)}"
              ${loading ? 'disabled' : ''} />
            <button type="button" class="btn" id="device-search-btn" ${loading ? 'disabled' : ''}>${icon('search')}搜索</button>
            <button type="button" class="btn ghost" id="device-search-reset" ${loading ? 'disabled' : ''}>重置</button>
          </div>
          <span class="spacer"></span>
          <span class="searchbar__meta" id="device-scan-status" role="status" aria-live="polite">
            ${loading ? '正在查询…' : devices.searched ? `当前页 ${formatCount(matchedCount)} 台` : ''}
          </span>
        </div>
        <div class="toolbar">
          <div class="chip-row" role="group" aria-label="按设备类型筛选">
            ${filters.map(([key, value, label]) => `
              <button type="button" class="chip ${devices[key] === value ? 'is-active' : ''}"
                data-filter="${key}" data-value="${value}" ${loading ? 'disabled' : ''}>${label}</button>`).join('')}
          </div>
          <span class="spacer"></span>
          <div class="chip-row" role="group" aria-label="按设备状态筛选">
            ${statusFilters.map(([key, value, label]) => `
              <button type="button" class="chip ${devices[key] === value ? 'is-active' : ''}"
                data-filter="${key}" data-value="${value}" ${loading ? 'disabled' : ''}>${label}</button>`).join('')}
          </div>
        </div>
        <div class="table-wrap table-wrap--tall">
          <table class="data-table data-table--device-search">
            <caption class="sr-only">设备搜索结果：设备、家庭、类型、状态、版本、平台、最近活跃、最近 IP 与操作</caption>
            <thead>
              <tr>
                <th scope="col" class="sticky-col">设备</th>
                <th scope="col">家庭</th>
                <th scope="col">类型</th>
                <th scope="col">状态</th>
                <th scope="col">版本</th>
                <th scope="col">平台</th>
                <th scope="col">最近活跃</th>
                <th scope="col">最近 IP</th>
                <th scope="col" class="cell-actions">操作</th>
              </tr>
            </thead>
            <tbody id="device-rows">${rows}</tbody>
          </table>
        </div>
        ${loading && !devices.items.length
          ? '<div class="pager"><span class="skeleton skeleton--sm" style="width:120px"></span></div>'
          : pager({ total: devices.total, page: devices.page, pageSize: devices.pageSize, prevId: 'device-prev', nextId: 'device-next', metaId: 'device-count', unit: '台' })}
        <div class="panel__foot">
          正常返回 200 时按服务端分页展示；出现 429 表示触发服务端限流（300 次/分钟），页面会保留上一次结果并给出提示。类型 / 状态筛选只作用在当前页结果上。
        </div>
      </div>`
  })

  if (loading) return

  const input = document.getElementById('device-search-input')
  const submit = () => {
    devices.q = input.value.trim().slice(0, 64)
    devices.page = 1
    void refreshDeviceSearch()
  }
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      submit()
    }
  })
  input.addEventListener('input', () => { devices.q = input.value })
  document.getElementById('device-search-btn').addEventListener('click', submit)
  document.getElementById('device-search-reset').addEventListener('click', () => {
    devices.q = ''
    devices.kind = ''
    devices.status = ''
    devices.page = 1
    void refreshDeviceSearch()
  })
  document.getElementById('device-search-refresh').addEventListener('click', () => void refreshDeviceSearch())
  document.getElementById('device-prev').addEventListener('click', () => {
    if (devices.page > 1) {
      devices.page -= 1
      void refreshDeviceSearch()
    }
  })
  document.getElementById('device-next').addEventListener('click', () => {
    if (devices.page * devices.pageSize < devices.total) {
      devices.page += 1
      void refreshDeviceSearch()
    }
  })
  document.querySelectorAll('[data-filter]').forEach((chip) => {
    chip.addEventListener('click', () => {
      devices[chip.dataset.filter] = chip.dataset.value
      renderDeviceSearch()
    })
  })
  document.querySelectorAll('[data-open-family]').forEach((btn) => {
    btn.addEventListener('click', () => void openDetail(btn.dataset.openFamily))
  })
}

/* ---------- 指标（只读） ---------- */

async function openMetrics() {
  state.view = 'metrics'
  state.error = ''
  state.metricsLoading = !state.metrics
  renderMetrics()
  try {
    const [metrics, obs] = await Promise.all([
      api('/admin/api/metrics'),
      api('/admin/api/observability').catch(() => null)
    ])
    state.metrics = metrics
    state.obs = obs
  } catch (err) {
    state.error = err.message
  }
  state.metricsLoading = false
  renderMetrics()
}

function niceCeil(value) {
  if (!Number.isFinite(value) || value <= 0) return 1
  const power = 10 ** Math.floor(Math.log10(value))
  const scaled = value / power
  const step = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10
  return step * power
}

function shortRoute(route) {
  const text = String(route || '')
  const trimmed = text.replace(/^\/v1\//, '').replace(/^\/admin\//, 'admin/')
  return trimmed.length > 16 ? `${trimmed.slice(0, 15)}…` : trimmed
}

function renderMetricsChart(routes) {
  const items = routes
    .slice()
    .sort((a, b) => (Number(b.p95Ms) || 0) - (Number(a.p95Ms) || 0))
    .slice(0, 8)
  if (!items.length) {
    return emptyState('还没有请求样本', '服务端收到请求后，这里会按路由展示平均与 P95 响应时间。', 'chart')
  }
  /* 窄屏改用横向条形图，避免 720 宽的 SVG 被压到看不清 */
  if (window.matchMedia('(max-width: 767px)').matches) {
    return renderMetricsBars(items)
  }
  const width = 720
  const height = 230
  const pad = { left: 46, right: 12, top: 16, bottom: 40 }
  const plotW = width - pad.left - pad.right
  const plotH = height - pad.top - pad.bottom
  const maxValue = niceCeil(Math.max(...items.map((r) => Math.max(Number(r.avgMs) || 0, Number(r.p95Ms) || 0)), 1))
  const slot = plotW / items.length
  const barW = Math.min(18, slot * 0.26)

  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const y = pad.top + plotH - plotH * ratio
    const value = Math.round(maxValue * ratio)
    return `<line class="chart__grid" x1="${pad.left}" y1="${y.toFixed(1)}" x2="${width - pad.right}" y2="${y.toFixed(1)}" />
      <text class="chart__label" x="${pad.left - 8}" y="${(y + 3).toFixed(1)}" text-anchor="end">${value}${ratio === 1 ? ' ms' : ''}</text>`
  }).join('')

  const bars = items.map((route, index) => {
    const center = pad.left + slot * index + slot / 2
    const avg = Number(route.avgMs) || 0
    const p95 = Number(route.p95Ms) || 0
    const avgH = Math.max(2, (avg / maxValue) * plotH)
    const p95H = Math.max(2, (p95 / maxValue) * plotH)
    const label = shortRoute(route.route)
    const method = String(route.method || '')
    return `
      <g>
        <title>${escapeHtml(`${method} ${route.route}：平均 ${avg} ms，P95 ${p95} ms，请求 ${route.count} 次`)}</title>
        <rect class="chart__bar" x="${(center - barW - 2).toFixed(1)}" y="${(pad.top + plotH - avgH).toFixed(1)}"
          width="${barW.toFixed(1)}" height="${avgH.toFixed(1)}" rx="3" />
        <rect class="chart__bar--p95 chart__bar" x="${(center + 2).toFixed(1)}" y="${(pad.top + plotH - p95H).toFixed(1)}"
          width="${barW.toFixed(1)}" height="${p95H.toFixed(1)}" rx="3" />
        <text class="chart__label" x="${center.toFixed(1)}" y="${height - 22}"
          text-anchor="middle">${escapeHtml(label)}</text>
        <text class="chart__value" x="${center.toFixed(1)}" y="${height - 8}"
          text-anchor="middle">${escapeHtml(method)}</text>
      </g>`
  }).join('')

  return `
    <div class="chart">
      <div class="chart__head">
        <div>
          <div class="chart__title">响应时间最高的 8 条路由</div>
          <div class="chart__hint">按 P95 排序，柱状图为原生 SVG，无外部图表库</div>
        </div>
        <div class="chart__legend">
          <span><i class="k-avg"></i>平均</span>
          <span><i class="k-p95"></i>P95</span>
        </div>
      </div>
      <svg viewBox="0 0 ${width} ${height}" role="img"
        aria-label="按路由的平均与 P95 响应时间柱状图">
        ${gridLines}
        <line class="chart__axis" x1="${pad.left}" y1="${pad.top + plotH}" x2="${width - pad.right}" y2="${pad.top + plotH}" />
        ${bars}
      </svg>
    </div>`
}

function renderMetricsBars(items) {
  const max = niceCeil(
    Math.max(...items.map((route) => Math.max(Number(route.avgMs) || 0, Number(route.p95Ms) || 0)), 1)
  )
  const widthOf = (value) => `${Math.max(2, Math.round(((Number(value) || 0) / max) * 100))}%`
  return `
    <div class="bars" role="img" aria-label="按路由的平均与 P95 响应时间条形图">
      ${items.map((route) => `
        <div class="bar-row">
          <div class="bar-row__head">
            <span class="mono">${escapeHtml(route.method)} ${escapeHtml(shortRoute(route.route))}</span>
            <span class="bar-row__value">P95 ${route.p95Ms} ms · 均 ${route.avgMs} ms</span>
          </div>
          <div class="bar-track" title="平均 ${route.avgMs} ms">
            <div class="bar-fill bar-fill--sky" style="width:${widthOf(route.avgMs)}"></div>
          </div>
          <div class="bar-track" title="P95 ${route.p95Ms} ms">
            <div class="bar-fill" style="width:${widthOf(route.p95Ms)}"></div>
          </div>
        </div>`).join('')}
      <div class="chart__legend" style="margin-top:2px">
        <span><i class="k-avg"></i>平均</span>
        <span><i class="k-p95"></i>P95</span>
      </div>
    </div>`
}

function renderMetrics() {
  if (!token) return renderLogin()
  /* 防抖窗口内可能已经切走：只在指标页仍是当前页时才渲染，避免覆盖新页面 */
  if (state.view !== 'metrics') return
  const loading = Boolean(state.metricsLoading)
  const metrics = state.metrics || {}
  const totals = metrics.totals || {}
  const online = metrics.online || {}
  const routes = metrics.routes || []
  const errorRate = totals.requests ? (totals.errors / totals.requests) * 100 : 0
  const uptimeMinutes = Math.round((metrics.uptimeMs || 0) / 60000)
  const uptimeText = uptimeMinutes >= 60
    ? `${Math.floor(uptimeMinutes / 60)} 小时 ${uptimeMinutes % 60} 分`
    : `${uptimeMinutes} 分钟`
  const maxP95 = routes.reduce((max, route) => Math.max(max, Number(route.p95Ms) || 0), 0) || 1
  const obs = state.obs || {}
  const relay = obs.relay || {}
  const alertState = obs.alerts || {}
  const httpWindow = obs.http?.window || {}
  const windowMinutes = Math.round((httpWindow.windowMs || 600000) / 60000)
  const activeAlerts = alertState.active || []
  const latestAlert = (alertState.lastAlerts || [])[0]
  const relayCards = [
    {
      label: `5xx 率（近 ${windowMinutes} 分钟）`,
      value: percentText(Number(httpWindow.errorRatePercent ?? 0).toFixed(2)),
      hint: `窗口内请求 ${formatCount(httpWindow.requests ?? 0)} 次`
    },
    { label: `P95（近 ${windowMinutes} 分钟）`, value: `${formatCount(httpWindow.p95Ms ?? 0)} ms`, hint: '窗口内响应时间' },
    {
      label: '连接（当前 / 峰值 / 累计）',
      value: `${formatCount(relay.connections?.current ?? 0)} / ${formatCount(relay.connections?.peak ?? 0)} / ${formatCount(relay.connections?.total ?? 0)}`,
      hint: '进程内计数，重启清零'
    },
    {
      label: '每分钟消息（收 / 发）',
      value: `${formatCount(relay.messages?.perMinute?.received ?? 0)} / ${formatCount(relay.messages?.perMinute?.sent ?? 0)}`,
      hint: `累计 ${formatCount(relay.messages?.received ?? 0)} / ${formatCount(relay.messages?.sent ?? 0)}`
    },
    { label: '媒体流量', value: formatBytes(relay.media?.totalBytes ?? 0), hint: '上传 + 下载字节' },
    {
      label: '配对成功 / 失败',
      value: `${formatCount(relay.pairing?.success ?? 0)} / ${formatCount(relay.pairing?.failure ?? 0)}`,
      hint: '只统计次数'
    },
    {
      label: '告警检查',
      value: formatCount(alertState.checks ?? 0),
      hint: alertState.enabled ? '告警已开启' : '告警未开启'
    },
    {
      label: 'active 告警',
      value: activeAlerts.length ? formatCount(activeAlerts.length) : '无',
      hint: activeAlerts.length ? activeAlerts.map((item) => item.rule).join('、') : '当前没有持续超阈值的规则'
    },
    {
      label: '最近告警',
      value: latestAlert ? String(latestAlert.rule || latestAlert.kind || '—') : '无',
      hint: latestAlert ? `${String(latestAlert.status || '')} · ${formatTime(latestAlert.at)}` : '最近 20 条内没有记录'
    }
  ]

  const relayPanel = `
    <div class="panel">
      <div class="panel__head">
        <div class="panel__title">中继连接与告警</div>
        <span class="badge no-dot ${alertState.webhookConfigured ? 'online' : 'muted'}">Webhook ${alertState.webhookConfigured ? '已配置' : '未配置'}</span>
      </div>
      <div class="panel__body">
        ${loading
          ? '<span class="skeleton" style="height:120px;width:100%"></span>'
          : (!state.obs
            ? emptyState('没有取到观测数据', '观测接口暂时不可用，点刷新后再看；分路由指标不受影响。', 'activity')
            : `<div class="usage-grid">
                ${relayCards.map((card) => `
                  <div class="usage">
                    <span class="usage__label">${escapeHtml(card.label)}</span>
                    <span class="usage__value"${String(card.value).length > 6 ? ' style="font-size:var(--fs-md)"' : ''}>${escapeHtml(String(card.value))}</span>
                    <span class="usage__hint">${escapeHtml(card.hint)}</span>
                  </div>`).join('')}
              </div>`)}
        <p class="form-note">窗口 ${windowMinutes} 分钟、条件需持续 10 分钟且窗口内请求 ≥50，比较为严格大于阈值；进程内计数，重启清零。最近告警最多保留 20 条，只写结构化日志（可选 webhook），不接通知平台。</p>
      </div>
    </div>`

  const cards = loading
    ? skeletonStats(5)
    : `<div class="stat-grid">
        ${[
          { label: '在线家庭', value: formatCount(online.families ?? 0), icon: 'family', hint: '当前 WebSocket 连接的家庭' },
          { label: '在线设备', value: formatCount(online.devices ?? 0), icon: 'device', hint: '全部在线连接数' },
          {
            label: '5xx 率',
            value: percentText(errorRate.toFixed(2)),
            icon: 'alert',
            hint: `${formatCount(totals.errors ?? 0)} 次服务端错误`,
            meter: Math.min(100, errorRate * 10)
          },
          { label: '请求总数', value: formatCount(totals.requests ?? 0), icon: 'activity', hint: `4xx ${formatCount(totals.clientErrors ?? 0)} 次` },
          { label: '运行时长', value: uptimeText, icon: 'clock', hint: '进程启动以来' }
        ].map((card) => `
          <div class="stat">
            <div class="stat__top">
              <span class="stat__label">${card.label}</span>
              <span class="stat__icon">${icon(card.icon)}</span>
            </div>
            <div class="stat__value${String(card.value).length > 8 ? ' stat__value--text' : ''}">${card.value}</div>
            ${card.meter !== undefined
              ? `<span class="meter" role="img" aria-label="5xx 率水位"><span class="meter__fill meter__fill--danger" style="width:${Math.max(1, card.meter)}%"></span></span>`
              : ''}
            <div class="stat__hint">${card.hint}</div>
          </div>`).join('')}
      </div>`

  const rows = loading
    ? skeletonRows(9, 6)
    : (routes.length
      ? routes.map((route) => {
        const p95Ratio = Math.round(((Number(route.p95Ms) || 0) / maxP95) * 100)
        return `
        <tr>
          <td><span class="badge no-dot ${String(route.method).toUpperCase() === 'GET' ? 'info' : 'desktop'}">${escapeHtml(route.method)}</span></td>
          <td class="mono cell-muted">${escapeHtml(route.route)}</td>
          <td class="cell-num">${formatCount(route.count)}</td>
          <td class="cell-num">${formatCount(route.errorCount)}</td>
          <td class="cell-num">${formatCount(route.clientErrorCount)}</td>
          <td class="cell-num">${route.avgMs} ms</td>
          <td class="cell-num">${route.p50Ms} ms</td>
          <td class="cell-num">
            ${route.p95Ms} ms
            <span class="metrics-inline-bar" aria-hidden="true"><span style="width:${p95Ratio}%"></span></span>
          </td>
          <td class="cell-num">${route.p99Ms} ms</td>
        </tr>`
      }).join('')
      : `<tr><td colspan="9">${emptyState('还没有请求样本', '服务端收到请求后，这里会按路由模板展示 P50 / P95 / P99。', 'chart')}</td></tr>`)

  paint({
    active: 'metrics',
    crumbs: [{ label: '管理后台', nav: 'list' }, { label: '运行指标' }],
    title: '运行指标',
    subtitle: '只读技术指标：按路由模板聚合，不包含家庭 / 设备标识，也不记录真实 URL 参数。',
    actions: `<button type="button" class="btn ghost btn--sm" id="metrics-refresh" ${loading ? 'disabled' : ''}>${icon('refresh')}刷新</button>`,
    body: `
      ${alertBox(state.error)}
      ${cards}
      ${relayPanel}
      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">响应时间分布 <span class="count">按 P95 排序</span></div>
          <span class="badge no-dot ${metrics.apm?.enabled ? 'online' : 'muted'}">APM ${metrics.apm?.enabled ? '已开启' : '未开启'}</span>
        </div>
        <div class="panel__body">
          ${loading ? '<span class="skeleton" style="height:220px;width:100%"></span>' : renderMetricsChart(routes)}
        </div>
      </div>
      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">分路由指标 <span class="count">${formatCount(routes.length)} 条</span></div>
          <span class="hint">样本窗口：每条路由最近 ${formatCount(metrics.window?.maxSamplesPerRoute ?? 2048)} 个请求</span>
        </div>
        <div class="table-wrap table-wrap--tall">
          <table class="data-table data-table--metrics">
            <caption class="sr-only">分路由请求量、错误数与响应时间分位数</caption>
            <thead>
              <tr>
                <th scope="col">方法</th>
                <th scope="col">路由模板</th>
                <th scope="col" class="cell-num">请求</th>
                <th scope="col" class="cell-num">5xx</th>
                <th scope="col" class="cell-num">4xx</th>
                <th scope="col" class="cell-num">平均</th>
                <th scope="col" class="cell-num">P50</th>
                <th scope="col" class="cell-num">P95</th>
                <th scope="col" class="cell-num">P99</th>
              </tr>
            </thead>
            <tbody id="metrics-rows">${rows}</tbody>
          </table>
        </div>
        <div class="panel__foot">P50 / P95 / P99 基于每个路由最近的请求样本；5xx 率按进程启动以来累计请求计算。指标页不出现任何家庭或设备标识。</div>
      </div>`
  })

  const refresh = document.getElementById('metrics-refresh')
  if (refresh) refresh.addEventListener('click', () => void openMetrics())
}

/* ---------- 审计流水 ---------- */

const ACTION_LABELS = {
  login: '登录成功',
  login_failed: '登录失败',
  logout: '登出',
  change_admin_password: '修改密码',
  revoke_device: '吊销设备',
  kick_family: '家庭踢线',
  update_config: '修改注册配置',
  update_family_name: '修改家庭名称',
  update_user_email: '修改主账号邮箱',
  update_device_name: '修改设备名称',
  update_speech_config: '修改语音评测配置',
  update_voice_config: '修改语音对话配置'
}

const ACTION_TONES = {
  login: 'online',
  login_failed: 'danger',
  logout: 'muted',
  change_admin_password: 'warn',
  revoke_device: 'danger',
  kick_family: 'warn',
  update_config: 'info',
  update_family_name: 'info',
  update_user_email: 'info',
  update_device_name: 'info',
  update_speech_config: 'info',
  update_voice_config: 'info'
}

const TARGET_LABELS = {
  admin: '管理员',
  family: '家庭',
  device: '设备',
  user: '用户',
  config: '配置',
  setting: '设置'
}

function actionLabel(action) {
  return ACTION_LABELS[action] ? `${ACTION_LABELS[action]}（${action}）` : action
}

async function openActions() {
  state.view = 'actions'
  state.error = ''
  const actions = state.actions
  actions.loading = !actions.items.length
  renderActions()
  try {
    await loadActions()
  } catch (err) {
    state.error = err.message
  }
  actions.loading = false
  renderActions()
}

async function loadActions() {
  const actions = state.actions
  const params = new URLSearchParams({
    page: String(actions.page),
    pageSize: String(actions.pageSize)
  })
  if (actions.action) params.set('action', actions.action)
  if (actions.admin) params.set('admin', actions.admin)
  if (actions.targetType) params.set('targetType', actions.targetType)
  if (actions.targetId) params.set('targetId', actions.targetId)
  if (actions.from) params.set('from', actions.from)
  if (actions.to) params.set('to', actions.to)
  const data = await api(`/admin/api/actions?${params}`)
  actions.items = data.items || []
  actions.total = data.total || 0
  actions.actionNames = data.actionNames || actions.actionNames
}

function localDate(offsetDays = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function renderActions() {
  if (!token) return renderLogin()
  const actions = state.actions
  const loading = Boolean(actions.loading)
  const options = [
    '<option value="">全部动作</option>',
    ...actions.actionNames.map(
      (name) => `<option value="${escapeHtml(name)}" ${name === actions.action ? 'selected' : ''}>${escapeHtml(actionLabel(name))}</option>`
    )
  ].join('')

  const rows = loading
    ? skeletonRows(6, 8)
    : (actions.items.length
      ? actions.items.map((item) => `
        <tr>
          <td class="cell-nowrap cell-muted">${formatTime(item.created_at)}</td>
          <td>${escapeHtml(item.admin_email || item.admin_id || '—')}</td>
          <td>
            <span class="badge no-dot ${ACTION_TONES[item.action] || 'muted'}">${escapeHtml(ACTION_LABELS[item.action] || item.action)}</span>
            <div class="muted small mono">${escapeHtml(item.action)}</div>
          </td>
          <td class="cell-muted">
            <div class="cell-stack">
              <span>${escapeHtml(TARGET_LABELS[item.target_type] || item.target_type || '—')}</span>
              ${item.target_id ? `<small class="mono">${escapeHtml(shortId(item.target_id, 14))}</small>` : ''}
            </div>
          </td>
          <td class="cell-muted mono">${escapeHtml(item.ip || '—')}</td>
          <td class="cell-muted small diag-extra">${item.detail
            ? `<details><summary>查看</summary><pre>${escapeHtml(item.detail)}</pre></details>`
            : '—'}</td>
        </tr>`).join('')
      : `<tr><td colspan="6">${emptyState('暂无审计记录', '筛选条件可以放宽，或等待管理员操作产生记录。', 'shield')}</td></tr>`)

  paint({
    active: 'actions',
    crumbs: [{ label: '管理后台', nav: 'list' }, { label: '审计流水' }],
    title: '审计流水',
    subtitle: '登录、改密、吊销、踢线与配置变更都会留痕；详情不记录密码、令牌或邀请码明文。',
    actions: `<button type="button" class="btn ghost btn--sm" id="audit-refresh">${icon('refresh')}刷新</button>`,
    body: `
      ${alertBox(state.error)}
      <div class="panel">
        <div class="toolbar audit-toolbar">
          <label class="sr-only" for="audit-action">按动作筛选</label>
          <select id="audit-action" class="diag-select" ${loading ? 'disabled' : ''}>${options}</select>
          <label class="sr-only" for="audit-admin">管理员邮箱或 ID</label>
          <input id="audit-admin" placeholder="管理员邮箱或 ID" value="${escapeHtml(actions.admin)}" ${loading ? 'disabled' : ''} />
          <label class="sr-only" for="audit-target-type">对象类型</label>
          <select id="audit-target-type" class="diag-select" ${loading ? 'disabled' : ''}>
            <option value="">全部对象类型</option>
            ${['admin', 'family', 'device', 'user', 'config', 'setting']
              .map((type) => `<option value="${type}" ${type === actions.targetType ? 'selected' : ''}>${TARGET_LABELS[type] || type}</option>`)
              .join('')}
          </select>
          <label class="sr-only" for="audit-target-id">对象 ID</label>
          <input id="audit-target-id" placeholder="对象 ID" value="${escapeHtml(actions.targetId)}" ${loading ? 'disabled' : ''} />
          <span class="toolbar__group">
            <label class="inline-label" for="audit-from">从 <input id="audit-from" type="date" value="${escapeHtml(actions.from)}" ${loading ? 'disabled' : ''} /></label>
            <label class="inline-label" for="audit-to">到 <input id="audit-to" type="date" value="${escapeHtml(actions.to)}" ${loading ? 'disabled' : ''} /></label>
          </span>
          <button type="button" class="btn" id="audit-search" ${loading ? 'disabled' : ''}>${icon('filter')}筛选</button>
          <button type="button" class="btn ghost" id="audit-reset" ${loading ? 'disabled' : ''}>重置</button>
        </div>
        <div class="toolbar">
          <span class="hint">快捷时间范围</span>
          <div class="chip-row" role="group" aria-label="快捷时间范围">
            <button type="button" class="chip" data-range="today" ${loading ? 'disabled' : ''}>今天</button>
            <button type="button" class="chip" data-range="7" ${loading ? 'disabled' : ''}>近 7 天</button>
            <button type="button" class="chip" data-range="30" ${loading ? 'disabled' : ''}>近 30 天</button>
          </div>
          <span class="spacer"></span>
          <span class="hint">时间按本机时区解释</span>
        </div>
        <div class="table-wrap table-wrap--tall">
          <table class="data-table data-table--audit">
            <caption class="sr-only">审计流水：时间、管理员、动作、对象、IP 与详情</caption>
            <thead>
              <tr>
                <th scope="col">时间</th>
                <th scope="col">管理员</th>
                <th scope="col">动作</th>
                <th scope="col">对象</th>
                <th scope="col">IP</th>
                <th scope="col">详情</th>
              </tr>
            </thead>
            <tbody id="audit-rows">${rows}</tbody>
          </table>
        </div>
        ${loading
          ? '<div class="pager"><span class="skeleton skeleton--sm" style="width:120px"></span></div>'
          : pager({ total: actions.total, page: actions.page, pageSize: actions.pageSize, prevId: 'audit-prev', nextId: 'audit-next', metaId: 'audit-count', unit: '条' })}
      </div>`
  })

  if (loading) return

  const applyFilters = () => {
    actions.action = document.getElementById('audit-action').value
    actions.admin = document.getElementById('audit-admin').value.trim()
    actions.targetType = document.getElementById('audit-target-type').value
    actions.targetId = document.getElementById('audit-target-id').value.trim()
    actions.from = document.getElementById('audit-from').value
    actions.to = document.getElementById('audit-to').value
    actions.page = 1
    void refreshActions()
  }
  document.getElementById('audit-refresh').addEventListener('click', () => void refreshActions())
  document.getElementById('audit-search').addEventListener('click', applyFilters)
  document.getElementById('audit-admin').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') applyFilters()
  })
  document.getElementById('audit-target-id').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') applyFilters()
  })
  document.getElementById('audit-reset').addEventListener('click', () => {
    actions.action = ''
    actions.admin = ''
    actions.targetType = ''
    actions.targetId = ''
    actions.from = ''
    actions.to = ''
    actions.page = 1
    void refreshActions()
  })
  document.querySelectorAll('[data-range]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const range = chip.dataset.range
      if (range === 'today') {
        document.getElementById('audit-from').value = localDate(0)
      } else {
        document.getElementById('audit-from').value = localDate(-Number(range))
      }
      document.getElementById('audit-to').value = localDate(0)
      applyFilters()
    })
  })
  document.getElementById('audit-prev').addEventListener('click', () => {
    if (actions.page > 1) {
      actions.page -= 1
      void refreshActions()
    }
  })
  document.getElementById('audit-next').addEventListener('click', () => {
    if (actions.page * actions.pageSize < actions.total) {
      actions.page += 1
      void refreshActions()
    }
  })
}

async function refreshActions() {
  state.actions.loading = true
  renderActions()
  try {
    await loadActions()
    state.error = ''
  } catch (err) {
    state.error = err.message
  }
  state.actions.loading = false
  renderActions()
}

/* ---------- 语音评测（腾讯云智聆 SOE） ---------- */

async function openSpeech() {
  state.view = 'speech'
  state.error = ''
  state.speechLoading = !state.speech
  renderSpeech()
  try {
    const data = await api('/admin/api/speech')
    state.speech = data.config
  } catch (err) {
    state.error = err.message
  }
  state.speechLoading = false
  renderSpeech()
}

function sourceText(source) {
  return source === 'settings' ? '后台填写' : source === 'env' ? '环境变量' : '未填写'
}

function renderSpeech() {
  if (!token) return renderLogin()
  const cfg = state.speech || {}
  const loading = Boolean(state.speechLoading)
  const statusBadge = cfg.configured
    ? '<span class="badge online">已配置</span>'
    : '<span class="badge offline">未配置</span>'
  const enabledBadge = cfg.enabled
    ? '<span class="badge online">已启用</span>'
    : '<span class="badge offline">未启用</span>'

  const cards = loading
    ? skeletonStats(6)
    : `<div class="stat-grid">
        ${[
          { label: '密钥状态', value: statusBadge, icon: 'key', hint: 'SecretId / SecretKey 是否齐全' },
          { label: '自动测评', value: enabledBadge, icon: 'mic', hint: '孩子背完自动打分' },
          { label: '密钥来源', value: escapeHtml(sourceText(cfg.source)), icon: 'settings', hint: '后台配置优先于环境变量', text: true },
          { label: 'SecretId', value: escapeHtml(cfg.secretIdMasked || '—'), icon: 'shield', hint: '只回显尾号', text: true },
          { label: '过关分数', value: cfg.passScore ?? '—', icon: 'chart', hint: '0–100，默认 90' },
          { label: '录音存档', value: cfg.archive !== false ? '已开启' : '已关闭', icon: 'archive', hint: '每户最近 200 条 / 400MB', text: true }
        ].map((card) => `
          <div class="stat">
            <div class="stat__top">
              <span class="stat__label">${card.label}</span>
              <span class="stat__icon">${icon(card.icon)}</span>
            </div>
            <div class="stat__value${card.text ? ' stat__value--text' : ''}">${card.value}</div>
            <div class="stat__hint">${card.hint}</div>
          </div>`).join('')}
      </div>`

  paint({
    active: 'speech',
    crumbs: [{ label: '管理后台', nav: 'list' }, { label: '语音评测' }],
    title: '语音评测',
    badges: `<span class="badge no-dot muted">古诗脱稿背诵</span>`,
    subtitle: '腾讯云「智聆口语评测」的密钥只保存在服务端（AES 加密入库），电脑端与手机 / 平板只调用本站接口。修改后立刻生效，无需重启。',
    actions: `<button type="button" class="btn ghost btn--sm" id="speech-reload">${icon('refresh')}重新读取</button>`,
    body: `
      ${alertBox(state.error)}
      ${cards}
      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">服务配置</div>
          <span class="badge no-dot info">密钥不会下发到客户端</span>
        </div>
        <div class="panel__body">
          <form id="speech-form" class="speech-form" novalidate>
            <div class="form-grid">
              <div class="field">
                <label for="speech-secret-id">SecretId</label>
                <input id="speech-secret-id" name="secretId" autocomplete="off"
                  placeholder="${cfg.secretIdMasked ? `已配置 ${escapeHtml(cfg.secretIdMasked)}，留空表示不修改` : 'AKID 开头'}" />
                <span class="field-hint">控制台 API 密钥里的 SecretId</span>
              </div>
              <div class="field">
                <label for="speech-secret-key">SecretKey</label>
                <input id="speech-secret-key" name="secretKey" type="password" autocomplete="new-password"
                  placeholder="${cfg.hasSecretKey ? '已配置，留空表示不修改' : '与 SecretId 配对'}" />
                <span class="field-hint">只写不读，保存后无法回显</span>
              </div>
              <div class="field">
                <label for="speech-app-id">AppID</label>
                <input id="speech-app-id" name="appId" value="${escapeHtml(cfg.appId || '')}" autocomplete="off" />
                <span class="field-hint">控制台「API 密钥」页面里的账号 AppID，必填</span>
              </div>
            </div>

            <div class="section-head" style="margin-top:var(--sp-2)">
              <h2 class="section-title">测评参数</h2>
              <span class="field-hint">改动保存后对新录音立即生效</span>
            </div>
            <div class="speech-grid">
              <div class="field">
                <label for="speech-score-coeff">苛刻指数（1.0 宽松 – 4.0 严格）</label>
                <input id="speech-score-coeff" name="scoreCoeff" type="number" step="0.1" min="1" max="4"
                  value="${cfg.scoreCoeff ?? 1.4}" />
              </div>
              <div class="field">
                <label for="speech-pass-score">过关分数</label>
                <input id="speech-pass-score" name="passScore" type="number" min="0" max="100" value="${cfg.passScore ?? 90}" />
              </div>
              <div class="field">
                <label for="speech-max-seconds">单次录音上限（秒）</label>
                <input id="speech-max-seconds" name="maxSeconds" type="number" min="5" max="120" value="${cfg.maxSeconds ?? 90}" />
              </div>
            </div>

            <label class="speech-check" for="speech-enabled">
              <input id="speech-enabled" type="checkbox" name="enabled" ${cfg.enabled ? 'checked' : ''} />
              <span class="check-text">开启古诗自动测评<span class="field-hint">孩子背完自动打分，默认开启</span></span>
            </label>
            <label class="speech-check" for="speech-archive">
              <input id="speech-archive" type="checkbox" name="archive" ${cfg.archive !== false ? 'checked' : ''} />
              <span class="check-text">存档孩子的背诵录音<span class="field-hint">家长可在「背诵录音」回听，每户最近 200 条 / 最多 400MB</span></span>
            </label>

            <div class="error" id="speech-error" role="alert"></div>
            <div class="speech-actions">
              <button type="submit" class="btn" id="speech-save">保存</button>
              <button type="button" class="btn ghost" id="speech-clear">清除后台密钥</button>
            </div>
          </form>
        </div>
        <div class="panel__foot">清除后台密钥后会退回环境变量里的配置（如果有）；密钥只保存在服务端，任何客户端都拿不到。</div>
      </div>`
  })

  const reload = document.getElementById('speech-reload')
  if (reload) reload.addEventListener('click', () => void openSpeech())
  if (loading) return

  const form = document.getElementById('speech-form')
  const error = document.getElementById('speech-error')
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    error.textContent = ''
    const values = (name) => form.querySelector(`[name="${name}"]`).value.trim()
    const body = {
      appId: values('appId'),
      enabled: form.querySelector('[name="enabled"]').checked,
      archive: form.querySelector('[name="archive"]').checked,
      scoreCoeff: Number(values('scoreCoeff')),
      passScore: Number(values('passScore')),
      maxSeconds: Number(values('maxSeconds'))
    }
    if (values('secretId')) body.secretId = values('secretId')
    if (values('secretKey')) body.secretKey = values('secretKey')
    const save = document.getElementById('speech-save')
    save.disabled = true
    save.innerHTML = '<span class="btn__spinner" aria-hidden="true"></span>保存中'
    try {
      const data = await api('/admin/api/speech', { method: 'PATCH', body: JSON.stringify(body) })
      state.speech = data.config
      toast('语音评测配置已保存', 'success')
      renderSpeech()
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
      save.textContent = '保存'
    }
  })

  document.getElementById('speech-clear').addEventListener('click', async () => {
    const confirmed = await confirmDialog({
      title: '清除后台密钥？',
      message: '清除后会自动退回环境变量里的配置（如果有），确定清除后台密钥吗？',
      confirmText: '清除密钥',
      tone: 'danger'
    })
    if (!confirmed) return
    try {
      const data = await api('/admin/api/speech', {
        method: 'PATCH',
        body: JSON.stringify({ clearKeys: true })
      })
      state.speech = data.config
      toast('已清除后台密钥', 'success')
      renderSpeech()
    } catch (err) {
      error.textContent = err.message
    }
  })
}

/* ---------- 语音对话（小芽）：腾讯云 ASR / TTS ---------- */

async function openVoice() {
  state.view = 'voice'
  state.error = ''
  state.voiceLoading = !state.voice
  renderVoice()
  try {
    const data = await api('/admin/api/voice')
    state.voice = data.config
  } catch (err) {
    state.error = err.message
  }
  state.voiceLoading = false
  renderVoice()
}

function voiceSourceText(source) {
  if (source === 'settings') return '后台填写'
  if (source === 'speech-settings') return '复用语音评测密钥'
  if (source === 'env') return '环境变量'
  return '未填写'
}

function renderVoice() {
  if (!token) return renderLogin()
  const cfg = state.voice || {}
  const loading = Boolean(state.voiceLoading)
  const statusBadge = cfg.configured
    ? '<span class="badge online">已配置</span>'
    : '<span class="badge offline">未配置</span>'
  const enabledBadge = cfg.enabled
    ? '<span class="badge online">已启用</span>'
    : '<span class="badge offline">未启用</span>'
  const sourceLabel = voiceSourceText(cfg.source)

  const cards = loading
    ? skeletonStats(6)
    : `<div class="stat-grid">
        ${[
          { label: '密钥状态', value: statusBadge, icon: 'key', hint: 'ASR 与 TTS 共用一套密钥' },
          { label: '语音对话', value: enabledBadge, icon: 'wave', hint: '关闭后终端提示「电脑端未在线」' },
          { label: '密钥来源', value: escapeHtml(sourceLabel), icon: 'settings', hint: '可复用语音评测那套密钥', text: true },
          { label: '识别引擎', value: escapeHtml(cfg.asrEngine || '—'), icon: 'mic', hint: '一句话识别引擎标识', text: true },
          { label: '音色', value: cfg.ttsVoiceType ?? '—', icon: 'wave', hint: '腾讯云 TTS 音色编号' },
          { label: '限流', value: `${cfg.ratePerMinute ?? '—'} 次/分钟`, icon: 'activity', hint: '每设备每分钟上限', text: true }
        ].map((card) => `
          <div class="stat">
            <div class="stat__top">
              <span class="stat__label">${card.label}</span>
              <span class="stat__icon">${icon(card.icon)}</span>
            </div>
            <div class="stat__value${card.text ? ' stat__value--text' : ''}">${card.value}</div>
            <div class="stat__hint">${card.hint}</div>
          </div>`).join('')}
      </div>`

  paint({
    active: 'voice',
    crumbs: [{ label: '管理后台', nav: 'list' }, { label: '语音对话' }],
    title: '语音对话',
    badges: `<span class="badge no-dot muted">小芽</span>`,
    subtitle: '终端按住说话 → 电脑端把录音转给本站 → 腾讯云「一句话识别」出文字 → 电脑端生成回应 → 本站「语音合成」出音频。密钥只在服务端加密保存，终端和电脑端都拿不到。',
    actions: `<button type="button" class="btn ghost btn--sm" id="voice-reload">${icon('refresh')}重新读取</button>`,
    body: `
      ${alertBox(state.error)}
      ${cards}
      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">服务配置</div>
          <span class="badge no-dot info">与「语音评测」各用各的配置</span>
        </div>
        <div class="panel__body">
          <form id="voice-form" class="speech-form" novalidate>
            <div class="form-grid">
              <div class="field">
                <label for="voice-secret-id">SecretId</label>
                <input id="voice-secret-id" name="secretId" autocomplete="off"
                  placeholder="${cfg.secretIdMasked ? `已配置 ${escapeHtml(cfg.secretIdMasked)}，留空表示不修改` : 'AKID 开头（留空则复用语音评测那套）'}" />
              </div>
              <div class="field">
                <label for="voice-secret-key">SecretKey</label>
                <input id="voice-secret-key" name="secretKey" type="password" autocomplete="new-password"
                  placeholder="${cfg.hasSecretKey ? '已配置，留空表示不修改' : '与 SecretId 配对'}" />
              </div>
              <div class="field">
                <label for="voice-app-id">AppID</label>
                <input id="voice-app-id" name="appId" value="${escapeHtml(cfg.appId || '')}" autocomplete="off" />
                <span class="field-hint">控制台账号 AppID，一句话识别必填</span>
              </div>
            </div>

            <div class="section-head" style="margin-top:var(--sp-2)">
              <h2 class="section-title">识别与合成</h2>
              <span class="field-hint">保存后对新请求立即生效</span>
            </div>
            <div class="speech-grid">
              <div class="field">
                <label for="voice-asr-engine">识别引擎</label>
                <input id="voice-asr-engine" name="asrEngine" value="${escapeHtml(cfg.asrEngine || '16k_zh')}" autocomplete="off" />
              </div>
              <div class="field">
                <label for="voice-asr-max">一句话识别上限（秒）</label>
                <input id="voice-asr-max" name="asrMaxSeconds" type="number" min="5" max="60" value="${cfg.asrMaxSeconds ?? 55}" />
              </div>
              <div class="field">
                <label for="voice-tts-voice">音色编号</label>
                <input id="voice-tts-voice" name="ttsVoiceType" type="number" min="1" value="${cfg.ttsVoiceType ?? 502007}" />
              </div>
              <div class="field">
                <label for="voice-tts-rate">合成采样率</label>
                <select id="voice-tts-rate" name="ttsSampleRate">
                  <option value="16000" ${Number(cfg.ttsSampleRate) === 16000 ? 'selected' : ''}>16000（与终端一致，推荐）</option>
                  <option value="24000" ${Number(cfg.ttsSampleRate) === 24000 ? 'selected' : ''}>24000（电脑端会重采样）</option>
                </select>
              </div>
              <div class="field">
                <label for="voice-tts-speed">语速（-2 慢 – 2 快）</label>
                <input id="voice-tts-speed" name="ttsSpeed" type="number" step="0.1" min="-2" max="2" value="${cfg.ttsSpeed ?? -0.2}" />
              </div>
              <div class="field">
                <label for="voice-tts-volume">音量（-10 – 10）</label>
                <input id="voice-tts-volume" name="ttsVolume" type="number" min="-10" max="10" value="${cfg.ttsVolume ?? 0}" />
              </div>
              <div class="field">
                <label for="voice-rate">每设备每分钟上限</label>
                <input id="voice-rate" name="ratePerMinute" type="number" min="1" max="120" value="${cfg.ratePerMinute ?? 20}" />
              </div>
            </div>

            <label class="speech-check" for="voice-enabled">
              <input id="voice-enabled" type="checkbox" name="enabled" ${cfg.enabled ? 'checked' : ''} />
              <span class="check-text">开启语音对话<span class="field-hint">关掉后终端会提示「电脑端未在线」</span></span>
            </label>
            <label class="speech-check" for="voice-cache">
              <input id="voice-cache" type="checkbox" name="cache" ${cfg.cache !== false ? 'checked' : ''} />
              <span class="check-text">缓存固定话术音频<span class="field-hint">打卡成功、倒计时到点这类句子不重复计费</span></span>
            </label>
            <label class="speech-check" for="voice-moderation">
              <input id="voice-moderation" type="checkbox" name="moderation" ${cfg.moderation ? 'checked' : ''} />
              <span class="check-text">回应文本过内容安全<span class="field-hint">多一次调用，响应会慢一点</span></span>
            </label>

            <div class="error" id="voice-error" role="alert"></div>
            <div class="speech-actions">
              <button type="submit" class="btn" id="voice-save">保存</button>
              <button type="button" class="btn ghost" id="voice-clear">清除后台密钥</button>
            </div>
          </form>
        </div>
        <div class="panel__foot">清除后语音对话会改用语音评测的密钥或环境变量；后台永不回显明文密钥。</div>
      </div>`
  })

  const reload = document.getElementById('voice-reload')
  if (reload) reload.addEventListener('click', () => void openVoice())
  if (loading) return

  const form = document.getElementById('voice-form')
  const error = document.getElementById('voice-error')
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    error.textContent = ''
    const values = (name) => form.querySelector(`[name="${name}"]`).value.trim()
    const body = {
      appId: values('appId'),
      enabled: form.querySelector('[name="enabled"]').checked,
      cache: form.querySelector('[name="cache"]').checked,
      moderation: form.querySelector('[name="moderation"]').checked,
      asrEngine: values('asrEngine'),
      asrMaxSeconds: Number(values('asrMaxSeconds')),
      ttsVoiceType: Number(values('ttsVoiceType')),
      ttsSampleRate: Number(values('ttsSampleRate')),
      ttsSpeed: Number(values('ttsSpeed')),
      ttsVolume: Number(values('ttsVolume')),
      ratePerMinute: Number(values('ratePerMinute'))
    }
    if (values('secretId')) body.secretId = values('secretId')
    if (values('secretKey')) body.secretKey = values('secretKey')
    const save = document.getElementById('voice-save')
    save.disabled = true
    save.innerHTML = '<span class="btn__spinner" aria-hidden="true"></span>保存中'
    try {
      const data = await api('/admin/api/voice', { method: 'PATCH', body: JSON.stringify(body) })
      state.voice = data.config
      toast('语音对话配置已保存', 'success')
      renderVoice()
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
      save.textContent = '保存'
    }
  })

  document.getElementById('voice-clear').addEventListener('click', async () => {
    const confirmed = await confirmDialog({
      title: '清除后台这套密钥？',
      message: '清除后语音对话会改用语音评测的密钥或环境变量，确定清除后台这套吗？',
      confirmText: '清除密钥',
      tone: 'danger'
    })
    if (!confirmed) return
    try {
      const data = await api('/admin/api/voice', {
        method: 'PATCH',
        body: JSON.stringify({ clearKeys: true })
      })
      state.voice = data.config
      toast('已清除后台密钥', 'success')
      renderVoice()
    } catch (err) {
      error.textContent = err.message
    }
  })
}

/* ---------- 云资源用量（SOE / 一句话 ASR / 流式 ASR / TTS） ---------- */

const USAGE_RESOURCE_LABELS = {
  soe: 'SOE 评测',
  asr: '一句话 ASR',
  asr_stream: '流式 ASR',
  tts: 'TTS 语音合成'
}
const USAGE_OUTCOME_LABELS = {
  success: '成功',
  failure: '失败',
  timeout: '超时',
  rate_limited: '限流',
  not_configured: '未配置'
}

function usageParams() {
  const u = state.cloudUsage
  const params = new URLSearchParams()
  if (u.from) params.set('from', u.from)
  if (u.to) params.set('to', u.to)
  if (u.resource) params.set('resource', u.resource)
  if (u.familyKey) params.set('familyKey', u.familyKey)
  return params
}

async function loadCloudUsage() {
  const [data, settings] = await Promise.all([
    api(`/admin/api/usage?${usageParams()}`),
    api('/admin/api/usage/settings')
  ])
  const u = state.cloudUsage
  u.data = data
  u.settings = settings
  if (!u.from) u.from = data.range?.from || ''
  if (!u.to) u.to = data.range?.to || ''
}

async function openUsage() {
  state.view = 'usage'
  const u = state.cloudUsage
  u.error = ''
  u.loading = !u.data
  renderCloudUsage()
  try {
    await loadCloudUsage()
  } catch (err) {
    u.error = err.message
  }
  u.loading = false
  renderCloudUsage()
}

async function refreshUsage() {
  const u = state.cloudUsage
  u.error = ''
  u.loading = true
  renderCloudUsage()
  try {
    await loadCloudUsage()
  } catch (err) {
    u.error = err.message
  }
  u.loading = false
  renderCloudUsage()
}

function usageMoney(cents, cny, configured) {
  if (!configured || cents === null || cents === undefined) {
    return '<span class="cell-muted">—</span>'
  }
  return `¥${escapeHtml(cny || '0.00')}`
}

function usageMetric(item) {
  if (item.unit === 'second') return `${item.seconds} 秒`
  if (item.unit === 'char') return `${item.characters} 字符`
  if (item.unit === 'session') return `${item.calls} 会话`
  return `${item.calls} 次`
}

function usageOutcomeText(item) {
  return Object.keys(USAGE_OUTCOME_LABELS)
    .map((key) => `${USAGE_OUTCOME_LABELS[key]} ${item[key] ?? 0}`)
    .join(' · ')
}

function usageQuotaText(item) {
  if (!item?.quota?.configured) return '<span class="cell-muted">—</span>'
  return `${item.quota.perMonth} ${escapeHtml(item.unitLabel)}/月 × ${item.quota.months}`
}

/** 价格来源：none 在云资源页统一显示「—」，避免出现「未配置单价」文案 */
function usageSourceLabel(source) {
  return source === 'none' || !source ? '—' : sourceLabel(source)
}

function usageStatCard({ label, value, hint, iconName, text = false }) {
  return `
    <div class="stat">
      <div class="stat__top">
        <span class="stat__label">${escapeHtml(label)}</span>
        <span class="stat__icon">${icon(iconName)}</span>
      </div>
      <div class="stat__value${text ? ' stat__value--text' : ''}">${value}</div>
      <div class="stat__hint">${hint}</div>
    </div>`
}

function renderCloudUsage() {
  if (!token) return renderLogin()
  const u = state.cloudUsage
  const data = u.data || {}
  const resources = data.resources || []
  const totals = data.totals || {}
  const settings = u.settings || data.settings || {}
  const settingRows = settings.resources || []
  const families = data.families || []
  const ranking = data.ranking || []
  const loading = Boolean(u.loading) && !u.data
  const busy = Boolean(u.loading)

  const stats = loading
    ? skeletonStats(5)
    : `<div class="stat-grid">
        ${usageStatCard({
          label: '合计调用',
          value: formatCount(totals.calls ?? 0),
          iconName: 'chart',
          hint: totals.amountComplete
            ? `估算 ¥${escapeHtml(totals.amountCny || '0.00')}`
            : '估算 —（部分资源价格缺失）'
        })}
        ${resources.map((item) => usageStatCard({
          label: item.label,
          value: formatCount(item.calls),
          iconName: item.resource === 'soe' ? 'mic' : item.resource === 'asr_stream' ? 'activity' : 'wave',
          hint: `${usageMetric(item)}${item.price?.configured ? ` · ¥${escapeHtml(item.amountCny || '0.00')}` : ' · 金额 —'}`
        })).join('')}
      </div>`

  const summaryRows = loading
    ? skeletonRows(8, 4)
    : resources.length
      ? resources.map((item) => `
        <tr>
          <td><div class="cell-stack"><span>${escapeHtml(item.label)}</span><small class="cell-muted">${escapeHtml(item.description || '')}</small></div></td>
          <td class="cell-num">${formatCount(item.calls)}</td>
          <td class="cell-num">${formatCount(item.seconds)}${item.duration_missing ? `<small class="cell-muted"> · 缺时长 ${item.duration_missing} 次</small>` : ''}</td>
          <td class="cell-num">${formatCount(item.characters)}</td>
          <td class="cell-num">${formatCount(item.billableQuantity)} ${escapeHtml(item.unitLabel)}
            <small class="cell-muted">${usageQuotaText(item)}</small>
          </td>
          <td class="cell-num">${usageMoney(item.amountCents, item.amountCny, item.price?.configured)}</td>
          <td class="cell-num">${formatCount(item.cache_hits)}</td>
          <td class="cell-muted small">${usageOutcomeText(item)}</td>
        </tr>`).join('')
      : `<tr><td colspan="8">${emptyState('这个区间还没有调用记录', '孩子使用语音评测、小芽对话后，这里会按资源类型出现计量结果。', 'activity')}</td></tr>`

  const familyRows = loading
    ? skeletonRows(6, 4)
    : families.length
      ? families.map((family) => {
        const breakdown = (family.resources || [])
          .map((item) => `${USAGE_RESOURCE_LABELS[item.resource] || item.resource} ${usageMetric(item)}`)
          .join(' · ')
        return `<tr>
          <td>${escapeHtml(family.familyName)}</td>
          <td class="cell-num">${formatCount(family.calls)}</td>
          <td class="cell-muted small">${escapeHtml(breakdown || '—')}</td>
          <td class="cell-num">${family.amountComplete ? `¥${escapeHtml(family.amountCny || '0.00')}` : '<span class="cell-muted">—</span>'}</td>
          <td class="cell-num">${formatCount(family.cache_hits)}</td>
          <td class="cell-num">${formatCount(family.events)}</td>
        </tr>`
      }).join('')
      : `<tr><td colspan="6">${emptyState('这个区间还没有家庭用量', '调整日期范围或选择其他资源后再看。', 'family')}</td></tr>`

  const rankingRows = loading
    ? skeletonRows(4, 3)
    : ranking.length
      ? ranking.map((item, index) => `<tr>
          <td class="cell-num">${index + 1}</td>
          <td>${escapeHtml(item.familyName)}</td>
          <td class="cell-num">${formatCount(item.calls)}</td>
          <td class="cell-num">${item.amountCents === null ? '<span class="cell-muted">—</span>' : `¥${escapeHtml(item.amountCny || '0.00')}`}</td>
        </tr>`).join('')
      : `<tr><td colspan="4">${emptyState('暂无排行', '有家庭调用后按调用次数倒序展示前 10 名。', 'chart')}</td></tr>`

  const priceFields = settingRows.length
    ? settingRows.map((item) => `
        <div class="usage-price-item">
          <div class="field">
            <label for="usage-price-${item.resource}">${escapeHtml(item.label)} · 元 / ${escapeHtml(item.unitLabel)}</label>
            <input id="usage-price-${item.resource}" name="price_${item.resource}"
              value="${escapeHtml(item.priceCnyPerUnit || '')}" placeholder="—" autocomplete="off" />
          </div>
          <div class="field">
            <label for="usage-quota-${item.resource}">免费额度 / 月（${escapeHtml(item.unitLabel)}）</label>
            <input id="usage-quota-${item.resource}" name="quota_${item.resource}" type="number" min="0" step="1"
              value="${item.quotaPerMonth === null || item.quotaPerMonth === undefined ? '' : item.quotaPerMonth}"
              placeholder="—" />
          </div>
          <div class="field-hint">单价来源：${escapeHtml(usageSourceLabel(item.priceSource))} · 额度来源：${escapeHtml(usageSourceLabel(item.quotaSource))}</div>
        </div>`).join('')
    : emptyState('暂无计费配置', '服务端 settings 里还没有可编辑的云资源价格。', 'settings')

  paint({
    active: 'usage',
    crumbs: [{ label: '管理后台', nav: 'list' }, { label: '云资源' }],
    title: '云资源用量',
    badges: '<span class="badge no-dot muted">4 个语音入口</span>',
    subtitle: 'SOE 评测按次、一句话 ASR 按秒、流式 ASR 按会话、TTS 按字符；金额为估算值，单价与免费额度可在本页修改。',
    actions: `
      <button type="button" class="btn ghost btn--sm" id="usage-reload" ${busy ? 'disabled' : ''}>${icon('refresh')}刷新</button>
      <button type="button" class="btn btn--sm" id="usage-export" ${busy ? 'disabled' : ''}>${icon('copy')}导出 CSV</button>`,
    body: `
      ${alertBox(u.error)}
      ${stats}
      <div class="alert alert--info usage-note" role="status">
        <span class="alert__icon">${icon('info')}</span>
        <span><strong>LLM / 存储 / 带宽 未接入</strong><br />本期只统计服务端 4 个语音入口。页面不展示音频、识别文本、提示词与令牌，家庭明细只显示家庭名。</span>
      </div>
      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">资源汇总 <span class="count">${loading ? '' : `${formatCount(totals.events ?? 0)} 条记录`}</span></div>
          <span class="badge no-dot info">失败 / 超时按实际请求累加</span>
        </div>
        <div class="toolbar">
          <label class="inline-label">从 <input id="usage-from" type="date" value="${escapeHtml(u.from)}" ${busy ? 'disabled' : ''} /></label>
          <label class="inline-label">到 <input id="usage-to" type="date" value="${escapeHtml(u.to)}" ${busy ? 'disabled' : ''} /></label>
          <label class="sr-only" for="usage-resource">资源类型</label>
          <select id="usage-resource" ${busy ? 'disabled' : ''}>
            <option value="">全部资源</option>
            ${Object.keys(USAGE_RESOURCE_LABELS).map((key) => `<option value="${key}" ${key === u.resource ? 'selected' : ''}>${USAGE_RESOURCE_LABELS[key]}</option>`).join('')}
          </select>
          <div class="usage-family">
            <label class="sr-only" for="usage-family-search">按家庭筛选</label>
            <input id="usage-family-search" autocomplete="off" placeholder="家庭名称（全部家庭）"
              value="${escapeHtml(u.familyLabel)}" ${busy ? 'disabled' : ''} />
            <div class="usage-family__list" id="usage-family-list" hidden></div>
          </div>
          <button type="button" class="btn ghost btn--sm" id="usage-family-clear" ${busy ? 'disabled' : ''}>全部家庭</button>
          <button type="button" class="btn btn--sm" id="usage-apply" ${busy ? 'disabled' : ''}>${icon('filter')}应用筛选</button>
          <span class="spacer"></span>
          <span class="hint">${u.familyLabel ? `当前：${escapeHtml(u.familyLabel)}` : '全部家庭'} · 默认最近 30 天</span>
        </div>
        <div class="table-wrap">
          <table class="data-table data-table--usage">
            <caption class="sr-only">云资源汇总：调用次数、秒数、字符数、计费用量、免费额度、估算费用、缓存命中与结果分布</caption>
            <thead>
              <tr>
                <th scope="col">资源</th>
                <th scope="col" class="cell-num">调用次数</th>
                <th scope="col" class="cell-num">秒数</th>
                <th scope="col" class="cell-num">字符数</th>
                <th scope="col" class="cell-num">计费用量 / 免费额度</th>
                <th scope="col" class="cell-num">估算费用</th>
                <th scope="col" class="cell-num">缓存命中</th>
                <th scope="col">结果分布</th>
              </tr>
            </thead>
            <tbody>${summaryRows}</tbody>
          </table>
        </div>
        <div class="panel__foot">调用次数按实际发出的上游请求计：失败 / 超时 / 重试都会累加；本地频控与上游限流也计 1 次；未配置密钥只记结果、不计调用。一句话 ASR 按秒、TTS 按字符分列；缺时长按 0 秒计并标记 duration_missing；TTS 缓存命中单独计数、不计费。</div>
      </div>

      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">家庭明细 <span class="count">只显示家庭名</span></div>
          <span class="badge no-dot muted">不展示 familyId</span>
        </div>
        <div class="table-wrap">
          <table class="data-table data-table--usage-family">
            <caption class="sr-only">家庭云资源用量：调用次数、分资源用量、估算费用、缓存命中与记录数</caption>
            <thead>
              <tr><th scope="col">家庭</th><th scope="col" class="cell-num">调用次数</th><th scope="col">用量</th><th scope="col" class="cell-num">估算费用</th><th scope="col" class="cell-num">缓存命中</th><th scope="col" class="cell-num">记录数</th></tr>
            </thead>
            <tbody>${familyRows}</tbody>
          </table>
        </div>
        <div class="panel__head panel__head--sub"><div class="panel__title">家庭排行 <span class="count">按调用次数</span></div></div>
        <div class="table-wrap">
          <table class="data-table data-table--usage-family">
            <caption class="sr-only">家庭排行：按调用次数倒序前 10 名</caption>
            <thead><tr><th scope="col" class="cell-num">#</th><th scope="col">家庭</th><th scope="col" class="cell-num">调用次数</th><th scope="col" class="cell-num">估算费用</th></tr></thead>
            <tbody>${rankingRows}</tbody>
          </table>
        </div>
        <div class="panel__foot">免费额度按自然月 × 查询月数、按家庭分别抵扣；单价留空时金额显示「—」，不会显示 0。</div>
      </div>

      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">单价与免费额度</div>
          <span class="badge no-dot info">服务端 settings</span>
        </div>
        <div class="panel__body">
          <p class="page-sub">单价留空时只显示用量、金额显示「—」；保存后立即生效，改价会写入审计流水。</p>
          <form id="usage-price-form" novalidate>
            <div class="usage-price-grid">${priceFields}</div>
            <div class="error" id="usage-price-error" role="alert"></div>
            <div class="speech-actions">
              <button type="submit" class="btn" id="usage-price-save">保存计费配置</button>
            </div>
          </form>
        </div>
        <div class="panel__foot">金额内部按整数分计算、展示两位小数；单价在 settings 中以整数微元保存，避免按秒 / 按字符的小额单价出现浮点误差。</div>
      </div>`
  })

  if (loading) return

  const applyFilters = () => {
    u.from = document.getElementById('usage-from').value
    u.to = document.getElementById('usage-to').value
    u.resource = document.getElementById('usage-resource').value
    void refreshUsage()
  }
  document.getElementById('usage-reload')?.addEventListener('click', () => void openUsage())
  document.getElementById('usage-apply')?.addEventListener('click', applyFilters)
  document.getElementById('usage-resource')?.addEventListener('change', applyFilters)
  document.getElementById('usage-family-clear')?.addEventListener('click', () => {
    u.familyKey = ''
    u.familyLabel = ''
    void refreshUsage()
  })
  document.getElementById('usage-export')?.addEventListener('click', () => void exportUsageCsv())
  bindUsageFamilySearch()

  const form = document.getElementById('usage-price-form')
  if (!form) return
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const error = document.getElementById('usage-price-error')
    error.textContent = ''
    const prices = {}
    const quotas = {}
    for (const item of settingRows) {
      const priceInput = form.querySelector(`[name="price_${item.resource}"]`)
      const quotaInput = form.querySelector(`[name="quota_${item.resource}"]`)
      prices[item.resource] = (priceInput?.value || '').trim()
      const quotaText = (quotaInput?.value || '').trim()
      quotas[item.resource] = quotaText === '' ? null : Number(quotaText)
    }
    const save = document.getElementById('usage-price-save')
    save.disabled = true
    save.innerHTML = '<span class="btn__spinner" aria-hidden="true"></span>保存中'
    try {
      await api('/admin/api/usage/settings', {
        method: 'PATCH',
        body: JSON.stringify({ prices, quotas })
      })
      toast('计费配置已保存', 'success')
      await refreshUsage()
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
      save.textContent = '保存计费配置'
    }
  })
}

/** 家庭筛选：服务端只回 hash key + 家庭名，原始 familyId 不进 URL / DOM */
function bindUsageFamilySearch() {
  const u = state.cloudUsage
  const input = document.getElementById('usage-family-search')
  const list = document.getElementById('usage-family-list')
  if (!input || !list) return
  let timer = null

  const render = (items) => {
    if (!items.length) {
      list.innerHTML = '<div class="usage-family__empty">没有匹配的家庭</div>'
      list.hidden = false
      return
    }
    list.innerHTML = items.map((family) => `
      <button type="button" class="usage-family__item" data-family-key="${escapeHtml(family.familyKey)}">
        <strong>${escapeHtml(family.familyName)}</strong>
        <span>选择</span>
      </button>`).join('')
    list.hidden = false
    list.querySelectorAll('[data-family-key]').forEach((button) => {
      button.addEventListener('mousedown', (event) => {
        event.preventDefault()
        u.familyKey = button.dataset.familyKey || ''
        u.familyLabel = button.querySelector('strong')?.textContent || ''
        list.hidden = true
        void refreshUsage()
      })
    })
  }

  const search = async () => {
    const q = input.value.trim()
    try {
      const params = new URLSearchParams({ q })
      const data = await api(`/admin/api/usage/families?${params}`)
      render(data.items || [])
    } catch {
      list.hidden = true
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer)
    timer = setTimeout(() => void search(), 250)
  })
  input.addEventListener('focus', () => void search())
  input.addEventListener('blur', () => {
    setTimeout(() => {
      list.hidden = true
    }, 180)
  })
}

async function exportUsageCsv() {
  const u = state.cloudUsage
  try {
    const res = await fetch(`/admin/api/usage/export?${usageParams()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'same-origin'
    })
    if (!res.ok) {
      let message = `导出失败 ${res.status}`
      try {
        const data = await res.json()
        if (data.error) message = data.error
      } catch { /* 非 JSON 响应 */ }
      toast(message, 'error')
      return
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `growbuddy-usage-${u.from || 'from'}-${u.to || 'to'}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  } catch (err) {
    toast(err.message, 'error')
  }
}

/* ---------- 注册设置 ---------- */

function sourceLabel(source) {
  if (source === 'default') return '出厂默认'
  if (source === 'settings') return '后台配置'
  if (source === 'env') return '环境变量'
  return '未配置'
}

async function openConfig() {
  state.view = 'config'
  state.error = ''
  state.configLoading = !state.config
  renderConfig()
  try {
    const data = await api('/admin/api/config')
    state.config = data.config
  } catch (err) {
    state.error = err.message
  }
  state.configLoading = false
  renderConfig()
}

function renderConfig() {
  if (!token) return renderLogin()
  const cfg = state.config || {}
  const loading = Boolean(state.configLoading)
  const openBadge = cfg.registrationOpen
    ? '<span class="badge online">开放</span>'
    : '<span class="badge offline">已关闭</span>'
  const inviteBadge = cfg.inviteConfigured
    ? '<span class="badge online">已配置</span>'
    : '<span class="badge offline">未配置</span>'

  const cards = loading
    ? skeletonStats(5)
    : `<div class="stat-grid">
        ${[
          { label: '当前注册', value: openBadge, icon: 'users', hint: '关闭后所有注册一律 403' },
          { label: '开关生效来源', value: escapeHtml(sourceLabel(cfg.source)), icon: 'settings', hint: '后台配置优先，环境变量兜底', text: true },
          { label: '邀请码', value: inviteBadge, icon: 'key', hint: '服务端加密保存，不显示明文' },
          { label: '邀请码来源', value: escapeHtml(sourceLabel(cfg.inviteSource)), icon: 'shield', hint: '保存新值后旧码立即失效', text: true },
          {
            label: '环境变量兜底',
            value: `${cfg.envFallback?.allowRegistration ? '允许注册' : '不允许注册'}${cfg.envFallback?.inviteConfigured ? ' · 有邀请码' : ''}`,
            icon: 'server',
            hint: 'ALLOW_REGISTRATION / REGISTRATION_INVITE_CODE',
            text: true
          }
        ].map((card) => `
          <div class="stat">
            <div class="stat__top">
              <span class="stat__label">${card.label}</span>
              <span class="stat__icon">${icon(card.icon)}</span>
            </div>
            <div class="stat__value${card.text ? ' stat__value--text' : ''}">${card.value}</div>
            <div class="stat__hint">${card.hint}</div>
          </div>`).join('')}
      </div>`

  paint({
    active: 'config',
    crumbs: [{ label: '管理后台', nav: 'list' }, { label: '注册设置' }],
    title: '注册设置',
    subtitle: '保存后立即生效，无需重启。这里的设置优先于环境变量；关闭注册后，注册接口一律返回 403，即使带了邀请码也不能绕过。',
    body: `
      ${alertBox(state.error)}
      ${cards}
      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">注册开关与邀请码</div>
          <span class="badge no-dot info">改动会写入审计</span>
        </div>
        <div class="panel__body">
          <form id="config-form" class="speech-form" novalidate>
            <label class="speech-check" for="config-open">
              <input id="config-open" type="checkbox" name="registrationOpen" ${cfg.registrationOpen ? 'checked' : ''} />
              <span class="check-text">开放注册<span class="field-hint">关掉后所有注册一律 403，邀请码也不能绕过</span></span>
            </label>
            <div class="field">
              <label for="config-invite">设置新邀请码（留空表示不修改）</label>
              <input id="config-invite" name="inviteCode" autocomplete="off" maxlength="64"
                placeholder="${cfg.inviteConfigured ? '已配置，输入新值可覆盖' : '4–64 位字母、数字、下划线或短横线'}" />
              <span class="field-hint">保存后旧邀请码立即失效；当前版本注册只由上面的开关决定，邀请码仅保留配置供后续使用。</span>
            </div>
            <div class="error" id="config-error" role="alert"></div>
            <div class="speech-actions">
              <button type="submit" class="btn" id="config-save">保存</button>
              <button type="button" class="btn ghost" id="config-clear">清除邀请码</button>
            </div>
          </form>
        </div>
        <div class="panel__foot">邀请码只在服务端加密保存，后台与审计流水都不会显示明文。</div>
      </div>
      <div class="panel">
        <div class="panel__head"><div class="panel__title">配置优先级</div></div>
        <div class="panel__body">
          <ol class="step-list">
            <li>后台保存的开关与邀请码（本页）</li>
            <li>环境变量 <code>ALLOW_REGISTRATION</code> / <code>REGISTRATION_INVITE_CODE</code></li>
            <li>都没有时按服务端默认值处理（不允许注册）</li>
          </ol>
        </div>
      </div>`
  })

  if (loading) return

  const form = document.getElementById('config-form')
  const error = document.getElementById('config-error')
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    error.textContent = ''
    const body = { registrationOpen: form.querySelector('[name="registrationOpen"]').checked }
    const invite = form.querySelector('[name="inviteCode"]').value.trim()
    if (invite) body.inviteCode = invite
    const save = document.getElementById('config-save')
    save.disabled = true
    save.innerHTML = '<span class="btn__spinner" aria-hidden="true"></span>保存中'
    try {
      const data = await api('/admin/api/config', { method: 'PATCH', body: JSON.stringify(body) })
      state.config = data.config
      toast('注册设置已保存', 'success')
      renderConfig()
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
      save.textContent = '保存'
    }
  })

  document.getElementById('config-clear').addEventListener('click', async () => {
    const confirmed = await confirmDialog({
      title: '清除邀请码？',
      message: '清除后环境变量里的邀请码也会被覆盖，确定不再使用邀请码注册吗？',
      confirmText: '清除邀请码',
      tone: 'danger'
    })
    if (!confirmed) return
    try {
      const data = await api('/admin/api/config', {
        method: 'PATCH',
        body: JSON.stringify({ clearInviteCode: true })
      })
      state.config = data.config
      toast('邀请码已清除', 'success')
      renderConfig()
    } catch (err) {
      error.textContent = err.message
    }
  })
}

/* ---------- 备份与恢复（只读展示 /admin/api/backups；恢复仍走命令行） ---------- */

const BACKUP_COMMANDS = [
  {
    title: '立即备份（账号库 + 录音）',
    code: `cd server && npm run backup

# 容器内（镜像已包含编译后的脚本）
docker compose exec api node dist/server/scripts/backup.js`
  },
  {
    title: '恢复前先留退路',
    code: `# 停服务 → 备份当前数据目录 → 还原备份内容 → 拉起
docker compose -f server/docker-compose.yml down
cp -a data data.before-restore-$(date +%F-%H%M)
# 把备份目录里的 growup-accounts.db 与 recordings/ 复制回 data/
docker compose -f server/docker-compose.yml up -d`
  },
  {
    title: '校验备份完整性',
    code: `sqlite3 data/growup-accounts.db 'PRAGMA integrity_check;'
du -sh data/growup-accounts.db data/recordings`
  }
]

function backupStatusBanner(status) {
  if (!status) return ''
  const tone = status.status === 'failed' ? 'error' : 'success'
  const title = status.status === 'failed' ? '最近一次备份失败' : '最近一次备份成功'
  return `
    <div class="alert alert--${tone}" role="status">
      <span class="alert__icon">${icon(status.status === 'failed' ? 'alert' : 'check')}</span>
      <span>
        <strong>${title}</strong> · ${formatTime(status.at)} · 耗时 ${formatCount(status.durationMs ?? 0)} ms
        ${status.backupName ? ` · <span class="mono">${escapeHtml(status.backupName)}</span>` : ''}
        ${status.status === 'failed' && status.error ? `<br /><span class="mono">${escapeHtml(status.error)}</span>` : ''}
      </span>
    </div>`
}

function renderBackupStats(latest) {
  if (!latest) {
    return emptyState(
      '还没有成功备份记录',
      '按下方「立即备份」命令跑一次后，这里会显示最近备份的时间、大小与相对路径。',
      'archive'
    )
  }
  const cards = [
    { label: '最近成功备份', value: formatTime(latest.createdAt), icon: 'clock', hint: formatRelative(latest.createdAt), text: true },
    { label: '总大小', value: formatBytes(latest.totalBytes), icon: 'archive', hint: `账号库 + 录音` },
    { label: '账号库', value: formatBytes(latest.dbBytes), icon: 'database', hint: latest.dbFile || 'growup-accounts.db' },
    { label: '背诵录音', value: formatBytes(latest.recordingsBytes), icon: 'mic', hint: `${formatCount(latest.recordingsFiles ?? 0)} 个文件` }
  ]
  return `
    <div class="stat-grid">
      ${cards.map((card) => `
        <div class="stat">
          <div class="stat__top">
            <span class="stat__label">${card.label}</span>
            <span class="stat__icon">${icon(card.icon)}</span>
          </div>
          <div class="stat__value${card.text && String(card.value).length > 8 ? ' stat__value--text' : ''}">${card.value}</div>
          <div class="stat__hint">${escapeHtml(card.hint)}</div>
        </div>`).join('')}
    </div>
    <div class="info-grid">
      <div class="kv">
        <span class="kv__k">备份目录（相对 DATA_DIR）</span>
        <span class="kv__v mono">${escapeHtml(latest.relativePath || latest.name || '')}</span>
      </div>
      <div class="kv">
        <span class="kv__k">备份名称</span>
        <span class="kv__v mono">${escapeHtml(latest.name || '—')}</span>
      </div>
    </div>`
}

function renderBackupItems(items) {
  if (!items.length) {
    return emptyState('最近 5 次备份为空', '备份目录里还没有带清单的备份，按下方命令执行一次即可。', 'archive')
  }
  return `
    <div class="table-wrap">
      <table class="data-table data-table--backups">
        <caption class="sr-only">最近 5 次备份：时间、总大小、账号库、录音与相对路径</caption>
        <thead>
          <tr>
            <th scope="col">时间</th>
            <th scope="col" class="cell-num">总大小</th>
            <th scope="col" class="cell-num">账号库</th>
            <th scope="col" class="cell-num">录音</th>
            <th scope="col">相对路径</th>
          </tr>
        </thead>
        <tbody>
          ${items.map((item) => `
            <tr>
              <td class="cell-nowrap">${formatTime(item.createdAt)}</td>
              <td class="cell-num">${formatBytes(item.totalBytes)}</td>
              <td class="cell-num">${formatBytes(item.dbBytes)}</td>
              <td class="cell-num">${formatBytes(item.recordingsBytes)}<small class="cell-muted"> · ${formatCount(item.recordingsFiles ?? 0)} 个</small></td>
              <td class="cell-muted mono">${escapeHtml(item.relativePath || item.name || '')}</td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`
}

function renderBackup() {
  if (!token) return renderLogin()
  const data = state.backup || {}
  const latest = data.latest || null
  const items = data.items || []
  const status = data.status || null
  const loading = Boolean(state.backupLoading) && !state.backup

  paint({
    active: 'backup',
    crumbs: [{ label: '管理后台', nav: 'list' }, { label: '备份与恢复' }],
    title: '备份与恢复',
    badges: '<span class="badge no-dot muted">只读 · 恢复走命令行</span>',
    subtitle: '最近一次备份结果、最近 5 次备份与相对路径；后台不提供下载或一键恢复，恢复统一走命令行。',
    actions: `<button type="button" class="btn ghost btn--sm" id="backup-refresh" ${loading ? 'disabled' : ''}>${icon('refresh')}刷新</button>`,
    body: `
      ${alertBox(state.error)}
      ${loading
        ? `<div class="stat-grid">${Array.from({ length: 4 }, () => `
            <div class="stat">
              <span class="skeleton skeleton--sm" style="width:42%"></span>
              <span class="skeleton skeleton--lg"></span>
            </div>`).join('')}</div>`
        : backupStatusBanner(status)}

      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">最近备份
            <span class="count">${loading ? '' : latest ? formatRelative(latest.createdAt) : '暂无记录'}</span>
          </div>
          <span class="badge no-dot muted">目录 <span class="mono">${escapeHtml(data.backupsDir || 'backups')}</span></span>
        </div>
        <div class="panel__body">
          ${loading
            ? '<span class="skeleton" style="height:120px;width:100%"></span>'
            : renderBackupStats(latest)}
        </div>
        <div class="panel__foot">清单由服务端备份脚本写入，页面只读取清单与执行状态；不返回服务器绝对路径、录音文件名或任何业务内容。</div>
      </div>

      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">最近 5 次备份 <span class="count">${loading ? '' : `${formatCount(items.length)} 条`}</span></div>
        </div>
        ${loading ? '<div class="panel__body"><span class="skeleton" style="height:160px;width:100%"></span></div>' : renderBackupItems(items)}
        <div class="panel__foot">按备份时间倒序，最多 5 条；大小包含账号库与 recordings/，失败状态只看上方横幅。</div>
      </div>

      <div class="panel">
        <div class="panel__head">
          <div class="panel__title">备份对象</div>
          <span class="badge no-dot warn">两处必须一起备份</span>
        </div>
        <div class="panel__body">
          <div class="doc-grid">
            <div class="doc-card">
              <h3>${icon('database')}账号库</h3>
              <p><code>data/growup-accounts.db</code></p>
              <ul>
                <li>管理员、家庭、成员账号、设备、配对码</li>
                <li>注册开关、语音服务密钥（AES-256-GCM 加密）</li>
                <li>审计流水与诊断日志</li>
              </ul>
            </div>
            <div class="doc-card">
              <h3>${icon('mic')}背诵录音</h3>
              <p><code>data/recordings/</code></p>
              <ul>
                <li>开启「录音存档」后由服务端落盘</li>
                <li>家长端「背诵录音」直接读取</li>
                <li>每户最近 200 条 / 最多 400MB</li>
              </ul>
            </div>
            <div class="doc-card">
              <h3>${icon('shield')}不要在本页做的事</h3>
              <ul>
                <li>不做物理删除家庭 / 用户 / 设备</li>
                <li>不做下载或一键恢复：先留退路再替换文件</li>
                <li>不通过页面导出密钥或邀请码明文</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel__head"><div class="panel__title">常用命令</div></div>
        <div class="panel__body">
          ${BACKUP_COMMANDS.map((item) => `
            <div class="doc-card">
              <h3>${escapeHtml(item.title)}</h3>
              <div class="code-block">
                <button type="button" class="btn ghost btn--sm code-block__copy" data-copy-code
                  aria-label="复制：${escapeHtml(item.title)}">${icon('copy')}复制</button>
                <code>${escapeHtml(item.code)}</code>
              </div>
            </div>`).join('')}
        </div>
        <div class="panel__foot">命令中的路径按实际部署替换；生产环境建议把备份目录放在独立磁盘，并定期验证可恢复。</div>
      </div>

      <div class="panel">
        <div class="panel__head"><div class="panel__title">恢复流程（命令行）</div></div>
        <div class="panel__body">
          <ol class="step-list">
            <li>停掉中继服务，确认端口无残留连接（所有设备会暂时离线）。</li>
            <li>把当前 <code>data/</code> 整体复制一份到 <code>restore-points/</code> 作为退路。</li>
            <li>把备份目录里的 <code>growup-accounts.db</code> 与 <code>recordings/</code> 复制回 <code>data/</code>。</li>
            <li>用 <code>PRAGMA integrity_check</code> 校验数据库，再拉起服务。</li>
            <li>用管理员账号登录后台，确认家庭数、设备数与审计流水符合预期。</li>
          </ol>
        </div>
      </div>`
  })

  document.getElementById('backup-refresh')?.addEventListener('click', () => void openBackup())
  document.querySelectorAll('[data-copy-code]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.parentElement.querySelector('code')?.textContent || ''
      try {
        await navigator.clipboard.writeText(text)
        toast('命令已复制', 'success', 2200)
      } catch {
        toast('浏览器未允许访问剪贴板，请手动选择复制', 'warn')
      }
    })
  })
}

async function openBackup() {
  state.view = 'backup'
  state.error = ''
  state.backupLoading = !state.backup
  renderBackup()
  try {
    state.backup = await api('/admin/api/backups')
  } catch (err) {
    state.error = err.message
  }
  state.backupLoading = false
  renderBackup()
  if (state.error) toast(state.error, 'error')
}

/* ---------- 修改管理员密码 ---------- */

function openPasswordDialog() {
  const existing = document.getElementById('password-mask')
  if (existing) existing.remove()

  const mask = document.createElement('div')
  mask.id = 'password-mask'
  mask.className = 'modal-mask'
  mask.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="password-title">
      <div class="modal__head">
        <div>
          <h2 class="modal__title" id="password-title">修改管理员密码</h2>
          <div class="modal__sub">改完会立即作废其他浏览器上的旧登录，当前浏览器自动换发新会话。</div>
        </div>
        <button type="button" class="modal-close" id="password-close" aria-label="关闭">×</button>
      </div>
      <form id="password-form">
        <div class="modal__body">
          <div class="field">
            <label for="password-current">当前密码</label>
            <input id="password-current" name="currentPassword" type="password" autocomplete="current-password" required />
          </div>
          <div class="field">
            <label for="password-new">新密码（至少 12 位）</label>
            <input id="password-new" name="newPassword" type="password" autocomplete="new-password" required />
          </div>
          <div class="field">
            <label for="password-confirm">再次输入新密码</label>
            <input id="password-confirm" name="confirmPassword" type="password" autocomplete="new-password" required />
          </div>
          <div class="error" id="password-error" role="alert"></div>
        </div>
        <div class="modal__foot">
          <button type="button" class="btn ghost" id="password-cancel">取消</button>
          <button type="submit" class="btn" id="password-save">保存</button>
        </div>
      </form>
    </div>`
  document.body.appendChild(mask)

  let closed = false
  const a11y = attachDialogA11y(mask, () => close())
  const close = () => {
    if (closed) return
    closed = true
    a11y.onClose()
    mask.remove()
  }

  const error = mask.querySelector('#password-error')
  mask.querySelector('#password-close').addEventListener('click', close)
  mask.querySelector('#password-cancel').addEventListener('click', close)
  mask.addEventListener('click', (event) => {
    if (event.target === mask) close()
  })
  mask.querySelector('#password-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    const values = {}
    for (const name of ['currentPassword', 'newPassword', 'confirmPassword']) {
      values[name] = mask.querySelector(`[name="${name}"]`).value
    }
    if (values.newPassword.length < 12) {
      error.textContent = '新密码至少 12 位'
      mask.querySelector('[name="newPassword"]').focus()
      return
    }
    if (values.newPassword !== values.confirmPassword) {
      error.textContent = '两次输入的新密码不一致'
      mask.querySelector('[name="confirmPassword"]').focus()
      return
    }
    if (values.newPassword === values.currentPassword) {
      error.textContent = '新密码不能与当前密码相同'
      mask.querySelector('[name="newPassword"]').focus()
      return
    }
    const save = mask.querySelector('#password-save')
    save.disabled = true
    save.innerHTML = '<span class="btn__spinner" aria-hidden="true"></span>保存中'
    error.textContent = ''
    try {
      const data = await api('/admin/api/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: values.currentPassword,
          newPassword: values.newPassword
        })
      })
      setToken(data.token)
      close()
      toast('密码已修改，其他浏览器上的旧登录已失效', 'success')
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
      save.textContent = '保存'
    }
  })
  setTimeout(() => mask.querySelector('input')?.focus(), 0)
}

/* ---------- 启动 ---------- */

/* 指标页的图形随视口切换（宽屏 SVG 柱状 / 窄屏 CSS 条形） */
window.addEventListener('resize', () => {
  if (state.view !== 'metrics' || !state.metrics) return
  clearTimeout(metricsResizeTimer)
  metricsResizeTimer = setTimeout(() => {
    metricsResizeTimer = null
    if (state.view !== 'metrics' || !state.metrics) return
    if (!document.getElementById('metrics-rows')) return
    renderMetrics()
  }, 180)
})

;(async function init() {
  if (!token) return renderLogin()
  renderFamiliesPage({ loading: true })
  try {
    const me = await api('/admin/api/me')
    state.admin = me.admin || null
    await loadHome()
  } catch (err) {
    setToken('')
    state.admin = null
    state.error = err.message || '未登录或会话已过期'
    renderLogin()
  }
})()
