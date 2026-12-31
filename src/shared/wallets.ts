/**
 * 多钱包一期共享域逻辑。
 *
 * 余额不落库，全部由 ledger（收入/支出）与 transfers（有效转账）推导。
 * 这里的函数同时被渲染层、手机端只读页和主进程写队列复用，保证三处口径一致。
 */
import type {
  AppData,
  Child,
  LedgerCategory,
  LedgerEntry,
  LedgerAllowance,
  Transfer,
  Wallet
} from './types'

export const DEFAULT_WALLET_PREFIX = 'wallet_default_'
export const MAX_ACTIVE_WALLETS = 10

export const LEDGER_CATEGORY_LABELS: Record<LedgerCategory, string> = {
  allowance: '零花钱',
  gift: '礼物',
  chore: '家务',
  study: '学习',
  snack: '零食',
  toy: '玩具',
  book: '书',
  game: '游戏',
  donation: '捐赠',
  other: '其他'
}

const INCOME_CATEGORIES = new Set<LedgerCategory>(['allowance', 'gift', 'chore', 'study', 'other'])
const EXPENSE_CATEGORIES = new Set<LedgerCategory>([
  'snack',
  'toy',
  'book',
  'game',
  'donation',
  'other'
])

/** 分类必须与收支方向匹配，老数据/非法值统一回填 other */
export function normalizeLedgerCategory(
  direction: 'income' | 'expense',
  value: unknown
): LedgerCategory {
  const category = value as LedgerCategory
  if (direction === 'income') return INCOME_CATEGORIES.has(category) ? category : 'other'
  return EXPENSE_CATEGORIES.has(category) ? category : 'other'
}

const LEDGER_CATEGORIES = new Set<LedgerCategory>(
  Object.keys(LEDGER_CATEGORY_LABELS) as LedgerCategory[]
)

export function defaultWalletId(childId: string): string {
  return `${DEFAULT_WALLET_PREFIX}${childId}`
}

export function createDefaultWallet(childId: string, now = new Date().toISOString()): Wallet {
  return {
    id: defaultWalletId(childId),
    childId,
    name: '默认钱包',
    emoji: '👛',
    color: 'mint',
    isDefault: true,
    archived: false,
    sort: 0,
    createdAt: now,
    updatedAt: now
  }
}

function asWallet(value: unknown): Wallet | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Partial<Wallet>
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null
  if (typeof raw.childId !== 'string' || !raw.childId.trim()) return null
  return raw as Wallet
}

function asTransfer(value: unknown): Transfer | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Partial<Transfer>
  if (typeof raw.id !== 'string' || !raw.id.trim()) return null
  if (typeof raw.fromWalletId !== 'string' || !raw.fromWalletId) return null
  if (typeof raw.toWalletId !== 'string' || !raw.toWalletId) return null
  if (typeof raw.fromChildId !== 'string' || !raw.fromChildId) return null
  if (typeof raw.toChildId !== 'string' || !raw.toChildId) return null
  const amount = Math.round(Number(raw.amount) || 0)
  if (!Number.isFinite(amount) || amount <= 0) return null
  return { ...(raw as Transfer), amount }
}

/** 活跃钱包（未归档），按 sort、createdAt、id 稳定排序 */
export function activeWalletsOf(data: AppData, childId: string): Wallet[] {
  return (data.wallets ?? [])
    .filter((wallet) => wallet?.childId === childId && !wallet.archived)
    .sort((left, right) => {
      const sortDiff = Number(left.sort ?? 0) - Number(right.sort ?? 0)
      if (sortDiff !== 0) return sortDiff
      const created = String(left.createdAt ?? '').localeCompare(String(right.createdAt ?? ''))
      if (created !== 0) return created
      return left.id.localeCompare(right.id)
    })
}

export function walletById(data: AppData, walletId: string): Wallet | undefined {
  return (data.wallets ?? []).find((wallet) => wallet?.id === walletId)
}

