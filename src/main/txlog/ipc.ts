/** 事务日志 IPC：查询/统计/校验/导出/清空/保留设置 */

import { app, dialog, ipcMain } from 'electron'
import type { TxLogExportFormat, TxLogQueryFilter } from '../../shared/txlog/types'
import {
  clearLogs,
  countLogs,
  exportLogs,
  getByDate,
  pinStatus,
  purgeBatch,
  queryLogs,
  setRetention,
  txLogStats,
  validateParentPin,
  verifyTxLog
} from './service'
import { markParentUnlocked } from '../parentSession'

const FORMATS = new Set<TxLogExportFormat>(['jsonl', 'csv', 'zip'])
const OPS = new Set(['create', 'update', 'delete', 'void', 'batch', 'restore', 'import', 'migrate', 'sync', 'intent', 'result'])

function normalizeFilter(input: unknown): TxLogQueryFilter {
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  const filter: TxLogQueryFilter = {}
  if (typeof raw.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.from)) filter.from = raw.from
  if (typeof raw.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.to)) filter.to = raw.to
  if (typeof raw.entity === 'string' && raw.entity) filter.entity = raw.entity.slice(0, 80)
  if (typeof raw.op === 'string' && OPS.has(raw.op)) filter.op = raw.op as TxLogQueryFilter['op']
  if (Number.isFinite(Number(raw.cursor))) filter.cursor = Math.max(0, Number(raw.cursor))
  if (Number.isFinite(Number(raw.page))) filter.page = Math.max(1, Number(raw.page))
  if (Number.isFinite(Number(raw.pageSize))) {
    filter.pageSize = Math.max(1, Math.min(200, Number(raw.pageSize)))
  }
  return filter
}

export function registerTxLogIpc(): void {
  ipcMain.handle('txlog:stats', () => txLogStats())
  ipcMain.handle('txlog:query', (_event, filter: unknown) => queryLogs(normalizeFilter(filter)))
  ipcMain.handle('txlog:count', async (_event, filter: unknown) => {
    try {
      return await countLogs(normalizeFilter(filter))
    } catch {
      return 0
    }
  })
  ipcMain.handle('txlog:get-by-date', async (_event, date: unknown) => {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return []
    return getByDate(date)
  })
  ipcMain.handle('txlog:verify', () => verifyTxLog())

  ipcMain.handle('txlog:export', async (_event, input: unknown) => {
    const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
    const format = FORMATS.has(raw.format as TxLogExportFormat)
      ? (raw.format as TxLogExportFormat)
      : 'jsonl'
    const parent = app.getPath('documents')
    const picked = await dialog.showOpenDialog({
      title: '选择事务日志导出目录',
      defaultPath: parent,
      properties: ['openDirectory', 'createDirectory']
    })
    if (picked.canceled || picked.filePaths.length === 0) {
      return { ok: false, error: '已取消导出' }
    }
    return exportLogs({
      format,
      filter: normalizeFilter(raw.filter),
      targetDir: picked.filePaths[0],
      pin: raw.pin,
      operator: 'parent'
    })
  })

  ipcMain.handle('txlog:clear', (_event, input: unknown) => {
    const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
    return clearLogs(raw.pin, 'parent')
  })

  ipcMain.handle('txlog:set-retention', (_event, days: unknown) => setRetention(days))
  ipcMain.handle('txlog:pin-verify', async (_event, pin: unknown) => {
    const result = await validateParentPin(pin)
    // 家长中心入口验证通过后，钱包写操作在 30 分钟内可用；孩子端没有这条会话
    if (result.ok) markParentUnlocked()
    return result
  })
  ipcMain.handle('txlog:pin-status', (_event, action: unknown) =>
    pinStatus(action === 'clear' ? 'clear' : action === 'enter' ? 'enter' : 'export')
  )
  ipcMain.handle('txlog:purge', (_event, limit: unknown) => purgeBatch(Number(limit) || 10))
}
