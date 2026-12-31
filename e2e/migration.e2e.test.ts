import { promises as fs } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import {
  cleanup,
  closeApp,
  countTable,
  dataJsonExists,
  dbFileExists,
  findBackupFiles,
  findBrokenDatabases,
  launchOrSkip,
  makeUserDataDir,
  readDbRows,
  seedLegacyJson,
  settle,
  waitForHome
} from './helpers'

describe('旧数据迁移与坏库恢复', () => {
  it('首次启动导入 data.json，备份原文件并落库', async () => {
    const dir = await makeUserDataDir()
    await seedLegacyJson(dir)

    const launched = await launchOrSkip(dir, '旧数据迁移')
    if (!launched) {
      await cleanup(dir)
      return
    }

    try {
      const { app, page } = launched
      await waitForHome(page)
      await settle(page)

      expect(dataJsonExists(dir)).toBe(false)
      expect((await findBackupFiles(dir)).length).toBe(1)
      await closeApp(app)

      // 旧结构：image → images[]、screenSessions → timers
      expect(countTable(dir, 'children')).toBe(1)
      expect(countTable(dir, 'checkins')).toBe(2)
      // 旧库只有一笔支出、没有收入，迁入时会补一条期初收入，否则负余额会被触发器拦住
      expect(countTable(dir, 'ledger')).toBe(2)
      const opening = readDbRows<{ direction: string; amount: number; note: string }>(
        dir,
        `SELECT "direction", "amount", "note" FROM "ledger" WHERE "id" LIKE 'lopen_%'`
      )
      expect(opening).toHaveLength(1)
      expect(opening[0]).toMatchObject({ direction: 'income', amount: 1250 })
      expect(countTable(dir, 'timers')).toBe(1)

      const images = readDbRows<{ images: string }>(
        dir,
        `SELECT "images" FROM "checkins" WHERE "id" = 'k1'`
      )
      expect(JSON.parse(images[0].images)).toHaveLength(1)

      const timers = readDbRows<{ title: string; source: string }>(
        dir,
        `SELECT "title", "source" FROM "timers"`
      )
      expect(timers[0]).toMatchObject({ title: '看动画片', source: 'reward' })

      const restarted = await launchOrSkip(dir, '迁移后重启')
      if (!restarted) return

      await waitForHome(restarted.page)
      const hero = await restarted.page.locator('.hero-kicker').first().textContent()
      expect(hero).toContain('小满')
      await closeApp(restarted.app)
    } finally {
      await cleanup(dir)
    }
  })

  it('数据库损坏时隔离为 growup.db.broken-* 并重建', async () => {
    const dir = await makeUserDataDir()
    const first = await launchOrSkip(dir, '坏库前首启')
    if (!first) {
      await cleanup(dir)
      return
    }

    try {
      await waitForHome(first.page)
      await settle(first.page)
      await closeApp(first.app)

      // 关闭后 WAL 已 checkpoint，先清掉附属文件再写入垃圾字节
      for (const suffix of ['-wal', '-shm']) {
        await fs.rm(`${join(dir, 'growup.db')}${suffix}`, { force: true })
      }
      await fs.writeFile(join(dir, 'growup.db'), Buffer.from('this is not sqlite'))

      const recovered = await launchOrSkip(dir, '坏库恢复')
      if (!recovered) return

      await waitForHome(recovered.page)
      expect((await findBrokenDatabases(dir)).length).toBeGreaterThanOrEqual(1)
      expect(dbFileExists(dir)).toBe(true)
      await closeApp(recovered.app)
    } finally {
      await cleanup(dir)
    }
  })
})