/** 单个钱包余额：ledger 收支 + 有效转账净流入；作废转账不计 */
export function walletBalance(data: AppData, walletId: string): number {
  let balance = 0
  for (const entry of data.ledger ?? []) {
    const entryWalletId = entry.walletId ?? (entry.childId ? defaultWalletId(entry.childId) : '')
    if (entryWalletId !== walletId) continue
    balance += entry.direction === 'income' ? entry.amount : -entry.amount
  }
  for (const transfer of data.transfers ?? []) {
    if (transfer?.status !== 'active') continue
    if (transfer.fromWalletId === walletId) balance -= transfer.amount
    if (transfer.toWalletId === walletId) balance += transfer.amount
  }
  return balance
}

export interface WalletBalanceRow {
  wallet: Wallet
  balance: number
}

export function walletBalancesOf(data: AppData, childId: string): WalletBalanceRow[] {
  return activeWalletsOf(data, childId).map((wallet) => ({
    wallet,
    balance: walletBalance(data, wallet.id)
  }))
}

export function childWalletTotal(data: AppData, childId: string): number {
  const wallets = data.wallets ?? []
  // 未归一化的旧快照没有 wallets 集合，直接按孩子的账目汇总
  if (!wallets.some((wallet) => wallet?.childId === childId)) {
    return (data.ledger ?? [])
      .filter((entry) => entry.childId === childId)
      .reduce((sum, entry) => sum + (entry.direction === 'income' ? entry.amount : -entry.amount), 0)
  }
  return walletBalancesOf(data, childId).reduce((sum, row) => sum + row.balance, 0)
}

/** 选中的钱包：'all' 或具体钱包 id；未知 id 退回全部，避免出现空图表 */
export function selectedWalletIds(
  data: AppData,
  childId: string,
  walletId: string | 'all'
): string[] {
  const wallets = activeWalletsOf(data, childId)
  if (walletId === 'all') return wallets.map((wallet) => wallet.id)
  return wallets.some((wallet) => wallet.id === walletId) ? [walletId] : wallets.map((w) => w.id)
}

