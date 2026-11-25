import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

export interface TvApkManifest {
  versionName: string
  versionCode: number
  sha256: string
  builtAt: string
}

export interface TvApkInfo {
  available: boolean
  versionName?: string
  versionCode?: number
  path?: string
  size?: number
  sha256?: string
  builtAt?: string
  error?: string
}

const APK_NAME = 'GrowBuddyTV.apk'
const MANIFEST_NAME = 'manifest.json'
const MISSING_HINT = '未内置电视安装包；开发环境请先运行 npm run android:tv'

function resourceRoots(): string[] {
  const resourcesPath = (process as unknown as { resourcesPath?: string }).resourcesPath
  return [
    ...(resourcesPath ? [join(resourcesPath, 'tv')] : []),
    join(process.cwd(), 'resources', 'tv'),
    join(__dirname, '../../../resources/tv')
  ]
}

/** 读取内置电视 APK 的信息；缺失或损坏时返回可展示给家长的错误 */
export function resolveApkInfo(): TvApkInfo {
  const root = resourceRoots().find((dir) => existsSync(join(dir, APK_NAME)))
  if (!root) return { available: false, error: MISSING_HINT }

  const path = join(root, APK_NAME)
  let size = 0
  try {
    size = statSync(path).size
  } catch {
    return { available: false, error: MISSING_HINT }
  }

  let manifest: Partial<TvApkManifest> = {}
  try {
    const file = join(root, MANIFEST_NAME)
    if (existsSync(file)) {
      manifest = JSON.parse(readFileSync(file, 'utf8')) as Partial<TvApkManifest>
    }
  } catch {
    manifest = {}
  }

  return {
    available: true,
    path,
    size,
    versionName: manifest.versionName || '1.0.0',
    versionCode: typeof manifest.versionCode === 'number' ? manifest.versionCode : 1,
    sha256: manifest.sha256,
    builtAt: manifest.builtAt
  }
}
