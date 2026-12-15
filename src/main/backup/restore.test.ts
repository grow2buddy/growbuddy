import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  RESTORE_POINT_DIR,
  pruneRestorePoints,
  restoreFromBackup,
  restorePointName,
  validateRestoreFolder
} from './restore'

let base = ''
let root = ''
let userData = ''
let folder = ''

async function write(file: string, content: string): Promise<void> {
  await fs.mkdir(join(file, '..'), { recursive: true })
  await fs.writeFile(file, content, 'utf8')
}

async function exists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

beforeEach(async () => {
  base = await fs.mkdtemp(join(tmpdir(), 'growbuddy-restore-'))
  root = join(base, 'backups')
  userData = join(base, 'userData')
  folder = join(root, 'GrowBuddy-Backup-20261215-220000')
  await write(join(userData, 'growup.db'), 'LIVE')
  await write(join(userData, 'growup.db-wal'), 'WAL')
  await write(join(userData, 'growup.db-shm'), 'SHM')
  await write(join(userData, 'child-photos', 'old.jpg'), 'OLD')
  await write(join(folder, 'growup.db'), 'BACKUP-DB')
  await write(join(folder, 'works', 'a.jpg'), 'NEW')
  await write(join(folder, 'manifest.json'), '{}')
})

afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true })
})

function options(overrides: Partial<Parameters<typeof restoreFromBackup>[0]> = {}) {
  return {
    folder,
    root,
    userDataDir: userData,
    mediaDirs: [{ name: 'works', dir: join(userData, 'works') }],
    snapshotCurrent: async (dest: string) => {
      await write(dest, 'SAFE')
      return true
    },
    closeDatabase: async () => undefined,
    now: new Date(2026, 11, 15, 22, 30, 0),
    ...overrides
  }
}

describe('从备份恢复', () => {
  it('只接受备份根目录里的备份，且必须有非空的 growup.db', async () => {
    expect((await validateRestoreFolder(folder, root)).ok).toBe(true)
    expect(await validateRestoreFolder(userData, root)).toEqual({
      ok: false,
      message: '只能恢复备份目录里的备份'
    })
    expect(await validateRestoreFolder(root, root)).toEqual({
      ok: false,
      message: '只能恢复备份目录里的备份'
    })
    const empty = join(root, 'GrowBuddy-Backup-20261214-220000')
    await fs.mkdir(empty, { recursive: true })
    expect(await validateRestoreFolder(empty, root)).toEqual({
      ok: false,
      message: '这份备份里没有 growup.db，无法恢复'
    })
    await write(join(empty, 'growup.db'), '')
    expect(await validateRestoreFolder(empty, root)).toEqual({
      ok: false,
      message: '这份备份的 growup.db 是空文件'
    })
  })

  it('恢复时先留当前数据快照，再顶替库文件、清掉 WAL、合并媒体', async () => {
    const result = await restoreFromBackup(options())

    expect(result.ok).toBe(true)
    expect(result.closedDatabase).toBe(true)
    expect(result.media).toEqual(['works'])
    expect(result.safetyPath).toBe(join(userData, RESTORE_POINT_DIR, '20261215-223000'))

    // 当前库被备份里的库顶替，旧 WAL / SHM 不再残留
    expect(await fs.readFile(join(userData, 'growup.db'), 'utf8')).toBe('BACKUP-DB')
    expect(await exists(join(userData, 'growup.db-wal'))).toBe(false)
    expect(await exists(join(userData, 'growup.db-shm'))).toBe(false)

    // 恢复前的数据留在 restore-points 里，可以再恢复回去
    expect(await fs.readFile(join(result.safetyPath!, 'growup.db'), 'utf8')).toBe('SAFE')

    // 媒体按目录合并：新文件进来，旧文件保留不动
    expect(await fs.readFile(join(userData, 'works', 'a.jpg'), 'utf8')).toBe('NEW')
    expect(await exists(join(userData, 'child-photos', 'old.jpg'))).toBe(true)
    // 临时文件不留在用户目录里
    expect(await exists(join(userData, 'growup.db.restore-tmp'))).toBe(false)
  })

  it('当前数据没留下快照时直接放弃，现场一点不动', async () => {
    const result = await restoreFromBackup(
      options({ snapshotCurrent: async () => false })
    )

    expect(result.ok).toBe(false)
    expect(result.closedDatabase).toBe(false)
    expect(result.message).toContain('快照')
    expect(await fs.readFile(join(userData, 'growup.db'), 'utf8')).toBe('LIVE')
    expect(await exists(join(userData, 'growup.db-wal'))).toBe(true)
    expect(await exists(join(userData, RESTORE_POINT_DIR))).toBe(false)
  })

  it('不在备份目录里的路径一律拒绝', async () => {
    const outside = join(base, 'GrowBuddy-Backup-20261215-220000')
    await write(join(outside, 'growup.db'), 'EVIL')
    const result = await restoreFromBackup(options({ folder: outside }))
    expect(result.ok).toBe(false)
    expect(result.closedDatabase).toBe(false)
    expect(await fs.readFile(join(userData, 'growup.db'), 'utf8')).toBe('LIVE')
  })

  it('恢复点目录名按本地时间生成', () => {
    expect(restorePointName(new Date(2026, 0, 2, 3, 4, 5))).toBe('20260102-030405')
  })

  it('恢复点只保留最近 5 份', async () => {
    for (const stamp of ['20260101-010101', '20260102-010101', '20260103-010101', '20260104-010101', '20260105-010101', '20260106-010101']) {
      await write(join(userData, RESTORE_POINT_DIR, stamp, 'growup.db'), stamp)
    }
    const removed = await pruneRestorePoints(userData)
    expect(removed).toBe(1)
    expect(await exists(join(userData, RESTORE_POINT_DIR, '20260101-010101'))).toBe(false)
    expect(await exists(join(userData, RESTORE_POINT_DIR, '20260106-010101'))).toBe(true)
  })
})
