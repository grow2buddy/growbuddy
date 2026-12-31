import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const SCRIPT = resolve(__dirname, '../../scripts/release-check.mjs')
const tempDirs: string[] = []

interface ReleaseFixture {
  pkgVersion?: string
  appVersion?: string
  releases?: Array<{ version: string; date?: string; items?: string[] }>
}

/** 在临时目录里造一份最小仓库结构，只包含版本校验关心的三个文件。 */
function makeFixture(options: ReleaseFixture = {}): string {
  const pkgVersion = options.pkgVersion ?? '1.2.3'
  const appVersion = options.appVersion ?? pkgVersion
  const releases = options.releases ?? [{ version: pkgVersion }]
  const root = mkdtempSync(join(tmpdir(), 'growbuddy-release-check-'))
  tempDirs.push(root)

  mkdirSync(join(root, 'src/shared'), { recursive: true })
  mkdirSync(join(root, 'src/renderer/src/lib'), { recursive: true })
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'fixture', version: pkgVersion }), 'utf8')
  writeFileSync(join(root, 'src/shared/version.ts'), `export const APP_VERSION = '${appVersion}'\n`, 'utf8')

  const blocks = releases
    .map((release) => {
      const items = (release.items ?? ['示例更新']).map((item) => `      '${item}',`).join('\n')
      return [
        '  {',
        `    version: '${release.version}',`,
        `    date: '${release.date ?? '2026-12-17'}',`,
        '    items: [',
        items,
        '    ],',
        '  },'
      ].join('\n')
    })
    .join('\n')
  writeFileSync(
    join(root, 'src/renderer/src/lib/changelog.ts'),
    `export const CHANGELOG = [\n${blocks}\n]\n`,
    'utf8'
  )
  return root
}

function run(args: string[] = []) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', timeout: 15000 })
  return { code: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('release:check 版本一致性校验', () => {
  it('仓库当前三处版本一致时通过', () => {
    const { code, output } = run()
    expect(code).toBe(0)
    expect(output).toContain('版本一致')
  })

  it('version.ts 与 package.json 不一致时失败', () => {
    const root = makeFixture({ pkgVersion: '1.2.3', appVersion: '1.2.2' })
    const { code, output } = run(['--root', root])
    expect(code).toBe(1)
    expect(output).toContain('APP_VERSION')
    expect(output).toContain('已禁止发版')
  })

  it('更新日志最新条目落后于 package.json 时失败', () => {
    const root = makeFixture({
      pkgVersion: '1.2.3',
      releases: [{ version: '1.2.2' }, { version: '1.2.3' }]
    })
    const { code, output } = run(['--root', root])
    expect(code).toBe(1)
    expect(output).toContain('最新条目是 1.2.2')
  })

  it('更新日志缺少当前版本条目时失败', () => {
    const root = makeFixture({ pkgVersion: '1.2.3', releases: [{ version: '1.2.0' }] })
    const { code, output } = run(['--root', root])
    expect(code).toBe(1)
    expect(output).toContain('找不到 1.2.3')
  })

  it('更新日志版本重复时失败', () => {
    const root = makeFixture({
      releases: [{ version: '1.2.3' }, { version: '1.2.3' }]
    })
    const { code, output } = run(['--root', root])
    expect(code).toBe(1)
    expect(output).toContain('出现了不止一次')
  })

  it('更新日志日期或内容不合法时失败', () => {
    const badDate = makeFixture({ releases: [{ version: '1.2.3', date: '2026/12/17' }] })
    expect(run(['--root', badDate]).output).toContain('YYYY-MM-DD')

    const emptyItems = makeFixture({ releases: [{ version: '1.2.3', items: [] }] })
    const empty = run(['--root', emptyItems])
    expect(empty.code).toBe(1)
    expect(empty.output).toContain('没有内容')
  })

  // 这条要连跑三次子进程（每次拉一个 node + git），并行跑全量时 5s 默认超时不够
  it('发行标签与 package.json 不一致时失败，一致时通过', { timeout: 30_000 }, () => {
    const root = makeFixture()
    const mismatch = run(['--root', root, '--tag', 'v1.2.2'])
    expect(mismatch.code).toBe(1)
    expect(mismatch.output).toContain('发行标签 v1.2.2')

    expect(run(['--root', root, '--tag', 'v1.2.3']).code).toBe(0)
    expect(run(['--root', root, '--tag', '1.2.3']).code).toBe(0)
  })

  it('未知参数直接报错', () => {
    const { code, output } = run(['--unexpected'])
    expect(code).toBe(1)
    expect(output).toContain('未知参数')
  })
})
