import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import Database from 'better-sqlite3'
import { buildApp } from '../src/app.js'
import type { ServerConfig } from '../src/config.js'
import { openDatabase } from '../src/db/index.js'
import { Repository } from '../src/db/repository.js'
import { hashPassword } from '../src/auth/password.js'
import { createAdminToken } from '../src/auth/admin-token.js'

const ADMIN_EMAIL = 'admin@example.com'
const ADMIN_PASSWORD = 'admin-password-123'
const SECRET = 'test-secret-test-secret-test-secret'

const cleanups: (() => Promise<void>)[] = []

function makeConfig(): ServerConfig {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-admin-'))
  return {
    port: 0,
    host: '127.0.0.1',
    dataDir,
    dbPath: join(dataDir, 'test.db'),
    sessionSecret: SECRET,
    allowRegistration: true,
    registrationInviteCode: '',
    allowedOrigins: [],
    adminUiDir: join(dataDir, 'admin-ui')
  }
}

interface AppHandle {
  app: Awaited<ReturnType<typeof buildApp>>
  config: ServerConfig
  adminId: string
}

async function createApp(
  setup?: (repo: Repository) => void | Promise<void>
): Promise<AppHandle> {
  const config = makeConfig()
  const db = openDatabase(config.dbPath)
  const repo = new Repository(db)
  const { hash, salt } = await hashPassword(ADMIN_PASSWORD)
  const admin = repo.createAdmin({ email: ADMIN_EMAIL, passwordHash: hash, passwordSalt: salt })
  if (setup) await setup(repo)
  db.close()

  const app = await buildApp(config)
  cleanups.push(async () => {
    await app.close()
    rmSync(config.dataDir, { recursive: true, force: true })
  })
  return { app, config, adminId: admin.id }
}

/** 以独立连接打开同一个库，用于测试后置改库（停用、设置项） */
function openRepo(config: ServerConfig): { db: Database.Database; repo: Repository } {
  const db = openDatabase(config.dbPath)
  return { db, repo: new Repository(db) }
}

afterEach(async () => {
  while (cleanups.length) {
    const cleanup = cleanups.pop()
    if (cleanup) await cleanup()
  }
})

async function registerFamily(
  app: Awaited<ReturnType<typeof buildApp>>,
  email: string,
  familyName = '测试家庭',
  headers?: Record<string, string>
) {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    headers,
    payload: {
      email,
      password: 'password123',
      familyName,
      deviceName: '测试电脑',
      deviceId: `dev_${Math.random().toString(36).slice(2, 10)}`
    }
  })
  expect(response.statusCode).toBe(200)
  return response.json() as { token: string; familyId: string; deviceId: string }
}

async function loginAdmin(
  app: Awaited<ReturnType<typeof buildApp>>,
  password = ADMIN_PASSWORD
) {
  return app.inject({
    method: 'POST',
    url: '/admin/api/login',
    payload: { email: ADMIN_EMAIL, password }
  })
}

async function authToken(handle: AppHandle): Promise<string> {
  const login = await loginAdmin(handle.app)
  expect(login.statusCode).toBe(200)
  return (login.json() as { token: string }).token
}

async function listenPort(handle: AppHandle): Promise<number> {
  await handle.app.listen({ port: 0, host: '127.0.0.1' })
  const address = handle.app.server.address()
  return typeof address === 'object' && address ? address.port : 0
}

