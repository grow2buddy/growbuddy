/* GrowBuddy 管理后台（只读查询 + 信息编辑）原生实现，无构建链 */
'use strict'

const app = document.getElementById('app')
let token = sessionStorage.getItem('gb_admin_token') || ''
let state = {
  view: 'list',
  overview: null,
  families: [],
  total: 0,
  page: 1,
  pageSize: 20,
  q: '',
  detail: null,
  error: '',
  config: null,
  metrics: null,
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
  diag: { items: [], total: 0, page: 1, pageSize: 20, familyId: '' }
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
    state.view = 'list'
    state.error = data.error || '未登录或会话已过期'
    throw new Error(state.error)
  }
  if (!res.ok) throw new Error(data.error || `请求失败 ${res.status}`)
  return data
}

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

/* ---------- 顶部导航（各页共用） ---------- */
const NAV_ITEMS = [
  ['list', '家庭列表'],
  ['config', '注册设置'],
  ['actions', '审计流水'],
  ['metrics', '指标'],
  ['speech', '语音评测'],
  ['voice', '语音对话'],
  ['diagnostics', '诊断日志']
]

function topbar(title) {
  return `
    <div class="topbar">
      <h1>${escapeHtml(title)}</h1>
      <div class="nav-actions">
        ${NAV_ITEMS.map(([key, label]) => `<button class="btn ghost" data-nav="${key}">${label}</button>`).join('')}
        <button class="btn ghost" id="change-password">修改密码</button>
        <button class="btn ghost" id="logout">退出登录</button>
      </div>
    </div>`
}

function navigate(view) {
  if (view === 'list') return loadHome()
  if (view === 'config') return openConfig()
  if (view === 'actions') return openActions()
  if (view === 'metrics') return openMetrics()
  if (view === 'speech') return openSpeech()
  if (view === 'voice') return openVoice()
  if (view === 'diagnostics') {
    state.view = 'diagnostics'
    return refreshDiagnostics()
  }
  return loadHome()
}

function bindTopbar() {
  document.querySelectorAll('[data-nav]').forEach((button) => {
    button.addEventListener('click', () => void navigate(button.dataset.nav))
  })
  const logout = document.getElementById('logout')
  if (logout) {
    logout.addEventListener('click', async () => {
      try { await api('/admin/api/logout', { method: 'POST' }) } catch { /* 忽略 */ }
      setToken('')
      renderLogin()
    })
  }
  const password = document.getElementById('change-password')
  if (password) password.addEventListener('click', openPasswordDialog)
}

/* ---------- 登录 ---------- */
function renderLogin() {
  app.innerHTML = `
    <div class="login-wrap">
      <div class="login-card">
        <h1>GrowBuddy 管理后台</h1>
        <p>登录成功后，此浏览器 180 天内免登录</p>
        <form id="login-form">
          <label>邮箱</label>
          <input id="email" type="email" autocomplete="username" required />
          <label>密码</label>
          <input id="password" type="password" autocomplete="current-password" required />
          <div class="error" id="login-error">${escapeHtml(state.error)}</div>
          <button class="btn block" type="submit">登录</button>
        </form>
      </div>
    </div>`
  document.getElementById('login-form').addEventListener('submit', async (event) => {
    event.preventDefault()
    state.error = ''
    try {
      const body = {
        email: document.getElementById('email').value,
        password: document.getElementById('password').value
      }
      const data = await api('/admin/api/login', { method: 'POST', body: JSON.stringify(body) })
      setToken(data.token)
      state.error = ''
      await loadHome()
    } catch (err) {
      state.error = err.message
      renderLogin()
    }
  })
}

