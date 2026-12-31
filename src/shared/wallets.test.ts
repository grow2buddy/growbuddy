import { describe, expect, it } from 'vitest'
import type { AppData, Child, LedgerEntry, Transfer, Wallet } from './types'
import {
  MAX_ACTIVE_WALLETS,
  canAddWallet,
  childWalletTotal,
  defaultWalletId,
  normalizeLedgerCategory,
  normalizeWalletData,
  validateWalletData,
  walletBalance,
  walletBalanceSeries,
  walletFlowSeries
} from './wallets'
import { archiveWallet as archiveWalletOp, createTransfer } from '../main/wallets/ops'

function child(id: string, name: string): Child {
  return { id, name, avatar: '🦊', color: 'mint', createdAt: '2026-01-01T00:00:00.000Z' }
}

function entry(overrides: Partial<LedgerEntry> & { id: string; childId: string }): LedgerEntry {
  return {
    direction: 'income',
    amount: 100,
    note: '零花钱',
    date: '2026-06-01',
    at: '2026-06-01T10:00:00.000Z',
    by: 'parent',
    ...overrides
  } as LedgerEntry
}

function baseData(version: number): AppData {
  return {
    schemaVersion: version,
    children: [child('c1', '小星')],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [entry({ id: 'l1', childId: 'c1', amount: 500 })],
    ledgerAllowances: [
      {
        id: 'a1',
        childId: 'c1',
        enabled: true,
        period: 'weekly',
        amount: 100,
        requireStreak: false,
        startDate: '2026-06-01',
        updatedAt: '2026-06-01T00:00:00.000Z'
      }
    ],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    settings: {} as AppData['settings'],
    activeChildId: 'c1'
  }
}

describe('v1.23 钱包迁移回填（不按版本门控）', () => {
  for (const version of [29, 30]) {
    it(`v${version}：补默认钱包、ledger.walletId、allowance.walletId 与默认分类`, () => {
      const normalized = normalizeWalletData(baseData(version))
      expect(normalized.data.wallets).toHaveLength(1)
      const wallet = normalized.data.wallets?.[0] as Wallet
      expect(wallet.id).toBe(defaultWalletId('c1'))
      expect(wallet.isDefault).toBe(true)
      expect(normalized.data.ledger[0].walletId).toBe(defaultWalletId('c1'))
      expect(normalized.data.ledger[0].category).toBe('other')
      expect(normalized.data.ledgerAllowances?.[0].walletId).toBe(defaultWalletId('c1'))
      expect(validateWalletData(normalized.data)).toEqual([])
    })
  }

  it('迁移幂等：同一份数据重复回填结果一致', () => {
    const once = normalizeWalletData(baseData(30))
    const twice = normalizeWalletData(structuredClone(once.data))
    expect(twice.data).toEqual(once.data)
  })

  it('旧数据只有支出没有收入时补一条期初余额，避免落库触发 wallet_negative_balance', () => {
    const data = baseData(30)
    data.ledger = [
      entry({
        id: 'l_expense',
        childId: 'c1',
        direction: 'expense',
        amount: 1250,
        category: 'snack',
        note: '买铅笔',
        date: '2026-01-05'
      })
    ]
    const normalized = normalizeWalletData(data, '2026-12-31T00:00:00.000Z')
    // 期初收入排在最前面，保证插入顺序上先有余额再花钱
    expect(normalized.data.ledger[0]).toMatchObject({
      id: `lopen_${defaultWalletId('c1')}`,
      direction: 'income',
      amount: 1250,
      childId: 'c1'
    })
    expect(normalized.data.ledger).toHaveLength(2)
    expect(walletBalance(normalized.data, defaultWalletId('c1'))).toBe(0)
    expect(validateWalletData(normalized.data)).toEqual([])

    // 再跑一次不再补第二条
    const again = normalizeWalletData(structuredClone(normalized.data))
    expect(again.data.ledger).toHaveLength(2)
    expect(again.changed).toBe(false)
  })

  it('每个孩子都有默认钱包，旧账目不会串到别的孩子', () => {
    const data = baseData(30)
    data.children = [child('c1', '小星'), child('c2', '小月')]
    data.ledger.push(entry({ id: 'l2', childId: 'c2', amount: 300 }))
    const normalized = normalizeWalletData(data).data
    expect(normalized.wallets?.map((wallet) => wallet.id).sort()).toEqual([
      defaultWalletId('c1'),
      defaultWalletId('c2')
    ])
    expect(normalized.ledger.find((item) => item.id === 'l2')?.walletId).toBe(
      defaultWalletId('c2')
    )
  })

  it('旧数据非法分类按方向回填 other，自定义分类不进入一期', () => {
    expect(normalizeLedgerCategory('income', 'snack')).toBe('other')
    expect(normalizeLedgerCategory('expense', 'allowance')).toBe('other')
    expect(normalizeLedgerCategory('income', 'gift')).toBe('gift')
    expect(normalizeLedgerCategory('expense', 'toy')).toBe('toy')
  })
})