/** 连接桌面端 WS，并返回一个在关闭时给出关闭码的 Promise */
async function connectDesktop(
  port: number,
  token: string
): Promise<{ socket: WebSocket; closed: Promise<{ code: number; reason: string }> }> {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/v1/desktop/ws`, {
    headers: { Authorization: `Bearer ${token}` }
  })
  const closed = new Promise<{ code: number; reason: string }>((resolvePromise) => {
    socket.on('close', (code, reason) => resolvePromise({ code, reason: reason.toString() }))
  })
  await new Promise<void>((resolvePromise, reject) => {
    const timer = setTimeout(() => reject(new Error('websocket open timeout')), 5000)
    socket.on('open', () => {
      clearTimeout(timer)
      resolvePromise()
    })
    socket.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
  })
  return { socket, closed }
}

async function closedWithin(
  closed: Promise<{ code: number; reason: string }>,
  timeoutMs = 3000
): Promise<{ code: number; reason: string }> {
  return new Promise((resolvePromise, reject) => {
    const timer = setTimeout(() => reject(new Error('websocket close timeout')), timeoutMs)
    closed.then(
      (value) => {
        clearTimeout(timer)
        resolvePromise(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

describe('admin 鉴权隔离', () => {
  it('未登录访问后台接口返回 401', async () => {
    const { app } = await createApp()
    const response = await app.inject({ method: 'GET', url: '/admin/api/overview' })
    expect(response.statusCode).toBe(401)
  })

  it('错误密码登录失败，正确密码签发令牌', async () => {
    const { app } = await createApp()
    const bad = await loginAdmin(app, 'wrong-password')
    expect(bad.statusCode).toBe(401)

    const ok = await loginAdmin(app)
    expect(ok.statusCode).toBe(200)
    const body = ok.json() as { token: string; admin: { email: string } }
    expect(body.token).toBeTruthy()
    expect(body.admin.email).toBe(ADMIN_EMAIL)
  })

  it('登录成功后当前浏览器信任 180 天，Cookie 可独立通过后台鉴权', async () => {
    const handle = await createApp()
    const login = await loginAdmin(handle.app)
    expect(login.statusCode).toBe(200)

    const setCookie = String(login.headers['set-cookie'] ?? '')
    expect(setCookie).toContain('gb_admin_trust=')
    expect(setCookie).toContain('Max-Age=15552000')
    expect(setCookie).toContain('Path=/admin')
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('Secure')
    expect(setCookie).toContain('SameSite=Strict')

    const cookie = setCookie.split(';', 1)[0]
    const me = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/me',
      headers: { cookie }
    })
    expect(me.statusCode).toBe(200)
    expect((me.json() as { admin: { email: string } }).admin.email).toBe(ADMIN_EMAIL)

    // 短期 Bearer 过期后，有效信任 Cookie 仍可让浏览器继续访问
    const expired = createAdminToken({ sub: handle.adminId, email: ADMIN_EMAIL }, SECRET, -1000)
    const overview = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/overview',
      headers: { authorization: `Bearer ${expired}`, cookie }
    })
    expect(overview.statusCode).toBe(200)
  })

  it('过期信任 Cookie 返回 401', async () => {
    const handle = await createApp()
    const expired = createAdminToken({ sub: handle.adminId, email: ADMIN_EMAIL }, SECRET, -1000)
    const response = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/me',
      headers: { cookie: `gb_admin_trust=${expired}` }
    })
    expect(response.statusCode).toBe(401)
  })

  it('退出登录时清除当前浏览器的信任 Cookie', async () => {
    const { app } = await createApp()
    const login = await loginAdmin(app)
    const cookie = String(login.headers['set-cookie'] ?? '').split(';', 1)[0]
    const response = await app.inject({
      method: 'POST',
      url: '/admin/api/logout',
      headers: { cookie }
    })
    expect(response.statusCode).toBe(200)
    const setCookie = String(response.headers['set-cookie'] ?? '')
    expect(setCookie).toContain('gb_admin_trust=')
    expect(setCookie).toContain('Max-Age=0')
    expect(setCookie).toContain('HttpOnly')
    expect(setCookie).toContain('Secure')
    expect(setCookie).toContain('SameSite=Strict')
  })

  it('家庭设备令牌不能访问后台接口（两套鉴权隔离）', async () => {
    const { app } = await createApp()
    const family = await registerFamily(app, 'parent@example.com')

    const response = await app.inject({
      method: 'GET',
      url: '/admin/api/overview',
      headers: { authorization: `Bearer ${family.token}` }
    })
    expect(response.statusCode).toBe(401)
  })

  it('签名被篡改的令牌返回 401', async () => {
    const handle = await createApp()
    const token = await authToken(handle)
    const [header, payload] = token.split('.')
    const forged = `${header}.${payload}.deadbeef`

    const response = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/me',
      headers: { authorization: `Bearer ${forged}` }
    })
    expect(response.statusCode).toBe(401)
  })

  it('过期令牌返回 401', async () => {
    const handle = await createApp()
    const expired = createAdminToken({ sub: handle.adminId, email: ADMIN_EMAIL }, SECRET, -1000)

    const response = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/me',
      headers: { authorization: `Bearer ${expired}` }
    })
    expect(response.statusCode).toBe(401)
  })

  it('缺失 Bearer 头访问 me 返回 401', async () => {
    const { app } = await createApp()
    const response = await app.inject({ method: 'GET', url: '/admin/api/me' })
    expect(response.statusCode).toBe(401)
  })

  it('登出接口无需鉴权且返回 ok', async () => {
    const { app } = await createApp()
    const response = await app.inject({ method: 'POST', url: '/admin/api/logout' })
    expect(response.statusCode).toBe(200)
    expect((response.json() as { ok: boolean }).ok).toBe(true)
  })

  it('已登录后被停用立即 401，停用账号登录也按密码错误返回 401', async () => {
    const handle = await createApp()
    const login = await loginAdmin(handle.app)
    expect(login.statusCode).toBe(200)
    const token = (login.json() as { token: string }).token

    // 停用后，停用前签发的有效令牌下一次请求立即被拒
    const { db, repo } = openRepo(handle.config)
    repo.setAdminDisabled(handle.adminId, true)
    db.close()

    const me = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/me',
      headers: { authorization: `Bearer ${token}` }
    })
    expect(me.statusCode).toBe(401)

    const disabledLogin = await loginAdmin(handle.app)
    expect(disabledLogin.statusCode).toBe(401)
    expect((disabledLogin.json() as { error: string }).error).toBe('邮箱或密码不正确')
  })
})

describe('admin 只读数据', () => {
  it('概览统计随注册增长，并统计有效配对码', async () => {
    const { app } = await createApp()
    const familyOne = await registerFamily(app, 'one@example.com', '月球之家')
    await registerFamily(app, 'two@example.com', '火星之家')

    const login = await loginAdmin(app)
    const auth = { authorization: `Bearer ${(login.json() as { token: string }).token}` }

    const overview = await app.inject({ method: 'GET', url: '/admin/api/overview', headers: auth })
    expect(overview.statusCode).toBe(200)
    let stats = (overview.json() as { stats: { families: number; devices: number; activePairingCodes: number } }).stats
    expect(stats.families).toBe(2)
    expect(stats.devices).toBe(2)
    expect(stats.activePairingCodes).toBe(0)

    // 用注册时签发的桌面令牌生成一个未使用的配对码，概览计数 +1
    await app.inject({
      method: 'POST',
      url: '/v1/family/pairing-code',
      headers: { authorization: `Bearer ${familyOne.token}` }
    })

    const again = await app.inject({ method: 'GET', url: '/admin/api/overview', headers: auth })
    stats = (again.json() as { stats: { activePairingCodes: number } }).stats
    expect(stats.activePairingCodes).toBe(1)
  })

  it('搜索可按家庭名称与邮箱命中，无关词返回空', async () => {
    const { app } = await createApp()
    await registerFamily(app, 'moon@example.com', '月球之家')
    await registerFamily(app, 'star@example.com', '星空小屋')
    const login = await loginAdmin(app)
    const auth = { authorization: `Bearer ${(login.json() as { token: string }).token}` }

    const byName = await app.inject({
      method: 'GET',
      url: '/admin/api/families?q=' + encodeURIComponent('月球'),
      headers: auth
    })
    expect(byName.statusCode).toBe(200)
    const nameBody = byName.json() as { total: number; items: Array<{ name: string }> }
    expect(nameBody.total).toBe(1)
    expect(nameBody.items[0].name).toBe('月球之家')

    const byEmail = await app.inject({
      method: 'GET',
      url: '/admin/api/families?q=' + encodeURIComponent('star@'),
      headers: auth
    })
    const emailBody = byEmail.json() as { total: number }
    expect(emailBody.total).toBe(1)

    const miss = await app.inject({
      method: 'GET',
      url: '/admin/api/families?q=' + encodeURIComponent('不存在的关键词'),
      headers: auth
    })
    expect((miss.json() as { total: number }).total).toBe(0)
  })

  it('分页返回正确切片与总数', async () => {
    const { app } = await createApp()
    for (let i = 0; i < 3; i += 1) {
      await registerFamily(app, `page${i}@example.com`, `分页家庭${i}`)
    }
    const login = await loginAdmin(app)
    const auth = { authorization: `Bearer ${(login.json() as { token: string }).token}` }

    const first = await app.inject({
      method: 'GET',
      url: '/admin/api/families?page=1&pageSize=2',
      headers: auth
    })
    const firstBody = first.json() as { total: number; items: unknown[] }
    expect(firstBody.total).toBe(3)
    expect(firstBody.items).toHaveLength(2)

    const second = await app.inject({
      method: 'GET',
      url: '/admin/api/families?page=2&pageSize=2',
      headers: auth
    })
    expect((second.json() as { items: unknown[] }).items).toHaveLength(1)
  })

  it('详情同时列出电脑与手机设备，令牌仅回显前缀且不泄露完整哈希', async () => {
    const { app } = await createApp()
    const family = await registerFamily(app, 'detail@example.com', '详情家庭')

    // 手机配对
    const codeRes = await app.inject({
      method: 'POST',
      url: '/v1/family/pairing-code',
      headers: { authorization: `Bearer ${family.token}` }
    })
    const code = (codeRes.json() as { code: string }).code
    const pair = await app.inject({
      method: 'POST',
      url: '/v1/pair',
      payload: { code, deviceName: '宝贝的手机' }
    })
    expect(pair.statusCode).toBe(200)

    const login = await loginAdmin(app)
    const auth = { authorization: `Bearer ${(login.json() as { token: string }).token}` }
    const detail = await app.inject({
      method: 'GET',
      url: `/admin/api/families/${family.familyId}`,
      headers: auth
    })
    expect(detail.statusCode).toBe(200)
    const body = detail.json() as {
      family: {
        devices: Array<{ kind: string; tokenHash: string; tokenHashPrefix: string }>
        activePairingCodes: unknown[]
      }
    }
    const kinds = body.family.devices.map((d) => d.kind)
    expect(kinds).toEqual(expect.arrayContaining(['desktop', 'mobile']))
    for (const device of body.family.devices) {
      expect(device.tokenHashPrefix).toHaveLength(8)
      // 不输出完整 64 位哈希
      expect(device.tokenHash).toBeUndefined()
    }
    // 配对码已使用，不出现在有效列表
    expect(body.family.activePairingCodes).toHaveLength(0)
  })

  it('settings 中的注册开关覆盖环境变量默认值', async () => {
    const handle = await createApp((repo) => {
      repo.setSetting('allow_registration', '0')
    })
    const token = await authToken(handle)
    const overview = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/overview',
      headers: { authorization: `Bearer ${token}` }
    })
    const stats = (overview.json() as { stats: { registrationOpen: boolean } }).stats
    expect(stats.registrationOpen).toBe(false)
  })

  it('不存在的家庭详情返回 404', async () => {
    const handle = await createApp()
    const token = await authToken(handle)
    const missing = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/families/fam_not_exist',
      headers: { authorization: `Bearer ${token}` }
    })
    expect(missing.statusCode).toBe(404)
  })
})

describe('admin 设备状态与版本', () => {
  it('详情展示设备上报的版本、平台与来源 IP', async () => {
    const { app } = await createApp()
    const family = await registerFamily(app, 'device-meta@example.com', '元数据家庭', {
      'x-client-version': '1.9.1',
      'x-client-platform': 'windows'
    })

    // 手机配对时同样上报版本
    const codeRes = await app.inject({
      method: 'POST',
      url: '/v1/family/pairing-code',
      headers: { authorization: `Bearer ${family.token}` }
    })
    const code = (codeRes.json() as { code: string }).code
    const pair = await app.inject({
      method: 'POST',
      url: '/v1/pair',
      headers: { 'x-client-version': '1.0.0', 'x-client-platform': 'android' },
      payload: { code, deviceName: '宝贝的手机' }
    })
    expect(pair.statusCode).toBe(200)

    const login = await loginAdmin(app)
    const auth = { authorization: `Bearer ${(login.json() as { token: string }).token}` }
    const detail = await app.inject({
      method: 'GET',
      url: `/admin/api/families/${family.familyId}`,
      headers: auth
    })
    const body = detail.json() as {
      family: {
        devices: Array<{
          kind: string
          appVersion: string | null
          platform: string | null
          lastIp: string | null
          online: boolean
          connectedAt: string | null
        }>
      }
    }
    const desktop = body.family.devices.find((d) => d.kind === 'desktop')!
    const mobile = body.family.devices.find((d) => d.kind === 'mobile')!
    expect(desktop.appVersion).toBe('1.9.1')
    expect(desktop.platform).toBe('windows')
    expect(desktop.lastIp).toBeTruthy()
    expect(desktop.connectedAt).toBeNull()
    expect(mobile.appVersion).toBe('1.0.0')
    expect(mobile.platform).toBe('android')
    // 手机刚配对过，5 分钟窗口内视为在线
    expect(mobile.online).toBe(true)
  })

  it('电脑建立 WebSocket 后显示在线与握手版本，断开后恢复离线', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'online@example.com', '在线家庭')
    await handle.app.listen({ port: 0, host: '127.0.0.1' })
    const address = handle.app.server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    const ws = await new Promise<WebSocket>((resolvePromise, reject) => {
      const socket = new WebSocket(
        `ws://127.0.0.1:${port}/v1/desktop/ws?version=1.9.1&platform=windows`,
        { headers: { Authorization: `Bearer ${family.token}` } }
      )
      const timer = setTimeout(() => reject(new Error('websocket open timeout')), 5000)
      socket.on('open', () => {
        clearTimeout(timer)
        resolvePromise(socket)
      })
      socket.on('error', (error) => {
        clearTimeout(timer)
        reject(error)
      })
    })

    const token = await authToken(handle)
    const online = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/families/${family.familyId}`,
      headers: { authorization: `Bearer ${token}` }
    })
    const onlineBody = online.json() as {
      family: { online: boolean; devices: Array<{ kind: string; online: boolean; connectedAt: string | null }> }
    }
    expect(onlineBody.family.online).toBe(true)
    const desktop = onlineBody.family.devices.find((d) => d.kind === 'desktop')!
    expect(desktop.online).toBe(true)
    expect(desktop.connectedAt).toBeTruthy()

    ws.close()
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 200))

    const offline = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/families/${family.familyId}`,
      headers: { authorization: `Bearer ${token}` }
    })
    const offlineBody = offline.json() as { family: { online: boolean } }
    expect(offlineBody.family.online).toBe(false)
  })
})