/* ---------- 概览与列表 ---------- */
async function loadHome() {
  state.view = 'list'
  await Promise.all([loadOverview(), loadFamilies()])
  renderMain()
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

/* ---------- 诊断日志 ---------- */

async function loadDiagnostics() {
  const diag = state.diag
  const params = new URLSearchParams({ page: String(diag.page), pageSize: String(diag.pageSize) })
  if (diag.familyId) params.set('familyId', diag.familyId)
  const data = await api(`/admin/api/diagnostics/logs?${params}`)
  diag.items = data.items || []
  diag.total = data.total || 0
}

function levelBadge(level) {
  const map = { info: 'info', warn: 'warn', error: 'error' }
  const label = { info: '信息', warn: '警告', error: '错误' }
  const cls = map[level] || 'info'
  return `<span class="badge diag-${cls}">${label[cls] || level}</span>`
}

function familyName(familyId) {
  const found = state.families.find((f) => f.id === familyId)
  return found ? found.name : '—'
}

function renderDiagnostics() {
  if (!token) return renderLogin()
  const diag = state.diag
  const familyOptions = [
    '<option value="">全部家庭</option>',
    ...state.families.map(
      (f) => `<option value="${escapeHtml(f.id)}" ${f.id === diag.familyId ? 'selected' : ''}>${escapeHtml(f.name)}</option>`
    )
  ].join('')

  app.innerHTML = `
    <div class="container">
      ${topbar('诊断日志')}
      <div class="panel">
        <div class="toolbar">
          <select id="diag-family" class="diag-select">${familyOptions}</select>
          <button class="btn" id="diag-refresh">刷新</button>
          <span class="muted">手机 / 平板端临时上报的同步、兑换与报错日志，保留 14 天</span>
        </div>
        <table>
          <thead>
            <tr><th>时间</th><th>家庭</th><th>设备</th><th>平台 / 版本</th><th>级别</th><th>主题</th><th>消息</th><th>附加信息</th></tr>
          </thead>
          <tbody id="diag-rows"></tbody>
        </table>
        <div class="pager">
          <span class="muted" id="diag-count"></span>
          <button class="btn ghost" id="diag-prev">上一页</button>
          <button class="btn ghost" id="diag-next">下一页</button>
        </div>
      </div>
    </div>`

  bindTopbar()
  document.getElementById('diag-refresh').addEventListener('click', () => void refreshDiagnostics())
  document.getElementById('diag-family').addEventListener('change', (e) => {
    diag.familyId = e.target.value
    diag.page = 1
    void refreshDiagnostics()
  })
  document.getElementById('diag-prev').addEventListener('click', () => {
    if (diag.page > 1) { diag.page -= 1; void refreshDiagnostics() }
  })
  document.getElementById('diag-next').addEventListener('click', () => {
    if (diag.page * diag.pageSize < diag.total) { diag.page += 1; void refreshDiagnostics() }
  })

  const tbody = document.getElementById('diag-rows')
  if (!diag.items.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty">暂无诊断日志</td></tr>`
  } else {
    tbody.innerHTML = diag.items.map((log) => `
      <tr>
        <td class="muted small">${formatTime(log.created_at)}</td>
        <td>${escapeHtml(familyName(log.family_id))}</td>
        <td>${escapeHtml(log.device_name || '—')}</td>
        <td>${escapeHtml(platformLabel(log.platform))} ${versionText(log.app_version)}</td>
        <td>${levelBadge(log.level)}</td>
        <td>${escapeHtml(log.topic || '—')}</td>
        <td>${escapeHtml(log.message)}</td>
        <td class="muted small diag-extra">${log.extra ? `<details><summary>查看</summary><pre>${escapeHtml(log.extra)}</pre></details>` : '—'}</td>
      </tr>`).join('')
  }
  document.getElementById('diag-count').textContent = `共 ${diag.total} 条`
}

async function refreshDiagnostics() {
  await loadDiagnostics()
  renderDiagnostics()
}

function renderMain() {
  if (!token) return renderLogin()
  const s = state.overview || {}
  const cards = [
    { label: '家庭数', value: s.families ?? '—' },
    { label: '账号数', value: s.users ?? '—' },
    { label: '设备数', value: s.devices ?? '—' },
    { label: '在线家庭', value: s.onlineFamilies ?? '—' },
    { label: '在线设备', value: s.onlineDevices ?? '—' }
  ]

  app.innerHTML = `
    <div class="container">
      ${topbar('GrowBuddy 管理后台')}
      <div class="cards">
        ${cards.map((c) => `<div class="card"><div class="label">${c.label}</div><div class="value">${c.value}</div></div>`).join('')}
      </div>
      <div class="panel">
        <div class="toolbar">
          <input id="search" placeholder="搜索家庭名称或邮箱" value="${escapeHtml(state.q)}" />
          <button class="btn" id="search-btn">搜索</button>
          <span class="muted">注册开放：${s.registrationOpen ? '是' : '否'}</span>
        </div>
        <table>
          <thead>
            <tr><th>家庭</th><th>主账号</th><th>设备</th><th>电脑状态</th><th>创建时间</th></tr>
          </thead>
          <tbody id="rows"></tbody>
        </table>
        <div class="pager">
          <span class="muted" id="count"></span>
          <button class="btn ghost" id="prev">上一页</button>
          <button class="btn ghost" id="next">下一页</button>
        </div>
      </div>
    </div>`

  bindTopbar()

  document.getElementById('search-btn').addEventListener('click', () => {
    state.q = document.getElementById('search').value.trim()
    state.page = 1
    refresh()
  })
  document.getElementById('search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('search-btn').click()
  })
  document.getElementById('prev').addEventListener('click', () => {
    if (state.page > 1) { state.page -= 1; refresh() }
  })
  document.getElementById('next').addEventListener('click', () => {
    if (state.page * state.pageSize < state.total) { state.page += 1; refresh() }
  })

  const tbody = document.getElementById('rows')
  if (!state.families.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty">暂无家庭</td></tr>`
  } else {
    tbody.innerHTML = state.families.map((f) => `
      <tr class="clickable" data-id="${escapeHtml(f.id)}">
        <td>${escapeHtml(f.name)}</td>
        <td>${escapeHtml(f.ownerEmail || '—')}</td>
        <td>${f.deviceCount}</td>
        <td><span class="badge ${f.online ? 'online' : 'offline'}">${f.online ? '在线' : '离线'}</span></td>
        <td>${formatTime(f.createdAt)}</td>
      </tr>`).join('')
    tbody.querySelectorAll('tr[data-id]').forEach((row) => {
      row.addEventListener('click', () => openDetail(row.dataset.id))
    })
  }
  document.getElementById('count').textContent = `共 ${state.total} 个家庭`
}

