import { describe, expect, it } from 'vitest'
import { localDateKey, stampFromFolderName, summarizeRecentDays } from './backup'
import type { BackupHistoryEntry } from './types'

function entry(createdAt: string, bytes = 100): BackupHistoryEntry {
  return {
    name: `GrowBuddy-Backup-${createdAt}`,
    path: `D:\\GrowBuddy-Backup\\GrowBuddy-Backup-${createdAt}`,
    createdAt,
    mode: 'auto',
    bytes,
    files: 1,
    includeMedia: false
  }
}

describe('备份历史概况', () => {
  it('本地日期键按本地时间取', () => {
    expect(localDateKey(new Date(2026, 11, 15, 23, 59))).toBe('2026-12-15')
    expect(localDateKey(new Date(2026, 0, 1, 0, 0))).toBe('2026-01-01')
  })

  it('从目录名还原创建时间', () => {
    expect(stampFromFolderName('GrowBuddy-Backup-20261215-220000')).toBe('2026-12-15T22:00:00')
    expect(stampFromFolderName('GrowBuddy-Backup-2026')).toBeNull()
    expect(stampFromFolderName('其它目录')).toBeNull()
  })

  it('最近 7 天按日期正序，含今天', () => {
    const days = summarizeRecentDays([], 7, new Date(2026, 11, 15, 20, 0))
    expect(days.map((day) => day.date)).toEqual([
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
      '2026-12-14',
      '2026-12-15'
    ])
    expect(days.every((day) => day.count === 0)).toBe(true)
  })

  it('同一天多份备份会累加份数与体积', () => {
    const days = summarizeRecentDays(
      [
        entry('2026-12-15T22:00:00', 300),
        entry('2026-12-15T23:10:00', 200),
        entry('2026-12-14T22:00:00', 500)
      ],
      7,
      new Date(2026, 11, 15, 23, 30)
    )
    const today = days[days.length - 1]
    const yesterday = days[days.length - 2]
    expect(today).toEqual({ date: '2026-12-15', count: 2, bytes: 500 })
    expect(yesterday).toEqual({ date: '2026-12-14', count: 1, bytes: 500 })
  })

  it('超出窗口、时间非法的记录不计入', () => {
    const days = summarizeRecentDays(
      [entry('2026-12-01T22:00:00'), entry('不是时间')],
      7,
      new Date(2026, 11, 15, 8, 0)
    )
    expect(days.some((day) => day.count > 0)).toBe(false)
  })
})
