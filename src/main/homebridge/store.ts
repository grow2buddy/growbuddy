import type { AppData } from '../../shared/types'
import { DEFAULT_HARDWARE_SETTINGS, normalizeTerminalSettings } from '../../shared/hardware'
import type { HardwareSettings } from '../../shared/hardware'
import { assertWalletData, normalizeWalletData } from '../../shared/wallets'

/** v25 之前的 JSON/数据库没有硬件设置，主进程读写前也必须补齐默认值。 */
export function ensureHardwareSettings(data: AppData): HardwareSettings {
  const current = data.settings.hardware as Partial<HardwareSettings> | undefined
  const defaults = structuredClone(DEFAULT_HARDWARE_SETTINGS)
  data.settings.hardware = {
    ...defaults,
    ...current,
    devices: Array.isArray(current?.devices) ? current.devices : [],
    rfidBindings: current?.rfidBindings ?? {},
    voiceLogEnabled: current?.voiceLogEnabled !== false,
    terminal: normalizeTerminalSettings(current?.terminal),
    ai: { ...defaults.ai, ...(current?.ai ?? {}) }
  }
  return data.settings.hardware
}

interface MainDataStoreOptions {
  getData: () => AppData | null
  readData: () => Promise<AppData | null>
  writeData: (data: AppData) => Promise<boolean>
  applyData: (data: AppData) => void
}

/** 整份数据给 renderer 前移除主进程凭据；设备管理仍走公共设备 API。 */
export function rendererSnapshot(data: AppData | null): AppData | null {
  if (!data) return null
  const next = structuredClone(data)
  ensureHardwareSettings(next)
  const devices = next.settings.hardware.devices.map((device) => {
    const publicDevice = { ...device } as Partial<typeof device>
    delete publicDevice.tokenHash
    return publicDevice
  })
  next.settings.hardware.devices = devices as unknown as AppData['settings']['hardware']['devices']
  return next
}

/**
 * 钱包不变量在主进程写队列内再校验一次：
 * 渲染层被绕过、手机端同步或主进程自建数据，都必须在这里补默认钱包并拒绝负余额。
 */
export function prepareWalletData(data: AppData): AppData {
  const normalized = normalizeWalletData(data).data
  assertWalletData(normalized)
  return normalized
}

/** 主进程拥有的字段不能被渲染层旧快照覆盖。 */
export function mergeRendererData(incoming: AppData, current: AppData | null): AppData {
  const next = structuredClone(incoming)
  ensureHardwareSettings(next)
  if (!current) return next
  next.hardwareEvents = structuredClone(current.hardwareEvents ?? next.hardwareEvents ?? [])
  next.hardwareAiUsage = structuredClone(current.hardwareAiUsage ?? next.hardwareAiUsage)
  next.hardwareAiAudit = structuredClone(current.hardwareAiAudit ?? next.hardwareAiAudit ?? [])
  next.settings.hardware.devices = structuredClone(current.settings.hardware?.devices ?? [])
  return next
}

/** 所有数据库写入与 latestData 更新共用一个队列，保证合并基于最新快照。 */
export class MainDataStore {
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private readonly options: MainDataStoreOptions) {}

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const result = this.queue.then(task)
    this.queue = result.then(
      () => undefined,
      () => undefined
    )
    return result
  }

  private async current(): Promise<AppData | null> {
    return this.options.getData() ?? (await this.options.readData())
  }

  mutate(mutator: (data: AppData) => void): Promise<AppData | null> {
    return this.enqueue(async () => {
      const current = await this.current()
      if (!current) return null
      const next = structuredClone(current)
      ensureHardwareSettings(next)
      mutator(next)
      const prepared = prepareWalletData(next)
      if (!(await this.options.writeData(prepared))) throw new Error('保存主进程数据失败')
      this.options.applyData(prepared)
      return prepared
    })
  }

  saveRenderer(incoming: AppData): Promise<boolean> {
    return this.enqueue(async () => {
      const merged = mergeRendererData(incoming, await this.current())
      const next = prepareWalletData(merged)
      const saved = await this.options.writeData(next)
      if (saved) this.options.applyData(next)
      return saved
    })
  }
}
