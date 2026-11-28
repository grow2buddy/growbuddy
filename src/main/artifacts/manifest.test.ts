import { describe, expect, it } from 'vitest'
import { buildNotesFromChangelog, parseManifest, pickAsset } from './manifest'

const SHA = 'a'.repeat(64)

describe('parseManifest', () => {
  it('解析合法清单', () => {
    const manifest = parseManifest({
      appVersion: '1.5.0',
      artifacts: {
        mobileApk: {
          file: 'GrowBuddyMobile.apk',
          size: 1024,
          sha256: SHA,
          versionName: '1.0',
          versionCode: 1
        },
        adb: { file: 'adb-win-x64.zip', size: 2048, sha256: SHA }
      }
    })
    expect(manifest?.artifacts.mobileApk?.versionName).toBe('1.0')
    expect(manifest?.artifacts.adb?.size).toBe(2048)
  })

  it('缺少版本或全部产物时返回 null', () => {
    expect(parseManifest({ artifacts: {} })).toBeNull()
    expect(parseManifest({ appVersion: '1.5.0', artifacts: {} })).toBeNull()
  })

  it('丢弃 sha256 非法的条目', () => {
    const manifest = parseManifest({
      appVersion: '1.5.0',
      artifacts: {
        mobileApk: { file: 'GrowBuddyMobile.apk', size: 1024, sha256: 'abc' }
      }
    })
    expect(manifest).toBeNull()
  })
})

describe('pickAsset', () => {
  const assets = [
    { name: 'GrowBuddyMobile.apk', url: 'a' },
    { name: 'adb-win-x64.zip', url: 'b' }
  ]

  it('按文件名精确挑选', () => {
    expect(pickAsset(assets, 'adb-win-x64.zip')?.url).toBe('b')
  })

  it('缺失时返回 null', () => {
    expect(pickAsset(assets, 'artifacts.json')).toBeNull()
  })
})

describe('buildNotesFromChangelog', () => {
  const source = `
export const CHANGELOG: ChangelogRelease[] = [
  {
    version: '1.5.0',
    date: '2026-11-28',
    items: [
      '新增养成玩法',
      '跨过阈值自动升级'
    ]
  },
  {
    version: '1.4.0',
    date: '2026-11-24',
    items: ['勋章兑换新增内置游戏']
  }
]
`

  it('提取指定版本的日期与条目', () => {
    expect(buildNotesFromChangelog(source, '1.5.0')).toEqual({
      version: '1.5.0',
      date: '2026-11-28',
      items: ['新增养成玩法', '跨过阈值自动升级']
    })
  })

  it('版本不存在时返回 null', () => {
    expect(buildNotesFromChangelog(source, '9.9.9')).toBeNull()
  })
})
