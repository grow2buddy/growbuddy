import { pickAsset, type DesktopInstallerMeta } from '../artifacts/manifest'
import type { LatestRelease } from '../artifacts/gitee'

export interface DesktopUpdateSelection {
  version: string
  notes: string
  installer: DesktopInstallerMeta
  url: string
}

function versionParts(value: string): number[] | null {
  const normalized = value.trim().replace(/^v/i, '')
  if (!/^\d+(?:\.\d+)*$/.test(normalized)) return null
  const parts = normalized.split('.').map(Number)
  return parts.every((part) => Number.isSafeInteger(part)) ? parts : null
}

/** 按数字段比较版本，忽略开头的 v 和末尾多余的 .0。 */
export function compareVersions(left: string, right: string): number {
  const a = versionParts(left)
  const b = versionParts(right)
  if (!a || !b) throw new Error('版本号必须是数字段')
  const length = Math.max(a.length, b.length)
  for (let index = 0; index < length; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0)
    if (difference !== 0) return difference > 0 ? 1 : -1
  }
  return 0
}

function releaseVersion(release: LatestRelease): string | null {
  const tag = release.tag.trim().replace(/^v/i, '')
  const manifestVersion = release.manifest?.appVersion.trim()
  if (!tag || !manifestVersion || tag !== manifestVersion || !versionParts(tag)) return null
  return tag
}

/** 只选择版本一致、更新且与当前平台/架构匹配并有完整哈希的发行附件。 */
export function selectDesktopUpdate(
  release: LatestRelease,
  currentVersion: string,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): DesktopUpdateSelection | null {
  if (platform !== 'win32' && platform !== 'darwin') return null
  if (arch !== 'x64' && arch !== 'arm64') return null
  const version = releaseVersion(release)
  if (!version || !versionParts(currentVersion)) return null
  try {
    if (compareVersions(version, currentVersion) <= 0) return null
  } catch {
    return null
  }
  const expectedFormat = platform === 'win32' ? 'nsis' : 'dmg'
  const installer = release.manifest?.artifacts.desktopInstallers?.find(
    (item) =>
      item.platform === platform &&
      item.arch === arch &&
      item.format === expectedFormat &&
      item.versionName.trim() === version &&
      !/[\\/]/.test(item.file)
  )
  if (!installer) return null
  // 优先使用清单里记录的外部镜像直链（如 GitHub Release）；没有直链时再按文件名匹配 Gitee 附件。
  const directUrl =
    typeof installer.url === 'string' && /^https?:\/\//.test(installer.url.trim()) ? installer.url.trim() : ''
  const asset = directUrl ? undefined : pickAsset(release.assets, installer.file)
  const url = directUrl || asset?.url || ''
  if (!url) return null
  return { version, notes: release.notes, installer, url }
}
