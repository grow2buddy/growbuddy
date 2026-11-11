import { app } from 'electron'
import { createHash } from 'crypto'
import { promises as fs } from 'fs'
import { dirname, join } from 'path'

const ACCOUNT_BASE = 'https://account.xiaomi.com/pass/'
const MINA_BASE = 'https://api2.mina.mi.com'
const IOT_SID = 'xiaomiio'
export const MI_UA =
  'MiHome/6.0.103 (com.xiaomi.mihome; build:6.0.103.1; iOS 14.4.0) Alamofire/6.0.103 MICO/iOSApp/appStore/6.0.103'

/** 米家云（xiaomiio）凭证，用于 miot 属性控制，例如关闭电视 */
export interface MiIotAuth {
  serviceToken: string
  ssecurity: string
  cUserId: string
  savedAt: string
}

export interface MiAuth {
  userId: string
  passToken: string
  serviceToken: string
  deviceId: string
  savedAt: string
  iot?: MiIotAuth
}

export interface MiAuthSeed {
  userId?: string
  passToken: string
  deviceId: string
}

let auth: MiAuth | null = null

function authFile(): string {
  return join(app.getPath('userData'), 'mi-auth.json')
}

export function getAuth(): MiAuth | null {
  return auth
}

export function newDeviceId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  let out = ''
  for (let i = 0; i < 16; i += 1) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

function newRequestId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  for (let i = 0; i < 30; i += 1) out += chars[Math.floor(Math.random() * chars.length)]
  return `app_ios_${out}`
}

