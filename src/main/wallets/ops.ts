/**
 * 钱包写操作（家长端）。
 *
 * 所有函数都只改传入的 AppData 副本，真正的落库由 MainDataStore 写队列完成；
 * 队列内会再跑一次 normalize + 不变量校验，DB 触发器做最后兜底。
 */
import { randomUUID } from 'node:crypto'
import type { AppData, Transfer, Wallet } from '../../shared/types'
import {
  MAX_ACTIVE_WALLETS,
  activeWalletsOf,
  canAddWallet,
  canRestoreWallet,
  checkTransfer,
  nextWalletSort,
  walletBalance,
  walletById
} from '../../shared/wallets'

export class WalletOpError extends Error {
  constructor(
    readonly code: string,
    message: string
  ) {
    super(message)
  }
}

function nowISO(): string {
  return new Date().toISOString()
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10)
}

function requireChild(data: AppData, childId: string): void {
  if (!(data.children ?? []).some((child) => child.id === childId)) {
    throw new WalletOpError('child_not_found', '孩子档案不存在')
  }
}

export function createWallet(
  data: AppData,
  input: { childId: string; name: string; emoji?: string; color?: string; id?: string },
  now = nowISO()
): Wallet {
  requireChild(data, input.childId)
  if (!canAddWallet(data, input.childId)) {
    throw new WalletOpError('cap_reached', `每个孩子最多 ${MAX_ACTIVE_WALLETS} 个钱包`)
  }
  const name = String(input.name ?? '').trim().slice(0, 20)
  if (!name) throw new WalletOpError('invalid_name', '钱包名称不能为空')
  const wallet: Wallet = {
    id: input.id ?? randomUUID(),
    childId: input.childId,
    name,
    emoji: input.emoji?.slice(0, 4) || '👛',
    color: input.color || 'mint',
    isDefault: false,
    archived: false,
    sort: nextWalletSort(data, input.childId),
    createdAt: now,
    updatedAt: now
  }
  data.wallets = [...(data.wallets ?? []), wallet]
  return wallet
}

export function updateWallet(
  data: AppData,
  input: {
    walletId: string
    name?: string
    emoji?: string
    color?: string
    sort?: number
  },
  now = nowISO()
): Wallet {
  const wallet = walletById(data, input.walletId)
  if (!wallet) throw new WalletOpError('wallet_not_found', '钱包不存在')
  if (wallet.archived) throw new WalletOpError('wallet_archived', '归档钱包不能编辑')
  if (input.name !== undefined) {
    const name = String(input.name).trim().slice(0, 20)
    if (!name) throw new WalletOpError('invalid_name', '钱包名称不能为空')
    wallet.name = name
  }
  if (input.emoji !== undefined) wallet.emoji = String(input.emoji).slice(0, 4) || wallet.emoji
  if (input.color !== undefined) wallet.color = String(input.color).slice(0, 20)
  if (input.sort !== undefined && Number.isFinite(Number(input.sort))) {
    wallet.sort = Math.round(Number(input.sort))
  }
  wallet.updatedAt = now
  return wallet
}

export function archiveWallet(data: AppData, walletId: string, now = nowISO()): Wallet {
  const wallet = walletById(data, walletId)
  if (!wallet) throw new WalletOpError('wallet_not_found', '钱包不存在')
  if (wallet.isDefault) throw new WalletOpError('default_protected', '默认钱包不能归档')
  if (wallet.archived) return wallet
  // 归档必须余额为 0：不做自动转账，家长先把钱转到默认钱包再归档
  const balance = walletBalance(data, wallet.id)
  if (balance !== 0) {
    throw new WalletOpError(
      'wallet_not_empty',
      `钱包余额为 ${(balance / 100).toFixed(2)} 元，请先转到其他钱包（默认钱包）再归档`
    )
  }
  wallet.archived = true
  wallet.archivedAt = now
  wallet.updatedAt = now
  return wallet
}

export function restoreWallet(data: AppData, walletId: string, now = nowISO()): Wallet {
  const wallet = walletById(data, walletId)
  if (!wallet) throw new WalletOpError('wallet_not_found', '钱包不存在')
  if (!wallet.archived) return wallet
  if (!canRestoreWallet(data, wallet)) {
    throw new WalletOpError('cap_reached', `恢复后活跃钱包会超过 ${MAX_ACTIVE_WALLETS} 个`)
  }
  wallet.archived = false
  wallet.archivedAt = undefined
  wallet.updatedAt = now
  return wallet
}

export interface TransferResult {
  transfer: Transfer
  duplicate: boolean
}

/**
 * 新建转账：客户端生成 transferId，重复提交直接返回原记录。
 * 只写 transfers，不碰 ledger —— 因此不计收支、不发勋章。
 */
export function createTransfer(
  data: AppData,
  input: {
    id?: string
    fromWalletId: string
    toWalletId: string
    amount: number
    note?: string
    date?: string
    at?: string
  },
  now = nowISO()
): TransferResult {
  const id = String(input.id ?? '').trim() || randomUUID()
  const existing = (data.transfers ?? []).find((transfer) => transfer.id === id)
  if (existing) return { transfer: existing, duplicate: true }

  const check = checkTransfer(data, input)
  if (!check.ok) throw new WalletOpError(check.code, check.error)

  const from = walletById(data, input.fromWalletId) as Wallet
  const to = walletById(data, input.toWalletId) as Wallet
  const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : todayKey()
  const transfer: Transfer = {
    id,
    fromWalletId: from.id,
    toWalletId: to.id,
    fromChildId: from.childId,
    toChildId: to.childId,
    amount: Math.round(Number(input.amount)),
    note: String(input.note ?? '').trim().slice(0, 40),
    date,
    at: input.at ?? now,
    status: 'active',
    by: 'parent',
    createdAt: now
  }
  data.transfers = [...(data.transfers ?? []), transfer]
  return { transfer, duplicate: false }
}

export function voidTransfer(
  data: AppData,
  input: { transferId: string; voidedBy?: string },
  now = nowISO()
): Transfer {
  const transfer = (data.transfers ?? []).find((item) => item.id === input.transferId)
  if (!transfer) throw new WalletOpError('transfer_not_found', '转账记录不存在')
  if (transfer.status === 'voided') return transfer
  transfer.status = 'voided'
  transfer.voidedAt = now
  transfer.voidedBy = input.voidedBy?.slice(0, 40) || 'parent'
  data.transfers = (data.transfers ?? []).map((item) =>
    item.id === transfer.id ? transfer : item
  )
  return transfer
}

/** 只读视图：孩子端与手机端都可用 */
export function walletsView(data: AppData, childId: string): {
  wallets: Wallet[]
  transfers: Transfer[]
} {
  return {
    wallets: activeWalletsOf(data, childId),
    transfers: (data.transfers ?? [])
      .filter(
        (transfer) =>
          transfer.fromChildId === childId || transfer.toChildId === childId
      )
      .sort((left, right) => right.at.localeCompare(left.at))
  }
}
