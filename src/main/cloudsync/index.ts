import { app, ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import type { AppData, MobileOp, SproutChatResult, SproutListenResult, SproutSpeakResult, SproutStatusResult, SproutTranscribeResult } from '../../shared/types'
import { isMobileOpKind } from '../../shared/sync/opKinds'
import type {
  CloudAuthResult,
  CloudSyncDevice,
  CloudSyncState,
  PairResult,
  SyncManifest
} from '../../shared/sync/types'
import log from '../logger'
import type {
  ReciteRecording,
  SpeechEvaluateInput,
  SpeechEvaluateResult,
  SpeechStatus
} from '../../shared/speech'
import { createSyncCore } from '../sync/core'
import type { SyncResult } from '../sync/handlers'
import { resolveMediaPath, saveUploadedMedia } from '../sync/media'
import { localLanAddresses } from '../discovery'
import { LanLink } from '../lanlink'
import { LanAuthStore } from '../lanlink/auth'
import {
  defaultCloudConfig,
  loadCloudConfig,
  normalizeServerUrl,
  saveCloudConfig,
  type CloudSyncConfig
} from './config'
import { CloudTunnel } from './tunnel'

const logger = log.scope('cloudsync')

/** 家庭网络里路由器假死、服务端半开连接时，fetch 会一直挂着；给所有云端请求一个硬超时 */
const REQUEST_TIMEOUT_MS = 15_000
/** 主动重连的最小间隔，避免唤醒/网络事件叠加时连开好几条隧道 */
const RECONNECT_GUARD_MS = 3_000

/** 把底层超时/断网错误翻译成家长看得懂的一句话 */
function friendlyRequestError(error: unknown): Error {
  if (error instanceof Error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return new Error('连接服务器超时（15 秒），请检查网络或服务器地址')
    }
    if (error.name === 'TypeError' && /fetch failed/i.test(error.message)) {
      return new Error('连不上服务器，请检查网络或服务器地址')
    }
    return error
  }
  return new Error('网络请求失败')
}

/** 管理后台展示用的平台标识 */
function desktopPlatform(): string {
  if (process.platform === 'win32') return 'windows'
  if (process.platform === 'darwin') return 'macos'
  return process.platform
}

export interface CloudSyncOptions {
  getData: () => AppData | null
  worksDir: () => string
  sendToRenderer: (channel: string, payload: unknown) => boolean
  version: string
  /**
   * 手机端小芽的语音能力：手机上没有云端 Key，也没存 AppData，
   * 所以「听」和「说」都由手机经中转回到电脑端来做（业务动作仍由手机界面执行）。
   */
  sprout?: {
    listen: (input: { wavBase64: string; childId?: string | null }) => Promise<SproutListenResult>
    speak: (input: { text: string; childId?: string | null }) => Promise<SproutSpeakResult>
    chat: (input: { text: string; childId?: string | null; history?: unknown }) => Promise<SproutChatResult>
    transcribe: (input: { wavBase64: string }) => Promise<SproutTranscribeResult>
    status: () => SproutStatusResult
  }
}

interface ApiError {
  ok?: boolean
  error?: string
  code?: string
}

function mapDevice(item: Record<string, unknown>): CloudSyncDevice {
  return {
    id: String(item.id ?? ''),
    name: String(item.name ?? ''),
    kind: item.kind === 'desktop' ? 'desktop' : 'mobile',
    pairedAt: String(item.pairedAt ?? ''),
    lastSeenAt: item.lastSeenAt ? String(item.lastSeenAt) : null,
    revoked: Boolean(item.revoked)
  }
}

function sanitizeOps(value: unknown): MobileOp[] {
  if (!Array.isArray(value)) return []
  const ops: MobileOp[] = []
  for (const item of value.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue
    const candidate = item as Partial<MobileOp>
    if (typeof candidate.id !== 'string' || !candidate.id) continue
    // 与局域网通道、云端中继共用同一份白名单，避免这里写死一份导致云端同步静默丢操作
    if (!isMobileOpKind(candidate.kind)) continue
    if (!candidate.payload || typeof candidate.payload !== 'object') continue
    ops.push({ id: candidate.id.slice(0, 80), kind: candidate.kind, payload: candidate.payload })
  }
  return ops
}

