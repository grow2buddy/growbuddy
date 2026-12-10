import { describe, expect, it } from 'vitest'
import { compareVersions, selectDesktopUpdate } from './policy'
import type { LatestRelease } from '../artifacts/gitee'

const SHA = 'a'.repeat(64)

function release(version = '1.10.0'): LatestRelease {
  return {
    tag: `v${version}`,
    name: version,
    notes: '更新说明',
    fetchedAt: 1,
    assets: [
      { name: 'GrowBuddy Setup.exe', url: 'https://example.com/win.exe', size: 100 },
      { name: 'GrowBuddy-arm64.dmg', url: 'https://example.com/arm.dmg', size: 200 },
      { name: 'GrowBuddy-x64.dmg', url: 'https://example.com/x64.dmg', size: 300 }
    ],
    manifest: {
      appVersion: version,
      artifacts: {
        desktopInstallers: [
          {
            file: 'GrowBuddy Setup.exe',
            versionName: version,
            platform: 'win32',
            arch: 'x64',
            format: 'nsis',
            size: 100,
            sha256: SHA
          },
          {
            file: 'GrowBuddy-arm64.dmg',
            versionName: version,
            platform: 'darwin',
            arch: 'arm64',
            format: 'dmg',
            size: 200,
            sha256: SHA
          },
          {
            file: 'GrowBuddy-x64.dmg',
            versionName: version,
            platform: 'darwin',
            arch: 'x64',
            format: 'dmg',
            size: 300,
            sha256: SHA
          }
        ]
      }
    }
  }
}

describe('compareVersions', () => {
  it('按数字段而不是字典序比较', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBeGreaterThan(0)
    expect(compareVersions('v2.0', '1.99.99')).toBeGreaterThan(0)
    expect(compareVersions('1.2', '1.2.0')).toBe(0)
    expect(compareVersions('1.2.0', '1.2.1')).toBeLessThan(0)
  })

  it('拒绝非数字版本', () => {
    expect(() => compareVersions('1.2-beta', '1.2.0')).toThrow()
  })
})

describe('selectDesktopUpdate', () => {
  it('只选择当前平台与架构的附件', () => {
    expect(selectDesktopUpdate(release(), '1.9.0', 'win32', 'x64')?.url).toContain('win.exe')
    expect(selectDesktopUpdate(release(), '1.9.0', 'darwin', 'arm64')?.url).toContain('arm.dmg')
    expect(selectDesktopUpdate(release(), '1.9.0', 'darwin', 'x64')?.url).toContain('x64.dmg')
  })

  it('相同版本、旧版本或非法当前版本不更新', () => {
    expect(selectDesktopUpdate(release(), '1.10.0', 'win32', 'x64')).toBeNull()
    expect(selectDesktopUpdate(release('1.9.0'), '1.10.0', 'win32', 'x64')).toBeNull()
    expect(selectDesktopUpdate(release(), 'dev', 'win32', 'x64')).toBeNull()
  })

  it('拒绝清单、附件、版本或格式不完整的发行版', () => {
    const noManifest = { ...release(), manifest: null }
    expect(selectDesktopUpdate(noManifest, '1.9.0', 'win32', 'x64')).toBeNull()

    const noAsset = { ...release(), assets: [] }
    expect(selectDesktopUpdate(noAsset, '1.9.0', 'win32', 'x64')).toBeNull()

    const mismatched = release()
    mismatched.manifest!.artifacts.desktopInstallers![0].versionName = '1.11.0'
    expect(selectDesktopUpdate(mismatched, '1.9.0', 'win32', 'x64')).toBeNull()

    const wrongFormat = release()
    wrongFormat.manifest!.artifacts.desktopInstallers![0].format = 'dmg'
    expect(selectDesktopUpdate(wrongFormat, '1.9.0', 'win32', 'x64')).toBeNull()

    const wrongTag = { ...release(), tag: 'v1.11.0' }
    expect(selectDesktopUpdate(wrongTag, '1.9.0', 'win32', 'x64')).toBeNull()
  })

  it('不支持的平台或架构不更新', () => {
    expect(selectDesktopUpdate(release(), '1.9.0', 'linux', 'x64')).toBeNull()
    expect(selectDesktopUpdate(release(), '1.9.0', 'win32', 'arm64')).toBeNull()
  })

  it('清单外链优先，且无 Gitee 附件也能选中', () => {
    const external = release()
    external.manifest!.artifacts.desktopInstallers![0].url =
      'https://github.com/grow2buddy/growbuddy/releases/download/v1.10.0/GrowBuddy-Setup-1.10.0.exe'
    expect(selectDesktopUpdate(external, '1.9.0', 'win32', 'x64')?.url).toContain('GrowBuddy-Setup-1.10.0.exe')

    const noAsset = { ...external, assets: [] }
    expect(selectDesktopUpdate(noAsset, '1.9.0', 'win32', 'x64')?.url).toContain('GrowBuddy-Setup-1.10.0.exe')
  })

  it('没有外链也没有匹配附件时不更新', () => {
    const noAsset = { ...release(), assets: [] }
    expect(selectDesktopUpdate(noAsset, '1.9.0', 'win32', 'x64')).toBeNull()
  })
})