describe('v1.23 余额推导与转账', () => {
  function dataWithWallets(): AppData {
    const data = normalizeWalletData(baseData(31)).data
    data.wallets = [
      ...(data.wallets ?? []),
      {
        id: 'w_save',
        childId: 'c1',
        name: '储蓄罐',
        isDefault: false,
        archived: false,
        sort: 1,
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z'
      }
    ]
    data.ledger = [
      entry({ id: 'l1', childId: 'c1', walletId: defaultWalletId('c1'), amount: 1000 }),
      entry({
        id: 'l2',
        childId: 'c1',
        walletId: 'w_save',
        direction: 'income',
        amount: 200
      })
    ]
    return data
  }

  it('余额 = ledger 收支 + 有效转账；作废转账不计', () => {
    const data = dataWithWallets()
    const transfer: Transfer = {
      id: 't1',
      fromWalletId: defaultWalletId('c1'),
      toWalletId: 'w_save',
      fromChildId: 'c1',
      toChildId: 'c1',
      amount: 300,
      note: '存起来',
      date: '2026-06-02',
      at: '2026-06-02T00:00:00.000Z',
      status: 'active',
      by: 'parent',
      createdAt: '2026-06-02T00:00:00.000Z'
    }
    data.transfers = [transfer]
    expect(walletBalance(data, defaultWalletId('c1'))).toBe(700)
    expect(walletBalance(data, 'w_save')).toBe(500)
    expect(childWalletTotal(data, 'c1')).toBe(1200)
    data.transfers = [{ ...transfer, status: 'voided' }]
    expect(walletBalance(data, defaultWalletId('c1'))).toBe(1000)
    expect(walletBalance(data, 'w_save')).toBe(200)
  })

  it('转账只写 transfers，不碰 ledger；重复 transferId 幂等返回原记录', () => {
    const data = dataWithWallets()
    const ledgerBefore = structuredClone(data.ledger)
    const first = createTransfer(data, {
      id: 't1',
      fromWalletId: defaultWalletId('c1'),
      toWalletId: 'w_save',
      amount: 200,
      note: '存钱'
    })
    expect(first.duplicate).toBe(false)
    expect(data.ledger).toEqual(ledgerBefore)
    const second = createTransfer(data, {
      id: 't1',
      fromWalletId: defaultWalletId('c1'),
      toWalletId: 'w_save',
      amount: 200
    })
    expect(second.duplicate).toBe(true)
    expect(data.transfers).toHaveLength(1)
  })

  it('并发/连续双花：第二次余额不足被拒绝（写队列二次校验口径）', () => {
    const data = dataWithWallets()
    createTransfer(data, {
      id: 't1',
      fromWalletId: defaultWalletId('c1'),
      toWalletId: 'w_save',
      amount: 800
    })
    expect(() =>
      createTransfer(data, {
        id: 't2',
        fromWalletId: defaultWalletId('c1'),
        toWalletId: 'w_save',
        amount: 300
      })
    ).toThrow(/余额不足/)
    expect(data.transfers).toHaveLength(1)
  })

  it('负余额数据不会被静默修正：校验直接报错', () => {
    const data = dataWithWallets()
    data.ledger.push(
      entry({
        id: 'l3',
        childId: 'c1',
        walletId: defaultWalletId('c1'),
        direction: 'expense',
        amount: 5000
      })
    )
    expect(walletBalance(data, defaultWalletId('c1'))).toBe(-4000)
    expect(validateWalletData(data).some((issue) => issue.includes('余额为负'))).toBe(true)
  })

  it('归档钱包余额必须为 0，否则提示先转出', () => {
    const data = dataWithWallets()
    expect(() => archiveWalletOp(data, 'w_save')).toThrow(/请先转到其他钱包/)
    createTransfer(data, {
      id: 't1',
      fromWalletId: 'w_save',
      toWalletId: defaultWalletId('c1'),
      amount: 200
    })
    expect(archiveWalletOp(data, 'w_save').archived).toBe(true)
    expect(walletBalance(data, 'w_save')).toBe(0)
    expect(childWalletTotal(data, 'c1')).toBe(1200)
  })

  it('每个孩子最多 10 个活跃钱包，归档不计数', () => {
    const data = dataWithWallets()
    for (let index = 0; index < MAX_ACTIVE_WALLETS - 2; index += 1) {
      data.wallets?.push({
        id: `w${index}`,
        childId: 'c1',
        name: `钱包${index}`,
        archived: false,
        isDefault: false,
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z'
      })
    }
    expect(canAddWallet(data, 'c1')).toBe(false)
    data.wallets?.push({
      id: 'archived',
      childId: 'c1',
      name: '旧钱包',
      archived: true,
      isDefault: false,
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-06-01T00:00:00.000Z'
    })
    expect(canAddWallet(data, 'c1')).toBe(false)
    expect(() => archiveWalletOp(data, defaultWalletId('c1'))).toThrow(/默认钱包/)
  })

  it('图表：负余额按 0 画并给警告，转账不计收支', () => {
    const data = dataWithWallets()
    data.transfers = [
      {
        id: 't1',
        fromWalletId: defaultWalletId('c1'),
        toWalletId: 'w_save',
        fromChildId: 'c1',
        toChildId: 'c1',
        amount: 500,
        note: '',
        date: '2026-06-03',
        at: '2026-06-03T00:00:00.000Z',
        status: 'active',
        by: 'parent',
        createdAt: '2026-06-03T00:00:00.000Z'
      }
    ]
    const flow = walletFlowSeries(data, 'c1', 'all', 'month', 6, '2026-06-30')
    const june = flow.buckets.find((bucket) => bucket.key === '2026-06')
    expect(june?.income).toBe(1200)
    expect(june?.expense).toBe(0)
    const trend = walletBalanceSeries(data, 'c1', 'all', 7, '2026-06-30')
    expect(trend.points.every((point) => point.balance >= 0)).toBe(true)
  })
})
