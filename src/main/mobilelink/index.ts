import { randomBytes, randomInt } from 'crypto'
import { promises as fs } from 'fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'http'
import { hostname } from 'os'
import { join } from 'path'
import { app, ipcMain } from 'electron'
import type {
  AppData,
  MobileLinkState,
  MobileOp,
  MobileOpResult,
  MobileSnapshot,
  MobileOpsRequest,
  TvCastFirewallStatus
} from '../../shared/types'
import log from '../logger'
import { startDiscovery } from './discovery'
import {
  authorizeMobileLinkFirewall,
  getMobileLinkFirewallStatus,
  MOBILE_LINK_DISCOVERY_PORT,
  MOBILE_LINK_HTTP_PORT
} from './firewall'
import {
  findDeviceByToken,
  listDevices,
  revokeDevice,
  setMobileStoreDir,
  touchDevice,
  upsertDevice,
  type StoredDevice
} from './store'

const logger = log.scope('mobilelink')

const CODE_TTL_MS = 5 * 60 * 1000
const OPS_TIMEOUT_MS = 10_000
const MAX_OPS_BODY = 64 * 1024
const MAX_WORK_BYTES = 10 * 1024 * 1024
const WORK_MIME_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp'
}
const OP_KINDS = new Set<MobileOp['kind']>([
  'checkin.create',
  'checkin.delete',
  'ledger.create',
  'ledger.delete'
])

interface MobileLinkHandlers {
  getData: () => AppData | null
  worksDir: () => string
  sendToRenderer: (channel: string, payload: unknown) => boolean
  version: string
}

let handlers: MobileLinkHandlers | null = null
let server: Server | null = null
let stopDiscovery: (() => void) | null = null
let running = false
let lastError: string | null = null
let firewall: TvCastFirewallStatus = 'missing'
let pairCode: { code: string; expiresAt: number } | null = null
const pendingOps = new Map<
  string,
  { resolve: (results: MobileOpResult[]) => void; timer: NodeJS.Timeout }
>()

function nowISO(): string {
  return new Date().toISOString()
}

function cors(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Mime, X-File-Name')
  res.setHeader('Access-Control-Max-Age', '86400')
  res.setHeader('Cache-Control', 'no-store')
}

function sendJSON(res: ServerResponse, status: number, body: unknown): void {
  cors(res)
  const text = JSON.stringify(body)
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(text)
}