async function refresh() {
  await Promise.all([loadOverview(), loadFamilies()])
  renderMain()
}

/* ---------- 详情 ---------- */
async function openDetail(id) {
  try {
    const data = await api(`/admin/api/families/${id}`)
    state.detail = data.family
    state.view = 'detail'
    renderDetail()
  } catch (err) {
    state.error = err.message
    renderMain()
  }
}

async function refreshDetail() {
  if (!state.detail) return
  try {
    const data = await api(`/admin/api/families/${state.detail.id}`)
    state.detail = data.family
    renderDetail()
  } catch (err) {
    state.error = err.message
  }
}

function renderDetail() {
  const f = state.detail
  if (!f) return renderMain()
  const onlineCount = f.devices.filter((d) => d.online).length
  const ownerId = f.owner ? f.owner.id : ''

  app.innerHTML = `
    <div class="container">
      <div class="detail-head">
        <span class="back" id="back">← 返回列表</span>
        <div class="detail-actions">
          <span class="badge ${f.online ? 'online' : 'offline'}">电脑${f.online ? '在线' : '离线'}</span>
          <button class="btn ghost" id="kick-family">断开连接</button>
          <button class="btn ghost" id="refresh">刷新状态</button>
        </div>
      </div>
      <div class="panel">
        <div class="info-row">
          <h2>${escapeHtml(f.name)}</h2>
          <button class="link" id="edit-family">修改名称</button>
        </div>
        <div class="muted">家庭 ID：${escapeHtml(f.id)}</div>
        <div class="info-row">
          <span class="muted">主账号：${escapeHtml(f.owner?.email || '—')}</span>
          ${f.owner ? '<button class="link" id="edit-owner">修改邮箱</button>' : ''}
        </div>
        <div class="muted">创建时间：${formatTime(f.createdAt)}</div>
        <div class="muted">设备在线：${onlineCount} / ${f.devices.length}</div>

        <div class="section-title">设备（${f.devices.length}）</div>
        <table class="devices">
          <thead>
            <tr>
              <th>名称</th><th>类型</th><th>状态</th><th>版本</th><th>平台</th>
              <th>最近活跃</th><th>最近 IP</th><th>令牌前缀</th><th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${f.devices.map((d) => `
              <tr>
                <td>
                  ${escapeHtml(d.name)}
                  ${d.primary ? '<span class="badge primary">主电脑</span>' : ''}
                </td>
                <td><span class="badge ${d.kind}">${kindLabel(d.kind)}</span></td>
                <td>
                  ${d.revoked
                    ? '<span class="badge offline">已撤销</span>'
                    : `<span class="badge ${d.online ? 'online' : 'offline'}">${d.online ? '在线' : '离线'}</span>`}
                  ${d.connectedAt ? `<div class="muted small">连接于 ${formatTime(d.connectedAt)}</div>` : ''}
                </td>
                <td>${versionText(d.appVersion)}</td>
                <td>${escapeHtml(platformLabel(d.platform))}</td>
                <td>${formatTime(d.lastSeenAt)}</td>
                <td class="muted">${escapeHtml(d.lastIp || '—')}</td>
                <td class="muted">${escapeHtml(d.tokenHashPrefix)}</td>
                <td class="device-ops">
                  <button class="link" data-edit-device="${escapeHtml(d.id)}">改名</button>
                  ${d.revoked ? '' : `<button class="link danger" data-revoke-device="${escapeHtml(d.id)}">吊销</button>`}
                </td>
              </tr>`).join('') || '<tr><td colspan="9" class="empty">暂无设备</td></tr>'}
          </tbody>
        </table>
        <div class="muted small">手机 / 平板最近 5 分钟内有同步记为在线；电脑以 WebSocket 连接为准。版本与平台由客户端上报。</div>

        <div class="section-title">有效配对码（${f.activePairingCodes.length}）</div>
        ${f.activePairingCodes.length
          ? `<table><thead><tr><th>配对码（掩码）</th><th>用途</th><th>过期时间</th><th>失败次数</th></tr></thead><tbody>
              ${f.activePairingCodes.map((c) => `
                <tr><td>${escapeHtml(c.code)}</td><td>${escapeHtml(c.deviceKind)}</td>
                <td>${formatTime(c.expiresAt)}</td><td>${c.attempts}</td></tr>`).join('')}
            </tbody></table>
            <div class="muted small">为安全起见后台只显示后 4 位，完整配对码只在生成它的电脑上显示一次。</div>`
          : '<div class="empty">暂无有效配对码</div>'}
      </div>
    </div>`

  document.getElementById('back').addEventListener('click', () => {
    state.view = 'list'
    renderMain()
  })
  document.getElementById('refresh').addEventListener('click', () => void refreshDetail())
  document.getElementById('kick-family').addEventListener('click', () => void kickFamily(f))

  document.getElementById('edit-family').addEventListener('click', () => {
    openEditor({
      title: '修改家庭名称',
      fields: [{ name: 'name', label: '家庭名称', value: f.name, placeholder: '最多 40 个字符' }],
      onSubmit: async (values) => {
        await api(`/admin/api/families/${encodeURIComponent(f.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: values.name })
        })
      },
      after: refreshDetail
    })
  })

  if (f.owner) {
    document.getElementById('edit-owner').addEventListener('click', () => {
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
        after: refreshDetail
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
        after: refreshDetail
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
  const confirmed = window.confirm(
    `仅断开「${family.name}」当前的电脑连接，客户端会自动重连，不会删除账号或数据。确定吗？`
  )
  if (!confirmed) return
  try {
    const data = await api(`/admin/api/families/${encodeURIComponent(family.id)}/kick`, {
      method: 'POST',
      body: JSON.stringify({})
    })
    window.alert(data.kicked ? '已断开当前连接，客户端会自动重连。' : '该家庭当前没有在线的电脑连接。')
    await refreshDetail()
  } catch (err) {
    window.alert(err.message)
  }
}

async function revokeDevice(family, device) {
  const payload = {}
  if (device.primary) {
    const typed = window.prompt(
      `「${device.name}」是这个家庭的主电脑。吊销后它需要重新登录，孩子端会立即断线。\n请输入家庭名称「${family.name}」确认：`
    )
    if (typed === null) return
    if (typed.trim() !== family.name) {
      window.alert('家庭名称不一致，已取消')
      return
    }
    payload.confirmFamilyName = typed.trim()
  } else if (!window.confirm(`吊销「${device.name}」后，该设备需要重新登录或配对，确定吗？`)) {
    return
  }
  try {
    const data = await api(`/admin/api/devices/${encodeURIComponent(device.id)}/revoke`, {
      method: 'POST',
      body: JSON.stringify(payload)
    })
    if (data.disconnected) window.alert('设备已吊销，在线连接已断开。')
    await refreshDetail()
  } catch (err) {
    window.alert(err.message)
  }
}

/* ---------- 编辑弹窗 ---------- */
function openEditor({ title, hint, fields, onSubmit, after }) {
  const existing = document.getElementById('editor-mask')
  if (existing) existing.remove()

  const mask = document.createElement('div')
  mask.id = 'editor-mask'
  mask.className = 'modal-mask'
  mask.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head">
        <h3>${escapeHtml(title)}</h3>
        <button class="modal-close" id="editor-close" aria-label="关闭">×</button>
      </div>
      ${hint ? `<div class="muted">${escapeHtml(hint)}</div>` : ''}
      <form id="editor-form">
        ${fields.map((field) => `
          <label>${escapeHtml(field.label)}</label>
          <input name="${escapeHtml(field.name)}" type="${escapeHtml(field.type || 'text')}"
            value="${escapeHtml(field.value ?? '')}" placeholder="${escapeHtml(field.placeholder || '')}"
            ${field.type === 'email' ? 'autocomplete="email"' : 'maxlength="40"'} required />
        `).join('')}
        <div class="error" id="editor-error"></div>
        <div class="modal-actions">
          <button type="button" class="btn ghost" id="editor-cancel">取消</button>
          <button type="submit" class="btn" id="editor-save">保存</button>
        </div>
      </form>
    </div>`
  document.body.appendChild(mask)

  const close = () => mask.remove()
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
      return
    }
    save.disabled = true
    error.textContent = ''
    try {
      await onSubmit(values)
      close()
      if (after) await after()
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
    }
  })
  setTimeout(() => mask.querySelector('input')?.focus(), 0)
}

/* ---------- 语音评测（腾讯云智聆 SOE） ---------- */

async function openSpeech() {
  state.view = 'speech'
  state.speech = state.speech || null
  try {
    const data = await api('/admin/api/speech')
    state.speech = data.config
  } catch (err) {
    state.error = err.message
  }
  renderSpeech()
}

function renderSpeech() {
  if (!token) return renderLogin()
  const cfg = state.speech || {}
  const statusBadge = cfg.configured
    ? `<span class="badge online">已配置</span>`
    : `<span class="badge offline">未配置</span>`
  const enabledBadge = cfg.enabled
    ? `<span class="badge online">已启用</span>`
    : `<span class="badge offline">未启用</span>`
  const sourceText =
    cfg.source === 'settings'
      ? '后台填写'
      : cfg.source === 'env'
        ? '环境变量'
        : '未填写'

  app.innerHTML = `
    <div class="container">
      ${topbar('语音评测 · 古诗脱稿背诵')}
      <div class="cards">
        <div class="card"><div class="label">密钥状态</div><div class="value">${statusBadge}</div></div>
        <div class="card"><div class="label">自动测评</div><div class="value">${enabledBadge}</div></div>
        <div class="card"><div class="label">密钥来源</div><div class="value small">${escapeHtml(sourceText)}</div></div>
        <div class="card"><div class="label">SecretId</div><div class="value small">${escapeHtml(cfg.secretIdMasked || '—')}</div></div>
        <div class="card"><div class="label">过关分数</div><div class="value">${cfg.passScore ?? '—'}</div></div>
        <div class="card"><div class="label">录音存档</div><div class="value">${cfg.archive !== false ? '已开启' : '已关闭'}</div></div>
      </div>
      <div class="panel">
        <p class="muted">
          腾讯云「智聆口语评测」的密钥只保存在服务端（AES 加密入库），电脑端与手机 / 平板只调用本站接口，不会下发到客户端。
          修改后立刻生效，无需重启。
        </p>
        <form id="speech-form" class="speech-form">
          <label>SecretId</label>
          <input name="secretId" autocomplete="off" placeholder="${cfg.secretIdMasked ? `已配置 ${escapeHtml(cfg.secretIdMasked)}，留空表示不修改` : 'AKID 开头'}" />
          <label>SecretKey</label>
          <input name="secretKey" type="password" autocomplete="new-password" placeholder="${cfg.hasSecretKey ? '已配置，留空表示不修改' : '与 SecretId 配对'}" />
          <label>AppID（控制台 API 密钥页面里的账号 AppID，必填）</label>
          <input name="appId" value="${escapeHtml(cfg.appId || '')}" autocomplete="off" />
          <div class="speech-grid">
            <div>
              <label>苛刻指数（1.0 宽松 – 4.0 严格）</label>
              <input name="scoreCoeff" type="number" step="0.1" min="1" max="4" value="${cfg.scoreCoeff ?? 1.4}" />
            </div>
            <div>
              <label>过关分数</label>
              <input name="passScore" type="number" min="0" max="100" value="${cfg.passScore ?? 90}" />
            </div>
            <div>
              <label>单次录音上限（秒）</label>
              <input name="maxSeconds" type="number" min="5" max="120" value="${cfg.maxSeconds ?? 90}" />
            </div>
          </div>
          <label class="speech-check">
            <input type="checkbox" name="enabled" ${cfg.enabled ? 'checked' : ''} />
            开启古诗自动测评（孩子背完自动打分，默认开启）
          </label>
          <label class="speech-check">
            <input type="checkbox" name="archive" ${cfg.archive !== false ? 'checked' : ''} />
            存档孩子的背诵录音（家长在「背诵录音」里可以回听，每户留最近 200 条 / 最多 400MB）
          </label>
          <div class="error" id="speech-error"></div>
          <div class="speech-actions">
            <button class="btn" type="submit" id="speech-save">保存</button>
            <button class="btn ghost" type="button" id="speech-clear">清除后台密钥</button>
          </div>
        </form>
      </div>
    </div>`

  bindTopbar()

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
    try {
      const data = await api('/admin/api/speech', { method: 'PATCH', body: JSON.stringify(body) })
      state.speech = data.config
      renderSpeech()
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
    }
  })

  document.getElementById('speech-clear').addEventListener('click', async () => {
    if (!window.confirm('清除后会自动退回环境变量里的配置（如果有），确定清除后台密钥吗？')) return
    try {
      const data = await api('/admin/api/speech', {
        method: 'PATCH',
        body: JSON.stringify({ clearKeys: true })
      })
      state.speech = data.config
      renderSpeech()
    } catch (err) {
      error.textContent = err.message
    }
  })
}

/* ---------- 语音对话（小芽）：腾讯云 ASR / TTS ---------- */

async function openVoice() {
  state.view = 'voice'
  state.voice = state.voice || null
  try {
    const data = await api('/admin/api/voice')
    state.voice = data.config
  } catch (err) {
    state.error = err.message
  }
  renderVoice()
}

function renderVoice() {
  if (!token) return renderLogin()
  const cfg = state.voice || {}
  const statusBadge = cfg.configured
    ? `<span class="badge online">已配置</span>`
    : `<span class="badge offline">未配置</span>`
  const enabledBadge = cfg.enabled
    ? `<span class="badge online">已启用</span>`
    : `<span class="badge offline">未启用</span>`
  const sourceText =
    cfg.source === 'settings'
      ? '后台填写'
      : cfg.source === 'speech-settings'
        ? '复用语音评测密钥'
        : cfg.source === 'env'
          ? '环境变量'
          : '未填写'

  app.innerHTML = `
    <div class="container">
      ${topbar('语音对话 · 小芽')}
      <div class="cards">
        <div class="card"><div class="label">密钥状态</div><div class="value">${statusBadge}</div></div>
        <div class="card"><div class="label">语音对话</div><div class="value">${enabledBadge}</div></div>
        <div class="card"><div class="label">密钥来源</div><div class="value small">${escapeHtml(sourceText)}</div></div>
        <div class="card"><div class="label">识别引擎</div><div class="value small">${escapeHtml(cfg.asrEngine || '—')}</div></div>
        <div class="card"><div class="label">音色</div><div class="value small">${cfg.ttsVoiceType ?? '—'}</div></div>
        <div class="card"><div class="label">限流</div><div class="value small">${cfg.ratePerMinute ?? '—'} 次/分钟</div></div>
      </div>
      <div class="panel">
        <p class="muted">
          终端按住说话 → 电脑端把录音转给本站 → 腾讯云「一句话识别」出文字 → 电脑端生成回应 → 本站「语音合成」出音频。
          密钥只在服务端加密保存，终端和电脑端都拿不到；与「语音评测」各用各的配置，互不影响。
        </p>
        <form id="voice-form" class="speech-form">
          <label>SecretId</label>
          <input name="secretId" autocomplete="off" placeholder="${cfg.secretIdMasked ? `已配置 ${escapeHtml(cfg.secretIdMasked)}，留空表示不修改` : 'AKID 开头（留空则复用语音评测那套）'}" />
          <label>SecretKey</label>
          <input name="secretKey" type="password" autocomplete="new-password" placeholder="${cfg.hasSecretKey ? '已配置，留空表示不修改' : '与 SecretId 配对'}" />
          <label>AppID（控制台账号 AppID，一句话识别必填）</label>
          <input name="appId" value="${escapeHtml(cfg.appId || '')}" autocomplete="off" />
          <div class="speech-grid">
            <div>
              <label>识别引擎</label>
              <input name="asrEngine" value="${escapeHtml(cfg.asrEngine || '16k_zh')}" autocomplete="off" />
            </div>
            <div>
              <label>一句话识别上限（秒）</label>
              <input name="asrMaxSeconds" type="number" min="5" max="60" value="${cfg.asrMaxSeconds ?? 55}" />
            </div>
            <div>
              <label>音色编号</label>
              <input name="ttsVoiceType" type="number" min="1" value="${cfg.ttsVoiceType ?? 502007}" />
            </div>
            <div>
              <label>合成采样率</label>
              <select name="ttsSampleRate">
                <option value="16000" ${Number(cfg.ttsSampleRate) === 16000 ? 'selected' : ''}>16000（与终端一致，推荐）</option>
                <option value="24000" ${Number(cfg.ttsSampleRate) === 24000 ? 'selected' : ''}>24000（电脑端会重采样）</option>
              </select>
            </div>
            <div>
              <label>语速（-2 慢 – 2 快）</label>
              <input name="ttsSpeed" type="number" step="0.1" min="-2" max="2" value="${cfg.ttsSpeed ?? -0.2}" />
            </div>
            <div>
              <label>音量（-10 – 10）</label>
              <input name="ttsVolume" type="number" min="-10" max="10" value="${cfg.ttsVolume ?? 0}" />
            </div>
            <div>
              <label>每设备每分钟上限</label>
              <input name="ratePerMinute" type="number" min="1" max="120" value="${cfg.ratePerMinute ?? 20}" />
            </div>
          </div>
          <label class="speech-check">
            <input type="checkbox" name="enabled" ${cfg.enabled ? 'checked' : ''} />
            开启语音对话（关掉后终端会提示「电脑端未在线」）
          </label>
          <label class="speech-check">
            <input type="checkbox" name="cache" ${cfg.cache !== false ? 'checked' : ''} />
            缓存固定话术音频（打卡成功、倒计时到点这类句子不重复计费）
          </label>
          <label class="speech-check">
            <input type="checkbox" name="moderation" ${cfg.moderation ? 'checked' : ''} />
            回应文本过内容安全（多一次调用，慢一点）
          </label>
          <div class="error" id="voice-error"></div>
          <div class="speech-actions">
            <button class="btn" type="submit" id="voice-save">保存</button>
            <button class="btn ghost" type="button" id="voice-clear">清除后台密钥</button>
          </div>
        </form>
      </div>
    </div>`

  bindTopbar()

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
    try {
      const data = await api('/admin/api/voice', { method: 'PATCH', body: JSON.stringify(body) })
      state.voice = data.config
      renderVoice()
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
    }
  })

  document.getElementById('voice-clear').addEventListener('click', async () => {
    if (!window.confirm('清除后语音对话会改用语音评测的密钥或环境变量，确定清除后台这套吗？')) return
    try {
      const data = await api('/admin/api/voice', {
        method: 'PATCH',
        body: JSON.stringify({ clearKeys: true })
      })
      state.voice = data.config
      renderVoice()
    } catch (err) {
      error.textContent = err.message
    }
  })
}

