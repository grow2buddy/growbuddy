import { BrowserWindow, ipcMain, session } from 'electron'
import type { AppData, MiAnnounceInput, MiState, Timer, TimerEvent } from '../../shared/types'
import {
  clearAuth,
  getAuth,
  loadAuth,
  newDeviceId,
  refreshServiceToken,
  saveAuth
} from './account'
import { listAllDevices, listDevices, textToSpeech } from './mina'
import { listMiHomes, listMiScenes, runMiScene, turnOffTv } from './tv'
import log from '../logger'

const logger = log.scope('mi')

interface MiOptions {
  getData: () => AppData | null
  notify: (channel: string, payload: unknown) => void
}

const LOGIN_URL = 'https://account.xiaomi.com/pass/serviceLogin?sid=micoapi&_locale=zh_CN'
const LOGIN_TIMEOUT = 5 * 60 * 1000
/** 登录失败时统一提示，退出后重登失败可通过重启应用恢复 */
const RESTART_HINT = '（如多次登录失败，请关闭应用后重新打开再试）'
const REMINDER_GRACE_MINUTES = 10
/** 计时结束后超过这个时间才启动应用，不再播报或关电视，只同步状态 */
const TIMER_END_GRACE_MS = 10 * 60 * 1000
/** 计时事件检查间隔 */
const TIMER_TICK_MS = 5000

let options: MiOptions | null = null
let loginWindow: BrowserWindow | null = null
let loginPending = false
let lastError: string | null = null
let lastSpokenAt: string | null = null
let scheduler: NodeJS.Timeout | null = null
let timerScheduler: NodeJS.Timeout | null = null
const firedReminders = new Set<string>()
const firedTimerEvents = new Set<string>()
let speechQueue: Promise<void> = Promise.resolve()

export async function initMi(next: MiOptions): Promise<void> {
  options = next
  await loadAuth()
  registerIpc()
  startScheduler()
  startTimerScheduler()
}

export function shutdownMi(): void {
  if (scheduler) {
    clearInterval(scheduler)
    scheduler = null
  }
  if (timerScheduler) {
    clearInterval(timerScheduler)
    timerScheduler = null
  }
  if (loginWindow && !loginWindow.isDestroyed()) loginWindow.destroy()
  loginWindow = null
}

function currentMi(): AppData['settings']['mi'] | null {
  return options?.getData()?.settings?.mi ?? null
}

function buildState(): MiState {
  const mi = currentMi()
  return {
    loggedIn: Boolean(getAuth()),
    loginPending,
    deviceId: mi?.deviceId ?? '',
    deviceName: mi?.deviceName ?? '',
    lastError,
    lastSpokenAt
  }
}

