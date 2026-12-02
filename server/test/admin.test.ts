import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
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
  familyName = '测试家庭'
) {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    payload: {
      email,
      password: 'password123',
      familyName,
      deviceName: '测试电脑',
      deviceId: `dev_${Math.random().toString(36).slice(2, 10)}`
    }
  })
  expect(response.statusCode).toBe(200)
  return response.json() as { token: string; familyId: string }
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

  it('已停用管理员登录被拒 403，旧令牌访问后台 401', async () => {
    const handle = await createApp((repo) => {
      const admin = repo.findAdminByEmail(ADMIN_EMAIL)!
      repo.setAdminDisabled(admin.id, true)
    })

    const login = await loginAdmin(handle.app)
    expect(login.statusCode).toBe(403)

    // 停用前先拿一个有效令牌，验证停用后旧令牌也被拒
    const { app, adminId } = handle
    const legacy = createAdminToken({ sub: adminId, email: ADMIN_EMAIL }, SECRET)
    const me = await app.inject({
      method: 'GET',
      url: '/admin/api/me',
      headers: { authorization: `Bearer ${legacy}` }
    })
    expect(me.statusCode).toBe(401)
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
