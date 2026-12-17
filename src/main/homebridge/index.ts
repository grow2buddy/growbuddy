import { ipcMain } from 'electron'
import type { AppData } from '../../shared/types'
import type { HardwareDeviceActionInput } from '../../shared/hardware'
import { hasUsableAiProvider, requestAiChat } from '../ai'
import { speakAssistant } from '../mi'
import type { SpeechService } from '../speech'
import log from '../logger'
import { runHardwareAi, type HardwareAiInput } from './ai'
import { createHardwareEventHandler, type HardwareCapabilities } from './actions'
import { executeHardwareDeviceAction } from './deviceActions'
import { HomeBridgeServer } from './server'
import type { MainDataStore } from './store'
import { ensureHardwareSettings } from './store'

const logger = log.scope('homebridge')

interface InitHomeBridgeOptions {
  store: MainDataStore
  getData: () => AppData | null
  notify: (channel: string, payload: unknown) => void
  capabilities: HardwareCapabilities
  /** 统一 TTS 路由；终端 POST /voice 必须仍下发 24k */
  speech?: SpeechService
}

const CHANNELS = [
  'hardware:ai',
  'hardware:bridge-state',
  'hardware:bridge-set-enabled',
  'hardware:bridge-pair',
  'hardware:bridge-cancel-pair',
  'hardware:device-set-enabled',
  'hardware:device-delete',
  'hardware:devices',
  'hardware:device-action'
] as const

let bridge: HomeBridgeServer | null = null
let initialized = false

export async function initHomeBridge(options: InitHomeBridgeOptions): Promise<void> {
  if (initialized) return
  initialized = true
  const runAi = (input: HardwareAiInput) => runHardwareAi(input, {
    store: options.store,
    getData: options.getData,
    configured: hasUsableAiProvider,
    chat: requestAiChat
  })
  const onEvent = createHardwareEventHandler({
    store: options.store,
    storeCurrent: options.getData,
    notify: options.notify,
    capabilities: options.capabilities,
    runAi
  })
  bridge = new HomeBridgeServer({
    store: options.store,
    getData: options.getData,
    notify: options.notify,
    onEvent,
    onTerminalVoiceFallback: (text) => speakAssistant(text),
    speakVoice: options.speech
      ? async (text, sampleRate) => {
          const speech = options.speech
          if (!speech) throw new Error('语音合成还没准备好')
          return (await speech.speak(text, { sampleRate })).wav
        }
      : undefined,
    log: (event, data) => logger.info(event, data)
  })

  ipcMain.handle('hardware:ai', (_event, input: HardwareAiInput) => runAi(input))
  ipcMain.handle('hardware:bridge-state', () => bridge?.state())
  ipcMain.handle('hardware:bridge-set-enabled', (_event, enabled: boolean) => {
    if (typeof enabled !== 'boolean') throw new Error('开关参数不正确')
    return bridge?.setEnabled(enabled)
  })
  ipcMain.handle('hardware:bridge-pair', () => bridge?.beginPair())
  ipcMain.handle('hardware:bridge-cancel-pair', () => bridge?.cancelPair())
  ipcMain.handle('hardware:device-set-enabled', (_event, id: string, enabled: boolean) => {
    if (typeof id !== 'string' || typeof enabled !== 'boolean') throw new Error('设备参数不正确')
    return bridge?.setDeviceEnabled(id, enabled)
  })
  ipcMain.handle('hardware:device-delete', (_event, id: string) => {
    if (typeof id !== 'string') throw new Error('设备参数不正确')
    return bridge?.deleteDevice(id)
  })
  ipcMain.handle('hardware:devices', () => bridge?.devices() ?? [])
  ipcMain.handle('hardware:device-action', (_event, input: HardwareDeviceActionInput) =>
    executeHardwareDeviceAction(input, { getData: options.getData })
  )

  const data = options.getData()
  const hardware = data ? ensureHardwareSettings(data) : undefined
  if (hardware?.bridgeEnabled) {
    await bridge.start(hardware.port)
  }
  logger.info('家庭桥初始化完成', { running: bridge.state().running })
}

export function shutdownHomeBridge(): void {
  if (!initialized) return
  for (const channel of CHANNELS) ipcMain.removeHandler(channel)
  const current = bridge
  bridge = null
  initialized = false
  void current?.stop().catch((error) => logger.warn('家庭桥停止失败', error))
}
