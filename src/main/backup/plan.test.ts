import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BACKUP_CONFIG,
  EMPTY_BACKUP_STATUS,
  formatStamp,
  isBackupFolderName,
  normalizeBackupConfig,
  selectExpiredBackups,
  shouldRunAuto
} from './plan'

function at(hour: number, minute = 0, day = 10): Date {
  return new Date(2026, 10, day, hour, minute, 0)
}

describe('backup plan', () => {
  it('用本地时间生成可排序的目录后缀', () => {
    expect(formatStamp(new Date(2026, 10, 30, 21, 5, 9))).toBe('20261130-210509')
  })

  it('只识别本应用生成的时间戳目录名', () => {
    expect(isBackupFolderName('GrowBuddy-Backup-20261130-210509')).toBe(true)
    expect(isBackupFolderName('GrowBuddy-Backup-backup')).toBe(false)
    expect(isBackupFolderName('其它目录')).toBe(false)
  })

  it('当天到点前不触发，到点后触发一次，成功后当天不再触发', () => {
    const config = { ...DEFAULT_BACKUP_CONFIG, enabled: true, dir: 'D:\\backup', time: '23:00' }
    expect(shouldRunAuto(config, EMPTY_BACKUP_STATUS, at(22, 59))).toBe(false)
    expect(shouldRunAuto(config, EMPTY_BACKUP_STATUS, at(23, 0))).toBe(true)
    const doneToday = {
      ...EMPTY_BACKUP_STATUS,
      lastAutoAt: at(23, 1).toISOString()
    }
    expect(shouldRunAuto(config, doneToday, at(23, 30))).toBe(false)
    // 跨天后重新到点即可再跑
    expect(shouldRunAuto(config, doneToday, at(23, 0, 11))).toBe(true)
  })

  it('失败后一小时内不重复自动重试', () => {
    const config = { ...DEFAULT_BACKUP_CONFIG, enabled: true, dir: 'D:\\backup', time: '23:00' }
    const failed = {
      ...EMPTY_BACKUP_STATUS,
      lastAt: at(23, 5).toISOString(),
      lastResult: 'fail' as const
    }
    expect(shouldRunAuto(config, failed, at(23, 30))).toBe(false)
    expect(shouldRunAuto(config, failed, at(23, 59))).toBe(false)
    expect(shouldRunAuto(config, failed, at(23, 10, 11))).toBe(true)
  })

  it('启动时距上次成功超过 24 小时就补跑，不必等设定时间', () => {
    const config = { ...DEFAULT_BACKUP_CONFIG, enabled: true, dir: 'D:\\backup', time: '22:00' }
    const lastSuccess = {
      ...EMPTY_BACKUP_STATUS,
      lastAt: at(11, 0, 10).toISOString(),
      lastAutoAt: at(11, 0, 10).toISOString(),
      lastResult: 'ok' as const
    }
    // 距上次成功 24.5 小时，早上 11:30 启动就应该补跑
    expect(shouldRunAuto(config, lastSuccess, at(11, 30, 11), { startup: true })).toBe(true)
    // 不是启动检查、也没到 22:00 时，按原计划等待
    expect(shouldRunAuto(config, lastSuccess, at(11, 30, 11))).toBe(false)
  })

  it('距上次成功不到 24 小时，启动时也不提前跑', () => {
    const config = { ...DEFAULT_BACKUP_CONFIG, enabled: true, dir: 'D:\\backup', time: '22:00' }
    const lastSuccess = {
      ...EMPTY_BACKUP_STATUS,
      lastAt: at(12, 0, 10).toISOString(),
      lastAutoAt: at(12, 0, 10).toISOString(),
      lastResult: 'ok' as const
    }
    expect(shouldRunAuto(config, lastSuccess, at(11, 0, 11), { startup: true })).toBe(false)
  })

  it('还没有成功备份过时，启动补跑仍然按设定时间', () => {
    const config = { ...DEFAULT_BACKUP_CONFIG, enabled: true, dir: 'D:\\backup', time: '22:00' }
    expect(shouldRunAuto(config, EMPTY_BACKUP_STATUS, at(15, 0), { startup: true })).toBe(false)
  })

  it('补跑失败后，超过 24 小时会按冷却间隔继续重试，而不是等到 22:00', () => {
    const config = { ...DEFAULT_BACKUP_CONFIG, enabled: true, dir: 'D:\\backup', time: '22:00' }
    const failed = {
      ...EMPTY_BACKUP_STATUS,
      lastAt: at(10, 30, 11).toISOString(),
      lastAutoAt: at(10, 0, 9).toISOString(),
      lastResult: 'fail' as const
    }
    // 失败后 50 分钟仍在冷却
    expect(shouldRunAuto(config, failed, at(11, 20, 11))).toBe(false)
    // 冷却满一小时后，虽然还没到 22:00，也允许重试
    expect(shouldRunAuto(config, failed, at(11, 31, 11))).toBe(true)
  })

  it('未启用或没选目录时不自动备份', () => {
    expect(
      shouldRunAuto(
        { ...DEFAULT_BACKUP_CONFIG, enabled: false, dir: 'D:\\backup' },
        EMPTY_BACKUP_STATUS,
        at(23, 30)
      )
    ).toBe(false)
    expect(
      shouldRunAuto(
        { ...DEFAULT_BACKUP_CONFIG, enabled: true },
        EMPTY_BACKUP_STATUS,
        at(23, 30)
      )
    ).toBe(false)
  })

  it('按名字倒序保留最近 keep 份', () => {
    const names = [
      'GrowBuddy-Backup-20261101-083000',
      'GrowBuddy-Backup-20261103-083000',
      'GrowBuddy-Backup-20261102-083000'
    ]
    expect(selectExpiredBackups(names, 2)).toEqual(['GrowBuddy-Backup-20261101-083000'])
    expect(selectExpiredBackups(names, 3)).toEqual([])
  })

  it('读取坏配置时回退到默认值并夹紧保留份数', () => {
    const config = normalizeBackupConfig({
      enabled: 'yes',
      dir: '  D:\\backup  ',
      time: '25:00',
      includeMedia: true,
      keep: 999
    })
    expect(config.enabled).toBe(DEFAULT_BACKUP_CONFIG.enabled)
    expect(config.dir).toBe('D:\\backup')
    expect(config.time).toBe(DEFAULT_BACKUP_CONFIG.time)
    expect(config.includeMedia).toBe(true)
    expect(config.keep).toBe(30)
  })

  it('自动备份默认开启，目录留空等主进程挑默认位置', () => {
    expect(DEFAULT_BACKUP_CONFIG.enabled).toBe(true)
    expect(normalizeBackupConfig({}).enabled).toBe(true)
    expect(normalizeBackupConfig({}).dir).toBe('')
    // 用户手动关掉过就保持关闭，不能每次启动又被默认值打开
    expect(normalizeBackupConfig({ enabled: false }).enabled).toBe(false)
  })
})
