import { existsSync, promises as fs } from 'node:fs'
import type { Dirent } from 'node:fs'
import { join, normalize, resolve, sep } from 'node:path'

/**
 * 从某一份备份恢复到本机。
 *
 * 顺序刻意做成「先留退路、再动文件」：
 * 1. 校验目标是备份根目录下的一份合法备份（不能靠路径穿越指到别处）；
 * 2. 用 SQLite 在线备份把当前库另存一份到 restore-points\<时间戳>，这一步失败就直接放弃，什么都不改；
 * 3. 把备份里的 growup.db 先复制成临时文件并核对大小；
 * 4. 停库、清掉 -wal / -shm，再用改名顶替，Windows 下不会出现「写一半」的库；
 * 5. 媒体目录按目录合并复制（同名覆盖，多出来的旧文件保留，不影响数据库引用）。
 *
 * 只要动过数据库文件，调用方就必须重启应用，因此结果里带 closedDatabase 标记。
 */

export interface RestoreMediaDir {
  /** 备份里的目录名，与媒体目录名一致 */
  name: string
  /** 本机实时目录的绝对路径 */
  dir: string
}

export interface RestoreOptions {
  /** 要恢复的备份目录绝对路径 */
  folder: string
  /** 备份根目录，用于校验 folder 没有越界 */
  root: string
  userDataDir: string
  mediaDirs: RestoreMediaDir[]
  /** 用 SQLite 在线备份生成当前库快照，供反悔用 */
  snapshotCurrent: (dest: string) => Promise<boolean>
  /** 停库并释放文件句柄 */
  closeDatabase: () => Promise<void>
  now?: Date
}

export interface RestoreResult {
  ok: boolean
  message: string
  /** 恢复前留存的当前数据快照目录 */
  safetyPath?: string
  /** 一并恢复的媒体目录名 */
  media: string[]
  /** 是否已经停过库：为 true 时调用方必须重启应用 */
  closedDatabase: boolean
}

/** 恢复前留存当前数据的目录（位于 userData 下） */
export const RESTORE_POINT_DIR = 'restore-points'
const DB_FILE = 'growup.db'
const DB_SIDECARS = ['-wal', '-shm']
const TMP_DB = 'growup.db.restore-tmp'

function samePath(a: string, b: string): boolean {
  return normalize(resolve(a)).toLowerCase() === normalize(resolve(b)).toLowerCase()
}

