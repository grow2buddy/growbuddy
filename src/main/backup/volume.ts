/**
 * 自动备份默认目录的挑选规则。
 *
 * 备份的意义是「本体没了还能捞回来」，所以默认位置不能和被备份的数据躺在同一块盘上：
 * 本机数据库在系统盘（%APPDATA%），应用本身可能装在另一块盘，两者一起坏掉的概率远高于
 * 两块独立的盘。因此默认按下面的顺序挑：
 *
 * 1. 既不是系统盘、也不是应用安装盘的固定磁盘（按剩余空间从大到小试）；
 * 2. 没有多余盘时，退一步用非系统盘（哪怕是应用安装盘）；
 * 3. 连第二块盘都没有，才用系统盘/「文档」目录兜底。
 *
 * 每个候选都会先试写一次，写不进去就换下一个；全都不行则返回 null，由用户手动选。
 */
import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { join, sep } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/** 默认备份根目录名：真正的备份是它下面的 GrowBuddy-Backup-YYYYMMDD-HHmmss */
export const DEFAULT_BACKUP_SUBDIR = 'GrowBuddy-Backup'
/** 剩余空间低于 1GB 的盘只在没有更好选择时才会用到 */
export const MIN_FREE_BYTES = 1024 * 1024 * 1024
/** 写权限探测文件，探测完立刻删掉 */
const PROBE_FILE = '.growbuddy-write-test'
const POWERSHELL_TIMEOUT_MS = 8000
/** 最多试几个候选目录，避免在装满的盘上挨个失败 */
const MAX_CANDIDATES = 3

/**
 * 这个文件会被单元测试直接 import，而日志模块依赖 electron，
 * 所以只能懒加载：加载失败（node 测试环境）就当作静默，不影响挑选逻辑。
 */
function warn(message: string, ...data: unknown[]): void {
  void import('../logger')
    .then((module) => module.default.scope('backup').warn(message, ...data))
    .catch(() => undefined)
}

export interface VolumeInfo {
  /** 卷根，形如 `D:\` 或 `/Volumes/Data` */
  root: string
  freeBytes: number
  totalBytes: number
}

export interface RankOptions {
  /** 系统盘，通常来自 %SystemDrive% */
  systemDrive?: string
  /** 应用安装所在的盘 */
  installDrive?: string
  minFreeBytes?: number
}

export interface PickDefaultOptions extends RankOptions {
  volumes: VolumeInfo[]
  /** 所有盘都不可用时的兜底目录（通常是「文档」下的同名文件夹） */
  fallbackRoot?: string
  /** 探测目录是否可写，默认真实落地一个临时文件；测试可注入 */
  probe?: (dir: string) => Promise<boolean>
  maxCandidates?: number
}

/** 取出路径所在的盘：Windows 返回 `D:`，其它平台返回 `/` */
export function driveOf(path: string): string {
  const matched = /^([a-zA-Z]):/.exec(path.trim())
  if (matched?.[1]) return `${matched[1].toUpperCase()}:`
  return process.platform === 'win32' ? '' : '/'
}

function normalizeDrive(value: string | undefined): string {
  return (value ?? '').trim().replace(/[\\/]+$/, '').toUpperCase()
}

/** 默认备份根目录：卷根 + GrowBuddy-Backup */
export function defaultBackupRoot(volumeRoot: string): string {
  const root = /[\\/]$/.test(volumeRoot) ? volumeRoot : `${volumeRoot}${sep}`
  return join(root, DEFAULT_BACKUP_SUBDIR)
}

/**
 * 给候选盘排序：先避开系统盘与安装盘（这是硬要求），同一档里空间够用的排前面，
 * 再按剩余空间从大到小。空间不够的盘不会被剔除——只剩它可用时照样得用。
 */
