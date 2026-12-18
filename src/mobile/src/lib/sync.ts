import type { Checkin, HabitObservation, HabitWeight, LedgerDirection, LedgerEntry, MedalAdjustment, Redemption, WorkImage } from '@shared/types'
import type { StudyHomework, StudyRating } from '@shared/study'
import type { SyncManifest, SyncOp, SyncPartName, SyncParts } from '@shared/sync/types'
import { SYNC_PART_NAMES } from '@shared/sync/types'
import { applyParts, emptyParts } from '@shared/sync/merge'
import { HABIT_DEFAULT_SETTINGS, HABIT_LIMITS, buildHabitObservation, habitDailyUsed } from '@shared/habits'
import { redemptionBlockReason } from '@shared/sync/applyRedemptionOp'
import {
  MEDAL_ADJUST_REASON_LIMIT,
  medalAdjustBlockReason
} from '@shared/sync/applyMedalAdjustOp'
import {
  petAdoptBlockReason,
  petCareBlockReason,
  resolvePetEvolveStage
} from '@shared/sync/applyPetOp'
import { getSpecies } from '@shared/pets/catalog'
import { heardKey, type VoiceRole } from '@shared/voice'
import {
  createCloudTransport,
  createLanTransport,
  pingLan,
  Transport,
  TransportError,
  type ChannelKind
} from './transport'
import { findLanHost } from './discovery'
import {
  clearConfig,
  loadConfig,
  loadPartCache,
  loadQueue,
  readBase64,
  saveConfig,
  savePartCache,
  saveQueue,
  type MobileConfig,
  type PartCache
} from './storage'
import { deleteLocalImage, loadMedia, uploadLocalImage } from './image'
import { nowISO, todayKey, uid } from './format'
import { logger } from './logger'
import { isNative, platformLabel } from './native'
import { loadMobileVersion, mobileVersion } from './version'

export type ChannelState = 'lan' | 'cloud' | 'offline' | 'none'

/** 家庭名称等概况信息的刷新间隔：5 分钟，打开设置页时会强制刷新 */
const FAMILY_INFO_TTL_MS = 5 * 60 * 1000

export interface MobileState {
  ready: boolean
  config: MobileConfig | null
  parts: SyncParts | null
  activeChildId: string | null
  channel: ChannelState
  channelLabel: string
  syncing: boolean
  pending: number
  lastSyncAt: string | null
  error: string | null
  desktopOnline: boolean
  /** 电脑端版本（来自同步清单）；未同步过时为 null */
  desktopVersion: string | null
  /** 电脑端声音图鉴总句数；旧桌面端不带该字段时为 null */
  desktopVoiceTotal: number | null
}

/** 一次提交的结果：被日限额或 30 分钟合并拦下的孩子单独返回，手机端据此提示 */
export interface HabitRecordOutcome {
  created: HabitObservation[]
  skipped: Array<{ childId: string; reason: 'daily_limit' | 'duplicate' }>
}

interface Resolved {
  transport: Transport
  channel: ChannelKind
}

export function isTabletFormFactor(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iPad|Tablet/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) >= 600
}

function defaultDeviceName(): string {
  if (typeof navigator === 'undefined') return '宝贝的手机'
  return isTabletFormFactor() ? '宝贝的平板' : '宝贝的手机'
}

/** 本机默认的屏幕时间提醒设置：平板默认开启，手机默认关闭 */
export function defaultScreenTimeSettings(): { enabled: boolean; device: string } {
  return isTabletFormFactor()
    ? { enabled: true, device: '平板' }
    : { enabled: false, device: '手机' }
}

