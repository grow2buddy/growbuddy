/** 事务日志导出：JSONL / CSV（UTF-8 BOM）/ ZIP（带 manifest.json） */

import { createHash } from 'node:crypto'
import { createReadStream, promises as fs } from 'node:fs'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createZip } from '../diagnostics/zip'
import type { TxLogEntry, TxLogExportFormat, TxLogQueryFilter } from '../../shared/txlog/types'
import { localDateKey } from './store'
import type { TxLogStore } from './store'

export interface ExportFileInput {
  store: TxLogStore
  format: TxLogExportFormat
  filter: TxLogQueryFilter
  targetDir: string
}

export interface ExportFileResult {
  ok: boolean
  path?: string
  count?: number
  bytes?: number
  sha256?: string
  error?: string
}

const CSV_COLUMNS = [
  'seq',
  'ts',
  'chainId',
  'op',
  'entity',
  'entityId',
  'before',
  'after',
  'changed',
  'prevHash',
  'hash'
] as const

function formatStamp(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours()
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

function matches(entry: TxLogEntry, filter: TxLogQueryFilter): boolean {
  const date = localDateKey(entry.ts)
  if (filter.from && date < filter.from) return false
  if (filter.to && date > filter.to) return false
  if (filter.entity && entry.entity !== filter.entity) return false
  if (filter.op && entry.op !== filter.op) return false
  return true
}

function csvCell(value: unknown): string {
  const text =
    value === null || value === undefined
      ? ''
      : typeof value === 'string'
        ? value
        : JSON.stringify(value)
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

function toCsv(entries: TxLogEntry[]): string {
  const rows = [
    CSV_COLUMNS.join(','),
    ...entries.map((entry) =>
      [
        entry.seq,
        entry.ts,
        entry.chainId,
        entry.op,
        entry.entity,
        entry.entityId,
        entry.before,
        entry.after,
        entry.changed,
        entry.prevHash,
        entry.hash
      ]
        .map((value) => csvCell(value))
        .join(',')
    )
  ]
  // UTF-8 BOM：Excel 直接打开中文不乱码
  return `\ufeff${rows.join('\r\n')}\r\n`
}

function isInside(child: string, parent: string): boolean {
  const c = resolve(child)
  const p = resolve(parent)
  return c === p || c.startsWith(`${p}${sep}`)
}

async function sha256File(path: string): Promise<string> {
  const hash = createHash('sha256')
  await pipeline(createReadStream(path), hash)
  return hash.digest('hex')
}

/**
 * 目录内临时文件 + rename：写入成功后目标文件才出现，避免半截导出文件。
 * 文件名由本模块生成，不接受外部传入，杜绝路径穿越。
 */
export async function exportTxLogFile(input: ExportFileInput): Promise<ExportFileResult> {
  const targetDir = resolve(input.targetDir)
  try {
    const stat = await fs.stat(targetDir)
    if (!stat.isDirectory()) return { ok: false, error: '导出目标不是目录' }
  } catch {
    return { ok: false, error: '导出目录不存在' }
  }
  const extension = input.format === 'zip' ? 'zip' : input.format
  const fileName = `growbuddy-txlog-${formatStamp(new Date())}-${Date.now().toString(36)}.${extension}`
  const finalPath = resolve(join(targetDir, fileName))
  if (!isInside(finalPath, targetDir) || dirname(finalPath) !== targetDir) {
    return { ok: false, error: '导出路径非法' }
  }
  if (basename(finalPath) !== fileName) {
    return { ok: false, error: '导出文件名非法' }
  }
  const tempPath = resolve(join(targetDir, `.${fileName}.${process.pid}.tmp`))
  if (!isInside(tempPath, targetDir) || dirname(tempPath) !== targetDir) {
    return { ok: false, error: '临时文件路径非法' }
  }

  const entries: TxLogEntry[] = []
  const segmentCounts = new Map<string, number>()
  try {
    await input.store.scan((entry, segment) => {
      if (!matches(entry, input.filter)) return
      entries.push(entry)
      segmentCounts.set(segment, (segmentCounts.get(segment) ?? 0) + 1)
    })
    let payload: Buffer | string
    if (input.format === 'jsonl') {
      payload = entries.map((entry) => JSON.stringify(entry)).join('\n') + (entries.length ? '\n' : '')
    } else if (input.format === 'csv') {
      payload = toCsv(entries)
    } else if (input.format === 'zip') {
      const segments = []
      for (const [name, count] of segmentCounts) {
        segments.push({
          name,
          hash: await input.store.segmentHash(name),
          plaintextSha256: await input.store.segmentPlaintextHash(name),
          count
        })
      }
      const manifest = {
        version: 1,
        exportedAt: new Date().toISOString(),
        count: entries.length,
        filters: input.filter,
        segments
      }
      const jsonl = entries.map((entry) => JSON.stringify(entry)).join('\n') + (entries.length ? '\n' : '')
      payload = createZip([
        { name: 'entries.jsonl', data: jsonl },
        { name: 'manifest.json', data: `${JSON.stringify(manifest, null, 2)}\n` }
      ])
    } else {
      return { ok: false, error: '不支持的导出格式' }
    }
    await fs.writeFile(tempPath, payload, { flag: 'wx' })
    await fs.rename(tempPath, finalPath)
    const [bytes, sha256] = await Promise.all([
      fs.stat(finalPath).then((info) => info.size),
      sha256File(finalPath)
    ])
    return { ok: true, path: finalPath, count: entries.length, bytes, sha256 }
  } catch (error) {
    await fs.rm(tempPath, { force: true }).catch(() => undefined)
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
