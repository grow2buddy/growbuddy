import { createHash, timingSafeEqual } from 'node:crypto'
import { app, ipcMain } from 'electron'
import type { AppData } from '../../shared/types'
import { hasUsableAiProvider, requestAiChat } from '../ai'
import { terminalVoiceFor } from '../../shared/hardware'
import { synthesizeWav } from '../voice/tts'
import log from '../logger'
import { CloudVoiceError, createCloudVoice } from './cloud.js'
import { boundChildId, createVoiceBrain } from './brain.js'
import { VoiceBridge, type VoiceBridgeStats } from './index.js'
import { createVoiceprintEngine, voiceprintModelPaths } from '../voiceprint/index.js'
import { uncertainFloorOf, type VoiceprintGuess } from '../../shared/voiceprint'
import { reciteFeedback } from './recite.js'

/**
 * 把 voicebridge 挂到 Electron 主进程。
 *
 * 这里负责三件只有主进程才知道的事：
 * 1. 鉴权：设备必须是 8788 配过对的（tokenHash 存在 settings.hardware.devices），
 *    令牌从 WS URL 的 ?token= 带上来。
 * 2. 云端地址：登录云端同步后才有 serverUrl + deviceToken，所以用动态 endpoint。
 * 3. 回应与兜底：回应走现有 AI 通道，合成失败退回本机 SAPI（24k → 16k 在 pipeline 里重采样）。
 */

const logger = log.scope('voicebridge')

/** 声纹模型预热推迟到启动 10 秒后：避开主窗口首帧，又不影响第一句话 */
const VOICEPRINT_WARMUP_DELAY_MS = 10_000

/**
 * 识别热词：打卡项目名、奖励名、孩子名，加几个终端上最常用的词。
 *
 * 真机记录里「勋章」被听成「肾脏」「胜脏」，「打卡」被听成「算账」，
 * 项目名也常听岔——这些词提前交给腾讯云，能少错几次。
 */
function asrHotwords(data: AppData | null): string[] {
  const fixed = ['小芽', '打卡', '勋章', '兑换', '倒计时', '古诗', '背诗']
  if (!data) return fixed
  const words = new Set<string>(fixed)
  for (const child of data.children ?? []) if (child.name?.trim()) words.add(child.name.trim())
  for (const activity of data.activities ?? []) if (activity.name?.trim()) words.add(activity.name.trim())
  for (const reward of data.rewards ?? []) if (reward.name?.trim()) words.add(reward.name.trim())
  return [...words].slice(0, 60)
}

export interface InitVoiceBridgeOptions {
  getData: () => AppData | null
  /** 云端同步当前的服务地址与设备令牌；没登录时返回 null */
  getEndpoint: () => { baseUrl: string; token: string } | null
  /** 本机预览等场景可关掉；默认按设置里的硬件桥开关走 */
  enabled?: boolean
  /** 主进程数据仓：用于持久化「记录小芽对话」开关 */
  store?: { mutate: (mutator: (data: AppData) => void) => Promise<unknown> }
}

const CHANNELS = [
  'voicebridge:state',
  'voicebridge:stats',
  'voicebridge:turns',
  'voicebridge:clear-turns',
  'voicebridge:voice-log',
  'voiceprint:state',
  'voiceprint:set-enabled',
  'voiceprint:set-threshold',
  'voiceprint:start',
  'voiceprint:cancel',
  'voiceprint:clear'
] as const

let bridge: VoiceBridge | null = null
let initialized = false

function hashToken(token: string): Buffer {
  return createHash('sha256').update(token).digest()
}