/* ---------- 注册设置 ---------- */

function sourceLabel(source) {
  if (source === 'settings') return '后台配置'
  if (source === 'env') return '环境变量'
  return '未配置'
}

async function openConfig() {
  state.view = 'config'
  try {
    const data = await api('/admin/api/config')
    state.config = data.config
  } catch (err) {
    state.error = err.message
  }
  renderConfig()
}

function renderConfig() {
  if (!token) return renderLogin()
  const cfg = state.config || {}
  const openBadge = cfg.registrationOpen
    ? '<span class="badge online">开放</span>'
    : '<span class="badge offline">已关闭</span>'
  const inviteBadge = cfg.inviteConfigured
    ? '<span class="badge online">已配置</span>'
    : '<span class="badge offline">未配置</span>'

  app.innerHTML = `
    <div class="container">
      ${topbar('注册设置')}
      <div class="cards">
        <div class="card"><div class="label">当前注册</div><div class="value">${openBadge}</div></div>
        <div class="card"><div class="label">开关生效来源</div><div class="value small">${escapeHtml(sourceLabel(cfg.source))}</div></div>
        <div class="card"><div class="label">邀请码</div><div class="value">${inviteBadge}</div></div>
        <div class="card"><div class="label">邀请码来源</div><div class="value small">${escapeHtml(sourceLabel(cfg.inviteSource))}</div></div>
        <div class="card"><div class="label">环境变量兜底</div><div class="value small">${cfg.envFallback?.allowRegistration ? '允许注册' : '不允许注册'}${cfg.envFallback?.inviteConfigured ? ' · 有邀请码' : ''}</div></div>
      </div>
      <div class="panel">
        <p class="muted">
          保存后立即生效，无需重启。这里的设置优先于环境变量 <code>ALLOW_REGISTRATION</code> /
          <code>REGISTRATION_INVITE_CODE</code>；关闭注册且未配置邀请码时，<code>POST /v1/auth/register</code> 会直接返回 403。
          邀请码只在服务端加密保存，后台与审计流水都不会显示明文。
        </p>
        <form id="config-form" class="speech-form">
          <label class="speech-check">
            <input type="checkbox" name="registrationOpen" ${cfg.registrationOpen ? 'checked' : ''} />
            开放注册（关掉后所有注册一律 403，邀请码也不能绕过）
          </label>
          <label>设置新邀请码（留空表示不修改）</label>
          <input name="inviteCode" autocomplete="off" maxlength="64" placeholder="${cfg.inviteConfigured ? '已配置，输入新值可覆盖' : '4–64 位字母、数字、下划线或短横线'}" />
          <div class="muted small">保存后旧邀请码立即失效；当前版本注册只由上面的开关决定，邀请码仅保留配置供后续使用。</div>
          <div class="error" id="config-error"></div>
          <div class="speech-actions">
            <button class="btn" type="submit" id="config-save">保存</button>
            <button class="btn ghost" type="button" id="config-clear">清除邀请码</button>
          </div>
        </form>
      </div>
    </div>`

  bindTopbar()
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
    try {
      const data = await api('/admin/api/config', { method: 'PATCH', body: JSON.stringify(body) })
      state.config = data.config
      renderConfig()
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
    }
  })

  document.getElementById('config-clear').addEventListener('click', async () => {
    if (!window.confirm('清除后环境变量里的邀请码也会被覆盖，确定不再使用邀请码注册吗？')) return
    try {
      const data = await api('/admin/api/config', {
        method: 'PATCH',
        body: JSON.stringify({ clearInviteCode: true })
      })
      state.config = data.config
      renderConfig()
    } catch (err) {
      error.textContent = err.message
    }
  })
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

