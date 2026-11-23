import { execFile, execFileSync } from 'child_process'
import { networkInterfaces } from 'os'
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
import type { CameraCaptureResult, MiCameraDevice } from '../../shared/types'
import { listIotDevices } from '../mi/tv'
import { ensureMiStream, go2rtcLastError } from './go2rtc'

const execFileAsync = promisify(execFile)

/** 米家摄像头使用 mi:<did> 作为设备 id，与手动 RTSP 配置共用抓帧流程 */
const MI_PREFIX = 'mi:'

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
  // 米家摄像头由账号自动发现，这里只返回家长手动添加的 RTSP 设备
  return file.devices
    .filter((dev) => !dev.id?.startsWith(MI_PREFIX))
    .map((dev) => ({
      id: dev.id,
      label: dev.label,
      url: dev.url,
      username: dev.username,
      passwordSet: Boolean(dev.passwordEnc),
      enabled: dev.enabled
    }))
}

function isCameraDevice(device: { name?: string; model?: string }): boolean {
  if (/camera/i.test(device.model ?? '')) return true
  return /摄像机|摄像头|相机/.test(device.name ?? '')
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.')
  if (parts.length !== 4) return null
  let value = 0
  for (const part of parts) {
    const n = Number(part)
    if (!Number.isInteger(n) || n < 0 || n > 255) return null
    value = (value << 8) | n
  }
  return value >>> 0
}

/** 本机所有 IPv4 网段（网络地址 + 掩码），用于判断摄像头是否在同一局域网 */
function localSubnets(): { network: number; mask: number }[] {
  const out: { network: number; mask: number }[] = []
  for (const infos of Object.values(networkInterfaces())) {
    for (const info of infos ?? []) {
      if (info.family !== 'IPv4' || info.internal) continue
      const ip = ipv4ToInt(info.address)
      const mask = ipv4ToInt(info.netmask)
      if (ip === null || mask === null) continue
      out.push({ network: (ip & mask) >>> 0, mask })
    }
  }
  return out
}

/** 判断 IP 是否与本机某个网卡处于同一网段 */
function isSameNetwork(ip: string, subnets = localSubnets()): boolean {
  const target = ipv4ToInt(ip)
  if (target === null) return false
  return subnets.some((item) => ((target & item.mask) >>> 0) === item.network)
}