describe('admin 信息编辑', () => {
  async function detailOf(
    app: Awaited<ReturnType<typeof buildApp>>,
    auth: Record<string, string>,
    familyId: string
  ) {
    const response = await app.inject({
      method: 'GET',
      url: `/admin/api/families/${familyId}`,
      headers: auth
    })
    return response.json() as {
      family: {
        name: string
        owner: { id: string; email: string } | null
        devices: Array<{ id: string; name: string; kind: string }>
      }
    }
  }

  it('可修改家庭名称、账号邮箱、设备名称，并写审计流水', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'edit@example.com', '旧家庭名')
    const token = await authToken(handle)
    const auth = { authorization: `Bearer ${token}` }
    const before = await detailOf(handle.app, auth, family.familyId)
    const deviceId = before.family.devices[0].id
    const userId = before.family.owner!.id

    const rename = await handle.app.inject({
      method: 'PATCH',
      url: `/admin/api/families/${family.familyId}`,
      headers: auth,
      payload: { name: '新家庭名' }
    })
    expect(rename.statusCode).toBe(200)

    const deviceRename = await handle.app.inject({
      method: 'PATCH',
      url: `/admin/api/devices/${deviceId}`,
      headers: auth,
      payload: { name: '客厅电脑' }
    })
    expect(deviceRename.statusCode).toBe(200)

    const emailChange = await handle.app.inject({
      method: 'PATCH',
      url: `/admin/api/users/${userId}`,
      headers: auth,
      payload: { email: 'new-parent@example.com' }
    })
    expect(emailChange.statusCode).toBe(200)

    const after = await detailOf(handle.app, auth, family.familyId)
    expect(after.family.name).toBe('新家庭名')
    expect(after.family.owner?.email).toBe('new-parent@example.com')
    expect(after.family.devices.find((d) => d.id === deviceId)?.name).toBe('客厅电脑')

    // 改完邮箱可以用新邮箱登录同一台设备
    const login = await handle.app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: {
        email: 'new-parent@example.com',
        password: 'password123',
        deviceName: '客厅电脑',
        deviceId
      }
    })
    expect(login.statusCode).toBe(200)

    // 审计流水：三条写操作都留下记录，detail 不泄露敏感字段
    const { db } = openRepo(handle.config)
    const actions = db
      .prepare("SELECT action, detail FROM admin_actions WHERE action LIKE 'update_%' ORDER BY created_at ASC")
      .all() as { action: string; detail: string | null }[]
    db.close()
    expect(actions.map((row) => row.action)).toEqual([
      'update_family_name',
      'update_device_name',
      'update_user_email'
    ])
    expect(actions[0].detail).toContain('旧家庭名')
    expect(actions[2].detail).toContain('new-parent@example.com')
    expect(JSON.stringify(actions)).not.toContain('password')
  })

  it('参数校验：空名称 400、非法邮箱 400、重复邮箱 409、对象不存在 404', async () => {
    const handle = await createApp()
    await registerFamily(handle.app, 'used@example.com', '已占用家庭')
    const family = await registerFamily(handle.app, 'check@example.com', '校验家庭')
    const token = await authToken(handle)
    const auth = { authorization: `Bearer ${token}` }
    const detail = await detailOf(handle.app, auth, family.familyId)

    const emptyName = await handle.app.inject({
      method: 'PATCH',
      url: `/admin/api/families/${family.familyId}`,
      headers: auth,
      payload: { name: '   ' }
    })
    expect(emptyName.statusCode).toBe(400)

    const badEmail = await handle.app.inject({
      method: 'PATCH',
      url: `/admin/api/users/${detail.family.owner!.id}`,
      headers: auth,
      payload: { email: 'not-an-email' }
    })
    expect(badEmail.statusCode).toBe(400)

    const duplicate = await handle.app.inject({
      method: 'PATCH',
      url: `/admin/api/users/${detail.family.owner!.id}`,
      headers: auth,
      payload: { email: 'used@example.com' }
    })
    expect(duplicate.statusCode).toBe(409)

    const missingFamily = await handle.app.inject({
      method: 'PATCH',
      url: '/admin/api/families/fam_not_exist',
      headers: auth,
      payload: { name: '不存在' }
    })
    expect(missingFamily.statusCode).toBe(404)

    const missingDevice = await handle.app.inject({
      method: 'PATCH',
      url: '/admin/api/devices/dev_not_exist',
      headers: auth,
      payload: { name: '不存在' }
    })
    expect(missingDevice.statusCode).toBe(404)

    const unauthenticated = await handle.app.inject({
      method: 'PATCH',
      url: `/admin/api/families/${family.familyId}`,
      payload: { name: '未登录' }
    })
    expect(unauthenticated.statusCode).toBe(401)
  })
})