export function entryInWallets(entry: LedgerEntry, walletIds: readonly string[]): boolean {
  if (walletIds.length === 0) return false
  const id = entry.walletId ?? (entry.childId ? defaultWalletId(entry.childId) : '')
  return walletIds.includes(id)
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function parseDay(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`)
}

function shiftDay(key: string, delta: number): string {
  const date = parseDay(key)
  date.setUTCDate(date.getUTCDate() + delta)
  return dayKey(date)
}

function todayUtc(): string {
  return dayKey(new Date())
}

/**
 * 余额趋势：从窗口起点前的历史累计作为基线，逐日累加窗口内的收支与转账。
 * 返回的负值会被图表按 0 画，同时通过 warnings 交给界面提示。
 */
export function walletBalanceSeries(
  data: AppData,
  childId: string,
  walletId: string | 'all',
  range: 7 | 30 | 90 = 30,
  today = todayUtc()
): { points: { date: string; balance: number }[]; warnings: string[] } {
  const walletIds = selectedWalletIds(data, childId, walletId)
  const start = shiftDay(today, -(range - 1))
  const entries = (data.ledger ?? []).filter(
    (entry) => entry.childId === childId && entryInWallets(entry, walletIds)
  )
  const transfers = (data.transfers ?? []).filter(
    (transfer) =>
      transfer?.status === 'active' &&
      (walletIds.includes(transfer.fromWalletId) || walletIds.includes(transfer.toWalletId))
  )

  let baseline = 0
  for (const entry of entries) {
    if (entry.date >= start) continue
    baseline += entry.direction === 'income' ? entry.amount : -entry.amount
  }
  for (const transfer of transfers) {
    if (transfer.date >= start) continue
    const delta = transferDelta(transfer, walletIds)
    baseline += delta
  }

  const daily = new Map<string, number>()
  for (const entry of entries) {
    if (entry.date < start || entry.date > today) continue
    const delta = entry.direction === 'income' ? entry.amount : -entry.amount
    daily.set(entry.date, (daily.get(entry.date) ?? 0) + delta)
  }
  for (const transfer of transfers) {
    if (transfer.date < start || transfer.date > today) continue
    const delta = transferDelta(transfer, walletIds)
    if (delta === 0) continue
    daily.set(transfer.date, (daily.get(transfer.date) ?? 0) + delta)
  }

  const points: { date: string; balance: number }[] = []
  const warnings: string[] = []
  let running = baseline
  for (let offset = 0; offset < range; offset += 1) {
    const date = shiftDay(start, offset)
    running += daily.get(date) ?? 0
    if (running < 0) {
      warnings.push(`${date} 余额为 ${running} 分，图表按 0 显示`)
    }
    points.push({ date, balance: running })
  }
  return { points, warnings: [...new Set(warnings)] }
}

function transferDelta(transfer: Transfer, walletIds: readonly string[]): number {
  const out = walletIds.includes(transfer.fromWalletId) ? -transfer.amount : 0
  const into = walletIds.includes(transfer.toWalletId) ? transfer.amount : 0
  return out + into
}

/**
 * 收支柱状：按月（最近 6 个月）或按分类汇总。转账只移动余额，永远不计入。
 */
export function walletFlowSeries(
  data: AppData,
  childId: string,
  walletId: string | 'all',
  mode: 'month' | 'category',
  months = 6,
  today = todayUtc()
): {
  buckets: { key: string; label: string; income: number; expense: number }[]
  warnings: string[]
} {
  const walletIds = selectedWalletIds(data, childId, walletId)
  const entries = (data.ledger ?? []).filter(
    (entry) => entry.childId === childId && entryInWallets(entry, walletIds)
  )
  const warnings: string[] = []
  for (const entry of entries) {
    if (entry.amount < 0) warnings.push(`账目 ${entry.id} 金额为负，已按 0 计入`)
  }
  if (mode === 'category') {
    const buckets = (Object.keys(LEDGER_CATEGORY_LABELS) as LedgerCategory[]).map((key) => ({
      key,
      label: LEDGER_CATEGORY_LABELS[key],
      income: 0,
      expense: 0
    }))
    const index = new Map(buckets.map((bucket) => [bucket.key, bucket]))
    for (const entry of entries) {
      const key = normalizeLedgerCategory(entry.direction, entry.category)
      const bucket = index.get(key)
      if (!bucket) continue
      const amount = Math.max(0, entry.amount)
      if (entry.direction === 'income') bucket.income += amount
      else bucket.expense += amount
    }
    return { buckets, warnings: [...new Set(warnings)] }
  }

  const keys: string[] = []
  const nowDate = parseDay(today)
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() - offset, 1))
    keys.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`)
  }
  const buckets = keys.map((key) => ({
    key,
    label: `${Number(key.slice(5))}月`,
    income: 0,
    expense: 0
  }))
  const index = new Map(buckets.map((bucket) => [bucket.key, bucket]))
  for (const entry of entries) {
    const bucket = index.get(entry.date.slice(0, 7))
    if (!bucket) continue
    const amount = Math.max(0, entry.amount)
    if (entry.direction === 'income') bucket.income += amount
    else bucket.expense += amount
  }
  return { buckets, warnings: [...new Set(warnings)] }
}

/** 钱包占比：当前余额，只含活跃钱包；负余额按 0 画并给警告 */
export function walletShareSeries(
  data: AppData,
  childId: string
): {
  slices: { walletId: string; label: string; value: number; percent: number }[]
  warnings: string[]
} {
  const rows = walletBalancesOf(data, childId)
  const warnings: string[] = []
  const safe = rows.map((row) => {
    if (row.balance < 0) warnings.push(`${row.wallet.name} 余额为 ${row.balance} 分，占比按 0 显示`)
    return { walletId: row.wallet.id, label: row.wallet.name, value: Math.max(0, row.balance) }
  })
  const total = safe.reduce((sum, row) => sum + row.value, 0)
  const slices = safe.map((row) => ({
    ...row,
    percent: total > 0 ? Math.round((row.value / total) * 1000) / 10 : 0
  }))
  return { slices, warnings }
}

export interface TransferInput {
  id?: string
  fromWalletId: string
  toWalletId: string
  amount: number
  note?: string
  date?: string
  at?: string
}

export type TransferCheck =
  | { ok: true }
  | { ok: false; code: string; error: string }

/**
 * 新建转账校验：只移动余额，源钱包余额不足直接拒绝。
 * 同一笔转账（transferId 已存在）由调用方在写入前短路为幂等返回。
 */