function tokenMatches(token: string, expectedHex: string): boolean {
  if (!token || !/^[a-f0-9]{64}$/i.test(expectedHex)) return false
  const actual = hashToken(token)
  const expected = Buffer.from(expectedHex, 'hex')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export async function initVoiceBridge(options: InitVoiceBridgeOptions): Promise<void> {
  if (initialized) return
  initialized = true

  const cloud = createCloudVoice({
    endpoint: options.getEndpoint,
    hotwords: () => asrHotwords(options.getData())
  })

  /**
   * 声纹认人（M6）：说话人是孩子，就按孩子的数据与音色算；
   * 认不准先问一句，认不出走默认孩子。模型随包走，找不到就是「不可用」，不联网也不崩。
   */
  const voiceprint = createVoiceprintEngine({
    getData: options.getData,
    store: options.store,
    modelPaths: voiceprintModelPaths(process.resourcesPath, app.getAppPath()),
    log: (event, data) => logger.info(event, data)
  })
  /**
   * M5：语音入口走「意图 + 业务动作」的大脑，不再是纯聊天。
   * 打卡/兑换/计时按界面同一套规则执行并落库（store.mutate），
   * 模型只负责听出要干什么。
   */
  const brain = createVoiceBrain({
    getData: options.getData,
    chat: async (input, overrides) => {
      if (!hasUsableAiProvider()) throw new Error('还没有配置可用的模型服务')
      return requestAiChat(input, overrides)
    },
    mutate: options.store
      ? (mutator) => options.store!.mutate(mutator as (data: AppData) => void)
      : undefined,
    log: (event, data) => logger.info(event, data)
  })
  const reply = (deviceId: string, text: string, speaker?: VoiceprintGuess | null) =>
    brain.reply(deviceId, text, speaker)

  /** 背诵评测：这一轮录音不打字，直接送 SOE 打分 */
  const evaluateRecite = async (deviceId: string, pcm: Buffer) => {
    const poem = brain.takeRecite(deviceId)
    if (!poem) return null
    const startedAt = Date.now()
    try {
      const result = await cloud.evaluatePoem({ refText: poem.refText, pcm, title: poem.title })
      const feedback = reciteFeedback({
        title: poem.title,
        refText: poem.refText,
        firstLine: poem.firstLine,
        evaluation: result
      })
      logger.info('背诵评测', {
        device: deviceId,
        poem: poem.title,
        score: result.score,
        pass: result.pass,
        miss: result.missCount,
        unclear: result.unclearCount,
        ms: Date.now() - startedAt
      })
      return {
        transcript: `（背诵）${poem.title}`,
        reply: { text: feedback.text, emotion: feedback.emotion }
      }
    } catch (error) {
      const message =
        error instanceof CloudVoiceError ? error.message : '评测服务刚才没应答'
      logger.warn('背诵评测失败', { device: deviceId, poem: poem.title, error: String(error) })
      return {
        transcript: `（背诵）${poem.title}`,
        reply: { text: `这一遍我没评上分，${message}。要不要再背一次？`, emotion: 'calm' }
      }
    }
  }

  /** 对话记录默认开；家长在终端页关掉后不再上报（只影响新的一轮） */
  const voiceLogOn = () => options.getData()?.settings.hardware.voiceLogEnabled !== false

  /**
   * 端口跟着硬件桥走：终端是拿 8788 发现响应里的 bridgePort 再 +1 连语音链路的，
   * 电脑端如果固定写 8789，而家长设置里端口是 18787，终端就会一直去连 18788 连不上。
   */
  const voicePort = () => ((options.getData()?.settings.hardware.port || 8788) + 1)

  bridge = new VoiceBridge({
    port: voicePort(),
    cloud,
    reply,
    localTts: (text) => synthesizeWav(text),
    // 每个孩子一套音色：换人说话声音就不一样了；声纹认出来是谁就用谁的音色
    voiceType: (deviceId, childId) => {
      const snapshot = options.getData()
      if (!snapshot) return undefined
      return terminalVoiceFor(snapshot.settings.hardware?.terminal, childId ?? boundChildId(snapshot))
    },
    identify: (deviceId, pcm) => voiceprint.identify(pcm),
    interceptAudio: async (deviceId, pcm) => {
      // 注册模式优先：这几句只用来攒声纹，不去识别、也不进模型
      const recorded = await voiceprint.capture(deviceId, pcm)
      if (recorded) {
        return { transcript: recorded.transcript, reply: { text: recorded.reply, emotion: 'calm' } }
      }
      return evaluateRecite(deviceId, pcm)
    },
    authorize: (hello, _remote, token) => {
      const devices = options.getData()?.settings.hardware.devices ?? []
      // 早先烧进板子的固件上报的是裸 MAC（A669F4），设备表里存的是 gb-A669F4；
      // 新固件已统一带前缀，这里留一条兼容，免得已经装在现场的板子全部要重烧。
      const device =
        devices.find((item) => item.id === hello.deviceId) ??
        devices.find((item) => item.id === `gb-${hello.deviceId}`)
      if (!device || !device.enabled) {
        logger.warn('终端鉴权失败：设备表里没有这台', { device: hello.deviceId, known: devices.map((item) => item.id) })
        return false
      }
      if (!tokenMatches(token, device.tokenHash)) {
        logger.warn('终端鉴权失败：令牌对不上', { device: device.id })
        return false
      }
      return true
    },
    onTurn: (deviceId, info) => {
      const transcript = info.transcript.trim()
      const snapshot = options.getData()
      // 声纹认出来是谁就算谁；没认出来（或没开）才是固定默认孩子
      const spokenChildId = info.speaker?.childId ?? (snapshot ? boundChildId(snapshot) : null)
      const spokenChildName = snapshot?.children.find((child) => child.id === spokenChildId)?.name ?? ''
      // 落成 info：默认日志级别只写 info 及以上，写 debug 等于没写，现场排查看不到任何一轮对话
      logger.info('一轮对话', {
        device: deviceId,
        // 多个孩子共用一个终端时，这条日志能看出这句话被算到了谁头上
        childId: spokenChildId,
        score: info.speaker ? Math.round(info.speaker.score * 1000) / 1000 : null,
        transcript,
        reply: info.reply.slice(0, 40),
        ms: info.ms,
        audioMs: info.audioMs
      })
      if (!voiceLogOn() || !transcript) return
      void cloud
        .uploadVoiceTurn({
          transcript,
          reply: info.reply,
          emotion: info.emotion,
          latencyMs: info.ms,
          audioMs: info.audioMs,
          childId: spokenChildId ?? undefined,
          childName: spokenChildName || undefined
        })
        .catch((error: unknown) => {
          // 记录失败不该影响孩子对话，只留痕
          logger.warn('对话记录上报失败', { device: deviceId, error: String(error) })
        })
    },
    // 生命周期类事件写成 info，现场（默认只记 info 以上）才看得见；逐帧事件仍是 debug
    log: (event, data) => {
      if (/^(bridge\.|server\.|session\.turn|turn\.)/.test(event)) logger.info(event, data)
      else logger.debug(event, data)
    }
  })

  /**
   * 模型第一次加载要 2 秒左右，而且是同步占用主线程。
   * 以前在初始化里直接热一遍，等于把主窗口的首帧往后推 2 秒；
   * 现在挪到启动 10 秒后（idle 时段）预热，孩子第一次说话时模型早已就绪，
   * 启动阶段则完全不受影响。
   */
  if (voiceprint.enabled()) {
    const warmup = setTimeout(() => {
      void voiceprint.ready().catch((error: unknown) => {
        logger.warn('声纹模型预热失败', { error: String(error) })
      })
    }, VOICEPRINT_WARMUP_DELAY_MS)
    warmup.unref?.()
  }

  ipcMain.handle('voicebridge:state', () => ({
    running: Boolean(bridge),
    devices: options.getData()?.settings.hardware.devices.map((item) => ({ id: item.id, state: bridge?.stateOf(item.id) ?? 'idle' })) ?? []
  }))
  ipcMain.handle('voicebridge:stats', (): VoiceBridgeStats | null => bridge?.stats() ?? null)

  // 家长端「小芽对话记录」：读最近若干轮、一键清空、开关上报
  ipcMain.handle('voicebridge:turns', async (_event, limit?: number) => {
    try {
      const turns = await cloud.listVoiceTurns(typeof limit === 'number' ? limit : 20)
      return { ok: true as const, turns }
    } catch (error) {
      return { ok: false as const, turns: [], error: error instanceof Error ? error.message : String(error) }
    }
  })
  ipcMain.handle('voicebridge:clear-turns', async () => {
    try {
      return { ok: true as const, removed: await cloud.clearVoiceTurns() }
    } catch (error) {
      return { ok: false as const, removed: 0, error: error instanceof Error ? error.message : String(error) }
    }
  })
  ipcMain.handle('voicebridge:voice-log', async (_event, enabled?: boolean) => {
    if (typeof enabled === 'boolean' && options.store) {
      await options.store.mutate((data) => {
        data.settings.hardware.voiceLogEnabled = enabled
      })
    }
    return { enabled: voiceLogOn() }
  })

  /* 声纹（M6）：家长端点「录声音」后进注册模式，孩子对着终端说三句就存下 */
  ipcMain.handle('voiceprint:state', async () => ({
    ready: await voiceprint.ready(),
    enabled: voiceprint.enabled(),
    threshold: voiceprint.threshold(),
    uncertainFloor: uncertainFloorOf(voiceprint.threshold()),
    registration: voiceprint.registration(),
    profiles: voiceprint.profiles()
  }))
  ipcMain.handle('voiceprint:set-enabled', async (_event, enabled: boolean) => {
    await voiceprint.setEnabled(enabled === true)
    return { enabled: voiceprint.enabled() }
  })
  ipcMain.handle('voiceprint:set-threshold', async (_event, threshold: number) => {
    await voiceprint.setThreshold(Number(threshold))
    return {
      threshold: voiceprint.threshold(),
      uncertainFloor: uncertainFloorOf(voiceprint.threshold())
    }
  })
  ipcMain.handle('voiceprint:start', async (_event, childId: string) => {
    const ready = await voiceprint.ready()
    if (!ready) return { ok: false as const, error: '声纹模型没加载起来（安装包里的模型文件缺失）' }
    const started = voiceprint.startRegistration(String(childId ?? ''))
    return started
      ? { ok: true as const, registration: voiceprint.registration() }
      : { ok: false as const, error: '这个孩子不在名单里' }
  })
  ipcMain.handle('voiceprint:cancel', async () => {
    voiceprint.cancelRegistration()
    return { ok: true as const }
  })
  ipcMain.handle('voiceprint:clear', async (_event, childId: string) => {
    await voiceprint.clearProfile(String(childId ?? ''))
    return { ok: true as const, profiles: voiceprint.profiles() }
  })

  const settings = options.getData()?.settings
  const shouldStart = options.enabled ?? Boolean(settings?.hardware.bridgeEnabled)
  if (shouldStart) {
    try {
      const { port } = await bridge.start()
      logger.info('语音桥已启动', { port })
    } catch (error) {
      logger.warn('语音桥启动失败', error)
    }
  } else {
    logger.info('语音桥未启动：硬件桥开关关闭')
  }
}

export function shutdownVoiceBridge(): void {
  if (!initialized) return
  for (const channel of CHANNELS) ipcMain.removeHandler(channel)
  const current = bridge
  bridge = null
  initialized = false
  void current?.stop().catch((error) => logger.warn('语音桥停止失败', error))
}

/** 渲染层/测试用：当前语音桥实例 */
export function currentVoiceBridge(): VoiceBridge | null {
  return bridge
}