describe('admin 设备吊销', () => {
  it('主电脑需二次确认；吊销后断开 WS（4004）且旧令牌立即失效', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'revoke@example.com', '确认家庭')
    const port = await listenPort(handle)
    const { closed } = await connectDesktop(port, family.token)
    const token = await authToken(handle)
    const auth = { authorization: `Bearer ${token}` }

    const before = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/families/${family.familyId}`,
      headers: auth
    })
    const beforeBody = before.json() as {
      family: {
        primaryDesktopId: string | null
        devices: Array<{ id: string; kind: string; primary: boolean; revoked: boolean }>
      }
    }
    expect(beforeBody.family.primaryDesktopId).toBe(family.deviceId)
    const desktop = beforeBody.family.devices.find((d) => d.id === family.deviceId)!
    expect(desktop.primary).toBe(true)

    const noConfirm = await handle.app.inject({
      method: 'POST',
      url: `/admin/api/devices/${family.deviceId}/revoke`,
      headers: auth,
      payload: {}
    })
    expect(noConfirm.statusCode).toBe(400)
    expect((noConfirm.json() as { code: string }).code).toBe('primary_confirmation_required')

    const wrongName = await handle.app.inject({
      method: 'POST',
      url: `/admin/api/devices/${family.deviceId}/revoke`,
      headers: auth,
      payload: { confirmFamilyName: '说错家庭名' }
    })
    expect(wrongName.statusCode).toBe(400)

    const revoked = await handle.app.inject({
      method: 'POST',
      url: `/admin/api/devices/${family.deviceId}/revoke`,
      headers: auth,
      payload: { confirmFamilyName: '确认家庭' }
    })
    expect(revoked.statusCode).toBe(200)
    expect((revoked.json() as { disconnected: boolean }).disconnected).toBe(true)

    // 关闭码 4004 与心跳超时 / 被顶替 / 服务停机区分
    expect((await closedWithin(closed)).code).toBe(4004)

    const stale = await handle.app.inject({
      method: 'GET',
      url: '/v1/family/info',
      headers: { authorization: `Bearer ${family.token}` }
    })
    expect(stale.statusCode).toBe(401)

    const after = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/families/${family.familyId}`,
      headers: auth
    })
    const afterBody = after.json() as {
      family: {
        primaryDesktopId: string | null
        devices: Array<{ id: string; revoked: boolean; primary: boolean }>
      }
    }
    expect(afterBody.family.primaryDesktopId).toBeNull()
    const afterDevice = afterBody.family.devices.find((d) => d.id === family.deviceId)!
    expect(afterDevice.revoked).toBe(true)
    expect(afterDevice.primary).toBe(false)

    const { db } = openRepo(handle.config)
    const row = db
      .prepare("SELECT action, detail FROM admin_actions WHERE action = 'revoke_device'")
      .get() as { action: string; detail: string }
    db.close()
    expect(row.detail).toContain('deviceName')
    expect(row.detail).toContain('"primary":true')
    expect(row.detail).not.toContain('token_hash')
  })

  it('手机 / 平板吊销无需输入家庭名，且不会误断电脑的 WS', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'mobile-revoke@example.com', '手机家庭')
    const codeRes = await handle.app.inject({
      method: 'POST',
      url: '/v1/family/pairing-code',
      headers: { authorization: `Bearer ${family.token}` }
    })
    const code = (codeRes.json() as { code: string }).code
    const pair = await handle.app.inject({
      method: 'POST',
      url: '/v1/pair',
      payload: { code, deviceName: '孩子的手机' }
    })
    const mobileId = (pair.json() as { deviceId: string }).deviceId
    const token = await authToken(handle)

    const revoked = await handle.app.inject({
      method: 'POST',
      url: `/admin/api/devices/${mobileId}/revoke`,
      headers: { authorization: `Bearer ${token}` },
      payload: {}
    })
    expect(revoked.statusCode).toBe(200)
    const body = revoked.json() as { primary: boolean; disconnected: boolean }
    expect(body.primary).toBe(false)
    expect(body.disconnected).toBe(false)
  })
})

