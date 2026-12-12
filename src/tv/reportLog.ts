/**
 * 电视端问题回传：把网页里的报错、接口失败攒起来，能连上电脑时一次性发回去。
 * 电脑端会把内容写进 logs/clients-YYYY-MM-DD.log，家长不用在电视上找日志。
 */

const TOKEN_KEY = 'growbuddy.tv.token'
const ENDPOINT = '/tv-link/log'
const MAX_QUEUE = 30
const RETRY_DELAY_MS = 15_000

type Level = 'info' | 'warn' | 'error'

interface Entry {
  at: string
  level: Level
  topic: string
  message: string
  extra?: Record<string, string | number | boolean>
}

const queue: Entry[] = []
let timer: number | null = null
let sending = false
let hooksInstalled = false

function token(): string {
  try {
    return window.localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

function deviceName(): string {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
  return /Android [^;)]+;\s*([^;)]+?)(?:\s+Build\/|\))/.exec(ua)?.[1]?.trim() ?? '电视'
}

function schedule(): void {
  if (timer != null || !queue.length) return
  timer = window.setTimeout(() => {
    timer = null
    void flush()
  }, RETRY_DELAY_MS)
}

async function flush(): Promise<void> {
  if (sending) return
  if (!queue.length) return
  const current = token()
  if (!current) {
    schedule()
    return
  }
  sending = true
  const batch = queue.slice(-20)
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'tv',
        deviceName: deviceName(),
        appVersion: 'tv-web',
        platform: 'tv-web',
        token: current,
        entries: batch
      })
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    queue.splice(0, batch.length)
  } catch {
    // 电脑端暂时连不上：留在队列里，隔一会再试，不打扰孩子看大屏
    schedule()
  } finally {
    sending = false
  }
  if (queue.length) schedule()
}

export function reportClientLog(
  topic: string,
  message: string,
  extra?: Record<string, string | number | boolean>,
  level: Level = 'error'
): void {
  const text = String(message ?? '').trim()
  if (!text) return
  queue.push({
    at: new Date().toISOString(),
    level,
    topic: topic.slice(0, 40) || 'app',
    message: text.slice(0, 500),
    extra
  })
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE)
  void flush()
}

/** 安装全局兜底：脚本报错、未处理的 Promise 异常都回传一份 */
export function installClientLogHooks(): void {
  if (hooksInstalled || typeof window === 'undefined') return
  hooksInstalled = true

  window.addEventListener('error', (event) => {
    const target = event.target as HTMLElement | null
    if (target && target !== (window as unknown as HTMLElement) && 'tagName' in target) {
      reportClientLog('resource', `${target.tagName} 加载失败`, {
        src: (target as HTMLImageElement).currentSrc || (target as HTMLScriptElement).src || ''
      })
      return
    }
    reportClientLog('script', event.message || '页面脚本错误', {
      source: event.filename || '',
      line: event.lineno ?? 0,
      column: event.colno ?? 0
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason
    const message =
      reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason ?? '未知异常')
    reportClientLog('promise', message)
  })

  // 兜底冲刷：页面切到后台后浏览器可能限制定时器，回来时再试一次
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void flush()
  })
}