export class CloudSync {
  private readonly options: CloudSyncOptions
  private config: CloudSyncConfig = defaultCloudConfig()
  private status: CloudSyncState['status'] = 'disabled'
  private error: string | null = null
  private lastConnectedAt: string | null = null
  private devices: CloudSyncDevice[] = []
  private pairingCode: string | null = null
  private pairingCodeExpiresAt: string | null = null
  private readonly lanAuth = new LanAuthStore()
  private readonly core = createSyncCore({
    getData: () => this.options.getData(),
    sendToRenderer: (channel, payload) => this.options.sendToRenderer(channel, payload)
  })
  private readonly lan: LanLink
  private tunnel: CloudTunnel | null = null
  private disposed = false
  private lastReconnectAt = 0

  constructor(options: CloudSyncOptions) {
    this.options = options
    this.lan = new LanLink({
      handlers: this.core.handlers,
      auth: this.lanAuth,
      worksDir: options.worksDir,
      version: options.version,
      enabled: false
    })
  }

  async init(): Promise<void> {
    this.config = await loadCloudConfig()
    if (!this.config.deviceId) {
      this.config.deviceId = `dev_${randomUUID()}`
      await saveCloudConfig(this.config)
    }
    await this.lanAuth.load()
    await this.lan.setEnabled(this.config.enabled && this.config.lanEnabled)
    if (this.config.enabled && this.config.deviceToken) {
      logger.info('初始化云端同步', {
        serverUrl: this.config.serverUrl,
        familyId: this.config.familyId,
        deviceId: this.config.deviceId,
        deviceName: this.config.deviceName
      })
      this.startTunnel()
    } else {
      logger.warn('云端同步未启动', {
        enabled: this.config.enabled,
        hasToken: Boolean(this.config.deviceToken)
      })
      this.status = this.config.enabled ? 'disconnected' : 'disabled'
    }
    this.registerIpc()
    this.broadcast()
  }

  /**
   * 给语音桥用的服务端地址与设备令牌。
   * 没有登录/没令牌时返回 null —— 语音桥据此把识别标成「未配置」，而不是报网络错误。
   */
  voiceEndpoint(): { baseUrl: string; token: string } | null {
    const baseUrl = normalizeServerUrl(this.config.serverUrl)
    if (!baseUrl || !this.config.deviceToken) return null
    return { baseUrl, token: this.config.deviceToken }
  }

  getState(): CloudSyncState {
    const lanState = this.lan.getState()
    return {
      enabled: this.config.enabled,
      serverUrl: this.config.serverUrl,
      familyId: this.config.familyId,
      email: this.config.email,
      deviceId: this.config.deviceId,
      deviceName: this.config.deviceName,
      status: this.status,
      error: this.error,
      lastConnectedAt: this.lastConnectedAt,
      lanEnabled: this.config.lanEnabled,
      lanRunning: lanState.running,
      lanPort: lanState.port,
      lanError: lanState.error,
      lanFirewall: lanState.firewall,
      devices: this.devices,
      pairingCode: this.pairingCode,
      pairingCodeExpiresAt: this.pairingCodeExpiresAt
    }
  }

  private broadcast(): void {
    this.options.sendToRenderer('cloudsync:state', this.getState())
  }

  /**
   * 语音评测是否可用：服务端没配密钥、没注册云端或断网时返回 enabled=false，
   * 渲染层据此决定「自动测评」还是退回「家人陪着确认」。
   */
  async speechStatus(): Promise<SpeechStatus> {
    const fallback: SpeechStatus = {
      ok: false,
      enabled: false,
      passScore: 90,
      maxSeconds: 55
    }
    if (!this.config.deviceToken || !normalizeServerUrl(this.config.serverUrl)) {
      return { ...fallback, error: '还没有开启云端同步，古诗自动测评需要连上服务器' }
    }
    try {
      const data = await this.api<{
        ok: boolean
        enabled: boolean
        configured?: boolean
        passScore: number
        maxSeconds: number
        scoreCoeff?: number
        provider?: string
      }>('GET', '/v1/speech/status')
      return { ...data, ok: true }
    } catch (error) {
      return {
        ...fallback,
        error: error instanceof Error ? error.message : '语音评测暂时不可用'
      }
    }
  }