describe('admin 家庭踢线', () => {
  it('断开在线 WS（4003），同一家庭 1 分钟内再次踢线返回 429 并写审计', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'kick@example.com', '踢线家庭')
    const port = await listenPort(handle)
    const { closed } = await connectDesktop(port, family.token)
    const token = await authToken(handle)
    const auth = { authorization: `Bearer ${token}` }

    const first = await handle.app.inject({
      method: 'POST',
      url: `/admin/api/families/${family.familyId}/kick`,
      headers: auth,
      payload: {}
    })
    expect(first.statusCode).toBe(200)
    expect((first.json() as { kicked: boolean }).kicked).toBe(true)
    expect((await closedWithin(closed)).code).toBe(4003)

    const second = await handle.app.inject({
      method: 'POST',
      url: `/admin/api/families/${family.familyId}/kick`,
      headers: auth,
      payload: {}
    })
    expect(second.statusCode).toBe(429)
    expect((second.json() as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(0)

    const { db } = openRepo(handle.config)
    const row = db
      .prepare("SELECT detail FROM admin_actions WHERE action = 'kick_family'")
      .get() as { detail: string }
    db.close()
    expect(row.detail).toContain('仅断开当前连接')
  })
})

describe('admin 注册开关', () => {
  it('settings 覆盖环境变量；关闭后即使邀请码正确也 403，邀请码审计不含明文', async () => {
    const handle = await createApp()
    const token = await authToken(handle)
    const auth = { authorization: `Bearer ${token}` }

    const initial = await handle.app.inject({ method: 'GET', url: '/admin/api/config', headers: auth })
    const initialConfig = (initial.json() as {
      config: { registrationOpen: boolean; source: string; inviteConfigured: boolean }
    }).config
    expect(initialConfig.registrationOpen).toBe(true)
    expect(initialConfig.source).toBe('env')
    expect(initialConfig.inviteConfigured).toBe(false)

    const closed = await handle.app.inject({
      method: 'PATCH',
      url: '/admin/api/config',
      headers: auth,
      payload: { registrationOpen: false }
    })
    expect(closed.statusCode).toBe(200)
    expect((closed.json() as { config: { source: string } }).config.source).toBe('settings')

    const blocked = await handle.app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: {
        email: 'closed@example.com',
        password: 'password123',
        familyName: '关闭后',
        deviceId: 'dev_closed_0001'
      }
    })
    expect(blocked.statusCode).toBe(403)

    const overview = await handle.app.inject({ method: 'GET', url: '/admin/api/overview', headers: auth })
    expect((overview.json() as { stats: { registrationOpen: boolean } }).stats.registrationOpen).toBe(false)

    const inviteSet = await handle.app.inject({
      method: 'PATCH',
      url: '/admin/api/config',
      headers: auth,
      payload: { inviteCode: 'INVITE2026' }
    })
    expect(inviteSet.statusCode).toBe(200)
    const inviteConfig = (inviteSet.json() as {
      config: { inviteConfigured: boolean; inviteSource: string; inviteMasked: string }
    }).config
    expect(inviteConfig.inviteConfigured).toBe(true)
    expect(inviteConfig.inviteSource).toBe('settings')
    // 响应与审计都不出现邀请码明文
    expect(JSON.stringify(inviteSet.json())).not.toContain('INVITE2026')

    const { db } = openRepo(handle.config)
    const stored = db
      .prepare("SELECT value FROM settings WHERE key = 'registration_invite_code'")
      .get() as { value: string }
    const auditRows = db
      .prepare("SELECT detail FROM admin_actions WHERE action = 'update_config'")
      .all() as { detail: string | null }[]
    db.close()
    expect(stored.value.startsWith('enc:v1:')).toBe(true)
    expect(stored.value).not.toContain('INVITE2026')
    expect(JSON.stringify(auditRows)).not.toContain('INVITE2026')

    // 开关关闭是硬闸：带正确邀请码也一律 403
    const inviteWhileClosed = await handle.app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: {
        email: 'invited@example.com',
        password: 'password123',
        familyName: '有邀请码',
        deviceId: 'dev_closed_0002',
        inviteCode: 'INVITE2026'
      }
    })
    expect(inviteWhileClosed.statusCode).toBe(403)

    const reopened = await handle.app.inject({
      method: 'PATCH',
      url: '/admin/api/config',
      headers: auth,
      payload: { registrationOpen: true }
    })
    expect(reopened.statusCode).toBe(200)
    expect((reopened.json() as { config: { registrationOpen: boolean; source: string } }).config.registrationOpen).toBe(true)

    // 本版只有开 / 关两态：开着就允许注册，邀请码不构成第三种状态
    const openRegister = await handle.app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: {
        email: 'open@example.com',
        password: 'password123',
        familyName: '开放注册',
        deviceId: 'dev_closed_0003'
      }
    })
    expect(openRegister.statusCode).toBe(200)

    const cleared = await handle.app.inject({
      method: 'PATCH',
      url: '/admin/api/config',
      headers: auth,
      payload: { clearInviteCode: true }
    })
    expect(cleared.statusCode).toBe(200)
    expect((cleared.json() as { config: { inviteConfigured: boolean } }).config.inviteConfigured).toBe(false)

    const afterClear = await handle.app.inject({
      method: 'POST',
      url: '/v1/auth/register',
      payload: {
        email: 'cleared@example.com',
        password: 'password123',
        familyName: '清除后',
        deviceId: 'dev_closed_0004',
        inviteCode: 'INVITE2026'
      }
    })
    expect(afterClear.statusCode).toBe(200)

    const badInvite = await handle.app.inject({
      method: 'PATCH',
      url: '/admin/api/config',
      headers: auth,
      payload: { inviteCode: 'ab' }
    })
    expect(badInvite.statusCode).toBe(400)
  })
})