export function normalizeServerUrl(value: string): string {
  const text = value.trim().replace(/\/+$/, '')
  if (!text) return ''
  if (/^https?:\/\//i.test(text)) return text
  return `https://${text}`
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

const initialState: MobileState = {
  ready: false,
  config: null,
  parts: null,
  activeChildId: null,
  channel: 'none',
  channelLabel: '未连接',
  syncing: false,
  pending: 0,
  lastSyncAt: null,
  error: null,
  desktopOnline: false,
  desktopVersion: null,
  desktopVoiceTotal: null
}

export class SyncEngine {
  private config: MobileConfig | null = null
  private cache: PartCache = { parts: null, etags: {}, savedAt: null }
  private queue: SyncOp[] = []
  private state: MobileState = initialState
  private readonly listeners = new Set<() => void>()
  private transport: Transport | null = null
  private syncing = false
  private started = false
  private syncTimer: ReturnType<typeof setTimeout> | null = null
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private retryDelay = 5000
  private lanBlockedUntil = 0
  /** 云端清单刚发现可用局域网地址，等本轮同步收尾后立刻再走一次直连 */
  private lanHintRetry = false
  private interval: ReturnType<typeof setInterval> | null = null
  /** 家庭概况（名称等）最近一次向服务端刷新的时间，避免每次同步都多打一次请求 */
  private familyInfoAt = 0
  private familyInfoBusy = false

  getSnapshot = (): MobileState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private setState(patch: Partial<MobileState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }

  async start(): Promise<void> {
    if (this.started) return
    this.started = true
    await loadMobileVersion()
    this.config = await loadConfig()
    this.cache = await loadPartCache()
    this.queue = await loadQueue()
    if (this.config && !this.config.screenTime) {
      this.config.screenTime = defaultScreenTimeSettings()
      await saveConfig(this.config)
    }
    const activeChildId =
      this.config?.activeChildId ??
      this.cache.parts?.meta.activeChildId ??
      this.cache.parts?.meta.children[0]?.id ??
      null
    this.setState({
      ready: true,
      config: this.config,
      parts: this.cache.parts,
      activeChildId,
      pending: this.queue.length,
      lastSyncAt: this.config?.lastSyncAt ?? null,
      channel: this.config?.deviceToken ? 'cloud' : 'none',
      channelLabel: this.config?.deviceToken ? '等待同步' : '未连接'
    })

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleWake)
      document.addEventListener('visibilitychange', this.handleVisibility)
      this.interval = setInterval(() => {
        if (document.visibilityState === 'visible') void this.sync()
      }, 60_000)
    }

    if (this.config?.deviceToken) void this.sync()
    logger.info('engine', '移动端启动完成', {
      pending: this.queue.length,
      channel: this.state.channel,
      paired: Boolean(this.config?.deviceToken)
    })
  }

  stop(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleWake)
      document.removeEventListener('visibilitychange', this.handleVisibility)
    }
    if (this.interval) clearInterval(this.interval)
    if (this.syncTimer) clearTimeout(this.syncTimer)
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.interval = null
    this.syncTimer = null
    this.retryTimer = null
    this.started = false
  }

  private handleWake = (): void => {
    void this.sync()
  }

  private handleVisibility = (): void => {
    if (document.visibilityState === 'visible') void this.sync()
  }

  async pair(input: {
    serverUrl: string
    code: string
    deviceName?: string
  }): Promise<{ ok: boolean; error?: string }> {
    const base = normalizeServerUrl(input.serverUrl)
    if (!base) return { ok: false, error: '请填写服务器地址' }
    const code = input.code.trim()
    if (!/^\d{6}$/.test(code)) return { ok: false, error: '配对码是 6 位数字' }
    try {
      const response = await fetchWithTimeout(
        `${base}/v1/pair`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-client-version': mobileVersion(),
            'x-client-platform': platformLabel()
          },
          body: JSON.stringify({ code, deviceName: input.deviceName?.trim() || defaultDeviceName() })
        },
        20_000
      )
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        token?: string
        familyId?: string
        familyName?: string
        deviceId?: string
        deviceName?: string
      }
      if (!response.ok || !data.ok || !data.token || !data.familyId) {
        return { ok: false, error: data.error || `配对失败（HTTP ${response.status}）` }
      }
      const config: MobileConfig = {
        serverUrl: base,
        familyId: data.familyId,
        familyName: data.familyName ?? '我的家',
        deviceId: data.deviceId ?? '',
        deviceName: data.deviceName ?? defaultDeviceName(),
        deviceToken: data.token,
        lanEnabled: true,
        lanHost: null,
        lanPort: null,
        lastSyncAt: null,
        activeChildId: null,
        screenTime: defaultScreenTimeSettings()
      }
      this.config = config
      await saveConfig(config)
      this.familyInfoAt = Date.now()
      this.setState({ config, channel: 'cloud', channelLabel: '云端同步', error: null })
      await this.pullInitial()
      void this.sync()
      return { ok: true }
    } catch (error) {
      const message =
        (error as Error)?.name === 'AbortError'
          ? '连接服务器超时，请检查网络或地址'
          : '连接不上服务器，请检查地址与网络'
      return { ok: false, error: message }
    }
  }

  async unpair(): Promise<void> {
    this.config = null
    this.cache = { parts: null, etags: {}, savedAt: null }
    this.queue = []
    this.transport = null
    await clearConfig()
    await savePartCache(this.cache)
    await saveQueue([])
    this.setState({
      ...initialState,
      ready: true,
      channel: 'none',
      channelLabel: '未连接'
    })
  }

  async setLanEnabled(enabled: boolean): Promise<void> {
    if (!this.config) return
    this.config.lanEnabled = enabled
    await saveConfig(this.config)
    this.setState({ config: { ...this.config } })
  }

  async setActiveChild(childId: string): Promise<void> {
    if (!this.config) return
    this.config.activeChildId = childId
    await saveConfig(this.config)
    this.setState({ activeChildId: childId, config: { ...this.config } })
  }

  async setScreenTimeSettings(
    patch: Partial<{ enabled: boolean; device: string }>
  ): Promise<void> {
    if (!this.config) return
    const current = this.config.screenTime ?? defaultScreenTimeSettings()
    this.config.screenTime = { ...current, ...patch }
    await saveConfig(this.config)
    this.setState({ config: { ...this.config } })
  }

  /**
   * 「以电脑为准」：丢弃本机分区 ETag，整份重新拉取电脑端数据。
   * 本机待同步操作（离线打卡、照顾等）仍保留，电脑上线后照常提交。
   */
  async acceptDesktopTruth(): Promise<{ ok: boolean; error?: string }> {
    if (!this.config?.deviceToken) return { ok: false, error: '尚未配对' }
    this.cache = { ...this.cache, etags: {} }
    await savePartCache(this.cache)
    await this.sync()
    if (!this.state.desktopOnline) {
      return { ok: false, error: this.state.error ?? '电脑未连接，稍后再试' }
    }
    logger.info('sync', '已按电脑端重新拉取全部分区', {
      desktopVersion: this.state.desktopVersion
    })
    return { ok: true }
  }

  /* -------------------------------- 同步核心 ------------------------------- */

  private async pullInitial(): Promise<void> {
    try {
      const transport = createCloudTransport(this.config!.serverUrl, this.config!.deviceToken)
      await this.pull(transport)
    } catch {
      // 首屏拉取失败时保留配对结果，后续自动重试
    }
  }

  private async pickTransport(): Promise<Resolved> {
    const config = this.config!
    if (config.lanEnabled && Date.now() >= this.lanBlockedUntil) {
      let host = config.lanHost && config.lanPort ? { ip: config.lanHost, port: config.lanPort } : null
      if (host && !(await pingLan(host.ip, host.port)).ok) host = null
      if (!host) {
        const found = await findLanHost()
        if (found) host = { ip: found.ip, port: found.port }
      }
      if (host) {
        if (config.lanHost !== host.ip || config.lanPort !== host.port) {
          config.lanHost = host.ip
          config.lanPort = host.port
          await saveConfig(config)
          this.setState({ config: { ...config } })
        }
        return {
          transport: createLanTransport(host.ip, host.port, config.deviceToken),
          channel: 'lan'
        }
      }
      this.lanBlockedUntil = Date.now() + 60_000
    }
    return {
      transport: createCloudTransport(config.serverUrl, config.deviceToken),
      channel: 'cloud'
    }
  }

  /**
   * 云端清单里带回了电脑的局域网地址：逐个单播探测，成功后缓存。
   *
   * 这是 UDP 广播发现失败时的兜底。路由器的 AP 隔离、系统防火墙或
   * 代理 TUN 都可能只挡广播、不挡单播；只要浏览器能打开电脑的
   * 18770 端口，这里就能连上。
   */
  private async applyLanHints(manifest: SyncManifest): Promise<void> {
    const config = this.config
    const hint = manifest.lan
    if (!config || !config.lanEnabled || !hint || !hint.port || !Array.isArray(hint.hosts)) return

    const cached =
      config.lanHost && config.lanPort ? `${config.lanHost}:${config.lanPort}` : ''
    if (cached && hint.hosts.some((ip) => `${ip}:${hint.port}` === cached)) return

    for (const ip of hint.hosts.slice(0, 8)) {
      if (!ip) continue
      const probe = await pingLan(ip, hint.port)
      if (!probe.ok) continue
      const port = probe.port ?? hint.port
      if (config.lanHost === ip && config.lanPort === port) return
      config.lanHost = ip
      config.lanPort = port
      await saveConfig(config)
      this.setState({ config: { ...config } })
      this.lanBlockedUntil = 0
      if (this.state.channel !== 'lan') {
        this.lanHintRetry = true
        // 本轮已经结束（例如启动首拉）时，finally 不会再执行，直接补一次
        if (!this.syncing) this.scheduleSync()
      }
      logger.info('sync', '云端清单发现局域网地址', { host: ip, port })
      return
    }
  }

  private async pull(transport: Transport): Promise<SyncManifest> {
    const manifest = await transport.manifest()
    this.applyDesktopMeta(manifest)
    // 云端清单可能带着电脑的局域网地址；先试单播，成功就缓存下来，
    // 下一次同步即可绕开被路由器/系统拦掉的 UDP 广播。
    void this.applyLanHints(manifest)
    const next: Partial<SyncParts> = {}
    const etags = { ...this.cache.etags }
    for (const name of SYNC_PART_NAMES as SyncPartName[]) {
      try {
        const result = await transport.part(name, etags[name])
        if (!result.notModified && result.part != null) {
          ;(next as Record<string, unknown>)[name] = result.part
          etags[name] = result.etag ?? manifest.parts[name]
        } else if (!etags[name] && manifest.parts[name]) {
          etags[name] = manifest.parts[name]
        }
      } catch (error) {
        // 旧版服务端不认识新增分区时跳过，避免整次同步失败
        if (error instanceof TransportError && error.status === 400) continue
        throw error
      }
    }
    const parts = applyParts(this.cache.parts ?? emptyParts(), next, this.queue)
    this.cache = { parts, etags, savedAt: nowISO() }
    await savePartCache(this.cache)
    this.applyActiveChild(parts)
    return manifest
  }

  private applyActiveChild(parts: SyncParts): void {
    const children = parts.meta.children
    const current = this.state.activeChildId
    const valid = current && children.some((child) => child.id === current)
    const fallback = parts.meta.activeChildId ?? children[0]?.id ?? null
    const activeChildId = valid ? current : fallback
    this.setState({ parts, activeChildId })
  }

  /** 记录电脑端版本与声音图鉴总数：两端不一致时界面据此提示「以电脑为准」 */
  private applyDesktopMeta(manifest: SyncManifest): void {
    const desktopVersion =
      typeof manifest.desktopVersion === 'string' && manifest.desktopVersion
        ? manifest.desktopVersion
        : null
    const desktopVoiceTotal =
      typeof manifest.voiceTotal === 'number' && Number.isFinite(manifest.voiceTotal)
        ? Math.max(0, Math.floor(manifest.voiceTotal))
        : null
    if (
      desktopVersion === this.state.desktopVersion &&
      desktopVoiceTotal === this.state.desktopVoiceTotal
    ) {
      return
    }
    this.setState({ desktopVersion, desktopVoiceTotal })
    if (desktopVersion && desktopVersion !== mobileVersion()) {
      logger.warn('sync', '手机包与电脑端版本不一致', {
        mobile: mobileVersion(),
        desktop: desktopVersion
      })
    }
  }

  private async flush(transport: Transport): Promise<boolean> {
    if (!this.queue.length) return false
    const batch = this.queue.slice(0, 200)
    const localFiles = new Map<string, string[]>()

    const uploadImageArray = async (images: WorkImage[]): Promise<{ images: WorkImage[]; locals: string[] }> => {
      const locals: string[] = []
      const out: WorkImage[] = []
      for (const image of images) {
        if (image.path.startsWith('local:')) {
          const remote = await transport.upload({
            name: `mobile-${uid('m')}.jpg`,
            mime: image.mime || 'image/jpeg',
            blob: await localBlob(image.path)
          })
          locals.push(image.path)
          out.push({ ...image, path: remote.name, syncedAt: nowISO() })
        } else {
          out.push(image)
        }
      }
      return { images: out, locals }
    }

    for (const op of batch) {
      if (op.kind === 'checkin.create') {
        const payload = op.payload as Checkin
        if (!payload?.images?.some((image) => image.path.startsWith('local:'))) continue
        const { images, locals } = await uploadImageArray(payload.images)
        localFiles.set(op.id, locals)
        op.payload = { ...payload, images }
      } else if (op.kind === 'study.homework.upsert') {
        const payload = op.payload as StudyHomework
        const assigned = payload?.assignedImages ?? []
        const completed = payload?.completedImages ?? []
        const hasLocal = [...assigned, ...completed].some((image) => image.path.startsWith('local:'))
        if (!hasLocal) continue
        const assignedRes = await uploadImageArray(assigned)
        const completedRes = await uploadImageArray(completed)
        localFiles.set(op.id, [...assignedRes.locals, ...completedRes.locals])
        op.payload = {
          ...payload,
          assignedImages: assignedRes.images.length ? assignedRes.images : payload.assignedImages,
          completedImages: completedRes.images.length ? completedRes.images : payload.completedImages
        }
      }
    }

    await saveQueue(this.queue)
    const results = await transport.ops(batch)
    const okIds = new Set(results.filter((result) => result.ok).map((result) => result.id))
    // 电脑端明确判定不会成功的操作（如兑换时勋章不足）直接丢弃，避免一直重试并让本地一直显示乐观结果
    const fatalIds = new Set(
      results.filter((result) => !result.ok && result.fatal).map((result) => result.id)
    )
    const failed = results.find((result) => !result.ok && !result.fatal)

    for (const op of batch) {
      if (!okIds.has(op.id)) continue
      const locals = localFiles.get(op.id) ?? []
      for (const local of locals) await deleteLocalImage(local)
    }

    this.queue = this.queue.filter((op) => !okIds.has(op.id) && !fatalIds.has(op.id))
    if (fatalIds.size) {
      // 丢弃被拒操作后必须整份重拉：服务端分区没变化时原本会返回 304，
      // 本地会一直保留乐观扣减的余额和记录。
      this.cache.etags = {}
    }
    if (!okIds.size) {
      if (fatalIds.size) {
        const rejected = results.find((result) => fatalIds.has(result.id))
        logger.warn('sync', rejected?.error ?? '操作被电脑端拒绝', { opId: rejected?.id })
        await saveQueue(this.queue)
        // 连同清空的 etag 一起落盘：即使接下来的重拉失败，重启后也会走整份拉取纠正乐观结果
        await savePartCache(this.cache)
        this.setState({
          pending: this.queue.length,
          error: rejected?.error ?? '这次操作没有通过电脑端校验'
        })
        // 返回 true 让调用方重新拉取分区，把本地的乐观结果显示回电脑端的真实数据
        return true
      }
      // 全部失败：保留队列并给出原因
      logger.error('sync', failed?.error ?? '操作同步失败', { opId: failed?.id })
      this.setState({ error: failed?.error ?? '同步暂时失败，稍后会再试' })
      return false
    }
    await saveQueue(this.queue)
    await savePartCache(this.cache)
    const rejectedFatal = results.find((result) => !result.ok && result.fatal)
    this.setState({
      pending: this.queue.length,
      error: failed
        ? failed.error ?? '部分记录未同步'
        : rejectedFatal
          ? rejectedFatal.error ?? '有操作没有通过电脑端校验'
          : null
    })
    return true
  }

  async sync(): Promise<void> {
    if (!this.config?.deviceToken || this.syncing) return
    // 家庭名称这类服务端信息不在同步分区里，单独刷新；失败不影响正常同步
    void this.refreshFamilyInfo()
    this.syncing = true
    this.setState({ syncing: true, error: null })
    logger.info('sync', '开始同步', { pending: this.queue.length, lanEnabled: this.config.lanEnabled })
    try {
      let resolved = await this.pickTransport()
      if (resolved.channel === 'lan') {
        try {
          await this.run(resolved)
        } catch (error) {
          if (error instanceof TransportError && error.offline) {
            this.lanBlockedUntil = Date.now() + 60_000
            resolved = {
              transport: createCloudTransport(this.config.serverUrl, this.config.deviceToken),
              channel: 'cloud'
            }
            await this.run(resolved)
          } else {
            throw error
          }
        }
      } else {
        await this.run(resolved)
      }
      this.retryDelay = 5000
      if (this.retryTimer) clearTimeout(this.retryTimer)
      this.retryTimer = null
    } catch (error) {
      const transportError =
        error instanceof TransportError
          ? error
          : new TransportError(error instanceof Error ? error.message : '同步失败')
      if (transportError.offline) {
        logger.warn('sync', '电脑未连接，记录保留在本机', { pending: this.queue.length })
        this.setState({
          channel: 'offline',
          channelLabel: '电脑未连接',
          desktopOnline: false,
          error: '电脑未连接，记录已保存在手机，电脑上线后会自动同步'
        })
        this.scheduleRetry()
      } else {
        logger.error('sync', transportError.message, {
          status: transportError.status,
          code: transportError.code,
          pending: this.queue.length
        })
        this.setState({
          channel: 'cloud',
          channelLabel: '云端同步',
          error: transportError.message
        })
        if (transportError.status === 401) {
          this.setState({ error: '配对已失效，请在设置中重新配对' })
        } else {
          this.scheduleRetry()
        }
      }
    } finally {
      this.syncing = false
      this.setState({ syncing: false })
      if (this.lanHintRetry) {
        this.lanHintRetry = false
        this.scheduleSync()
      }
    }
  }

  /**
   * 刷新服务端维护的家庭信息（家庭名称）。
   * 配对时的名称会一直留在本地配置里，服务端改名后（后台/另一端注册）必须主动拉一次才会更新。
   */
  async refreshFamilyInfo(force = false): Promise<void> {
    const config = this.config
    if (!config?.deviceToken) return
    const now = Date.now()
    if (!force && (this.familyInfoBusy || now - this.familyInfoAt < FAMILY_INFO_TTL_MS)) return
    this.familyInfoAt = now
    this.familyInfoBusy = true
    try {
      const response = await fetchWithTimeout(
        `${normalizeServerUrl(config.serverUrl)}/v1/family/info`,
        {
          headers: {
            authorization: `Bearer ${config.deviceToken}`,
            'x-client-version': mobileVersion(),
            'x-client-platform': platformLabel()
          }
        },
        10_000
      )
      if (!response.ok) return
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean
        familyId?: string
        familyName?: string
        deviceName?: string
      }
      if (!data.ok) return
      const familyName = typeof data.familyName === 'string' ? data.familyName.trim() : ''
      const deviceName = typeof data.deviceName === 'string' ? data.deviceName.trim() : ''
      const current = this.config
      if (!current || current !== config) return
      const patch: Partial<MobileConfig> = {}
      if (familyName && familyName !== current.familyName) patch.familyName = familyName
      if (deviceName && deviceName !== current.deviceName) patch.deviceName = deviceName
      if (!Object.keys(patch).length) return
      Object.assign(current, patch)
      await saveConfig(current)
      this.setState({ config: { ...current } })
    } catch {
      // 服务端不可达或旧版服务端没有这个接口时静默跳过，下次同步再试
    } finally {
      this.familyInfoBusy = false
    }
  }

  /**
   * 把内存里的临时诊断日志上报出去，供排查同步 / 兑换问题。
   * 优先回传给家里那台电脑（局域网直连，日志直接写进电脑的 logs 目录），
   * 电脑不可达时再走云端通道；任一通道成功就清空本地缓冲。
   */
  async uploadDiagnostics(): Promise<{ ok: boolean; error?: string; count?: number }> {
    const config = this.config
    if (!config?.deviceToken) return { ok: false, error: '尚未配对，无法上报' }

    const entries = logger.entries().map((entry) => ({
      level: entry.level,
      topic: entry.topic,
      message: entry.message,
      at: entry.at,
      extra: entry.extra
    }))
    const context: Record<string, unknown> = {
      channel: this.state.channel,
      channelLabel: this.state.channelLabel,
      pending: this.state.pending,
      lastSyncAt: this.state.lastSyncAt,
      error: this.state.error,
      desktopOnline: this.state.desktopOnline,
      networkOnline: typeof navigator !== 'undefined' ? navigator.onLine : null
    }

    if (!entries.length) return { ok: true, count: 0 }

    const lan = await this.sendLogsToDesktop(entries, context, config)
    if (lan.ok) {
      logger.clear()
      return { ok: true, count: lan.count ?? entries.length }
    }
    if (lan.reason && !lan.reachable) {
      // 电脑不在线是常态，先记一笔再走云端
      logger.info('diagnostics', '电脑端不在线，改走云端上报', { reason: lan.reason })
    }

    try {
      const response = await fetchWithTimeout(
        `${normalizeServerUrl(config.serverUrl)}/v1/diagnostics/logs`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${config.deviceToken}`,
            'content-type': 'application/json',
            'x-client-version': mobileVersion(),
            'x-client-platform': platformLabel()
          },
          body: JSON.stringify({ context, entries }),
        },
        20_000
      )
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string; count?: number }
      if (!response.ok || !data.ok) {
        return { ok: false, error: data.error ?? `上报失败（HTTP ${response.status}）` }
      }
      logger.clear()
      return { ok: true, count: data.count ?? entries.length }
    } catch (error) {
      const message = error instanceof Error ? error.message : '上报失败，请检查网络'
      logger.error('diagnostics', '诊断日志上报失败', { message })
      return { ok: false, error: message }
    }
  }

  /** 局域网直连把日志写进电脑端日志文件；连不上时返回 reachable=false，交给云端兜底 */
  private async sendLogsToDesktop(
    entries: { level: string; topic: string; message: string; at: string; extra?: Record<string, unknown> }[],
    context: Record<string, unknown>,
    config: MobileConfig
  ): Promise<{ ok: boolean; reachable: boolean; count?: number; reason?: string }> {
    const host =
      config.lanHost && config.lanPort ? { ip: config.lanHost, port: config.lanPort } : null
    if (!host) return { ok: false, reachable: false, reason: '还没有局域网地址' }

    try {
      const probe = await pingLan(host.ip, host.port)
      if (!probe.ok) return { ok: false, reachable: false, reason: '电脑端 ping 不通' }
      const response = await fetchWithTimeout(
        `http://${host.ip}:${host.port}/lan/log`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${config.deviceToken}`,
            'content-type': 'application/json',
            'x-client-version': mobileVersion(),
            'x-client-platform': platformLabel()
          },
          body: JSON.stringify({
            source: 'phone',
            deviceName: config.deviceName,
            appVersion: mobileVersion(),
            platform: platformLabel(),
            entries,
            context
          })
        },
        10_000
      )
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; count?: number }
      if (!response.ok || !data.ok) {
        return { ok: false, reachable: true, reason: `电脑端返回 ${response.status}` }
      }
      return { ok: true, reachable: true, count: data.count }
    } catch (error) {
      return {
        ok: false,
        reachable: false,
        reason: error instanceof Error ? error.message : '电脑端不可达'
      }
    }
  }

  private async run(resolved: Resolved): Promise<void> {
    const { transport, channel } = resolved
    this.transport = transport
    await this.pull(transport)
    if (this.queue.length) {
      const changed = await this.flush(transport)
      if (changed) await this.pull(transport)
    }
    const lastSyncAt = nowISO()
    if (this.config) {
      this.config.lastSyncAt = lastSyncAt
      await saveConfig(this.config)
    }
    this.setState({
      channel,
      channelLabel: transport.label,
      desktopOnline: true,
      lastSyncAt,
      pending: this.queue.length,
      config: this.config ? { ...this.config } : null
    })
    logger.info('sync', '同步完成', { channel, pending: this.queue.length })
  }

  private scheduleRetry(): void {
    if (this.retryTimer) return
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null
      this.retryDelay = Math.min(this.retryDelay * 2, 60_000)
      void this.sync()
    }, this.retryDelay)
  }

  private scheduleSync(): void {
    if (this.syncTimer) clearTimeout(this.syncTimer)
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null
      void this.sync()
    }, 600)
  }

  /* -------------------------------- 本地写操作 ------------------------------ */

  private async enqueue(op: SyncOp): Promise<void> {
    await this.enqueueAll([op])
  }

  /** 一次提交多条操作：只重放一次缓存，避免多选孩子 / 多公约时反复重算分区 */
  private async enqueueAll(ops: SyncOp[]): Promise<void> {
    if (ops.length === 0) return
    this.queue.push(...ops)
    await saveQueue(this.queue)
    const parts = applyParts(this.cache.parts ?? emptyParts(), {}, this.queue)
    this.cache.parts = parts
    await savePartCache(this.cache)
    this.setState({ parts, pending: this.queue.length, error: null })
    this.scheduleSync()
  }

  async toggleCheckin(activityId: string): Promise<void> {
    const parts = this.cache.parts
    const childId = this.state.activeChildId
    if (!parts || !childId) return
    const date = todayKey()
    const existing = parts.checkins.find(
      (item) => item.childId === childId && item.activityId === activityId && item.date === date
    )
    if (existing) {
      await this.enqueue({ id: uid('op'), kind: 'checkin.delete', payload: { id: existing.id } })
      return
    }
    const checkin: Checkin = {
      id: uid('chk'),
      childId,
      activityId,
      date,
      at: nowISO(),
      by: 'child',
      shared: false
    }
    await this.enqueue({ id: uid('op'), kind: 'checkin.create', payload: checkin })
  }

  async addWorkCheckin(input: {
    activityId: string
    note: string
    images?: WorkImage[]
  }): Promise<boolean> {
    const childId = this.state.activeChildId
    if (!childId) return false
    const checkin: Checkin = {
      id: uid('chk'),
      childId,
      activityId: input.activityId,
      date: todayKey(),
      at: nowISO(),
      by: 'child',
      note: input.note.slice(0, 100),
      images: input.images,
      shared: false
    }
    await this.enqueue({ id: uid('op'), kind: 'checkin.create', payload: checkin })
    return true
  }

  async deleteCheckin(id: string): Promise<void> {
    await this.enqueue({ id: uid('op'), kind: 'checkin.delete', payload: { id } })
  }

  async addLedger(input: {
    direction: LedgerDirection
    amount: number
    note: string
  }): Promise<boolean> {
    const childId = this.state.activeChildId
    if (!childId) return false
    const amount = Math.round(input.amount)
    if (amount <= 0) return false
    const entry: LedgerEntry = {
      id: uid('led'),
      childId,
      direction: input.direction,
      amount,
      note: input.note.trim().slice(0, 40) || (input.direction === 'income' ? '收入' : '支出'),
      date: todayKey(),
      at: nowISO(),
      by: 'child'
    }
    await this.enqueue({ id: uid('op'), kind: 'ledger.create', payload: entry })
    return true
  }

  async deleteLedger(id: string): Promise<void> {
    await this.enqueue({ id: uid('op'), kind: 'ledger.delete', payload: { id } })
  }

  /**
   * 用勋章兑换奖励：先按电脑端同一套规则预检（余额、库存、可兑月份 / 日期、次数上限、计时冲突），
   * 通过后进入待同步队列，由电脑端做最终裁决并落库。
   * 屏幕时间兑换会在电脑端自动开始计时，计时随同步回到本机。
   */
  async redeemReward(input: {
    rewardId: string
    note?: string
  }): Promise<{ ok: boolean; error?: string }> {
    const parts = this.cache.parts
    const childId = this.state.activeChildId
    if (!parts || !childId) return { ok: false, error: '请先选择孩子' }
    const reward = parts.meta.rewards.find((item) => item.id === input.rewardId)
    if (!reward) return { ok: false, error: '奖励已经不在货架上啦' }
    const reason = redemptionBlockReason(
      {
        children: parts.meta.children,
        rewards: parts.meta.rewards,
        redemptions: parts.redemptions,
        awards: parts.awards,
        medalAdjustments: parts.medalAdjustments,
        timers: parts.timers,
        settings: parts.meta.settings
      },
      reward,
      childId,
      todayKey()
    )
    if (reason) {
      logger.warn('redeem', reason, { rewardId: input.rewardId, reward: reward.name })
      return { ok: false, error: reason }
    }

    const record: Redemption = {
      id: uid('redeem'),
      childId,
      reward: reward.name,
      cost: Math.round(Number(reward.cost) || 0),
      note: input.note?.trim() ? input.note.trim().slice(0, 40) : undefined,
      date: todayKey(),
      at: nowISO(),
      rewardId: reward.id,
      type: reward.type
    }
    await this.enqueue({ id: uid('op'), kind: 'redemption.create', payload: record })
    logger.info('redeem', '兑换请求已入队', {
      rewardId: reward.id,
      reward: reward.name,
      cost: record.cost,
      type: record.type,
      pending: this.queue.length
    })
    return { ok: true }
  }

  /**
   * 家长在手机 / 平板上给孩子增减勋章：先按电脑端同一套规则预检（孩子、数量、原因、余额），
   * 通过后进入待同步队列，由电脑端做最终裁决并落库，余额随 medalAdjustments 分区同步回来。
   */
  async adjustMedals(input: {
    amount: number
    reason: string
  }): Promise<{ ok: boolean; error?: string; balance?: number }> {
    const parts = this.cache.parts
    const childId = this.state.activeChildId
    if (!parts || !childId) return { ok: false, error: '请先选择孩子' }
    const amount = Math.round(Number(input.amount) || 0)
    const reason = input.reason.trim().replace(/\s+/g, '').slice(0, MEDAL_ADJUST_REASON_LIMIT)
    const blocked = medalAdjustBlockReason(
      {
        children: parts.meta.children,
        awards: parts.awards,
        medalAdjustments: parts.medalAdjustments,
        redemptions: parts.redemptions
      },
      { childId, amount, reason }
    )
    if (blocked) {
      logger.warn('medal', blocked, { childId, amount })
      return { ok: false, error: blocked }
    }
    const record: MedalAdjustment = {
      id: uid('adjust'),
      childId,
      amount,
      reason,
      at: nowISO(),
      by: 'parent'
    }
    await this.enqueue({ id: uid('op'), kind: 'medal.adjust', payload: record })
    logger.info('medal', '勋章调整已入队', { childId, amount, reason, pending: this.queue.length })
    return { ok: true }
  }

  /**
   * 领养养成物：先按电脑端同一套规则预检（孩子、物种、勋章余额），
   * 通过后生成 pet.id 与 redemption.id 进入待同步队列，由电脑端做最终裁决。
   * 两个 id 都是手机端生成的，重试与重复提交靠它们幂等。
   */
  async adoptCompanion(speciesId: string): Promise<{ ok: boolean; error?: string; petId?: string }> {
    const parts = this.cache.parts
    const childId = this.state.activeChildId
    if (!parts || !childId) return { ok: false, error: '请先选择孩子' }
    if (!getSpecies(speciesId)) return { ok: false, error: '这个养成物不存在啦' }
    const blocked = petAdoptBlockReason(
      {
        children: parts.meta.children,
        pets: parts.pets.pets,
        redemptions: parts.redemptions,
        awards: parts.awards,
        medalAdjustments: parts.medalAdjustments
      },
      childId,
      speciesId
    )
    if (blocked) {
      logger.warn('pets', blocked, { childId, speciesId })
      return { ok: false, error: blocked }
    }
    const petId = uid('pet')
    const redemptionId = uid('redeem')
    await this.enqueue({
      id: uid('op'),
      kind: 'pet.adopt',
      payload: { petId, redemptionId, childId, speciesId }
    })
    logger.info('pets', '领养请求已入队', { childId, speciesId, pending: this.queue.length })
    return { ok: true, petId }
  }

  /** 照顾一次：先预检今日次数，入队后由电脑端按自己的本地日期结算 */
  async carePet(petId: string, action: 'feed' | 'water' | 'play'): Promise<{ ok: boolean; error?: string }> {
    const parts = this.cache.parts
    if (!parts) return { ok: false, error: '数据还没准备好' }
    const blocked = petCareBlockReason({ pets: parts.pets.pets }, petId, todayKey())
    if (blocked) return { ok: false, error: blocked }
    await this.enqueue({ id: uid('op'), kind: 'pet.care', payload: { petId, action } })
    return { ok: true }
  }

  /**
   * 关闭进化仪式：把已庆祝阶段写回电脑端，同时补图鉴与纪念册（电脑端幂等）。
   * 入队前先按本机缓存里的经验夹紧阶段，避免离线期间把越界阶段发给电脑端。
   */
  async confirmPetEvolution(petId: string, stageIndex: number): Promise<boolean> {
    if (!petId) return false
    const parts = this.cache.parts
    const pet = parts?.pets.pets.find((item) => item.id === petId)
    if (!pet) return false
    const resolved = resolvePetEvolveStage(pet, stageIndex)
    if (!resolved.ok) {
      logger.warn('pets', resolved.error, { petId, stageIndex })
      return false
    }
    if ((pet.celebratedStage ?? 0) >= resolved.stageIndex) return true
    await this.enqueue({
      id: uid('op'),
      kind: 'pet.evolve',
      payload: { petId, stageIndex: resolved.stageIndex }
    })
    return true
  }

  /** 声音图鉴：记一句"听过了"，只存 role|hash；电脑端按集合并集合并 */
  async markVoiceHeard(role: VoiceRole, text: string): Promise<void> {
    const parts = this.cache.parts
    const childId = this.state.activeChildId
    if (!parts || !childId) return
    const key = heardKey(role, text)
    const existing = parts.voice.heard.find((row) => row.childId === childId)?.keys ?? []
    if (existing.includes(key)) return
    await this.enqueue({
      id: uid('op'),
      kind: 'voice.heard',
      payload: { childId, keys: [key] }
    })
  }

  async saveStudyHomework(record: StudyHomework): Promise<boolean> {    await this.enqueue({ id: uid('op'), kind: 'study.homework.upsert', payload: record })
    return true
  }

  async reviewStudyKnowledge(input: {
    childId: string
    subject: string
    name: string
    rating: StudyRating
  }): Promise<boolean> {
    const at = nowISO()
    await this.enqueue({
      id: uid('op'),
      kind: 'study.knowledge.review',
      payload: {
        childId: input.childId,
        subject: input.subject,
        name: input.name,
        rating: input.rating,
        at
      }
    })
    return true
  }

  /**
   * 完成作业：入队作业更新 + 每个知识点一次 good 复习，可选联动今日 act_homework 打卡。
   * 与桌面端 StudyHomeworkModal 完成流程对齐；打卡仅在本地尚无今日记录时入队，避免重复。
   */
  async completeStudyHomework(input: {
    record: StudyHomework
    knowledgePoints: string[]
    alsoCheckin: boolean
  }): Promise<boolean> {
    const at = nowISO()
    const { record, knowledgePoints, alsoCheckin } = input
    await this.enqueue({ id: uid('op'), kind: 'study.homework.upsert', payload: record })
    for (const point of knowledgePoints) {
      await this.enqueue({
        id: uid('op'),
        kind: 'study.knowledge.review',
        payload: {
          childId: record.childId,
          subject: record.subject,
          name: point,
          rating: 'good' as StudyRating,
          at
        }
      })
    }
    if (alsoCheckin && record.date === todayKey()) {
      const exists = (this.cache.parts?.checkins ?? []).some(
        (item) =>
          item.childId === record.childId &&
          item.activityId === 'act_homework' &&
          item.date === record.date
      )
      if (!exists) {
        const checkin: Checkin = {
          id: uid('chk'),
          childId: record.childId,
          activityId: 'act_homework',
          date: record.date,
          at,
          by: 'child',
          shared: false
        }
        await this.enqueue({ id: uid('op'), kind: 'checkin.create', payload: checkin })
      }
    }
    return true
  }

  /* -------------------------------- 习惯提醒 ------------------------------- */

  /** 上传定位照到电脑端（走既有媒体链路，落 works 目录），返回远程文件名 */
  async uploadHabitPhoto(localPath: string, mime: string): Promise<string | null> {
    const transport =
      this.transport ??
      (this.config?.deviceToken
        ? createCloudTransport(this.config.serverUrl, this.config.deviceToken)
        : null)
    if (!transport) return null
    try {
      return await uploadLocalImage(transport, localPath, mime)
    } catch {
      return null
    }
  }

  /**
   * 手机 / 平板记录一条不文明行为或文明瞬间；结算由电脑端做，这里只入队。
   * 支持一次选多个孩子、多条约公约：每个"孩子 × 公约"都是一条独立记录，
   * 多孩子时共享同一个 batchId，方便之后整批撤销。
   * 照片是可选项：手机先压缩上传，上传失败或离线时退化为"只记文字+位置"。
   */
  async recordHabits(input: {
    childIds?: string[]
    ruleIds?: string[]
    kind?: 'reminder' | 'civil'
    title?: string
    expectedAction?: string
    weight?: HabitWeight
    location?: string
    note?: string
    photoName?: string
  }): Promise<HabitRecordOutcome> {
    const parts = this.cache.parts
    const fallback = this.state.activeChildId
    const childIds = [
      ...new Set((input.childIds?.length ? input.childIds : fallback ? [fallback] : []).filter(Boolean))
    ]
    const outcome: HabitRecordOutcome = { created: [], skipped: [] }
    if (!parts || childIds.length === 0) return outcome
    const settings = { ...HABIT_DEFAULT_SETTINGS, ...(parts.habits.settings ?? {}) }
    if (!settings.enabled) return outcome
    const kind = input.kind === 'civil' ? 'civil' : 'reminder'
    const today = todayKey()
    const at = nowISO()
    // 30 分钟合并：同孩子同规则不重复记
    const mergeSince = new Date(Date.now() - HABIT_LIMITS.mergeMinutes * 60000).toISOString()
    const ruleIds = input.ruleIds?.length ? [...new Set(input.ruleIds)] : ['']
    const limit = kind === 'civil' ? settings.civilDailyLimit : settings.dailyLimit
    const known = new Set(parts.meta.children.map((child) => child.id))
    const customTitle = input.title?.trim() || (kind === 'civil' ? '不文明行为' : '')
    const ops: SyncOp[] = []
    let photoUsed = false

    for (const ruleId of ruleIds) {
      const rule = ruleId
        ? parts.habits.rules.find((item) => item.id === ruleId && item.enabled)
        : undefined
      if (ruleId && !rule) continue
      // 专属公约只对该孩子生效，别把哥哥的规则记到弟弟头上
      if (rule?.childId && !childIds.includes(rule.childId)) continue
      const batchId = childIds.length > 1 ? uid('habatch') : undefined
      for (const childId of childIds) {
        if (!known.has(childId)) continue
        const rows = [...parts.habits.observations, ...outcome.created]
        const used = habitDailyUsed({ habitObservations: rows }, childId, today, kind)
        if (used >= limit) {
          outcome.skipped.push({ childId, reason: 'daily_limit' })
          continue
        }
        const duplicated = rows.some(
          (item) =>
            item.childId === childId &&
            item.kind === kind &&
            (rule ? item.ruleId === rule.id : item.title === customTitle) &&
            item.at >= mergeSince &&
            item.status !== 'revoked'
        )
        if (duplicated) {
          outcome.skipped.push({ childId, reason: 'duplicate' })
          continue
        }
        const observation = buildHabitObservation({
          childId,
          rule,
          kind,
          title: rule ? undefined : customTitle || undefined,
          expectedAction: rule
            ? undefined
            : kind === 'civil'
              ? input.expectedAction || '继续保持'
              : input.expectedAction,
          weight: input.weight,
          location: kind === 'reminder' ? input.location : undefined,
          note: input.note,
          photoName: !photoUsed && kind === 'reminder' ? input.photoName : undefined,
          at,
          batchId,
          source: isTabletFormFactor() ? 'tablet' : 'mobile'
        })
        if (observation.photoName) photoUsed = true
        outcome.created.push(observation)
        ops.push({ id: uid('op'), kind: 'habit.create', payload: observation })
      }
    }

    await this.enqueueAll(ops)
    return outcome
  }

  /** 手机端临时写的位置并进共享「家庭空间」，电脑端与其它设备随后都能看到 */
  async addHabitRoom(name: string): Promise<void> {
    const room = name.trim()
    if (!room) return
    await this.enqueue({ id: uid('op'), kind: 'habit.room', payload: { name: room } })
  }

  async repairHabit(id: string): Promise<boolean> {
    const autoApprove = this.cache.parts?.habits.settings.autoApproveProof !== false
    await this.enqueue({
      id: uid('op'),
      kind: 'habit.repair',
      payload: { id, at: nowISO(), autoApprove }
    })
    return true
  }

  async requestHabitHelp(id: string): Promise<boolean> {
    await this.enqueue({ id: uid('op'), kind: 'habit.help', payload: { id, at: nowISO() } })
    return true
  }

  /** 孩子端：说了弄不了又想自己试试，退回待收拾 */
  async retryHabit(id: string): Promise<boolean> {
    if (!id) return false
    await this.enqueue({ id: uid('op'), kind: 'habit.retry', payload: { id, at: nowISO() } })
    return true
  }

  /** 家长端：已经陪孩子一起弄好了，直接确认修好 */
  async confirmHabitRepair(id: string): Promise<boolean> {
    if (!id) return false
    await this.enqueue({ id: uid('op'), kind: 'habit.confirm', payload: { id, at: nowISO() } })
    return true
  }

  async disputeHabit(id: string): Promise<boolean> {
    await this.enqueue({ id: uid('op'), kind: 'habit.dispute', payload: { id, at: nowISO() } })
    return true
  }

  /** 家长端：记错了，撤销这一条（30 分钟内，超时已扣章的随时可撤） */
  async revokeHabit(id: string): Promise<boolean> {
    await this.enqueue({ id: uid('op'), kind: 'habit.revoke', payload: { id, at: nowISO() } })
    return true
  }

  /** 家长端：一次多选录错了，整批一起撤 */
  async revokeHabitBatch(batchId: string): Promise<boolean> {
    if (!batchId) return false
    await this.enqueue({ id: uid('op'), kind: 'habit.revoke', payload: { batchId, at: nowISO() } })
    return true
  }

  /** 家长端：这次不算，记录保留但不扣章、不计入超时 */
  async excuseHabit(id: string): Promise<boolean> {
    await this.enqueue({ id: uid('op'), kind: 'habit.excuse', payload: { id, at: nowISO() } })
    return true
  }

  /** 公约启停：只改启用状态，历史记录不受影响 */
  async toggleHabitRule(id: string, enabled: boolean): Promise<boolean> {
    if (!id) return false
    await this.enqueue({
      id: uid('op'),
      kind: 'habit.rule.toggle',
      payload: { id, enabled, at: nowISO() }
    })
    return true
  }

  async mediaUrl(name: string, variant: 'thumb' | 'full'): Promise<string | null> {
    const transport =
      this.transport ??
      (this.config?.deviceToken
        ? createCloudTransport(this.config.serverUrl, this.config.deviceToken)
        : null)
    if (!transport) return null
    return loadMedia(transport, name, variant)
  }

  hasNativeStorage(): boolean {
    return isNative()
  }
}

async function localBlob(localPath: string): Promise<Blob> {
  const name = localPath.replace(/^local:/, '')
  const base64 = await readBase64(name)
  if (!base64) throw new Error('本地图片已丢失，请重新拍摄')
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return new Blob([bytes], { type: 'image/jpeg' })
}

export const syncEngine = new SyncEngine()
