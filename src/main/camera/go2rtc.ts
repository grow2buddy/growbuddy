import { app } from 'electron'
import { spawn, type ChildProcess } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ensureGo2rtc } from '../artifacts'
import { loadAuth } from '../mi/account'

const API_PORT = 18984
const RTSP_PORT = 18554
const API_BASE = `http://127.0.0.1:${API_PORT}`

let processRef: ChildProcess | null = null
let starting: Promise<void> | null = null
let lastError = ''

function binaryName(): string {
  return process.platform === 'win32' ? 'go2rtc.exe' : 'go2rtc'
}

function binaryPath(): string {
  const cached = join(app.getPath('userData'), 'artifacts', 'go2rtc', binaryName())
  if (existsSync(cached)) return cached
  const base = app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources')
  const bundled = join(base, 'go2rtc', binaryName())
  return existsSync(bundled) ? bundled : cached
}

export function go2rtcBinaryPath(): string {
  return binaryPath()
}

export function isGo2rtcAvailable(): boolean {
  return existsSync(binaryPath())
}

function quote(value: string): string {
  return JSON.stringify(value)
}

function configContent(userId: string, passToken: string): string {
  return [
    'api:',
    `  listen: "127.0.0.1:${API_PORT}"`,
    'rtsp:',
    `  listen: "127.0.0.1:${RTSP_PORT}"`,
    'webrtc:',
    '  listen: ""',
    'log:',
    '  level: "warn"',
    'xiaomi:',
    `  ${quote(userId)}: ${quote(passToken)}`,
    ''
  ].join('\n')
}

async function ping(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/api`, { signal: AbortSignal.timeout(1200) })
    return res.ok
  } catch {
    return false
  }
}

async function start(): Promise<void> {
  if (!isGo2rtcAvailable()) {
    const ensured = await ensureGo2rtc()
    if (!ensured.ok || !isGo2rtcAvailable()) {
      throw new Error(ensured.error ?? 'go2rtc 下载失败，请检查网络后重试')
    }
  }
  if (processRef && !processRef.killed && (await ping())) return

  const auth = await loadAuth()
  if (!auth?.userId || !auth.passToken) {
    throw new Error('请先在家长中心登录米家账号')
  }

  const dir = join(app.getPath('userData'), 'go2rtc')
  mkdirSync(dir, { recursive: true })
  const configPath = join(dir, 'go2rtc.yaml')
  writeFileSync(configPath, configContent(auth.userId, auth.passToken), { mode: 0o600 })
  try {
    chmodSync(configPath, 0o600)
  } catch {
    // Windows 下 chmod 可能无效，配置文件本身位于应用私有目录
  }

  lastError = ''
  const child = spawn(binaryPath(), ['-config', configPath], {
    cwd: dir,
    windowsHide: true,
    stdio: ['ignore', 'ignore', 'pipe']
  })
  processRef = child
  child.stderr?.on('data', (chunk: Buffer) => {
    const text = chunk.toString('utf8').trim()
    if (text) lastError = text.split('\n').slice(-3).join(' ')
  })
  child.on('exit', () => {
    if (processRef === child) processRef = null
  })

  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    if (await ping()) return
    if (!processRef) break
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  throw new Error(`go2rtc 启动失败${lastError ? `：${lastError}` : ''}`)
}

async function ensureRunning(): Promise<void> {
  if (!starting) {
    starting = start().finally(() => {
      starting = null
    })
  }
  await starting
}

export function stopGo2rtc(): void {
  const child = processRef
  processRef = null
  if (child && !child.killed) {
    try {
      child.kill()
    } catch {
      // 忽略退出时的杀进程失败
    }
  }
}

/** 最近一次 go2rtc 错误输出，用于把 P2P 超时等底层原因反馈到界面 */
export function go2rtcLastError(): string {
  return lastError
}

function streamName(did: string): string {
  return `mi_${did}`
}

/** 确保 go2rtc 已登记该米家摄像头，返回本机 RTSP 地址 */
export async function ensureMiStream(input: {
  did: string
  ip: string
  model: string
}): Promise<string> {
  const auth = await loadAuth()
  if (!auth?.userId) throw new Error('请先在家长中心登录米家账号')
  await ensureRunning()

  const name = streamName(input.did)
  lastError = ''
  const src =
    `xiaomi://${encodeURIComponent(auth.userId)}:cn@${input.ip}` +
    `?did=${encodeURIComponent(input.did)}&model=${encodeURIComponent(input.model)}&subtype=2`
  const url =
    `${API_BASE}/api/streams?name=${encodeURIComponent(name)}&src=${encodeURIComponent(src)}`

  // go2rtc 的 API 服务与协议处理器是并行初始化的，服务刚就绪时首次请求可能
  // 返回 400 source not supported，这里短暂重试直到 xiaomi 处理器注册完成
  let status = 0
  let text = ''
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { method: 'PUT', signal: AbortSignal.timeout(10_000) })
    status = res.status
    text = await res.text().catch(() => '')
    if (res.ok) return `rtsp://127.0.0.1:${RTSP_PORT}/${name}`
    if (!/source not supported/i.test(text)) break
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  throw new Error(text || `go2rtc 添加摄像头失败（HTTP ${status}）`)
}
