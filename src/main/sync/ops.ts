import { ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import type { MobileOp, MobileOpResult } from '../../shared/types'

interface PendingOpRequest {
  resolve: (results: MobileOpResult[]) => void
  reject: (error: Error) => void
  timer: NodeJS.Timeout
}

export interface OpsBridge {
  apply: (ops: MobileOp[]) => Promise<MobileOpResult[]>
  dispose: () => void
}

export function createOpsBridge(
  sendToRenderer: (channel: string, payload: unknown) => boolean
): OpsBridge {
  const pending = new Map<string, PendingOpRequest>()

  const onResult = (
    _event: Electron.IpcMainEvent,
    payload: { requestId?: string; results?: MobileOpResult[]; error?: string }
  ): void => {
    const requestId = payload?.requestId
    if (!requestId) return
    const entry = pending.get(requestId)
    if (!entry) return
    pending.delete(requestId)
    clearTimeout(entry.timer)
    if (payload.error) entry.reject(new Error(payload.error))
    else entry.resolve(Array.isArray(payload.results) ? payload.results : [])
  }

  ipcMain.on('cloudsync:ops-result', onResult)

  return {
    apply(ops: MobileOp[]): Promise<MobileOpResult[]> {
      return new Promise<MobileOpResult[]>((resolve, reject) => {
        const requestId = randomUUID()
        const ok = sendToRenderer('cloudsync:apply-ops', { requestId, ops })
        if (!ok) {
          reject(new Error('电脑端界面尚未准备好，请打开主窗口后重试'))
          return
        }
        const timer = setTimeout(() => {
          pending.delete(requestId)
          reject(new Error('电脑端处理超时'))
        }, 25_000)
        pending.set(requestId, { resolve, reject, timer })
      })
    },
    dispose(): void {
      ipcMain.removeListener('cloudsync:ops-result', onResult)
      for (const entry of pending.values()) {
        clearTimeout(entry.timer)
        entry.reject(new Error('同步服务已关闭'))
      }
      pending.clear()
    }
  }
}