describe('admin 审计与令牌版本', () => {
  it('登录成功 / 失败 / 登出各写一条，登出后旧 JWT 立即失效', async () => {
    const handle = await createApp()
    const bad = await loginAdmin(handle.app, 'wrong-password')
    expect(bad.statusCode).toBe(401)
    const good = await loginAdmin(handle.app)
    expect(good.statusCode).toBe(200)
    const token = (good.json() as { token: string }).token

    const logout = await handle.app.inject({
      method: 'POST',
      url: '/admin/api/logout',
      headers: { authorization: `Bearer ${token}` }
    })
    expect(logout.statusCode).toBe(200)

    const stale = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/me',
      headers: { authorization: `Bearer ${token}` }
    })
    expect(stale.statusCode).toBe(401)

    const { db } = openRepo(handle.config)
    const rows = db
      .prepare("SELECT admin_id, action, detail FROM admin_actions WHERE action IN ('login', 'login_failed', 'logout') ORDER BY created_at ASC")
      .all() as { admin_id: string; action: string; detail: string | null }[]
    const version = (
      db.prepare('SELECT token_version FROM admins WHERE email = ?').get(ADMIN_EMAIL) as {
        token_version: number
      }
    ).token_version
    db.close()
    expect(rows.map((row) => row.action)).toEqual(['login_failed', 'login', 'logout'])
    expect(rows[0].admin_id).toBe(handle.adminId)
    expect(rows[0].detail).toContain('bad_password')
    expect(rows[1].detail).toBeNull()
    expect(version).toBe(1)
    expect(JSON.stringify(rows)).not.toContain('wrong-password')
    expect(JSON.stringify(rows)).not.toContain(ADMIN_PASSWORD)
  })

  it('改密递增 token_version：旧 JWT 失效，旧密码不能再登录，新密码可以', async () => {
    const handle = await createApp()
    const login = await loginAdmin(handle.app)
    const oldToken = (login.json() as { token: string }).token
    const auth = { authorization: `Bearer ${oldToken}` }

    const changed = await handle.app.inject({
      method: 'POST',
      url: '/admin/api/password',
      headers: auth,
      payload: {
        currentPassword: ADMIN_PASSWORD,
        newPassword: 'brand-new-password-456'
      }
    })
    expect(changed.statusCode).toBe(200)
    const newToken = (changed.json() as { token: string }).token
    expect(newToken).toBeTruthy()

    const oldTokenMe = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/me',
      headers: auth
    })
    expect(oldTokenMe.statusCode).toBe(401)

    const newTokenMe = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/me',
      headers: { authorization: `Bearer ${newToken}` }
    })
    expect(newTokenMe.statusCode).toBe(200)

    const oldPassword = await loginAdmin(handle.app, ADMIN_PASSWORD)
    expect(oldPassword.statusCode).toBe(401)
    const newPassword = await loginAdmin(handle.app, 'brand-new-password-456')
    expect(newPassword.statusCode).toBe(200)

    const { db } = openRepo(handle.config)
    const row = db
      .prepare("SELECT detail FROM admin_actions WHERE action = 'change_admin_password'")
      .get() as { detail: string }
    const version = (
      db.prepare('SELECT token_version FROM admins WHERE email = ?').get(ADMIN_EMAIL) as {
        token_version: number
      }
    ).token_version
    db.close()
    expect(version).toBe(1)
    expect(row.detail).not.toContain('brand-new-password-456')
    expect(row.detail).not.toContain(ADMIN_PASSWORD)
  })

  it('审计查询支持动作 / 管理员 / 时间过滤与分页', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'audit@example.com', '审计家庭')
    const token = await authToken(handle)
    const auth = { authorization: `Bearer ${token}` }
    await handle.app.inject({
      method: 'PATCH',
      url: `/admin/api/families/${family.familyId}`,
      headers: auth,
      payload: { name: '审计家庭改名' }
    })

    const byAction = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/actions?action=update_family_name',
      headers: auth
    })
    expect(byAction.statusCode).toBe(200)
    const actionBody = byAction.json() as {
      total: number
      items: Array<{ action: string; admin_email: string | null; detail: string | null }>
      actionNames: string[]
    }
    expect(actionBody.total).toBe(1)
    expect(actionBody.items[0].admin_email).toBe(ADMIN_EMAIL)
    expect(actionBody.actionNames).toEqual(expect.arrayContaining(['login', 'update_family_name']))

    const byAdmin = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/actions?admin=${encodeURIComponent(ADMIN_EMAIL)}`,
      headers: auth
    })
    expect((byAdmin.json() as { total: number }).total).toBeGreaterThanOrEqual(2)

    // targetType / targetId 不能再被静默忽略
    const byTargetType = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/actions?targetType=family',
      headers: auth
    })
    const targetTypeBody = byTargetType.json() as {
      total: number
      items: Array<{ target_type: string; target_id: string | null }>
    }
    expect(targetTypeBody.total).toBe(1)
    expect(targetTypeBody.items[0].target_type).toBe('family')

    const byTargetId = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/actions?targetType=family&targetId=${encodeURIComponent(family.familyId)}`,
      headers: auth
    })
    expect((byTargetId.json() as { total: number }).total).toBe(1)

    const wrongTargetId = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/actions?targetType=family&targetId=fam_not_exist',
      headers: auth
    })
    expect((wrongTargetId.json() as { total: number }).total).toBe(0)

    // 同毫秒写入时按 id 做稳定次级排序，翻页不重不漏
    const { db } = openRepo(handle.config)
    const insert = db.prepare(
      `INSERT INTO admin_actions (id, admin_id, action, target_type, target_id, detail, ip, created_at)
       VALUES (?, ?, 'stable_test', 'config', 'tie', NULL, NULL, '2026-01-01T00:00:00.000Z')`
    )
    for (const id of ['act_tie_a', 'act_tie_b', 'act_tie_c']) insert.run(id, handle.adminId)
    db.close()

    const tieFirst = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/actions?action=stable_test&page=1&pageSize=2',
      headers: auth
    })
    const tieSecond = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/actions?action=stable_test&page=2&pageSize=2',
      headers: auth
    })
    const firstIds = (tieFirst.json() as { total: number; items: Array<{ id: string }> }).items.map(
      (item) => item.id
    )
    const secondIds = (tieSecond.json() as { items: Array<{ id: string }> }).items.map(
      (item) => item.id
    )
    expect((tieFirst.json() as { total: number }).total).toBe(3)
    expect(firstIds).toEqual(['act_tie_c', 'act_tie_b'])
    expect(secondIds).toEqual(['act_tie_a'])
    expect(new Set([...firstIds, ...secondIds]).size).toBe(3)

    const tieByTarget = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/actions?targetType=config&targetId=tie',
      headers: auth
    })
    expect((tieByTarget.json() as { total: number }).total).toBe(3)

    const byTime = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/actions?from=2000-01-01&to=2999-12-31',
      headers: auth
    })
    const timeBody = byTime.json() as { total: number }
    expect(timeBody.total).toBeGreaterThanOrEqual(2)

    const paged = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/actions?page=1&pageSize=1',
      headers: auth
    })
    const pagedBody = paged.json() as { total: number; items: unknown[] }
    expect(pagedBody.items).toHaveLength(1)
    expect(pagedBody.total).toBeGreaterThanOrEqual(2)

    const badTime = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/actions?from=not-a-time',
      headers: auth
    })
    expect(badTime.statusCode).toBe(400)

    const unauthenticated = await handle.app.inject({ method: 'GET', url: '/admin/api/actions' })
    expect(unauthenticated.statusCode).toBe(401)
  })
})