export function rankVolumes(volumes: VolumeInfo[], options: RankOptions = {}): VolumeInfo[] {
  const system = normalizeDrive(options.systemDrive)
  const install = normalizeDrive(options.installDrive)
  const minFree = options.minFreeBytes ?? MIN_FREE_BYTES

  const tier = (volume: VolumeInfo): number => {
    const drive = normalizeDrive(driveOf(volume.root))
    if (system && drive === system) return 2
    if (install && drive === install) return 1
    return 0
  }
  const roomy = (volume: VolumeInfo): number => (volume.freeBytes >= minFree ? 1 : 0)

  return [...volumes].sort((a, b) => {
    const byTier = tier(a) - tier(b)
    if (byTier !== 0) return byTier
    const byRoom = roomy(b) - roomy(a)
    if (byRoom !== 0) return byRoom
    return b.freeBytes - a.freeBytes
  })
}

async function probeWritable(dir: string): Promise<boolean> {
  try {
    await fs.mkdir(dir, { recursive: true })
    const file = join(dir, PROBE_FILE)
    await fs.writeFile(file, 'ok', 'utf8')
    await fs.rm(file, { force: true })
    return true
  } catch (error) {
    warn('[backup] 默认备份目录写不进去，跳过', dir, error)
    return false
  }
}

/** 依次尝试排序后的候选目录，返回第一个能写进去的 */
export async function pickDefaultBackupDir(options: PickDefaultOptions): Promise<string | null> {
  const probe = options.probe ?? probeWritable
  const candidates = rankVolumes(options.volumes, options)
    .slice(0, Math.max(1, options.maxCandidates ?? MAX_CANDIDATES))
    .map((volume) => defaultBackupRoot(volume.root))
  if (options.fallbackRoot) candidates.push(options.fallbackRoot)

  for (const dir of candidates) {
    if (await probe(dir)) return dir
  }
  return null
}

function powershellPath(): string {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows'
  return join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
}

/** 用 CIM 取本机固定磁盘（DriveType=3，排除 U 盘、光驱与网络盘） */
async function listWindowsVolumes(): Promise<VolumeInfo[]> {
  const script =
    'Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ' +
    'Select-Object DeviceID,Size,FreeSpace | ConvertTo-Json -Compress'
  const args = ['-NoProfile', '-NonInteractive', '-Command', script]
  const options = { timeout: POWERSHELL_TIMEOUT_MS, windowsHide: true, encoding: 'utf8' as const }
  let stdout = ''
  try {
    stdout = (await execFileAsync('powershell.exe', args, options)).stdout
  } catch (error) {
    warn('[backup] 枚举磁盘失败，改用盘符探测', error)
    try {
      stdout = (await execFileAsync(powershellPath(), args, options)).stdout
    } catch (second) {
      warn('[backup] 再次枚举磁盘失败', second)
      return []
    }
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(stdout.trim() || '[]')
  } catch {
    return []
  }
  const rows = Array.isArray(parsed) ? parsed : [parsed]
  const volumes: VolumeInfo[] = []
  for (const row of rows as Array<Record<string, unknown>>) {
    const device = typeof row.DeviceID === 'string' ? row.DeviceID.trim() : ''
    if (!/^[a-zA-Z]:$/.test(device)) continue
    volumes.push({
      root: `${device.toUpperCase()}${sep}`,
      freeBytes: Number(row.FreeSpace) || 0,
      totalBytes: Number(row.Size) || 0
    })
  }
  return volumes
}

/** 非 Windows：根目录加挂载点，取不到剩余空间就记 0（排序时保持原有顺序） */
async function listPosixVolumes(): Promise<VolumeInfo[]> {
  const roots = ['/']
  try {
    for (const name of await fs.readdir('/Volumes')) {
      roots.push(join('/Volumes', name))
    }
  } catch {
    // 没有 /Volumes 就只用根目录
  }
  const volumes: VolumeInfo[] = []
  for (const root of roots) {
    try {
      await fs.access(root)
      volumes.push({ root, freeBytes: 0, totalBytes: 0 })
    } catch {
      // 挂载点失效，忽略
    }
  }
  return volumes
}

export async function listFixedVolumes(): Promise<VolumeInfo[]> {
  return process.platform === 'win32' ? listWindowsVolumes() : listPosixVolumes()
}