export function checkTransfer(data: AppData, input: TransferInput): TransferCheck {
  const from = walletById(data, input.fromWalletId)
  const to = walletById(data, input.toWalletId)
  if (!from || !to) return { ok: false, code: 'wallet_not_found', error: '钱包不存在' }
  if (from.id === to.id) return { ok: false, code: 'same_wallet', error: '不能转给同一个钱包' }
  if (from.archived || to.archived) {
    return { ok: false, code: 'wallet_archived', error: '归档钱包不能转账' }
  }
  const amount = Math.round(Number(input.amount) || 0)
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, code: 'invalid_amount', error: '转账金额必须大于 0' }
  }
  if (walletBalance(data, from.id) < amount) {
    return { ok: false, code: 'insufficient', error: '源钱包余额不足' }
  }
  return { ok: true }
}

/** 数据层不变量：任何地方写入前都可以用这套规则兜底 */
export interface WalletValidationOptions {
  /** 整库迁移/回写时保留历史负余额；新增透支仍由 DB 触发器拒绝 */
  allowNegativeBalance?: boolean
}

export function validateWalletData(data: AppData, options: WalletValidationOptions = {}): string[] {
  const issues: string[] = []
  const children = new Map((data.children ?? []).map((child) => [child.id, child]))
  const wallets = data.wallets ?? []
  const walletIds = new Set<string>()

  for (const wallet of wallets) {
    if (!wallet || typeof wallet.id !== 'string' || !wallet.id) {
      issues.push('存在没有 id 的钱包')
      continue
    }
    if (walletIds.has(wallet.id)) issues.push(`钱包 id 重复：${wallet.id}`)
    walletIds.add(wallet.id)
    if (!children.has(wallet.childId)) issues.push(`钱包 ${wallet.id} 指向不存在的孩子`)
  }

  for (const child of data.children ?? []) {
    const own = wallets.filter((wallet) => wallet.childId === child.id)
    const defaults = own.filter((wallet) => wallet.isDefault)
    if (defaults.length !== 1) {
      issues.push(`${child.id} 的默认钱包数量为 ${defaults.length}`)
    }
    const expected = defaultWalletId(child.id)
    const defaultWallet = own.find((wallet) => wallet.id === expected)
    if (!defaultWallet) issues.push(`${child.id} 缺少默认钱包 ${expected}`)
    else if (!defaultWallet.isDefault) issues.push(`${expected} 未标记为默认钱包`)
    else if (defaultWallet.archived) issues.push(`${expected} 默认钱包被归档`)
  }

  for (const entry of data.ledger ?? []) {
    if (!entry.walletId) {
      issues.push(`账目 ${entry.id} 缺少 walletId`)
      continue
    }
    const wallet = wallets.find((item) => item.id === entry.walletId)
    if (!wallet) issues.push(`账目 ${entry.id} 指向不存在的钱包 ${entry.walletId}`)
    else if (wallet.childId !== entry.childId) {
      issues.push(`账目 ${entry.id} 的钱包不属于该孩子`)
    }
  }
  for (const rule of data.ledgerAllowances ?? []) {
    if (!rule.walletId) issues.push(`零花钱规则 ${rule.id} 缺少 walletId`)
    else if (!walletIds.has(rule.walletId)) {
      issues.push(`零花钱规则 ${rule.id} 指向不存在的钱包`)
    }
  }

  for (const transfer of data.transfers ?? []) {
    const from = wallets.find((wallet) => wallet.id === transfer.fromWalletId)
    const to = wallets.find((wallet) => wallet.id === transfer.toWalletId)
    if (!from || !to) {
      issues.push(`转账 ${transfer.id} 指向不存在的钱包`)
      continue
    }
    if (from.id === to.id) issues.push(`转账 ${transfer.id} 起止钱包相同`)
    if (transfer.status !== 'active' && transfer.status !== 'voided') {
      issues.push(`转账 ${transfer.id} 状态非法`)
    }
    if (!options.allowNegativeBalance && transfer.status === 'active' && walletBalance(data, from.id) < 0) {
      issues.push(`钱包 ${from.id} 余额为负`)
    }
  }
  if (!options.allowNegativeBalance) {
    for (const wallet of wallets) {
      if (walletBalance(data, wallet.id) < 0) issues.push(`钱包 ${wallet.id} 余额为负`)
    }
  }
  return [...new Set(issues)]
}

