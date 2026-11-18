import { execFile, execFileSync } from 'child_process'
import { join } from 'path'
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'fs'
import { promisify } from 'util'
import { randomUUID } from 'crypto'
import { app, safeStorage } from 'electron'

const execFileAsync = promisify(execFile)

export interface RtspConfig {
  id?: string
  label: string
  url: string
  username?: string
  passwordEnc?: string
  enabled: boolean
}

export interface RtspPublic extends Omit<RtspConfig, 'passwordEnc'> {
  passwordSet: boolean
}

interface RtspConfigFile {
  version: number
  devices: RtspConfig[]
}

const FILE_NAME = 'camera-config.json'

function configPath(userDataDir: string): string {
  return join(userDataDir, FILE_NAME)
}

function cameraDir(userDataDir: string): string {
  return join(userDataDir, 'camera')
}

function loadFile(userDataDir: string): RtspConfigFile {
  try {
    const raw = readFileSync(configPath(userDataDir), 'utf-8')
    return JSON.parse(raw) as RtspConfigFile
  } catch {
    return { version: 1, devices: [] }
  }
}

function saveFile(userDataDir: string, data: RtspConfigFile): void {
  writeFileSync(configPath(userDataDir), JSON.stringify(data, null, 2), 'utf-8')
}

function encryptPassword(password: string): string | undefined {
  if (!password.trim() || !safeStorage.isEncryptionAvailable()) return undefined
  try {
    return safeStorage.encryptString(password).toString('base64')
  } catch {
    return undefined
  }
}

function decryptPassword(cipher: string | undefined): string | undefined {
  if (!cipher || !safeStorage.isEncryptionAvailable()) return undefined
  try {
    return safeStorage.decryptString(Buffer.from(cipher, 'base64'))
  } catch {
    return undefined
  }
}

export function listDevices(userDataDir: string): RtspPublic[] {
  const file = loadFile(userDataDir)
  return file.devices.map((dev) => ({
    id: dev.id,
    label: dev.label,
    url: dev.url,
    username: dev.username,
    passwordSet: Boolean(dev.passwordEnc),
    enabled: dev.enabled
  }))
}

export function saveDevice(
  userDataDir: string,
  input: {
    id?: string
    label: string
    url: string
    username?: string
    password?: string
    enabled?: boolean
  }
): RtspPublic {
  const file = loadFile(userDataDir)
  const passwordEnc = input.password?.trim() ? encryptPassword(input.password) : undefined
  const existing = input.id ? file.devices.find((d) => d.id === input.id) : undefined
  const device: RtspConfig = {
    id: input.id ?? `rtsp_${randomUUID().slice(0, 8)}`,
    label: input.label.trim(),
    url: input.url.trim(),
    username: input.username?.trim() || undefined,
    passwordEnc: passwordEnc ?? existing?.passwordEnc,
    enabled: input.enabled ?? existing?.enabled ?? true
  }
  if (existing) {
    file.devices = file.devices.map((d) => (d.id === device.id ? device : d))
  } else {
    file.devices.push(device)
  }
  saveFile(userDataDir, file)
  return {
    id: device.id,
    label: device.label,
    url: device.url,
    username: device.username,
    passwordSet: Boolean(device.passwordEnc),
    enabled: device.enabled
  }
}

export function deleteDevice(userDataDir: string, id: string): void {
  const file = loadFile(userDataDir)
  file.devices = file.devices.filter((d) => d.id !== id)
  saveFile(userDataDir, file)
}

const FFMPEG_BINARY = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'

/** 内置 ffmpeg 的候选目录：安装包 resources、开发态项目 resources */
function bundledFfmpegDirs(): string[] {
  const dirs: string[] = []
  if (app.isPackaged) dirs.push(join(process.resourcesPath, 'ffmpeg'))
  dirs.push(join(app.getAppPath(), 'resources', 'ffmpeg'))
  dirs.push(join(process.cwd(), 'resources', 'ffmpeg'))
  return Array.from(new Set(dirs))
}

function resolveFfmpegPath(): string | null {
  const fromEnv = process.env.FFMPEG_PATH?.trim()
  if (fromEnv) return fromEnv
  for (const dir of bundledFfmpegDirs()) {
    const candidate = join(dir, FFMPEG_BINARY)
    if (existsSync(candidate)) return candidate
  }
  // 回退到系统 PATH，用同步调用真正验证可执行
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore', timeout: 5_000 })
    return 'ffmpeg'
  } catch {
    return null
  }
}

function buildAuthUrl(url: string, username?: string, password?: string): string {
  if (!username || !password) return url
  const match = url.match(/^(rtsp|http|https):\/\//)
  if (!match) return url
  const scheme = match[1]
  const rest = url.slice(match[0].length)
  return `${scheme}://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${rest}`
}

export async function captureFrame(
  userDataDir: string,
  deviceId: string
): Promise<{ ok: boolean; path?: string; error?: string; hasFfmpeg?: boolean }> {
  const ffmpeg = resolveFfmpegPath()
  if (!ffmpeg) {
    return {
      ok: false,
      error: '内置 ffmpeg 缺失，请运行 npm run fetch:ffmpeg，或设置 FFMPEG_PATH',
      hasFfmpeg: false
    }
  }

  const file = loadFile(userDataDir)
  const device = file.devices.find((d) => d.id === deviceId)
  if (!device) return { ok: false, error: '找不到这个摄像头配置' }

  mkdirSync(cameraDir(userDataDir), { recursive: true })
  const output = join(cameraDir(userDataDir), `${deviceId}_${Date.now()}.jpg`)

  const authUrl = buildAuthUrl(device.url, device.username, decryptPassword(device.passwordEnc))
  const args = [
    '-rtsp_transport', 'tcp',
    '-i', authUrl,
    '-frames:v', '1',
    '-q:v', '2',
    '-y',
    output
  ]

  try {
    await execFileAsync(ffmpeg, args, { timeout: 15_000 })
    const info = statSync(output)
    if (info.size < 500) {
      rmSync(output, { force: true })
      return { ok: false, error: '摄像头返回空帧，请检查地址或用户名密码' }
    }
    return { ok: true, path: output }
  } catch (error) {
    const message = error instanceof Error ? error.message : '抓帧失败'
    rmSync(output, { force: true })
    return { ok: false, error: `ffmpeg 抓帧失败：${message}` }
  }
}

export function cleanCameraDir(userDataDir: string, maxFiles = 10): void {
  try {
    const dir = cameraDir(userDataDir)
    if (!statSync(dir).isDirectory()) return
    const files = readdirSync(dir)
      .filter((name) => name.endsWith('.jpg'))
      .map((name) => ({ name, mtime: statSync(join(dir, name)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime)
    for (const stale of files.slice(maxFiles)) {
      rmSync(join(dir, stale.name), { force: true })
    }
  } catch {
    // 目录不存在或清理失败静默跳过
  }
}

export function hasFfmpeg(): boolean {
  return resolveFfmpegPath() !== null
}
