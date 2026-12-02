/* GrowBuddy 管理后台（P1 只读）原生实现，无构建链 */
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
  error: ''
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
  const res = await fetch(path, { ...options, headers })
  let data = {}
  try { data = await res.json() } catch { /* 空响应 */ }
  if (res.status === 401) {
    setToken('')
    state.view = 'list'
    throw new Error(data.error || '未登录或会话已过期')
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

/* ---------- 登录 ---------- */
function renderLogin() {
  app.innerHTML = `
    <div class="login-wrap">
      <div class="login-card">
        <h1>GrowBuddy 管理后台</h1>
        <p>仅限运维管理员登录</p>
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

function renderMain() {
  if (!token) return renderLogin()
  const s = state.overview || {}
  const cards = [
    { label: '家庭数', value: s.families ?? '—' },
    { label: '账号数', value: s.users ?? '—' },
    { label: '设备数', value: s.devices ?? '—' },
    { label: '在线家庭', value: s.onlineFamilies ?? '—' }
  ]

  app.innerHTML = `
    <div class="container">
      <div class="topbar">
        <h1>GrowBuddy 管理后台</h1>
        <div>
          <span class="who" id="who"></span>
          <button class="btn ghost" id="logout">退出登录</button>
        </div>
      </div>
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
            <tr><th>家庭</th><th>主账号</th><th>设备</th><th>状态</th><th>创建时间</th></tr>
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

  document.getElementById('logout').addEventListener('click', async () => {
    try { await api('/admin/api/logout', { method: 'POST' }) } catch { /* 忽略 */ }
    setToken('')
    renderLogin()
  })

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

function renderDetail() {
  const f = state.detail
  if (!f) return renderMain()
  app.innerHTML = `
    <div class="container">
      <div class="detail-head">
        <span class="back" id="back">← 返回列表</span>
        <span class="badge ${f.online ? 'online' : 'offline'}">${f.online ? '在线' : '离线'}</span>
      </div>
      <div class="panel">
        <h2>${escapeHtml(f.name)}</h2>
        <div class="muted">家庭 ID：${escapeHtml(f.id)}</div>
        <div class="muted">主账号：${escapeHtml(f.owner?.email || '—')}</div>
        <div class="muted">创建时间：${formatTime(f.createdAt)}</div>

        <div class="section-title">设备（${f.devices.length}）</div>
        <table>
          <thead><tr><th>名称</th><th>类型</th><th>最近在线</th><th>状态</th><th>令牌前缀</th></tr></thead>
          <tbody>
            ${f.devices.map((d) => `
              <tr>
                <td>${escapeHtml(d.name)}</td>
                <td><span class="badge ${d.kind}">${d.kind === 'desktop' ? '电脑' : '手机'}</span></td>
                <td>${formatTime(d.lastSeenAt)}</td>
                <td>${d.revoked ? '<span class="badge offline">已撤销</span>' : '<span class="badge online">正常</span>'}</td>
                <td class="muted">${escapeHtml(d.tokenHashPrefix)}</td>
              </tr>`).join('') || '<tr><td colspan="5" class="empty">暂无设备</td></tr>'}
          </tbody>
        </table>

        <div class="section-title">有效配对码（${f.activePairingCodes.length}）</div>
        ${f.activePairingCodes.length
          ? `<table><thead><tr><th>配对码</th><th>用途</th><th>过期时间</th><th>失败次数</th></tr></thead><tbody>
              ${f.activePairingCodes.map((c) => `
                <tr><td>${escapeHtml(c.code)}</td><td>${escapeHtml(c.deviceKind)}</td>
                <td>${formatTime(c.expiresAt)}</td><td>${c.attempts}</td></tr>`).join('')}
            </tbody></table>`
          : '<div class="empty">暂无有效配对码</div>'}
      </div>
    </div>`
  document.getElementById('back').addEventListener('click', () => { state.view = 'list'; renderMain() })
}

/* ---------- 启动 ---------- */
;(async function init() {
  if (!token) return renderLogin()
  try {
    await loadHome()
  } catch {
    setToken('')
    renderLogin()
  }
})()
