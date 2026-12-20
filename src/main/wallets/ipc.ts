/**
 * 钱包 IPC：只接受家长会话。
 *
 * 孩子端与手机端没有可用的写入口；手机端同步也没有 wallet.* 操作类型，
 * 因此「孩子端只读」在 IPC 与数据层同时收口，而不是靠隐藏按钮。
 */
import { ipcMain } from 'electron'
import type { MainDataStore } from '../homebridge/store'
import { isParentUnlocked } from '../parentSession'
import {
  WalletOpError,
  archiveWallet,
  createTransfer,
  createWallet,
  restoreWallet,
  updateWallet,
  voidTransfer
} from './ops'

type Result<T> = { ok: true; value: T } | { ok: false; code: string; error: string }

function requireParent(): void {
  if (!isParentUnlocked()) {
    throw new WalletOpError('parent_required', '请先通过家长 PIN 验证')
  }
}

function failure(error: unknown): { ok: false; code: string; error: string } {
  if (error instanceof WalletOpError) return { ok: false, code: error.code, error: error.message }
  return {
    ok: false,
    code: 'failed',
    error: error instanceof Error ? error.message : String(error)
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

export function registerWalletIpc(store: MainDataStore): void {
  ipcMain.handle('wallet:create', async (_event, input: unknown): Promise<Result<unknown>> => {
    try {
      requireParent()
      const raw = asRecord(input)
      let created: unknown = null
      await store.mutate((data) => {
        created = createWallet(data, {
          childId: text(raw.childId),
          name: text(raw.name),
          emoji: text(raw.emoji) || undefined,
          color: text(raw.color) || undefined,
          id: text(raw.id) || undefined
        })
      })
      return { ok: true, value: created }
    } catch (error) {
      return failure(error)
    }
  })

  ipcMain.handle('wallet:update', async (_event, input: unknown): Promise<Result<unknown>> => {
    try {
      requireParent()
      const raw = asRecord(input)
      let updated: unknown = null
      await store.mutate((data) => {
        updated = updateWallet(data, {
          walletId: text(raw.walletId),
          name: typeof raw.name === 'string' ? raw.name : undefined,
          emoji: typeof raw.emoji === 'string' ? raw.emoji : undefined,
          color: typeof raw.color === 'string' ? raw.color : undefined,
          sort: raw.sort === undefined ? undefined : Number(raw.sort)
        })
      })
      return { ok: true, value: updated }
    } catch (error) {
      return failure(error)
    }
  })

  ipcMain.handle('wallet:archive', async (_event, input: unknown): Promise<Result<unknown>> => {
    try {
      requireParent()
      const raw = asRecord(input)
      let archived: unknown = null
      await store.mutate((data) => {
        archived = archiveWallet(data, text(raw.walletId))
      })
      return { ok: true, value: archived }
    } catch (error) {
      return failure(error)
    }
  })

  ipcMain.handle('wallet:restore', async (_event, input: unknown): Promise<Result<unknown>> => {
    try {
      requireParent()
      const raw = asRecord(input)
      let restored: unknown = null
      await store.mutate((data) => {
        restored = restoreWallet(data, text(raw.walletId))
      })
      return { ok: true, value: restored }
    } catch (error) {
      return failure(error)
    }
  })

  ipcMain.handle('wallet:transfer', async (_event, input: unknown): Promise<Result<unknown>> => {
    try {
      requireParent()
      const raw = asRecord(input)
      let result: unknown = null
      await store.mutate((data) => {
        result = createTransfer(data, {
          id: text(raw.id) || undefined,
          fromWalletId: text(raw.fromWalletId),
          toWalletId: text(raw.toWalletId),
          amount: Number(raw.amount),
          note: text(raw.note),
          date: text(raw.date) || undefined,
          at: text(raw.at) || undefined
        })
      })
      return { ok: true, value: result }
    } catch (error) {
      return failure(error)
    }
  })

  ipcMain.handle('wallet:void-transfer', async (_event, input: unknown): Promise<Result<unknown>> => {
    try {
      requireParent()
      const raw = asRecord(input)
      let result: unknown = null
      await store.mutate((data) => {
        result = voidTransfer(data, { transferId: text(raw.transferId), voidedBy: 'parent' })
      })
      return { ok: true, value: result }
    } catch (error) {
      return failure(error)
    }
  })
}