function emitState(): void {
  options?.notify('mi:state', buildState())
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

/** 串行播报，避免多条播报互相打断 */
function enqueueSpeech(text: string): Promise<boolean> {
  const task = speechQueue.then(() => deliver(text))
  speechQueue = task.then(
    () => undefined,
    () => undefined
  )
  return task
}

async function deliver(text: string): Promise<boolean> {
  if (!getAuth()) {
    lastError = '请先登录小米账号'
    emitState()
    return false
  }
  const mi = currentMi()
  if (!mi?.deviceId) {
    lastError = '请先选择播报音箱'
    emitState()
    return false
  }
  try {
    await textToSpeech(mi.deviceId, text)
    lastError = null
    lastSpokenAt = new Date().toISOString()
    emitState()
    return true
  } catch (error) {
    lastError = errorText(error, '小爱音箱播报失败')
    emitState()
    return false
  }
}

function speak(text: string): void {
  void speakAndReport(text)
}

/** 播报并返回是否真的送达，供需要本地兜底的调用方判断 */
async function speakAndReport(text: string): Promise<boolean> {
  const mi = currentMi()
  if (!mi?.enabled) return false
  return enqueueSpeech(text)
}

/** 播报没送达时推给渲染层，用本地响铃代替，避免「提醒」这件事静默失败 */
function notifySpeechFallback(message: string, reason: string): void {
  logger.warn(`小爱播报未送达（${reason}），改用本地提醒`)
  options?.notify('mi:reminder-fallback', {
    message,
    reason,
    at: new Date().toISOString()
  })
}

/** 主动智能提醒复用小米音箱播报，沿用米家开关与设备设置 */
export function speakAssistant(text: string): void {
  speak(text)
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function localToday(now: Date): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
}

function toMinutes(value: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

function startScheduler(): void {
  if (scheduler) clearInterval(scheduler)
  scheduler = setInterval(() => {
    void tickReminder()
  }, 20_000)
}

async function tickReminder(): Promise<void> {
  try {
    const data = options?.getData()
    const mi = data?.settings?.mi
    // 家长显式关掉米家联动时不再提醒；其余情况（未登录 / 没选音箱 / 播报失败）改走本地响铃
    if (!data || !mi?.enabled || !mi.reminderEnabled) return

    const now = new Date()
    const today = localToday(now)
    for (const key of Array.from(firedReminders)) {
      if (!key.startsWith(today)) firedReminders.delete(key)
    }

    const nowMinutes = now.getHours() * 60 + now.getMinutes()
    const due = (mi.reminderTimes ?? []).find((time) => {
      const target = toMinutes(time)
      if (target === null) return false
      const diff = nowMinutes - target
      return diff >= 0 && diff <= REMINDER_GRACE_MINUTES
    })
    if (!due) return

    const key = `${today} ${due}`
    if (firedReminders.has(key)) return
    firedReminders.add(key)

    const unchecked = data.children.filter(
      (child) => !data.checkins.some((item) => item.childId === child.id && item.date === today)
    )
    if (unchecked.length === 0) return

    const names = unchecked.map((child) => child.name).join('、')
    const message = `宝贝快长大提醒：${names}今天还没有打卡哦，快去完成今天的小任务吧。`
    const delivered = await speakAndReport(message)
    if (!delivered) notifySpeechFallback(message, lastError ?? '播报通道不可用')
  } catch (error) {
    logger.error('米家提醒调度失败', error)
  }
}

function startTimerScheduler(): void {
  if (timerScheduler) clearInterval(timerScheduler)
  timerScheduler = setInterval(tickTimers, TIMER_TICK_MS)
  // 等窗口加载完成后再做首次检查，避免启动瞬间的事件丢失
  setTimeout(tickTimers, 8000)
}

function notifyTimerEvent(event: TimerEvent): void {
  options?.notify('timer:event', event)
}

function timerEndMessage(
  childName: string,
  timer: Timer,
  actionResult: TimerEvent['actionResult'],
  overdue: boolean
): string {
  const prefix = childName ? `${childName}，` : ''
  if (overdue) return `${prefix}「${timer.title}」计时已经结束啦。`
  if (actionResult === 'ok') {
    return `${prefix}「${timer.title}」的时间到啦。电视已经帮你关掉了，让眼睛休息一下吧。`
  }
  return `${prefix}「${timer.title}」的时间到啦，记得休息一下。`
}

async function handleTimerEnd(
  timer: Timer,
  childName: string,
  settings: AppData['settings']['timer'],
  now: number
): Promise<void> {
  const endsAt = Date.parse(timer.endsAt)
  const overdue = Number.isFinite(endsAt) ? now - endsAt > TIMER_END_GRACE_MS : false
  let actionResult: TimerEvent['actionResult'] = 'skipped'
  let actionError: string | undefined

  if (!overdue && timer.action === 'turnOffTv' && settings?.tvDeviceId) {
    try {
      await turnOffTv(settings.tvDeviceId)
      actionResult = 'ok'
    } catch (error) {
      actionResult = 'failed'
      actionError = errorText(error, '关闭电视失败')
      logger.error('自动关闭电视失败', error)
    }
  }

  const message = timerEndMessage(childName, timer, actionResult, overdue)
  if (!overdue && settings?.announce) speak(message)
  notifyTimerEvent({
    timerId: timer.id,
    phase: 'end',
    message,
    actionResult,
    actionError
  })
}

function tickTimers(): void {
  try {
    const data = options?.getData()
    if (!data) return
    const timers = data.timers ?? []
    const running = new Map<string, Timer>()
    for (const item of timers) {
      if (item?.status === 'running') running.set(item.id, item)
    }
    for (const key of Array.from(firedTimerEvents)) {
      const timerId = key.split('|')[0]
      if (!running.has(timerId)) firedTimerEvents.delete(key)
    }

    const settings = data.settings?.timer
    const now = Date.now()

    for (const timer of running.values()) {
      const startedAt = Date.parse(timer.startedAt)
      const endsAt = Date.parse(timer.endsAt)
      if (!Number.isFinite(startedAt) || !Number.isFinite(endsAt)) continue
      const childName =
        (timer.childId
          ? data.children.find((child) => child.id === timer.childId)?.name
          : undefined) ?? ''

      if (now < endsAt) {
        const warnMinutes = Math.min(15, Math.max(0, Math.round(settings?.warnMinutes ?? 3)))
        const duration = endsAt - startedAt
        // 计时本身比提醒窗口还短时，只保留到点提醒，避免刚开始就播报
        const warnAt = endsAt - warnMinutes * 60_000
        if (
          warnMinutes > 0 &&
          duration > warnMinutes * 60_000 + 5_000 &&
          !timer.warnedAt &&
          now >= warnAt &&
          !firedTimerEvents.has(`${timer.id}|warn`)
        ) {
          firedTimerEvents.add(`${timer.id}|warn`)
          const remainingMinutes = Math.max(1, Math.ceil((endsAt - now) / 60_000))
          const prefix = childName ? `${childName}，` : ''
          const message = `${prefix}「${timer.title}」还有${remainingMinutes}分钟就到时间啦，提前准备一下哦。`
          if (settings?.announce) speak(message)
          notifyTimerEvent({
            timerId: timer.id,
            phase: 'warn',
            message,
            remainingMinutes
          })
        }
        continue
      }

      const endKey = `${timer.id}|end`
      if (firedTimerEvents.has(endKey)) continue
      firedTimerEvents.add(endKey)
      void handleTimerEnd(timer, childName, settings, now)
    }
  } catch (error) {
    logger.error('计时器调度失败', error)
  }
}

function buildAnnouncement(input: MiAnnounceInput): string {
  if (input.kind === 'goal' && input.goalName) {
    return `${input.childName}完成了目标「${input.goalName}」，太棒啦！`
  }
  if (input.kind === 'redeem') {
    const reward = input.rewardName ?? '奖励'
    const cost = input.cost && input.cost > 0 ? `用 ${input.cost} 枚勋章` : ''
    return `${input.childName}${cost}兑换了「${reward}」，真棒！记得好好享受这份奖励哦。`
  }
  const activity = input.activityName ?? '打卡'
  const done = input.doneCount ?? 0
  const total = input.totalCount ?? 0
  const parts: string[] = []
  if (total > 0 && done >= total) {
    parts.push(`${input.childName}，${activity}完成啦，今天的任务全部完成，太厉害啦！`)
  } else {
    parts.push(`${input.childName}，${activity}打卡成功，今天已经完成 ${done} 项啦。`)
  }
  if (currentMi()?.announceBadge && input.badges && input.badges.length > 0) {
    parts.push(`恭喜获得新勋章：${input.badges.join('、')}。`)
  }
  return parts.join('')
}

async function announce(input: MiAnnounceInput): Promise<void> {
  const mi = currentMi()
  if (!mi?.enabled || !mi.deviceId) return
  if (input.kind === 'checkin' && !mi.announceCheckin) return
  if (input.kind === 'goal' && !mi.announceGoal) return
  if (input.kind === 'redeem' && !mi.announceRedeem) return
  speak(buildAnnouncement(input))
}

function cleanLoginSession(): Promise<void> {
  try {
    return session.fromPartition('persist:mi-login').clearStorageData({ storages: ['cookies'] })
  } catch {
    return Promise.resolve()
  }
}

function openLoginWindow(): Promise<{ ok: boolean; error?: string }> {
  return new Promise((resolve) => {
    const partition = 'persist:mi-login'
    const ses = session.fromPartition(partition)
    const parent =
      BrowserWindow.getAllWindows().find((win) => !win.isDestroyed() && win.isVisible()) ?? null

    const win = new BrowserWindow({
      width: 520,
      height: 760,
      minWidth: 420,
      minHeight: 560,
      show: true,
      autoHideMenuBar: true,
      title: '登录小米账号',
      parent: parent ?? undefined,
      modal: Boolean(parent),
      webPreferences: {
        partition,
        sandbox: true,
        contextIsolation: true
      }
    })
    loginWindow = win

    // 去掉 Electron 标识，使用小米网页认可的 UA
    win.webContents.setUserAgent(
      win.webContents
        .getUserAgent()
        .replace(/\sElectron\/[\d.]+/i, '')
        .replace(/\s宝贝快长大\/[\d.]+/i, '')
    )

    let finished = false
    let checking = false
    let failures = 0
    let nextAttemptAt = 0
    let poll: NodeJS.Timeout | null = null
    let timeout: NodeJS.Timeout | null = null
    // 整个登录窗口期间保持同一个 deviceId，避免触发服务端风控
    const windowDeviceId = getAuth()?.deviceId ?? newDeviceId()

    const stopTimers = (): void => {
      if (poll) clearInterval(poll)
      if (timeout) clearTimeout(timeout)
      poll = null
      timeout = null
    }

    const finish = (result: { ok: boolean; error?: string }): void => {
      if (finished) return
      finished = true
      stopTimers()
      if (!win.isDestroyed()) win.close()
      loginWindow = null
      resolve(result)
    }

    const checkCookies = async (): Promise<void> => {
      if (checking || finished) return
      checking = true
      try {
        const cookies = await ses.cookies.get({})
        const find = (name: string, domainHint: string): string => {
          const matches = cookies.filter((cookie) => cookie.name === name && cookie.value)
          const preferred = matches.find((cookie) => cookie.domain?.includes(domainHint))
          return preferred?.value ?? matches[0]?.value ?? ''
        }
        const userId = find('userId', 'xiaomi.com')
        const passToken = find('passToken', 'xiaomi.com')
        const serviceToken = find('serviceToken', 'mina.mi.com')
        // 网页登录签发的设备标识，passToken 与它绑定，换票必须沿用
        const webDeviceId = find('deviceId', 'account.xiaomi.com')
        const loginDeviceId = webDeviceId || windowDeviceId

        if (userId && serviceToken) {
          // 网页自身换票成功时直接取用，无需再发请求
          await saveAuth({
            userId,
            passToken,
            serviceToken,
            deviceId: loginDeviceId,
            savedAt: new Date().toISOString()
          })
        } else if (passToken) {
          // 失败后降低重试频率，避免频繁请求把换票 ticket 用废
          if (Date.now() < nextAttemptAt) return
          await refreshServiceToken({ userId, passToken, deviceId: loginDeviceId })
          nextAttemptAt = 0
        } else {
          return
        }

        await listDevices()
        lastError = null
        finish({ ok: true })
      } catch (error) {
        failures += 1
        nextAttemptAt = Date.now() + 5000
        if (failures >= 12) {
          finish({ ok: false, error: `${errorText(error, '登录失败')}${RESTART_HINT}` })
        }
      } finally {
        checking = false
      }
    }

    poll = setInterval(() => {
      void checkCookies()
    }, 1200)

    timeout = setTimeout(() => {
      finish({ ok: false, error: '登录超时，请重试' })
    }, LOGIN_TIMEOUT)

    win.on('closed', () => {
      if (finished) return
      finished = true
      stopTimers()
      loginWindow = null
      resolve({ ok: false, error: '已取消登录' })
    })

    void win.loadURL(LOGIN_URL)
  })
}

function registerIpc(): void {
  ipcMain.handle('mi:get-state', () => buildState())

  ipcMain.handle('mi:login', async () => {
    if (loginPending) return { ok: false, error: '正在登录中，请稍候' }
    if (loginWindow) return { ok: false, error: '请先在登录窗口完成登录' }
    loginPending = true
    lastError = null
    emitState()
    try {
      await cleanLoginSession()
      const result = await openLoginWindow()
      if (!result.ok) lastError = result.error ?? '登录失败'
      return result
    } catch (error) {
      lastError = `${errorText(error, '登录失败')}${RESTART_HINT}`
      return { ok: false, error: lastError }
    } finally {
      loginPending = false
      emitState()
    }
  })

  ipcMain.handle('mi:logout', async () => {
    await clearAuth()
    lastError = null
    lastSpokenAt = null
    emitState()
  })

  ipcMain.handle('mi:list-devices', async () => {
    if (!getAuth()) return []
    try {
      const devices = await listDevices()
      lastError = null
      emitState()
      return devices
    } catch (error) {
      lastError = errorText(error, '获取音箱列表失败')
      emitState()
      return []
    }
  })

  ipcMain.handle('mi:list-all-devices', async () => {
    if (!getAuth()) return []
    try {
      const devices = await listAllDevices()
      lastError = null
      emitState()
      return devices
    } catch (error) {
      lastError = errorText(error, '获取米家设备列表失败')
      emitState()
      return []
    }
  })

  ipcMain.handle('mi:list-homes', async () => {
    if (!getAuth()) return []
    try {
      const homes = await listMiHomes()
      lastError = null
      emitState()
      return homes
    } catch (error) {
      lastError = errorText(error, '获取米家家庭列表失败')
      emitState()
      return []
    }
  })

  ipcMain.handle('mi:list-scenes', async () => {
    if (!getAuth()) return []
    try {
      const scenes = await listMiScenes()
      lastError = null
      emitState()
      return scenes
    } catch (error) {
      lastError = errorText(error, '获取米家场景失败')
      emitState()
      return []
    }
  })

  ipcMain.handle('mi:run-scene', async (_event, sceneId: string) => {
    if (!getAuth()) return { ok: false, error: '请先登录小米账号' }
    try {
      await runMiScene(sceneId)
      lastError = null
      emitState()
      return { ok: true }
    } catch (error) {
      const message = errorText(error, '执行米家场景失败')
      lastError = message
      emitState()
      return { ok: false, error: message }
    }
  })

  ipcMain.handle('mi:test-speak', async () => {
    const mi = currentMi()
    if (!getAuth()) return { ok: false, error: '请先登录小米账号' }
    if (!mi?.deviceId) return { ok: false, error: '请先选择播报音箱' }
    const ok = await enqueueSpeech('小爱同学你好，宝贝快长大的打卡播报已经连接成功啦。')
    return ok ? { ok: true } : { ok: false, error: lastError ?? '测试播报失败' }
  })

  ipcMain.on('mi:announce', (_event, input: MiAnnounceInput) => {
    void announce(input)
  })
}
