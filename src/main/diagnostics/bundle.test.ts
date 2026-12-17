import { describe, expect, it } from 'vitest'
import { buildDiagnosticFiles, buildReadme, type DiagnosticInput } from './bundle'

function input(): DiagnosticInput {
  return {
    now: new Date('2026-12-17T04:00:00.000Z'),
    app: {
      version: '1.17.0',
      electron: '45.0.0',
      chrome: '140.0.0.0',
      node: '22.0.0',
      platform: 'win32',
      arch: 'x64',
      locale: 'zh-CN',
      packaged: true,
      uptimeSec: 123.4
    },
    runtime: {
      memory: {
        rssBytes: 100 * 1024 * 1024,
        heapUsedBytes: 20 * 1024 * 1024,
        heapTotalBytes: 40 * 1024 * 1024,
        externalBytes: 4 * 1024 * 1024
      },
      cpuCount: 8,
      totalMemMb: 16000,
      freeMemMb: 8000,
      systemVersion: '10.0.26100',
      timezone: 'Asia/Shanghai',
      displayCount: 1,
      gpuFeatureStatus: { gpu_compositing: 'enabled' },
      paths: {
        userData: 'C:\\Users\\Alice\\AppData\\Roaming\\GrowBuddy',
        logs: 'C:\\Users\\Alice\\AppData\\Roaming\\GrowBuddy\\logs',
        crashDumps: 'C:\\Users\\Alice\\AppData\\Roaming\\GrowBuddy\\crashDumps',
        database: 'C:\\Users\\Alice\\AppData\\Roaming\\GrowBuddy\\growup.db'
      },
      files: { crashDumpCount: 0, crashDumpBytes: 0 }
    },
    database: {
      available: true,
      schemaVersion: 30,
      quickCheck: 'ok',
      journalMode: 'wal',
      pageSize: 4096,
      pageCount: 100,
      freelistCount: 2,
      sizeBytes: 409600,
      walBytes: 0,
      shmBytes: 32768,
      tableNames: ['children', 'checkins']
    },
    performance: [
      { name: 'database-opened', deltaMs: 120, at: '2026-12-17T03:59:00.000Z', extra: { packaged: true } },
      { name: 'danger', deltaMs: 1, at: '2026-12-17T03:59:01.000Z', extra: { childName: '小明' } }
    ],
    logs: {
      scannedAt: '2026-12-17T04:00:00.000Z',
      files: 1,
      fileNames: ['main-2026-12-17.log'],
      lines: 10,
      truncated: false,
      byLevel: { info: 8, error: 2 },
      byScope: { app: 9, db: 1 },
      events: [
        {
          at: '2026-12-17 10:00:01.000',
          level: 'error',
          scope: 'db',
          message: '数据库连接失败：ENOENT',
          count: 2
        }
      ],
      included: 1,
      dropped: 3
    }
  }
}

function fileText(files: ReturnType<typeof buildDiagnosticFiles>, name: string): string {
  const file = files.find((item) => item.name === name)
  expect(file).toBeTruthy()
  return Buffer.isBuffer(file?.data) ? file!.data.toString('utf8') : String(file?.data)
}

describe('诊断包内容', () => {
  it('生成约定的文件清单且不包含原始日志', () => {
    const files = buildDiagnosticFiles(input(), {
      userDataDir: 'C:\\Users\\Alice\\AppData\\Roaming\\GrowBuddy',
      homeDir: 'C:\\Users\\Alice'
    })
    expect(files.map((file) => file.name)).toEqual([
      'manifest.json',
      'runtime.json',
      'database.json',
      'performance.json',
      'logs.json',
      'README.txt'
    ])
    const manifest = JSON.parse(fileText(files, 'manifest.json')) as {
      privacy: { businessDataIncluded: boolean; rawLogsIncluded: boolean }
    }
    expect(manifest.privacy.businessDataIncluded).toBe(false)
    expect(manifest.privacy.rawLogsIncluded).toBe(false)
  })

  it('路径与业务字段在最终产物里被替换', () => {
    const files = buildDiagnosticFiles(input(), {
      userDataDir: 'C:\\Users\\Alice\\AppData\\Roaming\\GrowBuddy',
      homeDir: 'C:\\Users\\Alice'
    })
    const runtime = JSON.parse(fileText(files, 'runtime.json')) as {
      paths: { userData: string; logs: string }
    }
    expect(runtime.paths.userData).toBe('<userData>')
    expect(runtime.paths.logs).toContain('<userData>')

    const performance = fileText(files, 'performance.json')
    expect(performance).not.toContain('小明')
    expect(performance).not.toContain('childName')

    const all = files.map((file) => fileText(files, file.name)).join('\n')
    expect(all).not.toContain('Alice')
    expect(all).not.toContain('小明')
  })

  it('数据库只保留结构与大小，不含行数', () => {
    const files = buildDiagnosticFiles(input(), {})
    const database = JSON.parse(fileText(files, 'database.json')) as Record<string, unknown>
    expect(database.tableNames).toEqual(['children', 'checkins'])
    expect(database).not.toHaveProperty('rowCounts')
    expect(database).not.toHaveProperty('counts')
    expect(JSON.stringify(database)).not.toContain('小明')
  })

  it('README 明确说明不上传业务数据', () => {
    const readme = buildReadme()
    expect(readme).toContain('不包含孩子的打卡、作品、日记')
    expect(readme).toContain('应用不会自动上传')
  })
})
