import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  SNAPSHOT_DIR,
  SNAPSHOT_PREFIX,
  isSnapshotPath,
  listLegacyDatabases,
  listSnapshots,
  pickRestoreSource
} from './restore'

let root = ''

async function touch(path: string, mtime: Date): Promise<void> {
  await fs.mkdir(dirname(path), { recursive: true })
  await fs.writeFile(path, 'x')
  await fs.utimes(path, mtime, mtime)
}

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'gb-restore-'))
})

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
})

describe('pickRestoreSource', () => {
  it('没有任何数据源时返回 null', () => {
    expect(pickRestoreSource([], [])).toBeNull()
  })

  it('优先选择修改时间更新的数据源，而不是旧目录', () => {
    const snapshot = { path: join(root, SNAPSHOT_DIR, 'a.db'), mtimeMs: 2000 }
    const legacy = { path: join(root, 'baobei-kuai-zhang-da', 'growup.db'), mtimeMs: 1000 }
    expect(pickRestoreSource([snapshot], [legacy])?.path).toBe(snapshot.path)
    expect(pickRestoreSource([snapshot], [legacy])?.mtimeMs).toBe(2000)
  })

  it('旧目录比快照更新时选择旧目录', () => {
    const snapshot = { path: join(root, SNAPSHOT_DIR, 'a.db'), mtimeMs: 1000 }
    const legacy = { path: join(root, 'baobei-kuai-zhang-da', 'growup.db'), mtimeMs: 3000 }
    expect(pickRestoreSource([snapshot], [legacy])?.path).toBe(legacy.path)
  })
})

describe('listSnapshots', () => {
  it('只识别快照前缀并按时间从新到旧排序', async () => {
    const dir = join(root, SNAPSHOT_DIR)
    await touch(join(dir, `${SNAPSHOT_PREFIX}old.db`), new Date('2026-11-20T10:00:00Z'))
    await touch(join(dir, `${SNAPSHOT_PREFIX}new.db`), new Date('2026-11-30T10:00:00Z'))
    await touch(join(dir, 'other.db'), new Date('2026-11-29T10:00:00Z'))
    const list = listSnapshots(root)
    expect(list.map((item) => item.path.endsWith('new.db'))).toEqual([true, false])
    expect(list).toHaveLength(2)
  })

  it('目录不存在时返回空数组', () => {
    expect(listSnapshots(root)).toEqual([])
  })
})

describe('listLegacyDatabases', () => {
  it('只返回存在的 growup.db', async () => {
    await touch(join(root, 'baobei-kuai-zhang-da', 'growup.db'), new Date('2026-11-17T10:00:00Z'))
    const list = listLegacyDatabases(root, ['baobei-kuai-zhang-da', '宝贝快长大'])
    expect(list).toHaveLength(1)
    expect(list[0].path).toContain('baobei-kuai-zhang-da')
  })
})

describe('isSnapshotPath', () => {
  it('只有快照目录下的文件才算快照', () => {
    expect(isSnapshotPath(join(root, SNAPSHOT_DIR, 'a.db'))).toBe(true)
    expect(isSnapshotPath(join(root, 'baobei-kuai-zhang-da', 'growup.db'))).toBe(false)
  })
})
