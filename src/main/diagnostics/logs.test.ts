import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { scanRecentLogs } from './logs'

const dirs: string[] = []

function makeLogDir(content: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'growbuddy-diag-logs-'))
  dirs.push(dir)
  writeFileSync(join(dir, 'main-2026-12-17.log'), content, 'utf8')
  return dir
}

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop() as string, { recursive: true, force: true })
})

describe('诊断日志扫描', () => {
  it('统计级别并只保留脱敏后的 warn/error 摘要', async () => {
    const dir = makeLogDir(
      [
        '[2026-12-17 10:00:00.000] [info] (app) 应用启动',
        '[2026-12-17 10:00:01.000] [error] (cloudsync) 连接失败：ECONNREFUSED 10.0.0.2:8787',
        '[2026-12-17 10:00:02.000] [warn] (voicebridge) 背诵评测失败：静夜思',
        '[2026-12-17 10:00:03.000] [error] (tvcast) 投屏失败：小卧室电视',
        '  at some stack line that should be ignored'
      ].join('\n')
    )

    const result = await scanRecentLogs(dir, { userDataDir: dir })
    expect(result.files).toBe(1)
    expect(result.lines).toBe(4)
    expect(result.byLevel.info).toBe(1)
    expect(result.byLevel.error).toBe(2)
    expect(result.byLevel.warn).toBe(1)
    expect(result.included).toBe(2)
    expect(result.dropped).toBe(1)

    const messages = result.events.map((event) => event.message)
    expect(messages).toContain('连接失败：ECONNREFUSED')
    expect(messages).toContain('投屏失败：<detail>')
    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain('静夜思')
    expect(serialized).not.toContain('小卧室电视')
    expect(serialized).not.toContain('10.0.0.2')
  })

  it('目录不存在时返回空结果', async () => {
    const result = await scanRecentLogs(join(tmpdir(), 'growbuddy-not-exists'))
    expect(result.files).toBe(0)
    expect(result.events).toEqual([])
  })
})