/** 读取米家账号下的摄像头；实际取流由内置 go2rtc 通过小米本地协议完成 */
export async function listMiCameras(userDataDir: string): Promise<MiCameraDevice[]> {
  const devices = await listIotDevices()
  const subnets = localSubnets()
  const seen = new Set<string>()
  const cameras: MiCameraDevice[] = []
  for (const item of devices) {
    if (!isCameraDevice(item)) continue
    const did = item.did === undefined || item.did === null ? '' : String(item.did)
    // 共享家庭或云端异常时同一 did 可能重复返回
    if (!did || seen.has(did)) continue
    seen.add(did)
    const ip = item.localip ?? ''
    cameras.push({
      id: `${MI_PREFIX}${did}`,
      label: item.name || item.model || '米家摄像头',
      model: item.model ?? '',
      ip,
      online: item.isOnline !== false,
      sameNetwork: ip !== '' && isSameNetwork(ip, subnets),
      url: '',
      username: undefined,
      passwordSet: false
    })
  }
  return cameras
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

function miCaptureHint(isMi: boolean): string {
  if (!isMi) return ''
  return '请确认摄像头在线、电脑与摄像头在同一局域网；如仍失败，可能是该型号暂不支持本地直连协议。'
}

export async function captureFrame(
  userDataDir: string,
  deviceId: string
): Promise<CameraCaptureResult> {
  const ffmpeg = resolveFfmpegPath()
  if (!ffmpeg) {
    return {
      ok: false,
      error: '内置 ffmpeg 缺失，请运行 npm run fetch:ffmpeg，或设置 FFMPEG_PATH',
      hasFfmpeg: false
    }
  }

  const file = loadFile(userDataDir)
  const isMi = deviceId.startsWith(MI_PREFIX)
  let device: RtspConfig | undefined
  if (isMi) {
    let camera: MiCameraDevice | undefined
    try {
      camera = (await listMiCameras(userDataDir)).find((item) => item.id === deviceId)
    } catch (error) {
      const message = error instanceof Error ? error.message : '读取米家摄像头失败'
      return { ok: false, error: `无法读取米家摄像头：${message}`, hasFfmpeg: true }
    }
    if (!camera) {
      return { ok: false, error: '米家账号下找不到这个摄像头，请刷新后重试', hasFfmpeg: true }
    }
    if (!camera.ip) {
      return {
        ok: false,
        error:
          '没有获取到摄像头的局域网地址，请确认电脑与摄像头在同一路由器下，并重新登录米家后刷新列表',
        hasFfmpeg: true
      }
    }
    if (camera.sameNetwork === false) {
      return {
        ok: false,
        error:
          '摄像头与电脑不在同一网段，无法本地直连。请把摄像头接到当前路由器，或让电脑接入摄像头所在的网络。',
        hasFfmpeg: true
      }
    }
    try {
      const rtspUrl = await ensureMiStream({
        did: deviceId.slice(MI_PREFIX.length),
        ip: camera.ip,
        model: camera.model
      })
      device = {
        id: deviceId,
        label: camera.label,
        url: rtspUrl,
        enabled: true
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '启动本地取流失败'
      return { ok: false, error: `米家摄像头直连失败：${message}`, hasFfmpeg: true }
    }
  } else {
    device = file.devices.find((item) => item.id === deviceId)
  }
  if (!device) return { ok: false, error: '找不到这个摄像头配置' }

  mkdirSync(cameraDir(userDataDir), { recursive: true })
  const output = join(cameraDir(userDataDir), `${deviceId.replace(/[:\\/]/g, '_')}_${Date.now()}.jpg`)

  const authUrl = buildAuthUrl(device.url, device.username, decryptPassword(device.passwordEnc))
  // 米家摄像头通过 P2P 取流，起流后先是若干缺少参考帧的 P/B 帧，直接抓首帧会得到灰屏。
  // 这里按秒抓 6 帧并覆盖写入同一个文件，最终留下的是等到关键帧后的画面。
  const args = isMi
    ? [
        '-rtsp_transport', 'tcp',
        '-i', authUrl,
        '-t', '6',
        '-vf', 'fps=1',
        '-q:v', '2',
        '-update', '1',
        '-y',
        output
      ]
    : [
        '-rtsp_transport', 'tcp',
        '-i', authUrl,
        '-frames:v', '1',
        '-q:v', '2',
        '-y',
        output
      ]

  try {
    // 米家摄像头首次连接需要云端取密钥和 P2P 握手，给更长的超时
    await execFileAsync(ffmpeg, args, { timeout: isMi ? 30_000 : 15_000 })
    const info = statSync(output)
    if (info.size < 500) {
      rmSync(output, { force: true })
      return {
        ok: false,
        error: `摄像头返回空帧，请检查地址或用户名密码。${miCaptureHint(isMi)}`.trim()
      }
    }
    let preview: string | undefined
    // 4K 单帧体积较大，超过 6MB 时不再生成预览，避免主进程与界面卡顿
    if (info.size <= 6 * 1024 * 1024) {
      preview = `data:image/jpeg;base64,${readFileSync(output).toString('base64')}`
    }
    return { ok: true, path: output, preview }
  } catch (error) {
    const message = error instanceof Error ? error.message : '抓帧失败'
    rmSync(output, { force: true })
    const localError = isMi ? go2rtcLastError() : ''
    const detail =
      isMi && localError && /timeout|xiaomi|cs2|p2p/i.test(localError)
        ? `（本地取流日志：${localError.slice(0, 160)}）`
        : ''
    // 局域网握手超时最常见的原因是 Windows 防火墙未放行 go2rtc 的入站 UDP
    const firewallHint =
      isMi && /i\/o timeout/i.test(localError)
        ? '若为首次使用，请到「小芽助手 → 摄像头」点「启用摄像头直连」完成一次 Windows 授权。'
        : ''
    return {
      ok: false,
      error: `ffmpeg 抓帧失败：${message}。${miCaptureHint(isMi)}${firewallHint}${detail}`.trim()
    }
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
