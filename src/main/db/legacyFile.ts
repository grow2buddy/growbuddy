import { promises as fs } from 'fs'
import { dirname, join } from 'path'
import { legacyBackupName } from '../../shared/db/legacy'

export function dataJsonPath(userDataDir: string): string {
  return join(userDataDir, 'data.json')
}

export async function fileExists(target: string): Promise<boolean> {
  try {
    await fs.access(target)
    return true
  } catch {
    return false
  }
}

/** 导入成功后把旧文件改名备份，保留用户原始数据 */
export async function backupLegacyFile(filePath: string, now: Date = new Date()): Promise<string> {
  const target = join(dirname(filePath), legacyBackupName(now))
  await fs.rename(filePath, target)
  return target
}
