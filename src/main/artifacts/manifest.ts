/** Gitee 发行版附件清单与发行说明生成的纯函数，便于单元测试。 */

export interface ArtifactFileMeta {
  /** 发行版附件文件名 */
  file: string
  size: number
  sha256: string
  versionName?: string
  versionCode?: number
}

export interface DesktopInstallerMeta extends ArtifactFileMeta {
  versionName: string
  platform: 'win32' | 'darwin'
  arch: 'x64' | 'arm64'
  format: 'nsis' | 'dmg'
  /** 外部镜像直链（如 GitHub Release）；存在时更新器直接下载，不必在 Gitee 附件里按文件名匹配。 */
  url?: string
}

export interface ArtifactManifest {
  appVersion: string
  generatedAt?: string
  artifacts: {
    mobileApk?: ArtifactFileMeta
    adb?: ArtifactFileMeta
    go2rtc?: ArtifactFileMeta
    pets?: ArtifactFileMeta
    poetry?: Record<string, ArtifactFileMeta>
    ffmpeg?: ArtifactFileMeta
    desktopInstallers?: DesktopInstallerMeta[]
  }
}

export interface ChangelogEntry {
  version: string
  date: string
  items: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseFileMeta(value: unknown): ArtifactFileMeta | null {
  if (!isRecord(value)) return null
  const file = typeof value.file === 'string' ? value.file.trim() : ''
  const sha256 = typeof value.sha256 === 'string' ? value.sha256.trim().toLowerCase() : ''
  const size = typeof value.size === 'number' ? value.size : Number.NaN
  if (!file || !/^[0-9a-f]{64}$/.test(sha256) || !Number.isFinite(size) || size <= 0) return null
  return {
    file,
    size,
    sha256,
    versionName: typeof value.versionName === 'string' ? value.versionName : undefined,
    versionCode: typeof value.versionCode === 'number' ? value.versionCode : undefined
  }
}

function parseDesktopInstallers(value: unknown): DesktopInstallerMeta[] {
  if (!Array.isArray(value)) return []
  const installers: DesktopInstallerMeta[] = []
  for (const item of value) {
    const meta = parseFileMeta(item)
    if (!meta || !isRecord(item) || typeof item.versionName !== 'string' || !item.versionName.trim()) continue
    const platform = item.platform
    const arch = item.arch
    const format = item.format
    if (platform !== 'win32' && platform !== 'darwin') continue
    if (arch !== 'x64' && arch !== 'arm64') continue
    if (format !== 'nsis' && format !== 'dmg') continue
    if ((platform === 'win32' && format !== 'nsis') || (platform === 'darwin' && format !== 'dmg')) continue
    const url = typeof item.url === 'string' && /^https?:\/\//.test(item.url.trim()) ? item.url.trim() : undefined
    installers.push({ ...meta, versionName: item.versionName.trim(), platform, arch, format, ...(url ? { url } : {}) })
  }
  return installers
}

/** 解析发行版里的 artifacts.json；结构不合法时返回 null，由调用方降级为不校验哈希。 */
export function parseManifest(raw: unknown): ArtifactManifest | null {
  if (!isRecord(raw)) return null
  const appVersion = typeof raw.appVersion === 'string' ? raw.appVersion.trim() : ''
  if (!appVersion || !isRecord(raw.artifacts)) return null
  const mobileApk = parseFileMeta(raw.artifacts.mobileApk)
  const adb = parseFileMeta(raw.artifacts.adb)
  const go2rtc = parseFileMeta(raw.artifacts.go2rtc)
  const pets = parseFileMeta(raw.artifacts.pets)
  const poetry: Record<string, ArtifactFileMeta> = {}
  if (isRecord(raw.artifacts.poetry)) {
    for (const [key, value] of Object.entries(raw.artifacts.poetry)) {
      const meta = parseFileMeta(value)
      if (meta) poetry[key] = meta
    }
  }
  const ffmpeg = parseFileMeta(raw.artifacts.ffmpeg)
  const desktopInstallers = parseDesktopInstallers(raw.artifacts.desktopInstallers)
  const poetryEmpty = Object.keys(poetry).length === 0
  if (
    !mobileApk &&
    !adb &&
    !go2rtc &&
    !pets &&
    poetryEmpty &&
    !ffmpeg &&
    desktopInstallers.length === 0
  ) {
    return null
  }
  return {
    appVersion,
    generatedAt: typeof raw.generatedAt === 'string' ? raw.generatedAt : undefined,
    artifacts: {
      ...(mobileApk ? { mobileApk } : {}),
      ...(adb ? { adb } : {}),
      ...(go2rtc ? { go2rtc } : {}),
      ...(pets ? { pets } : {}),
      ...(poetryEmpty ? {} : { poetry }),
      ...(ffmpeg ? { ffmpeg } : {}),
      ...(desktopInstallers.length > 0 ? { desktopInstallers } : {})
    }
  }
}

/** 按文件名精确挑选发行版附件。 */
export function pickAsset<T extends { name: string }>(assets: readonly T[], name: string): T | null {
  return assets.find((asset) => asset.name === name) ?? null
}

/**
 * 从 changelog.ts 源码文本中提取指定版本的条目。
 * 只做轻量正则解析，供发布脚本使用；解析失败返回 null。
 */
export function buildNotesFromChangelog(source: string, version: string): ChangelogEntry | null {
  const blockRe =
    /version:\s*'([^']+)',\s*date:\s*'([^']+)',\s*items:\s*\[([\s\S]*?)\]/g
  for (const match of source.matchAll(blockRe)) {
    if (match[1] !== version) continue
    const items: string[] = []
    for (const item of match[3].matchAll(/'([^'\\]*(?:\\.[^'\\]*)*)'/g)) {
      const text = item[1].replace(/\\'/g, "'").trim()
      if (text) items.push(text)
    }
    return { version: match[1], date: match[2], items }
  }
  return null
}