export async function loadAuth(): Promise<MiAuth | null> {
  try {
    const raw = await fs.readFile(authFile(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<MiAuth>
    if (parsed && typeof parsed.userId === 'string' && typeof parsed.serviceToken === 'string') {
      const iot = parsed.iot
      auth = {
        userId: parsed.userId,
        passToken: parsed.passToken ?? '',
        serviceToken: parsed.serviceToken,
        deviceId: parsed.deviceId || newDeviceId(),
        savedAt: parsed.savedAt ?? new Date().toISOString(),
        iot:
          iot && typeof iot.serviceToken === 'string' && typeof iot.ssecurity === 'string'
            ? {
                serviceToken: iot.serviceToken,
                ssecurity: iot.ssecurity,
                cUserId: iot.cUserId ?? parsed.userId,
                savedAt: iot.savedAt ?? new Date().toISOString()
              }
            : undefined
      }
      return auth
    }
  } catch {
    // 文件不存在或损坏时按未登录处理
  }
  auth = null
  return null
}

export async function saveAuth(next: MiAuth): Promise<void> {
  auth = next
  const file = authFile()
  await fs.mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.tmp`
  await fs.writeFile(tmp, JSON.stringify(next, null, 2), 'utf8')
  await fs.rename(tmp, file)
}

export async function clearAuth(): Promise<void> {
  auth = null
  try {
    await fs.unlink(authFile())
  } catch {
    // 本来就不存在
  }
}

function readSetCookies(headers: Headers): string[] {
  const holder = headers as Headers & { getSetCookie?: () => string[] }
  if (typeof holder.getSetCookie === 'function') return holder.getSetCookie()
  const raw = headers.get('set-cookie')
  if (!raw) return []
  return raw.split(/,(?=[^;,]+=)/)
}

async function readAccountJson(
  response: Response
): Promise<{ data: Record<string, unknown>; text: string }> {
  const text = await response.text()
  const marker = '&&&START&&&'
  const index = text.indexOf(marker)
  const json = index >= 0 ? text.slice(index + marker.length) : text
  return { data: JSON.parse(json) as Record<string, unknown>, text }
}

/**
 * nonce 是 19 位整数，JSON.parse 会丢精度导致 clientSign 校验失败，这里直接取原文数字。
 */
function rawNonce(text: string, fallback: unknown): string {
  const match = /"nonce":(\d+)/.exec(text)
  return match ? match[1] : String(fallback)
}

/**
 * 用 passToken 换取 micoapi 的 serviceToken。
 * 首次登录时传入页面登录拿到的 userId/passToken，续期时直接使用本地凭证。
 */
export async function refreshServiceToken(seed?: MiAuthSeed): Promise<MiAuth> {
  const base = seed ?? auth
  if (!base) throw new Error('请先登录小米账号')

  const cookies = [
    'sdkVersion=3.9',
    `deviceId=${base.deviceId}`,
    `passToken=${base.passToken}`
  ]
  if (base.userId) cookies.push(`userId=${base.userId}`)

  const loginRes = await fetch(`${ACCOUNT_BASE}serviceLogin?sid=micoapi&_json=true`, {
    headers: { 'User-Agent': MI_UA, Cookie: cookies.join('; ') }
  })
  const { data: login, text: loginText } = await readAccountJson(loginRes)
  const code = Number(login.code ?? 0)
  const location = typeof login.location === 'string' ? login.location : ''
  const nonce = login.nonce
  const ssecurity = typeof login.ssecurity === 'string' ? login.ssecurity : ''
  if (code !== 0 || !location || !ssecurity || nonce === undefined) {
    throw new Error('小米账号登录已过期，请重新登录')
  }

  const nsec = `nonce=${rawNonce(loginText, nonce)}&${ssecurity}`
  const clientSign = createHash('sha1').update(nsec).digest('base64')
  const stsUrl = `${location}&clientSign=${encodeURIComponent(clientSign)}`
  // 与 miservice 对齐：sts 换票不带 iOS APP UA，优先使用浏览器 UA / 默认 UA
  const uaVariants: Array<string | undefined> = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    undefined
  ]
  let serviceToken = ''
  for (const ua of uaVariants) {
    const headers: Record<string, string> = {}
    if (ua) headers['User-Agent'] = ua
    const stsRes = await fetch(stsUrl, { redirect: 'manual', headers })
    const tokenCookie = readSetCookies(stsRes.headers).find((item) =>
      item.trim().startsWith('serviceToken=')
    )
    if (tokenCookie) {
      serviceToken = tokenCookie.trim().slice('serviceToken='.length).split(';')[0]
      break
    }
  }
  if (!serviceToken) throw new Error('获取小米登录凭证失败，请重新登录')

  const next: MiAuth = {
    userId: typeof login.userId === 'string' && login.userId ? login.userId : base.userId ?? '',
    passToken: typeof login.passToken === 'string' && login.passToken ? login.passToken : base.passToken,
    serviceToken,
    deviceId: base.deviceId,
    savedAt: new Date().toISOString()
  }
  await saveAuth(next)
  return next
}

/**
 * 换取米家云（xiaomiio）凭证，用于 miot 设备属性控制。
 * 与音箱用的 micoapi 凭证相互独立，保存在同一份本地凭证文件里。
 */
export async function refreshIotToken(seed?: MiAuthSeed): Promise<MiIotAuth> {
  const base = seed ?? auth
  if (!base) throw new Error('请先登录小米账号')
  if (!base.passToken) throw new Error('小米账号登录已过期，请重新登录')

  const cookies = ['sdkVersion=3.9', `deviceId=${base.deviceId}`, `passToken=${base.passToken}`]
  if (base.userId) cookies.push(`userId=${base.userId}`)

  const loginRes = await fetch(`${ACCOUNT_BASE}serviceLogin?sid=${IOT_SID}&_json=true`, {
    headers: { 'User-Agent': MI_UA, Cookie: cookies.join('; ') }
  })
  const { data: login, text: loginText } = await readAccountJson(loginRes)
  const code = Number(login.code ?? 0)
  const location = typeof login.location === 'string' ? login.location : ''
  const nonce = login.nonce
  const ssecurity = typeof login.ssecurity === 'string' ? login.ssecurity : ''
  if (code !== 0 || !location || !ssecurity || nonce === undefined) {
    throw new Error('小米账号登录已过期，请重新登录')
  }

  const nsec = `nonce=${rawNonce(loginText, nonce)}&${ssecurity}`
  const clientSign = createHash('sha1').update(nsec).digest('base64')
  const stsUrl = `${location}&clientSign=${encodeURIComponent(clientSign)}`
  const uaVariants: Array<string | undefined> = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    undefined
  ]
  let setCookies: string[] = []
  for (const ua of uaVariants) {
    const headers: Record<string, string> = {}
    if (ua) headers['User-Agent'] = ua
    const stsRes = await fetch(stsUrl, { redirect: 'manual', headers })
    const cookiesNow = readSetCookies(stsRes.headers).map((item) => item.trim())
    if (cookiesNow.some((item) => item.startsWith('serviceToken='))) {
      setCookies = cookiesNow
      break
    }
  }
  const tokenCookie = setCookies.find((item) => item.startsWith('serviceToken='))
  if (!tokenCookie) throw new Error('获取米家控制凭证失败，请重新登录小米账号')
  const serviceToken = tokenCookie.slice('serviceToken='.length).split(';')[0] ?? ''
  const cUserIdCookie = setCookies.find((item) => item.startsWith('cUserId='))
  const cookieUserId = cUserIdCookie?.slice('cUserId='.length).split(';')[0]
  const cUserId =
    (typeof login.cUserId === 'string' && login.cUserId) || cookieUserId || base.userId || ''

  const next: MiIotAuth = {
    serviceToken,
    ssecurity,
    cUserId,
    savedAt: new Date().toISOString()
  }
  if (auth) {
    auth = { ...auth, iot: next }
    await saveAuth(auth)
  }
  return next
}

/** 取本地米家云凭证；缺失或过期时自动换取一次 */
export async function ensureIotAuth(maxAgeDays = 10): Promise<MiIotAuth> {
  const current = auth?.iot
  if (current?.serviceToken && current.ssecurity) {
    const age = Date.now() - Date.parse(current.savedAt)
    if (Number.isFinite(age) && age < maxAgeDays * 24 * 60 * 60 * 1000) return current
  }
  return refreshIotToken()
}

/** 调用 MiNA 云服务；401 或鉴权错误时用 passToken 刷新一次并重试 */
export async function minaRequest(
  path: string,
  payload?: Record<string, string>,
  allowRetry = true
): Promise<unknown> {
  if (!auth) throw new Error('请先登录小米账号')
  const requestId = newRequestId()
  let url = `${MINA_BASE}${path}`
  let body: string | undefined
  if (payload) {
    body = new URLSearchParams({ ...payload, requestId }).toString()
  } else {
    url += `${path.includes('?') ? '&' : '?'}requestId=${requestId}`
  }

  const response = await fetch(url, {
    method: payload ? 'POST' : 'GET',
    headers: {
      'User-Agent': MI_UA,
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: `userId=${auth.userId}; serviceToken=${auth.serviceToken}`
    },
    body
  })

  if (response.status === 401 || response.status === 403) {
    if (!allowRetry) throw new Error('小爱音箱登录已失效，请重新登录')
    await refreshServiceToken()
    return minaRequest(path, payload, false)
  }

  const result = (await response.json().catch(() => null)) as {
    code?: number
    message?: string
    data?: unknown
  } | null
  if (!result) throw new Error(`小米服务返回异常（${response.status}）`)
  if (result.code !== 0) {
    const message = result.message || `小米服务请求失败（${result.code ?? response.status}）`
    if (allowRetry && /auth|token|login|expire/i.test(message)) {
      await refreshServiceToken()
      return minaRequest(path, payload, false)
    }
    throw new Error(message)
  }
  return result.data
}