export function assertWalletData(data: AppData, options: WalletValidationOptions = {}): void {
  const issues = validateWalletData(data, options)
  if (issues.length > 0) {
    throw new Error(`钱包数据校验失败：${issues.slice(0, 5).join('；')}`)
  }
}

export interface NormalizeWalletResult {
  data: AppData
  warnings: string[]
  changed: boolean
}

/**
 * 幂等回填：每个孩子补默认钱包、老账目/零花钱规则补 walletId、补分类、
 * 归档超出上限的钱包。迁移不依赖 schemaVersion，任何一次读取/写入都能安全重跑。
 */
export function normalizeWalletData(
  input: AppData,
  now = new Date().toISOString()
): NormalizeWalletResult {
  const warnings: string[] = []
  const children: Child[] = input.children ?? []
  const childIds = new Set(children.map((child) => child.id))
  const wallets: Wallet[] = []
  const seen = new Set<string>()

  for (const raw of input.wallets ?? []) {
    const wallet = asWallet(raw)
    if (!wallet) {
      warnings.push('丢弃了格式不正确的钱包记录')
      continue
    }
    if (seen.has(wallet.id)) {
      warnings.push(`丢弃重复钱包 ${wallet.id}`)
      continue
    }
    if (!childIds.has(wallet.childId)) {
      warnings.push(`丢弃指向未知孩子的钱包 ${wallet.id}`)
      continue
    }
    seen.add(wallet.id)
    wallets.push({
      ...wallet,
      name: typeof wallet.name === 'string' && wallet.name.trim() ? wallet.name.trim() : '钱包',
      isDefault: Boolean(wallet.isDefault),
      archived: Boolean(wallet.archived),
      sort: Number.isFinite(Number(wallet.sort)) ? Number(wallet.sort) : 0,
      createdAt: wallet.createdAt ?? now,
      updatedAt: wallet.updatedAt ?? wallet.createdAt ?? now
    })
  }

  for (const child of children) {
    const expected = defaultWalletId(child.id)
    let wallet = wallets.find((item) => item.id === expected)
    if (!wallet) {
      wallet = createDefaultWallet(child.id, now)
      wallets.push(wallet)
      warnings.push(`为 ${child.name || child.id} 补建默认钱包`)
    }
    wallet.isDefault = true
    wallet.archived = false
    wallet.childId = child.id
    if (!wallet.name) wallet.name = '默认钱包'
    for (const other of wallets) {
      if (other.childId === child.id && other.id !== expected) other.isDefault = false
    }
  }

  // 上限只做提示，不自动归档：归档要求余额为 0，迁移不能替用户转账
  for (const child of children) {
    const activeCount = wallets.filter(
      (wallet) => wallet.childId === child.id && !wallet.archived
    ).length
    if (activeCount > MAX_ACTIVE_WALLETS) {
      warnings.push(
        `${child.name || child.id} 有 ${activeCount} 个活跃钱包，超过 ${MAX_ACTIVE_WALLETS} 个上限，请家长先归并不满额钱包`
      )
    }
  }

  const walletMap = new Map(wallets.map((wallet) => [wallet.id, wallet]))
  const ledger: LedgerEntry[] = (input.ledger ?? []).map((entry) => {
    const fallback = childIds.has(entry.childId) ? defaultWalletId(entry.childId) : undefined
    let walletId = entry.walletId
    if (!walletId || !walletMap.has(walletId) || walletMap.get(walletId)?.childId !== entry.childId) {
      walletId = fallback
      if (fallback) warnings.push(`账目 ${entry.id} 的钱包已回填为默认钱包`)
    }
    const category = normalizeLedgerCategory(entry.direction, entry.category)
    return { ...entry, walletId, category }
  })

  const ledgerAllowances: LedgerAllowance[] = (input.ledgerAllowances ?? []).map((rule) => {
    const fallback = childIds.has(rule.childId) ? defaultWalletId(rule.childId) : undefined
    let walletId = rule.walletId
    if (!walletId || !walletMap.has(walletId) || walletMap.get(walletId)?.childId !== rule.childId) {
      walletId = fallback
      if (fallback) warnings.push(`零花钱规则 ${rule.id} 的钱包已回填为默认钱包`)
    }
    return { ...rule, walletId }
  })

  const transfers: Transfer[] = []
  const transferSeen = new Set<string>()
  for (const raw of input.transfers ?? []) {
    const transfer = asTransfer(raw)
    if (!transfer) {
      warnings.push('丢弃了格式不正确的转账记录')
      continue
    }
    if (transferSeen.has(transfer.id)) continue
    const from = walletMap.get(transfer.fromWalletId)
    const to = walletMap.get(transfer.toWalletId)
    if (!from || !to || from.id === to.id) {
      warnings.push(`丢弃指向无效钱包的转账 ${transfer.id}`)
      continue
    }
    if (from.childId !== transfer.fromChildId || to.childId !== transfer.toChildId) {
      warnings.push(`转账 ${transfer.id} 的孩子与钱包不匹配`)
      continue
    }
    transferSeen.add(transfer.id)
    transfers.push({
      ...transfer,
      amount: Math.max(0, Math.round(Number(transfer.amount) || 0)),
      status: transfer.status === 'voided' ? 'voided' : 'active',
      by: 'parent'
    })
  }

  // 老版本没有钱包概念，账本里可能只有支出（甚至累计支出大于收入）。这类数据直接落库会被
  // wallet_negative_balance 触发器拦下，升级后连应用都打不开，所以迁入时给该钱包补一条期初收入，
  // 并放到账本最前面，保证插入顺序上「先有余额、再花钱」。
  const opening: LedgerEntry[] = []
  const probe = { ...input, wallets, ledger, transfers } as AppData
  for (const wallet of wallets) {
    if (wallet.archived) continue
    const balance = walletBalance(probe, wallet.id)
    if (balance >= 0) continue
    opening.push({
      id: `lopen_${wallet.id}`,
      childId: wallet.childId,
      walletId: wallet.id,
      direction: 'income',
      category: 'other',
      amount: -balance,
      note: '历史账目补齐（迁入时自动生成）',
      date: now.slice(0, 10),
      at: now,
      by: 'parent'
    })
    warnings.push(
      `${wallet.name || wallet.id} 的历史支出大于收入，已补 ${(-balance / 100).toFixed(2)} 元期初余额`
    )
  }
  const allLedger = [...opening, ...ledger]

  const changed =
    ledger.length !== (input.ledger ?? []).length ||
    ledgerAllowances.length !== (input.ledgerAllowances ?? []).length ||
    transfers.length !== (input.transfers ?? []).length ||
    wallets.length !== (input.wallets ?? []).length ||
    opening.length > 0 ||
    JSON.stringify(wallets) !== JSON.stringify(input.wallets ?? []) ||
    JSON.stringify(ledger) !== JSON.stringify(input.ledger ?? []) ||
    JSON.stringify(ledgerAllowances) !== JSON.stringify(input.ledgerAllowances ?? []) ||
    JSON.stringify(transfers) !== JSON.stringify(input.transfers ?? [])

  return {
    data: { ...input, wallets, ledger: allLedger, ledgerAllowances, transfers },
    warnings: [...new Set(warnings)],
    changed
  }
}

/** 创建钱包时的上限检查：归档不计数，恢复必须在 cap 内 */
export function canAddWallet(data: AppData, childId: string): boolean {
  return activeWalletsOf(data, childId).length < MAX_ACTIVE_WALLETS
}

export function canRestoreWallet(data: AppData, wallet: Wallet): boolean {
  if (!wallet.archived) return true
  return activeWalletsOf(data, wallet.childId).length < MAX_ACTIVE_WALLETS
}

export function nextWalletSort(data: AppData, childId: string): number {
  const active = activeWalletsOf(data, childId)
  return active.reduce((max, wallet) => Math.max(max, Number(wallet.sort ?? 0)), 0) + 1
}