/** child 是否位于 parent 之内（含相等） */
export function isInsidePath(child: string, parent: string): boolean {
  const c = normalize(resolve(child)).toLowerCase().replace(/[\\/]+$/, '')
  const p = normalize(resolve(parent)).toLowerCase().replace(/[\\/]+$/, '')
  if (!c || !p) return false
  return c === p || c.startsWith(`${p}${sep}`)
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** restore-points 下的目录名：YYYYMMDD-HHmmss */
export function restorePointName(date: Date): string {
  return [
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`,
    `${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
  ].join('-')
}

/** 递归合并复制：同名文件覆盖，目标里多出来的文件保持不动 */
async function mergeTree(source: string, dest: string): Promise<{ copied: number; skipped: number }> {
  let copied = 0
  let skipped = 0
  await fs.mkdir(dest, { recursive: true })
  let entries: Dirent[]
  try {
    entries = await fs.readdir(source, { withFileTypes: true })
  } catch {
    return { copied, skipped }
  }
  for (const entry of entries) {
    const from = join(source, entry.name)
    const to = join(dest, entry.name)
    if (entry.isDirectory()) {
      const nested = await mergeTree(from, to)
      copied += nested.copied
      skipped += nested.skipped
      continue
    }
    if (!entry.isFile()) continue
    try {
      await fs.copyFile(from, to)
      copied += 1
    } catch {
      skipped += 1
    }
  }
  return { copied, skipped }
}

/** 校验目标并返回规范化的备份目录；不合法时返回原因 */
export async function validateRestoreFolder(
  folder: string,
  root: string
): Promise<{ ok: true; folder: string } | { ok: false; message: string }> {
  if (!folder || !root) return { ok: false, message: '备份目录未知' }
  const target = resolve(folder)
  if (!isInsidePath(target, root) || samePath(target, root)) {
    return { ok: false, message: '只能恢复备份目录里的备份' }
  }
  const dbPath = join(target, DB_FILE)
  if (!existsSync(dbPath)) {
    return { ok: false, message: '这份备份里没有 growup.db，无法恢复' }
  }
  try {
    const stat = await fs.stat(dbPath)
    if (stat.size <= 0) return { ok: false, message: '这份备份的 growup.db 是空文件' }
  } catch {
    return { ok: false, message: '读取备份文件失败' }
  }
  return { ok: true, folder: target }
}

/** 恢复点保留份数：每次恢复都会存一份当前库，留太多会白占几个 G */
export const RESTORE_POINT_KEEP = 5

/** 只保留最近 keep 份恢复点，返回删掉的个数 */
export async function pruneRestorePoints(userDataDir: string, keep = RESTORE_POINT_KEEP): Promise<number> {
  const dir = join(userDataDir, RESTORE_POINT_DIR)
  let names: string[]
  try {
    names = (await fs.readdir(dir)).filter((name) => /^\d{8}-\d{6}$/.test(name)).sort()
  } catch {
    return 0
  }
  const expired = names.slice(0, Math.max(0, names.length - keep))
  let removed = 0
  for (const name of expired) {
    try {
      await fs.rm(join(dir, name), { recursive: true, force: true })
      removed += 1
    } catch {
      // 删不掉就留着，不影响这次恢复
    }
  }
  return removed
}

export async function restoreFromBackup(options: RestoreOptions): Promise<RestoreResult> {
  const media: string[] = []
  const checked = await validateRestoreFolder(options.folder, options.root)
  if (!checked.ok) return { ok: false, message: checked.message, media, closedDatabase: false }
  const folder = checked.folder

  const stamp = restorePointName(options.now ?? new Date())
  const safetyDir = join(options.userDataDir, RESTORE_POINT_DIR, stamp)
  const safetyDb = join(safetyDir, DB_FILE)
  const liveDb = join(options.userDataDir, DB_FILE)
  const tmpDb = join(options.userDataDir, TMP_DB)

  // 1. 留退路：当前库先存一份，失败就完全不动现场
  try {
    await fs.mkdir(safetyDir, { recursive: true })
  } catch {
    return { ok: false, message: '无法创建恢复点目录，已取消', media, closedDatabase: false }
  }
  if (!(await options.snapshotCurrent(safetyDb))) {
    await fs.rm(safetyDir, { recursive: true, force: true }).catch(() => undefined)
    // 空的 restore-points 也别留下，避免用户误以为这里已经有可回滚的数据
    await fs.rmdir(join(options.userDataDir, RESTORE_POINT_DIR)).catch(() => undefined)
    return { ok: false, message: '当前数据没能留下快照，已取消恢复', media, closedDatabase: false }
  }

  // 2. 先把备份里的库复制成临时文件，核对大小后再顶替
  try {
    await fs.copyFile(join(folder, DB_FILE), tmpDb)
    const [source, copy] = await Promise.all([fs.stat(join(folder, DB_FILE)), fs.stat(tmpDb)])
    if (source.size !== copy.size) throw new Error('备份文件复制不完整')
  } catch (error) {
    await fs.rm(tmpDb, { force: true }).catch(() => undefined)
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, message: `读取备份失败：${message}`, media, closedDatabase: false }
  }

  // 3. 停库并清掉 WAL / SHM，否则新库会被旧日志缠住
  let closed = false
  try {
    await options.closeDatabase()
    closed = true
    for (const suffix of DB_SIDECARS) {
      await fs.rm(`${liveDb}${suffix}`, { force: true }).catch(() => undefined)
    }
    await fs.rename(tmpDb, liveDb)
  } catch (error) {
    await fs.rm(tmpDb, { force: true }).catch(() => undefined)
    const message = error instanceof Error ? error.message : String(error)
    return {
      ok: false,
      message: `替换数据库失败：${message}`,
      safetyPath: safetyDir,
      media,
      closedDatabase: closed
    }
  }

  // 4. 媒体按目录合并，单个文件失败不影响数据库已经恢复的事实
  let skipped = 0
  for (const item of options.mediaDirs) {
    const source = join(folder, item.name)
    if (!existsSync(source)) continue
    const result = await mergeTree(source, item.dir)
    skipped += result.skipped
    if (result.copied > 0) media.push(item.name)
  }

  // 5. 恢复点留几份就好，别越攒越多
  await pruneRestorePoints(options.userDataDir).catch(() => 0)

  const label = folder.split(/[\\/]/).filter(Boolean).pop() ?? '所选备份'
  const message = [
    `已恢复到 ${label}`,
    skipped > 0 ? `跳过 ${skipped} 个无法写入的文件` : '',
    '应用会重启以生效'
  ]
    .filter(Boolean)
    .join('；')

  return { ok: true, message, safetyPath: safetyDir, media, closedDatabase: true }
}