function actionLabel(action) {
  return ACTION_LABELS[action] ? `${ACTION_LABELS[action]}（${action}）` : action
}

async function openActions() {
  state.view = 'actions'
  try {
    await loadActions()
  } catch (err) {
    state.error = err.message
  }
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

function renderActions() {
  if (!token) return renderLogin()
  const actions = state.actions
  const options = [
    '<option value="">全部动作</option>',
    ...actions.actionNames.map(
      (name) => `<option value="${escapeHtml(name)}" ${name === actions.action ? 'selected' : ''}>${escapeHtml(actionLabel(name))}</option>`
    )
  ].join('')

  app.innerHTML = `
    <div class="container">
      ${topbar('审计流水')}
      <div class="panel">
        <div class="toolbar audit-toolbar">
          <select id="audit-action" class="diag-select">${options}</select>
          <input id="audit-admin" placeholder="管理员邮箱或 ID" value="${escapeHtml(actions.admin)}" />
          <select id="audit-target-type" class="diag-select">
            <option value="">全部对象类型</option>
            ${['admin', 'family', 'device', 'config', 'setting']
              .map((type) => `<option value="${type}" ${type === actions.targetType ? 'selected' : ''}>${type}</option>`)
              .join('')}
          </select>
          <input id="audit-target-id" placeholder="对象 ID" value="${escapeHtml(actions.targetId)}" />
          <label class="inline-label">从 <input id="audit-from" type="date" value="${escapeHtml(actions.from)}" /></label>
          <label class="inline-label">到 <input id="audit-to" type="date" value="${escapeHtml(actions.to)}" /></label>
          <button class="btn" id="audit-search">筛选</button>
          <button class="btn ghost" id="audit-reset">重置</button>
        </div>
        <table>
          <thead>
            <tr><th>时间</th><th>管理员</th><th>动作</th><th>对象</th><th>IP</th><th>详情</th></tr>
          </thead>
          <tbody id="audit-rows"></tbody>
        </table>
        <div class="pager">
          <span class="muted" id="audit-count"></span>
          <button class="btn ghost" id="audit-prev">上一页</button>
          <button class="btn ghost" id="audit-next">下一页</button>
        </div>
      </div>
    </div>`

  bindTopbar()
  const tbody = document.getElementById('audit-rows')
  if (!actions.items.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty">暂无审计记录</td></tr>'
  } else {
    tbody.innerHTML = actions.items.map((item) => `
      <tr>
        <td class="muted small">${formatTime(item.created_at)}</td>
        <td>${escapeHtml(item.admin_email || item.admin_id || '—')}</td>
        <td>${escapeHtml(actionLabel(item.action))}</td>
        <td class="muted small">${escapeHtml(item.target_type)}${item.target_id ? ` / ${escapeHtml(item.target_id)}` : ''}</td>
        <td class="muted small">${escapeHtml(item.ip || '—')}</td>
        <td class="muted small diag-extra">${item.detail
          ? `<details><summary>查看</summary><pre>${escapeHtml(item.detail)}</pre></details>`
          : '—'}</td>
      </tr>`).join('')
  }
  document.getElementById('audit-count').textContent = `共 ${actions.total} 条`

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
  try {
    await loadActions()
  } catch (err) {
    state.error = err.message
  }
  renderActions()
}

/* ---------- 指标（只读） ---------- */

async function openMetrics() {
  state.view = 'metrics'
  try {
    state.metrics = await api('/admin/api/metrics')
  } catch (err) {
    state.error = err.message
  }
  renderMetrics()
}

function percentText(value) {
  const number = Number(value)
  return Number.isFinite(number) ? `${number}%` : '—'
}

function renderMetrics() {
  if (!token) return renderLogin()
  const metrics = state.metrics || {}
  const totals = metrics.totals || {}
  const online = metrics.online || {}
  const routes = metrics.routes || []
  const errorRate = totals.requests ? (totals.errors / totals.requests) * 100 : 0
  const uptimeMinutes = Math.round((metrics.uptimeMs || 0) / 60000)

  app.innerHTML = `
    <div class="container">
      ${topbar('运行指标')}
      <div class="cards">
        <div class="card"><div class="label">在线家庭</div><div class="value">${online.families ?? '—'}</div></div>
        <div class="card"><div class="label">在线设备</div><div class="value">${online.devices ?? '—'}</div></div>
        <div class="card"><div class="label">5xx 率</div><div class="value">${percentText(errorRate.toFixed(2))}</div></div>
        <div class="card"><div class="label">请求总数</div><div class="value">${totals.requests ?? 0}</div></div>
        <div class="card"><div class="label">运行时长</div><div class="value small">${uptimeMinutes} 分钟</div></div>
      </div>
      <div class="panel">
        <div class="toolbar">
          <button class="btn" id="metrics-refresh">刷新</button>
          <span class="muted">只读。按路由模板聚合，不包含家庭 / 设备标识，也不记录真实 URL 参数。</span>
        </div>
        <table>
          <thead>
            <tr><th>方法</th><th>路由模板</th><th>请求</th><th>5xx</th><th>4xx</th><th>平均</th><th>P50</th><th>P95</th><th>P99</th></tr>
          </thead>
          <tbody id="metrics-rows"></tbody>
        </table>
        <div class="muted small">P50 / P95 / P99 基于每个路由最近 ${metrics.window?.maxSamplesPerRoute ?? 2048} 个请求样本；5xx 率按进程启动以来累计请求计算。</div>
      </div>
    </div>`

  bindTopbar()
  const tbody = document.getElementById('metrics-rows')
  if (!routes.length) {
    tbody.innerHTML = '<tr><td colspan="9" class="empty">还没有请求样本</td></tr>'
  } else {
    tbody.innerHTML = routes.map((route) => `
      <tr>
        <td>${escapeHtml(route.method)}</td>
        <td class="muted small">${escapeHtml(route.route)}</td>
        <td>${route.count}</td>
        <td>${route.errorCount}</td>
        <td>${route.clientErrorCount}</td>
        <td>${route.avgMs} ms</td>
        <td>${route.p50Ms} ms</td>
        <td>${route.p95Ms} ms</td>
        <td>${route.p99Ms} ms</td>
      </tr>`).join('')
  }
  document.getElementById('metrics-refresh').addEventListener('click', () => void openMetrics())
}

/* ---------- 修改管理员密码 ---------- */

function openPasswordDialog() {
  const existing = document.getElementById('password-mask')
  if (existing) existing.remove()

  const mask = document.createElement('div')
  mask.id = 'password-mask'
  mask.className = 'modal-mask'
  mask.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head">
        <h3>修改管理员密码</h3>
        <button class="modal-close" id="password-close" aria-label="关闭">×</button>
      </div>
      <div class="muted">改完会立即作废其他浏览器上的旧登录，当前浏览器自动换发新会话。</div>
      <form id="password-form">
        <label>当前密码</label>
        <input name="currentPassword" type="password" autocomplete="current-password" required />
        <label>新密码（至少 12 位）</label>
        <input name="newPassword" type="password" autocomplete="new-password" required />
        <label>再次输入新密码</label>
        <input name="confirmPassword" type="password" autocomplete="new-password" required />
        <div class="error" id="password-error"></div>
        <div class="modal-actions">
          <button type="button" class="btn ghost" id="password-cancel">取消</button>
          <button type="submit" class="btn" id="password-save">保存</button>
        </div>
      </form>
    </div>`
  document.body.appendChild(mask)

  const close = () => mask.remove()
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
      return
    }
    if (values.newPassword !== values.confirmPassword) {
      error.textContent = '两次输入的新密码不一致'
      return
    }
    if (values.newPassword === values.currentPassword) {
      error.textContent = '新密码不能与当前密码相同'
      return
    }
    const save = mask.querySelector('#password-save')
    save.disabled = true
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
      window.alert('密码已修改，其他浏览器上的旧登录已失效。')
    } catch (err) {
      error.textContent = err.message
      save.disabled = false
    }
  })
  setTimeout(() => mask.querySelector('input')?.focus(), 0)
}

/* ---------- 启动 ---------- */
;(async function init() {
  try {
    await loadHome()
  } catch {
    setToken('')
    renderLogin()
  }
})()