describe('admin 配对码掩码与指标', () => {
  it('家庭详情最多返回配对码后 4 位', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'mask@example.com', '掩码家庭')
    const codeRes = await handle.app.inject({
      method: 'POST',
      url: '/v1/family/pairing-code',
      headers: { authorization: `Bearer ${family.token}` }
    })
    const fullCode = (codeRes.json() as { code: string }).code
    const token = await authToken(handle)

    const detail = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/families/${family.familyId}`,
      headers: { authorization: `Bearer ${token}` }
    })
    const body = detail.json() as {
      family: { activePairingCodes: Array<{ code: string }> }
    }
    const masked = body.family.activePairingCodes[0].code
    expect(masked).not.toBe(fullCode)
    expect(masked.endsWith(fullCode.slice(-4))).toBe(true)
    expect(masked).toMatch(/^•{2}\d{4}$/)
    expect(detail.body).not.toContain(fullCode)
  })

  it('指标接口只返回聚合值，不包含家庭 / 设备标识', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'metrics@example.com', '指标家庭')
    const token = await authToken(handle)
    await handle.app.inject({ method: 'GET', url: '/health' })

    const response = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/metrics',
      headers: { authorization: `Bearer ${token}` }
    })
    expect(response.statusCode).toBe(200)
    const body = response.json() as {
      online: { families: number; devices: number }
      totals: { requests: number; errors: number }
      routes: Array<{ route: string; p50Ms: number; p95Ms: number; p99Ms: number }>
    }
    expect(body.online.devices).toBe(0)
    expect(body.totals.requests).toBeGreaterThan(0)
    expect(typeof body.totals.errors).toBe('number')
    expect(body.routes.length).toBeGreaterThan(0)
    for (const route of body.routes) {
      expect(typeof route.p50Ms).toBe('number')
      expect(typeof route.p95Ms).toBe('number')
      expect(typeof route.p99Ms).toBe('number')
    }
    expect(response.body).not.toContain(family.familyId)
    expect(response.body).not.toContain(family.deviceId)
  })
})

describe('数据库升级', () => {
  it('老库缺少版本字段时自动补列且保留原数据', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-migrate-'))
    const dbPath = join(dataDir, 'legacy.db')
    const legacy = new Database(dbPath)
    legacy.exec(`
      CREATE TABLE devices (
        id TEXT PRIMARY KEY,
        family_id TEXT NOT NULL,
        user_id TEXT,
        kind TEXT NOT NULL,
        name TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        last_seen_at TEXT,
        revoked INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO devices (id, family_id, user_id, kind, name, token_hash, created_at, last_seen_at, revoked)
      VALUES ('dev_old', 'fam_old', NULL, 'desktop', '老电脑', 'hash', '2026-01-01T00:00:00.000Z', NULL, 0);
    `)
    legacy.close()

    const db = openDatabase(dbPath)
    const columns = (db.prepare('PRAGMA table_info(devices)').all() as { name: string }[]).map(
      (row) => row.name
    )
    expect(columns).toEqual(expect.arrayContaining(['app_version', 'platform', 'last_ip']))
    const row = db.prepare('SELECT * FROM devices WHERE id = ?').get('dev_old') as Record<string, unknown>
    expect(row.name).toBe('老电脑')
    expect(row.app_version).toBeNull()
    db.close()
    rmSync(dataDir, { recursive: true, force: true })
  })

  it('老 admins 表自动补 token_version，并建立 (admin_id, created_at) 索引', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-migrate-admin-'))
    const dbPath = join(dataDir, 'legacy.db')
    const legacy = new Database(dbPath)
    legacy.exec(`
      CREATE TABLE admins (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        disabled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        last_login_at TEXT
      );
      INSERT INTO admins (id, email, password_hash, password_salt, disabled, created_at, last_login_at)
      VALUES ('adm_old', 'old@example.com', 'hash', 'salt', 0, '2026-01-01T00:00:00.000Z', NULL);
    `)
    legacy.close()

    const db = openDatabase(dbPath)
    const columns = (db.prepare('PRAGMA table_info(admins)').all() as { name: string }[]).map(
      (row) => row.name
    )
    expect(columns).toContain('token_version')
    const row = db
      .prepare('SELECT token_version FROM admins WHERE id = ?')
      .get('adm_old') as { token_version: number }
    expect(row.token_version).toBe(0)
    const indexes = (
      db.prepare('PRAGMA index_list(admin_actions)').all() as { name: string }[]
    ).map((item) => item.name)
    expect(indexes).toContain('idx_admin_actions_admin_time')
    db.close()
    rmSync(dataDir, { recursive: true, force: true })
  })
})

describe('admin 静态页面', () => {
  it('后台入口页面与脚本资源可访问', async () => {
    const config = makeConfig()
    config.adminUiDir = resolve(dirname(fileURLToPath(import.meta.url)), '../admin-ui')
    const app = await buildApp(config)
    cleanups.push(async () => {
      await app.close()
      rmSync(config.dataDir, { recursive: true, force: true })
    })

    const index = await app.inject({ method: 'GET', url: '/admin/' })
    expect(index.statusCode).toBe(200)
    expect(index.body).toContain('GrowBuddy 管理后台')

    const script = await app.inject({ method: 'GET', url: '/admin/app.js' })
    expect(script.statusCode).toBe(200)
    expect(script.body.length).toBeGreaterThan(0)

    const style = await app.inject({ method: 'GET', url: '/admin/styles.css' })
    expect(style.statusCode).toBe(200)
  })
})
