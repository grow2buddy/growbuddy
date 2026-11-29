import type { Server } from 'node:http'
import { hostname } from 'node:os'
import log from '../logger'
import type { LanFirewallStatus } from '../../shared/sync/types'
import type { SyncHandlers } from '../sync/handlers'
import type { LanAuthStore } from './auth'
import { startDiscovery } from './discovery'
import {
  authorizeLanFirewall,
  getLanFirewallStatus,
  LAN_HTTP_PORT
} from './firewall'
import { startLanServer } from './server'

const logger = log.scope('lanlink')

export interface LanLinkState {
  running: boolean
  port: number
  error: string | null
  firewall: LanFirewallStatus
}

export interface LanLinkOptions {
  handlers: SyncHandlers
  auth: LanAuthStore
  worksDir: () => string
  version: string
  enabled: boolean
}

export class LanLink {
  private readonly options: LanLinkOptions
  private server: Server | null = null
  private stopDiscovery: (() => void) | null = null
  private running = false
  private error: string | null = null
  private firewall: LanFirewallStatus = 'missing'
  private enabled: boolean

  constructor(options: LanLinkOptions) {
    this.options = options
    this.enabled = options.enabled
    void this.refreshFirewall()
  }

  getState(): LanLinkState {
    return {
      running: this.running,
      port: LAN_HTTP_PORT,
      error: this.error,
      firewall: this.firewall
    }
  }

  async start(): Promise<void> {
    if (this.running) return
    try {
      this.server = await startLanServer({
        handlers: this.options.handlers,
        auth: this.options.auth,
        worksDir: this.options.worksDir,
        version: this.options.version
      })
      this.stopDiscovery = startDiscovery(() => ({
        name: hostname(),
        version: this.options.version,
        port: LAN_HTTP_PORT
      }))
      this.running = true
      this.error = null
      logger.info(`局域网直连已启动：${LAN_HTTP_PORT}`)
    } catch (error) {
      this.running = false
      this.error = error instanceof Error ? error.message : '局域网服务启动失败'
      logger.warn('局域网直连启动失败', error)
    }
    await this.refreshFirewall()
  }

  async stop(): Promise<void> {
    const wasRunning = this.running
    if (this.stopDiscovery) {
      this.stopDiscovery()
      this.stopDiscovery = null
    }
    if (this.server) {
      const server = this.server
      this.server = null
      await new Promise<void>((resolve) => server.close(() => resolve()))
    }
    this.running = false
    // 启动时若本来就是关闭状态，不必打印“已停止”，否则日志会误导排查
    if (wasRunning) logger.info('局域网直连已停止')
  }

  async setEnabled(enabled: boolean): Promise<void> {
    this.enabled = enabled
    if (enabled) await this.start()
    else await this.stop()
  }

  isEnabled(): boolean {
    return this.enabled
  }

  async refreshFirewall(): Promise<LanFirewallStatus> {
    try {
      this.firewall = await getLanFirewallStatus()
    } catch {
      this.firewall = 'missing'
    }
    return this.firewall
  }

  async authorizeFirewall(): Promise<{ ok: boolean; canceled?: boolean; error?: string }> {
    const result = await authorizeLanFirewall()
    await this.refreshFirewall()
    return result
  }

  dispose(): void {
    void this.stop()
  }
}