  /** 把一段 16k WAV 交给服务端评测；密钥只在服务端，桌面端不经手 */
  async speechEvaluate(input: SpeechEvaluateInput): Promise<SpeechEvaluateResult> {
    if (!this.config.deviceToken || !normalizeServerUrl(this.config.serverUrl)) {
      return {
        ok: false,
        code: 'not_paired',
        error: '还没有开启云端同步，古诗自动测评需要连上服务器'
      }
    }
    try {
      return await this.api<SpeechEvaluateResult>('POST', '/v1/speech/poem-eval', input)
    } catch (error) {
      const err = error as Error & { code?: string }
      return {
        ok: false,
        code: err.code ?? 'request_failed',
        error: err.message || '这次录音没有评测成功，请再背一次',
        retryable: true
      }
    }
  }

  /** 家长重听：服务端存了哪些录音（给 childId 就只取这个孩子的） */
  async speechRecordings(query: { limit?: number; poemId?: string; childId?: string } = {}): Promise<{
    ok: boolean
    archive: boolean
    items: ReciteRecording[]
    error?: string
  }> {
    if (!this.config.deviceToken || !normalizeServerUrl(this.config.serverUrl)) {
      return { ok: false, archive: false, items: [], error: '还没有开启云端同步，听不了存档的录音' }
    }
    const params = new URLSearchParams()
    if (query.limit) params.set('limit', String(query.limit))
    if (query.poemId) params.set('poemId', query.poemId)
    if (query.childId) params.set('childId', query.childId)
    const suffix = params.toString() ? `?${params}` : ''
    try {
      const data = await this.api<{ archive?: boolean; items?: ReciteRecording[] }>(
        'GET',
        `/v1/speech/recordings${suffix}`
      )
      return { ok: true, archive: data.archive !== false, items: data.items ?? [] }
    } catch (error) {
      return {
        ok: false,
        archive: false,
        items: [],
        error: error instanceof Error ? error.message : '取不到录音列表'
      }
    }
  }

