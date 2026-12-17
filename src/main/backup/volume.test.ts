import { join, sep } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BACKUP_SUBDIR,
  defaultBackupRoot,
  driveOf,
  pickDefaultBackupDir,
  rankVolumes,
  type VolumeInfo
} from './volume'

const GB = 1024 ** 3

function volume(root: string, freeGB: number, totalGB = 1000): VolumeInfo {
  return { root, freeBytes: freeGB * GB, totalBytes: totalGB * GB }
}

describe('备份默认目录', () => {
  it('从路径里取出盘符', () => {
    expect(driveOf('D:\\GrowBuddy\\GrowBuddy.exe')).toBe('D:')
    expect(driveOf('c:/app/growbuddy.exe')).toBe('C:')
    expect(driveOf('C:\\')).toBe('C:')
  })

  it('默认根目录是盘符下的同名文件夹', () => {
    // 盘符是 Windows 概念，其它平台按挂载点验证同样的拼接规则
    if (process.platform !== 'win32') {
      expect(defaultBackupRoot('/Volumes/Data')).toBe(join('/Volumes/Data', DEFAULT_BACKUP_SUBDIR))
      expect(defaultBackupRoot('/Volumes/Data/')).toBe(join('/Volumes/Data', DEFAULT_BACKUP_SUBDIR))
      return
    }
    expect(defaultBackupRoot('D:\\')).toBe(join('D:\\', DEFAULT_BACKUP_SUBDIR))
    // Windows 下 join 会补反斜杠；POSIX 上跑测试时按当前分隔符校验，避免平台差异误报
    expect(defaultBackupRoot('D:')).toBe(
      process.platform === 'win32'
        ? join('D:\\', DEFAULT_BACKUP_SUBDIR)
        : `D:${sep}${DEFAULT_BACKUP_SUBDIR}`
    )
  })

  it('优先避开系统盘，其次避开安装盘', () => {
    const ranked = rankVolumes(
      [volume('C:\\', 500), volume('D:\\', 300), volume('E:\\', 120)],
      { systemDrive: 'C:', installDrive: 'D:' }
    )
    expect(ranked.map((item) => item.root)).toEqual(['E:\\', 'D:\\', 'C:\\'])
  })

  it('多个候选盘都能用时按剩余空间从大到小', () => {
    const ranked = rankVolumes(
      [volume('D:\\', 100), volume('E:\\', 400), volume('C:\\', 900)],
      { systemDrive: 'C:', installDrive: 'C:' }
    )
    expect(ranked.map((item) => item.root)).toEqual(['E:\\', 'D:\\', 'C:\\'])
  })

  it('同一档里空间够用的盘排在快满的盘前面', () => {
    const ranked = rankVolumes(
      [volume('D:\\', 0.2), volume('E:\\', 50), volume('C:\\', 900)],
      { systemDrive: 'C:', installDrive: 'C:' }
    )
    expect(ranked.map((item) => item.root)).toEqual(['E:\\', 'D:\\', 'C:\\'])
  })

  it('没有别的盘时才落到系统盘', () => {
    const ranked = rankVolumes([volume('C:\\', 900)], { systemDrive: 'C:', installDrive: 'C:' })
    expect(ranked.map((item) => item.root)).toEqual(['C:\\'])
  })

  it('只在非系统盘上写进去时选它', async () => {
    const picked = await pickDefaultBackupDir({
      volumes: [volume('C:\\', 900), volume('D:\\', 200)],
      systemDrive: 'C:',
      installDrive: 'C:',
      probe: async (dir) => dir.startsWith('D:')
    })
    expect(picked).toBe(defaultBackupRoot('D:\\'))
  })

  it('候选盘写不进去就顺延到下一个', async () => {
    const tried: string[] = []
    const picked = await pickDefaultBackupDir({
      volumes: [volume('C:\\', 900), volume('E:\\', 400), volume('D:\\', 200)],
      systemDrive: 'C:',
      installDrive: 'C:',
      probe: async (dir) => {
        tried.push(dir)
        return dir.startsWith('D:')
      }
    })
    expect(picked).toBe(defaultBackupRoot('D:\\'))
    expect(tried).toEqual([defaultBackupRoot('E:\\'), defaultBackupRoot('D:\\')])
  })

  it('所有盘都写不进去时用兜底目录', async () => {
    const fallback = join('C:\\', 'Users', 'kid', 'Documents', DEFAULT_BACKUP_SUBDIR)
    const picked = await pickDefaultBackupDir({
      volumes: [volume('C:\\', 900)],
      systemDrive: 'C:',
      fallbackRoot: fallback,
      probe: async (dir) => dir === fallback
    })
    expect(picked).toBe(fallback)
  })

  it('连兜底都写不进去就返回 null，交给用户手动选', async () => {
    const picked = await pickDefaultBackupDir({
      volumes: [volume('C:\\', 900)],
      systemDrive: 'C:',
      fallbackRoot: 'C:\\Documents\\GrowBuddy-Backup',
      probe: async () => false
    })
    expect(picked).toBeNull()
  })
})