function readBody(req: IncomingMessage, limit: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    req.on('data', (chunk: Buffer) => {
      total += chunk.length
      if (total > limit) {
        reject(new Error('payload too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function bearerToken(req: IncomingMessage): string {
  const header = req.headers.authorization
  if (typeof header !== 'string') return ''
  return header.replace(/^Bearer\s+/i, '').trim()
}

async function authenticate(req: IncomingMessage): Promise<StoredDevice | null> {
  return findDeviceByToken(bearerToken(req))
}

function sanitizeDeviceId(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
}

function sanitizeDeviceName(value: unknown): string {
  if (typeof value !== 'string') return ''
  const name = value.trim().replace(/\s+/g, ' ')
  return name ? name.slice(0, 40) : ''
}

function sanitizeOps(value: unknown): MobileOp[] {
  if (!Array.isArray(value)) return []
  const ops: MobileOp[] = []
  for (const item of value.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue
    const candidate = item as Partial<MobileOp>
    if (typeof candidate.id !== 'string' || !candidate.id) continue
    if (!candidate.kind || !OP_KINDS.has(candidate.kind)) continue
    if (!candidate.payload || typeof candidate.payload !== 'object') continue
    ops.push({ id: candidate.id.slice(0, 80), kind: candidate.kind, payload: candidate.payload })
  }
  return ops
}

function buildSnapshot(data: AppData): MobileSnapshot {
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const { parentPin, ...settings } = data.settings
  return {
    rev: String(Date.now()),
    serverTime: nowISO(),
    children: data.children,
    activities: data.activities,
    goals: data.goals,
    checkins: data.checkins.filter((item) => item.date >= since),
    ledger: data.ledger ?? [],
    ledgerAllowances: data.ledgerAllowances ?? [],
    rules: data.rules,
    awards: data.awards,
    rewards: data.rewards,
    redemptions: data.redemptions ?? [],
    medalAdjustments: data.medalAdjustments ?? [],
    settings,
    hasParentPin: Boolean(parentPin),
    activeChildId: data.activeChildId
  }
}

async function stateSnapshot(): Promise<MobileLinkState> {
  const devices = await listDevices()
  return {
    running,
    port: MOBILE_LINK_HTTP_PORT,
    error: lastError,
    code: pairCode && pairCode.expiresAt > Date.now() ? pairCode.code : null,
    codeExpiresAt:
      pairCode && pairCode.expiresAt > Date.now() ? new Date(pairCode.expiresAt).toISOString() : null,
    devices,
    firewall
  }
}

async function broadcastState(): Promise<void> {
  stateSnapshot()
    .then((state) => handlers?.sendToRenderer('mobilelink:state', state))
    .catch((error) => logger.warn('推送手机联动状态失败', error))
}

function refreshFirewall(): Promise<void> {
  return getMobileLinkFirewallStatus()
    .then((status) => {
      firewall = status
    })
    .catch(() => undefined)
}

function ensurePairCode(): string {
  if (pairCode && pairCode.expiresAt > Date.now()) return pairCode.code
  pairCode = {
    code: String(randomInt(0, 1_000_000)).padStart(6, '0'),
    expiresAt: Date.now() + CODE_TTL_MS
  }
  return pairCode.code
}

function applyOpsOnRenderer(requestId: string, ops: MobileOp[]): Promise<MobileOpResult[]> {
  return new Promise((resolve, reject) => {
    if (!handlers?.sendToRenderer('mobilelink:apply-ops', { requestId, ops } satisfies MobileOpsRequest)) {
      reject(new Error('renderer unavailable'))
      return
    }
    const timer = setTimeout(() => {
      pendingOps.delete(requestId)
      reject(new Error('apply timeout'))
    }, OPS_TIMEOUT_MS)
    pendingOps.set(requestId, { resolve, timer })
  })
}

async function handlePair(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let parsed: { code?: unknown; deviceId?: unknown; deviceName?: unknown }
  try {
    parsed = JSON.parse((await readBody(req, 4096)).toString('utf8'))
  } catch {
    sendJSON(res, 400, { ok: false, error: '请求格式不正确' })
    return
  }
  const code = typeof parsed.code === 'string' ? parsed.code.trim() : ''
  const deviceId = sanitizeDeviceId(parsed.deviceId)
  if (!deviceId) {
    sendJSON(res, 400, { ok: false, error: '设备标识无效' })
    return
  }
  if (!pairCode || pairCode.expiresAt <= Date.now()) {
    sendJSON(res, 401, { ok: false, error: '配对码已过期，请在电脑上刷新' })
    return
  }
  if (code !== pairCode.code) {
    sendJSON(res, 401, { ok: false, error: '配对码不正确' })
    return
  }
  const name = sanitizeDeviceName(parsed.deviceName) || '手机'
  const existing = (await listDevices()).find((device) => device.id === deviceId)
  // 支持多台手机：配对成功后立即换一个新码，家长不用手动刷新就能继续配下一台
  pairCode = null
  ensurePairCode()
  const device = await upsertDevice({
    id: deviceId,
    name,
    token: existing ? undefined : randomBytes(32).toString('hex')
  })
  logger.info(`手机已配对：${device.name} (${device.id})`)
  await broadcastState()
  sendJSON(res, 200, { ok: true, token: device.token, name: hostname() })
}

async function handleWorks(
  req: IncomingMessage,
  res: ServerResponse,
  device: StoredDevice
): Promise<void> {
  const mime = String(req.headers['x-mime'] ?? '')
    .toLowerCase()
    .split(';')[0]
    .trim()
  const ext = WORK_MIME_EXT[mime]
  if (!ext) {
    sendJSON(res, 415, { ok: false, error: '只支持 PNG / JPG / WebP 图片' })
    return
  }
  let body: Buffer
  try {
    body = await readBody(req, MAX_WORK_BYTES)
  } catch {
    sendJSON(res, 413, { ok: false, error: '图片太大，最多 10MB' })
    return
  }
  if (!body.length) {
    sendJSON(res, 400, { ok: false, error: '图片内容为空' })
    return
  }
  const dir = handlers?.worksDir()
  if (!dir) {
    sendJSON(res, 503, { ok: false, error: '电脑端未就绪' })
    return
  }
  const name = `${Date.now()}-${randomBytes(4).toString('hex')}.${ext}`
  try {
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(join(dir, name), body)
  } catch (error) {
    logger.error('保存手机上传的作品失败', error)
    sendJSON(res, 500, { ok: false, error: '电脑端保存图片失败' })
    return
  }
  await touchDevice(device.id, { lastSeenAt: nowISO() })
  sendJSON(res, 200, { ok: true, path: name, size: body.length, mime })
}

async function handleOps(
  req: IncomingMessage,
  res: ServerResponse,
  device: StoredDevice
): Promise<void> {
  let parsed: { ops?: unknown }
  try {
    parsed = JSON.parse((await readBody(req, MAX_OPS_BODY)).toString('utf8'))
  } catch {
    sendJSON(res, 400, { ok: false, error: '请求格式不正确' })
    return
  }
  const ops = sanitizeOps(parsed.ops)
  if (ops.length === 0) {
    sendJSON(res, 400, { ok: false, error: '没有可同步的操作' })
    return
  }
  const requestId = randomBytes(8).toString('hex')
  let results: MobileOpResult[]
  try {
    results = await applyOpsOnRenderer(requestId, ops)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message === 'renderer unavailable') {
      sendJSON(res, 503, { ok: false, error: '电脑端主界面未打开，请先打开应用' })
      return
    }
    sendJSON(res, 504, { ok: false, error: '电脑端处理超时，请稍后重试' })
    return
  }
  const now = nowISO()
  await touchDevice(device.id, {
    lastSeenAt: now,
    lastSyncAt: results.some((item) => item.ok) ? now : undefined
  })
  sendJSON(res, 200, { ok: true, results })
  void broadcastState()
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  handler: MobileLinkHandlers
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const path = url.pathname
  if (req.method === 'OPTIONS') {
    cors(res)
    res.writeHead(204)
    res.end()
    return
  }

  if (path === '/mobile/ping' && (req.method === 'GET' || req.method === 'HEAD')) {
    sendJSON(res, 200, {
      ok: true,
      app: 'growbuddy',
      name: hostname(),
      version: handler.version,
      port: MOBILE_LINK_HTTP_PORT
    })
    return
  }

  if (path === '/mobile/pair' && req.method === 'POST') {
    await handlePair(req, res)
    return
  }

  if (path === '/mobile/snapshot' && req.method === 'GET') {
    const device = await authenticate(req)
    if (!device) {
      sendJSON(res, 401, { ok: false, error: '配对已失效，请重新配对' })
      return
    }
    const data = handler.getData()
    if (!data) {
      sendJSON(res, 503, { ok: false, error: '电脑端数据还没准备好' })
      return
    }
    // 手机每次同步都会带上自己的型号名，方便家长在多台设备里认出来
    const reportedName = sanitizeDeviceName(url.searchParams.get('name'))
    const renamed = Boolean(reportedName && reportedName !== device.name)
    await touchDevice(device.id, {
      lastSeenAt: nowISO(),
      name: reportedName || undefined
    })
    if (renamed) void broadcastState()
    sendJSON(res, 200, { ok: true, snapshot: buildSnapshot(data) })
    return
  }

  if (path === '/mobile/works' && req.method === 'POST') {
    const device = await authenticate(req)
    if (!device) {
      sendJSON(res, 401, { ok: false, error: '配对已失效，请重新配对' })
      return
    }
    await handleWorks(req, res, device)
    return
  }

  if (path === '/mobile/ops' && req.method === 'POST') {
    const device = await authenticate(req)
    if (!device) {
      sendJSON(res, 401, { ok: false, error: '配对已失效，请重新配对' })
      return
    }
    await handleOps(req, res, device)
    return
  }

  sendJSON(res, 404, { ok: false, error: 'not found' })
}

export function initMobileLink(input: MobileLinkHandlers): void {
  handlers = input
  setMobileStoreDir(join(app.getPath('userData')))

  server = createServer((req, res) => {
    if (!handlers) {
      sendJSON(res, 503, { ok: false, error: '服务未就绪' })
      return
    }
    handle(req, res, handlers).catch((error) => {
      logger.warn('处理手机联动请求失败', error)
      if (!res.headersSent) sendJSON(res, 500, { ok: false, error: '电脑端处理失败' })
      else res.end()
    })
  })

  server.on('error', (error) => {
    running = false
    lastError = error.message
    logger.warn('手机联动服务启动失败', error)
    void broadcastState()
  })

  server.listen(MOBILE_LINK_HTTP_PORT, '0.0.0.0', () => {
    running = true
    lastError = null
    logger.info(`手机联动服务已启动：http://0.0.0.0:${MOBILE_LINK_HTTP_PORT}`)
    void broadcastState()
  })

  stopDiscovery = startDiscovery(() => ({
    name: hostname(),
    version: input.version,
    port: MOBILE_LINK_HTTP_PORT
  }))

  void refreshFirewall()

  ipcMain.handle('mobilelink:get-state', async () => {
    await refreshFirewall()
    return stateSnapshot()
  })
  ipcMain.handle('mobilelink:new-code', async () => {
    ensurePairCode()
    const state = await stateSnapshot()
    handlers?.sendToRenderer('mobilelink:state', state)
    return state
  })
  ipcMain.handle('mobilelink:revoke', async (_event, deviceId: string) => {
    await revokeDevice(String(deviceId))
    const state = await stateSnapshot()
    handlers?.sendToRenderer('mobilelink:state', state)
    return state
  })
  ipcMain.handle('mobilelink:firewall-status', async () => {
    await refreshFirewall()
    return firewall
  })
  ipcMain.handle('mobilelink:firewall-authorize', async () => {
    const result = await authorizeMobileLinkFirewall()
    await refreshFirewall()
    void broadcastState()
    return result
  })
  ipcMain.on(
    'mobilelink:ops-result',
    (_event, payload: { requestId?: unknown; results?: unknown }) => {
      const requestId = typeof payload?.requestId === 'string' ? payload.requestId : ''
      const entry = pendingOps.get(requestId)
      if (!entry) return
      pendingOps.delete(requestId)
      clearTimeout(entry.timer)
      const results = Array.isArray(payload.results) ? (payload.results as MobileOpResult[]) : []
      entry.resolve(results)
    }
  )
}

export function shutdownMobileLink(): void {
  pendingOps.forEach((entry) => clearTimeout(entry.timer))
  pendingOps.clear()
  stopDiscovery?.()
  stopDiscovery = null
  if (server) {
    server.close()
    server = null
  }
  running = false
  handlers = null
}

/** 供设置卡片展示：当前服务监听的端口 */
export const MOBILE_LINK_PORTS = {
  http: MOBILE_LINK_HTTP_PORT,
  discovery: MOBILE_LINK_DISCOVERY_PORT
}