  /**
   * 取回一条录音给渲染层播放。
   * 音频是二进制，走 data URL 交给 <audio src>，渲染层不用经手 token。
   */
  async speechRecordingAudio(
    recordingId: string
  ): Promise<{ ok: boolean; dataUrl?: string; error?: string }> {
    const base = normalizeServerUrl(this.config.serverUrl)
    if (!this.config.deviceToken || !base) {
      return { ok: false, error: '还没有开启云端同步，听不了存档的录音' }
    }
    try {
      const response = await fetch(
        `${base}/v1/speech/recordings/${encodeURIComponent(recordingId)}/audio`,
        {
          headers: {
            authorization: `Bearer ${this.config.deviceToken}`,
            'x-client-version': this.options.version,
            'x-client-platform': desktopPlatform()
          },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        }
      )
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as ApiError
        return { ok: false, error: data.error || `这条录音暂时听不了（HTTP ${response.status}）` }
      }
      const buffer = Buffer.from(await response.arrayBuffer())
      return { ok: true, dataUrl: `data:audio/wav;base64,${buffer.toString('base64')}` }
    } catch (error) {
      return { ok: false, error: friendlyRequestError(error).message }
    }
  }

  private async api<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    body?: unknown
  ): Promise<T> {
    const base = normalizeServerUrl(this.config.serverUrl)
    if (!base) throw new Error('请先填写服务器地址')
    const headers: Record<string, string> = {}
    if (body !== undefined) headers['content-type'] = 'application/json'
    if (this.config.deviceToken) headers.authorization = `Bearer ${this.config.deviceToken}`
    headers['x-client-version'] = this.options.version
    headers['x-client-platform'] = desktopPlatform()
    let response: Response
    try {
      response = await fetch(`${base}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      })
    } catch (error) {
      throw friendlyRequestError(error)
    }
    const data = (await response.json().catch(() => ({}))) as T & ApiError
    if (!response.ok || data.ok === false) {
      const err = new Error(data.error || `请求失败（HTTP ${response.status}）`) as Error & {
        code?: string
      }
      if (data.code) err.code = data.code
      throw err
    }
    return data
  }

  private startTunnel(): void {
    this.tunnel?.stop()
    this.tunnel = new CloudTunnel({
      serverUrl: normalizeServerUrl(this.config.serverUrl),
      token: this.config.deviceToken,
      deviceId: this.config.deviceId,
      appVersion: this.options.version,
      platform: desktopPlatform(),
      onStatus: (status, error) => {
        this.status = status
        this.error = error ?? null
        if (status === 'connected') {
          this.lastConnectedAt = new Date().toISOString()
          void this.refreshDevices()
        }
        this.broadcast()
      },
      onRequest: (method, message) => this.handleRequest(method, message),
      onUpload: (stream, meta) =>
        saveUploadedMedia(stream, {
          worksDir: this.options.worksDir(),
          requestedName: meta.name
        }),
      onResolveMedia: (name, variant) => resolveMediaPath(this.options.worksDir(), name, variant),
      onDevices: (devices) => {
        const hashes = devices
          .filter((item) => item.kind === 'mobile' && item.tokenHash)
          .map((item) => item.tokenHash)
        void this.lanAuth.setHashes(hashes)
        const merged = new Map(this.devices.map((item) => [item.id, item]))
        for (const item of devices) {
          if (!item.id) continue
          const existing = merged.get(item.id)
          merged.set(item.id, {
            id: item.id,
            name: item.name || existing?.name || '手机',
            kind: item.kind === 'desktop' ? 'desktop' : 'mobile',
            pairedAt: existing?.pairedAt ?? '',
            lastSeenAt: existing?.lastSeenAt ?? null,
            revoked: false
          })
        }
        this.devices = [...merged.values()]
        this.broadcast()
      }
    })
    this.tunnel.start()
  }

  private async handleRequest(
    method: string,
    message: Record<string, unknown>
  ): Promise<SyncResult> {
    if (method === 'manifest') {
      const result = this.core.handlers.manifest()
      const lan = this.lan.getState()
      const body = result.body as { manifest?: SyncManifest } | undefined
      if (result.status === 200 && lan.running && body?.manifest) {
        // 云端清单里带上局域网入口：手机即使收不到 UDP 广播，
        // 也能在下次同步时直接单播探测这些地址，切回直连。
        body.manifest = {
          ...body.manifest,
          lan: { port: lan.port, hosts: localLanAddresses() }
        }
      }
      return result
    }
    if (method === 'part') {
      const headers = (message.headers ?? {}) as Record<string, unknown>
      const ifNoneMatch =
        typeof headers['if-none-match'] === 'string' ? headers['if-none-match'] : undefined
      return this.core.handlers.part(message.name, ifNoneMatch)
    }
    if (method === 'ops') {
      const payload = (message.payload ?? {}) as { ops?: unknown }
      return this.core.handlers.ops(sanitizeOps(payload.ops))
    }
    // 手机端小芽：只借用电脑的耳朵和嗓子，业务动作由手机自己执行
    if (method === 'sprout-listen') {
      if (!this.options.sprout) {
        return { status: 503, code: 'sprout_unavailable', message: '小芽还没准备好' }
      }
      const payload = (message.payload ?? {}) as Record<string, unknown>
      const wavBase64 = typeof payload.wavBase64 === 'string' ? payload.wavBase64 : ''
      if (!wavBase64) return { status: 400, code: 'bad_request', message: '录音数据不完整' }
      const result = await this.options.sprout.listen({
        wavBase64,
        childId: typeof payload.childId === 'string' ? payload.childId : null
      })
      return { status: 200, body: result }
    }
    if (method === 'sprout-speak') {
      if (!this.options.sprout) {
        return { status: 503, code: 'sprout_unavailable', message: '小芽还没准备好' }
      }
      const payload = (message.payload ?? {}) as Record<string, unknown>
      const text = typeof payload.text === 'string' ? payload.text : ''
      if (!text.trim()) return { status: 400, code: 'bad_request', message: '没有要念的话' }
      const result = await this.options.sprout.speak({
        text,
        childId: typeof payload.childId === 'string' ? payload.childId : null
      })
      return { status: 200, body: result }
    }
    if (method === 'sprout-chat') {
      if (!this.options.sprout) {
        return { status: 503, code: 'sprout_unavailable', message: '小芽还没准备好' }
      }
      const payload = (message.payload ?? {}) as Record<string, unknown>
      const text = typeof payload.text === 'string' ? payload.text.trim() : ''
      if (!text) return { status: 400, code: 'bad_request', message: '没有要聊的话' }
      const result = await this.options.sprout.chat({
        text,
        childId: typeof payload.childId === 'string' ? payload.childId : null,
        history: payload.history
      })
      return { status: 200, body: result }
    }
    if (method === 'sprout-transcribe') {
      if (!this.options.sprout) {
        return { status: 503, code: 'sprout_unavailable', message: '小芽还没准备好' }
      }
      const payload = (message.payload ?? {}) as Record<string, unknown>
      const wavBase64 = typeof payload.wavBase64 === 'string' ? payload.wavBase64 : ''
      if (!wavBase64) return { status: 400, code: 'bad_request', message: '录音数据不完整' }
      const result = await this.options.sprout.transcribe({ wavBase64 })
      return { status: 200, body: result }
    }
    if (method === 'sprout-status') {
      if (!this.options.sprout) {
        return {
          status: 200,
          body: { cloudReady: false, modelReady: false, turnsToday: 0, turnsPerDay: 0, cooldownMs: 0 }
        }
      }
      return { status: 200, body: this.options.sprout.status() }
    }
    return { status: 400, code: 'unknown_method', message: '未知的同步请求' }
  }

  async register(input: {
    serverUrl: string
    email: string
    password: string
    familyName: string
    inviteCode?: string
  }): Promise<CloudAuthResult> {
    try {
      this.config.serverUrl = normalizeServerUrl(input.serverUrl)
      this.config.email = input.email.trim()
      const result = await this.api<{
        token: string
        familyId: string
        familyName: string
        deviceId: string
        deviceName: string
      }>('POST', '/v1/auth/register', {
        email: input.email.trim(),
        password: input.password,
        familyName: input.familyName.trim() || '我的家',
        deviceName: this.config.deviceName,
        deviceId: this.config.deviceId,
        inviteCode: input.inviteCode?.trim()
      })
      await this.applyAuthResult(result)
      return { ok: true }
    } catch (error) {
      const err = error as Error & { code?: string }
      return { ok: false, error: err.message || '注册失败', code: err.code }
    }
  }

  async login(input: {
    serverUrl: string
    email: string
    password: string
    takeover?: boolean
  }): Promise<CloudAuthResult> {
    try {
      this.config.serverUrl = normalizeServerUrl(input.serverUrl)
      this.config.email = input.email.trim()
      const result = await this.api<{
        token: string
        familyId: string
        familyName: string
        deviceId: string
        deviceName: string
      }>('POST', '/v1/auth/login', {
        email: input.email.trim(),
        password: input.password,
        deviceName: this.config.deviceName,
        deviceId: this.config.deviceId,
        takeover: Boolean(input.takeover)
      })
      await this.applyAuthResult(result)
      return { ok: true }
    } catch (error) {
      const err = error as Error & { code?: string }
      return { ok: false, error: err.message || '登录失败', code: err.code }
    }
  }

  private async applyAuthResult(result: {
    token: string
    familyId: string
    familyName: string
    deviceId: string
    deviceName: string
  }): Promise<void> {
    this.config.enabled = true
    this.config.deviceToken = result.token
    this.config.familyId = result.familyId
    this.config.deviceId = result.deviceId
    this.config.deviceName = result.deviceName
    await saveCloudConfig(this.config)
    await this.lan.setEnabled(this.config.lanEnabled)
    this.startTunnel()
    this.broadcast()
  }

  async logout(): Promise<void> {
    this.tunnel?.stop()
    this.tunnel = null
    this.config.enabled = false
    this.config.deviceToken = ''
    this.config.familyId = ''
    await saveCloudConfig(this.config)
    await this.lan.setEnabled(false)
    this.status = 'disabled'
    this.devices = []
    await this.lanAuth.setHashes([])
    this.broadcast()
  }

  async newPairingCode(): Promise<{ ok: boolean; code?: string; expiresAt?: string; error?: string }> {
    try {
      const result = await this.api<{ code: string; expiresAt: string }>(
        'POST',
        '/v1/family/pairing-code'
      )
      this.pairingCode = result.code
      this.pairingCodeExpiresAt = result.expiresAt
      this.broadcast()
      return { ok: true, code: result.code, expiresAt: result.expiresAt }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : '生成配对码失败' }
    }
  }

  async refreshDevices(): Promise<void> {
    try {
      const result = await this.api<{ devices: Record<string, unknown>[] }>(
        'GET',
        '/v1/family/devices'
      )
      this.devices = result.devices.map(mapDevice)
      const hashes = result.devices
        .filter((item) => item.kind === 'mobile' && !item.revoked && item.tokenHash)
        .map((item) => String(item.tokenHash))
      await this.lanAuth.setHashes(hashes)
      this.broadcast()
    } catch (error) {
      logger.warn('刷新设备列表失败', error)
    }
  }

  async revokeDevice(id: string): Promise<{ ok: boolean; error?: string }> {
    try {
      await this.api('DELETE', `/v1/family/devices/${encodeURIComponent(id)}`)
      await this.refreshDevices()
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : '撤销设备失败' }
    }
  }

  async setLanEnabled(enabled: boolean): Promise<void> {
    this.config.lanEnabled = enabled
    await saveCloudConfig(this.config)
    await this.lan.setEnabled(this.config.enabled && enabled)
    this.broadcast()
  }

  async authorizeFirewall(): Promise<{ ok: boolean; canceled?: boolean; error?: string }> {
    const result = await this.lan.authorizeFirewall()
    this.broadcast()
    return result
  }

  /**
   * 立即重建云端隧道。
   *
   * 用途：系统从睡眠唤醒、网卡切换、用户点「立即同步」。
   * 这些场景下旧 TCP 往往还是 ESTABLISHED，但中间设备早已把会话清掉，
   * 单靠心跳最长要等 45 秒；主动重连能做到“合盖打开就能同步”。
   */
  reconnect(reason: string, force = false): void {
    if (!this.config.enabled || !this.config.deviceToken) return
    const now = Date.now()
    if (!force && now - this.lastReconnectAt < RECONNECT_GUARD_MS) return
    this.lastReconnectAt = now
    logger.info('收到云端重连请求', { reason, status: this.status })
    if (this.tunnel) this.tunnel.reconnect(reason)
    else this.startTunnel()
    this.broadcast()
  }

  async syncNow(): Promise<void> {
    if (this.config.enabled && this.config.deviceToken) {
      this.reconnect('manual-sync', true)
    }
    this.broadcast()
  }

  private registerIpc(): void {
    ipcMain.handle('cloudsync:get-state', () => this.getState())
    ipcMain.handle('speech:status', () => this.speechStatus())
    ipcMain.handle('speech:evaluate', async (_event, input: SpeechEvaluateInput) =>
      this.speechEvaluate(input)
    )
    ipcMain.handle(
      'speech:recordings',
      (_event, query: { limit?: number; poemId?: string; childId?: string } = {}) =>
        this.speechRecordings(query)
    )
    ipcMain.handle('speech:recording-audio', (_event, id: string) =>
      this.speechRecordingAudio(id)
    )
    ipcMain.handle('cloudsync:register', async (_event, input: Parameters<CloudSync['register']>[0]) =>
      this.register(input)
    )
    ipcMain.handle('cloudsync:login', async (_event, input: Parameters<CloudSync['login']>[0]) =>
      this.login(input)
    )
    ipcMain.handle('cloudsync:logout', async () => {
      await this.logout()
      return { ok: true }
    })
    ipcMain.handle('cloudsync:new-pair-code', () => this.newPairingCode())
    ipcMain.handle('cloudsync:devices', async () => {
      await this.refreshDevices()
      return { ok: true, devices: this.devices }
    })
    ipcMain.handle('cloudsync:revoke-device', (_event, id: string) => this.revokeDevice(id))
    ipcMain.handle('cloudsync:set-lan-enabled', async (_event, enabled: boolean) => {
      await this.setLanEnabled(Boolean(enabled))
      return { ok: true }
    })
    ipcMain.handle('cloudsync:authorize-firewall', () => this.authorizeFirewall())
    ipcMain.handle('cloudsync:sync-now', async () => {
      await this.syncNow()
      return { ok: true }
    })
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const channel of [
      'cloudsync:get-state',
      'speech:status',
      'speech:evaluate',
      'speech:recordings',
      'speech:recording-audio',
      'cloudsync:register',
      'cloudsync:login',
      'cloudsync:logout',
      'cloudsync:new-pair-code',
      'cloudsync:devices',
      'cloudsync:revoke-device',
      'cloudsync:set-lan-enabled',
      'cloudsync:authorize-firewall',
      'cloudsync:sync-now'
    ]) {
      ipcMain.removeHandler(channel)
    }
    this.tunnel?.stop()
    this.tunnel = null
    this.lan.dispose()
    this.core.dispose()
  }
}

let instance: CloudSync | null = null

export async function initCloudSync(options: CloudSyncOptions): Promise<CloudSync> {
  instance?.dispose()
  instance = new CloudSync(options)
  await instance.init()
  return instance
}

export function shutdownCloudSync(): void {
  instance?.dispose()
  instance = null
}

export function getCloudSync(): CloudSync | null {
  return instance
}
