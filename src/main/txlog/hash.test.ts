import { describe, expect, it } from 'vitest'
import { entryHashInput, hashEntry, sha256Hex } from './hash'

describe('txlog hash 向量', () => {
  it('除 hash 外 10 字段按字典序 + SHA-256 小写 hex', () => {
    const input = {
      seq: 1,
      ts: 1700000000000,
      chainId: 'chain-a',
      op: 'create' as const,
      entity: 'children',
      entityId: 'c1',
      before: null,
      after: { name: '小明', id: 'c1' },
      changed: null,
      prevHash: null
    }
    const payload = entryHashInput(input)
    expect(payload).toBe(
      '{"after":{"id":"c1","name":"小明"},"before":null,"chainId":"chain-a","changed":null,"entity":"children","entityId":"c1","op":"create","prevHash":null,"seq":1,"ts":1700000000000}'
    )
    // docs/txlog-spec.md 中的期望向量（C1 字典序）
    expect(sha256Hex(payload)).toBe(
      '99f557d154481a610fe08940e1cb6a364e96df7d978e9e4cc5b32f4030ccf521'
    )
    expect(hashEntry(input)).toBe(
      '99f557d154481a610fe08940e1cb6a364e96df7d978e9e4cc5b32f4030ccf521'
    )
  })

  it('复现验收 TC-02-05 公布向量 7341a2d3…', () => {
    const input = {
      seq: 1,
      ts: 1766188800000,
      chainId: 'chain-20251220-0001',
      op: 'create' as const,
      entity: 'children',
      entityId: 'c1',
      before: null,
      after: { id: 'c1', name: '小明', createdAt: '2025-12-20T00:00:00.000Z' },
      changed: ['createdAt', 'id', 'name'],
      prevHash: null
    }
    expect(entryHashInput(input)).toBe(
      '{"after":{"createdAt":"2025-12-20T00:00:00.000Z","id":"c1","name":"小明"},"before":null,"chainId":"chain-20251220-0001","changed":["createdAt","id","name"],"entity":"children","entityId":"c1","op":"create","prevHash":null,"seq":1,"ts":1766188800000}'
    )
    expect(hashEntry(input)).toBe(
      '7341a2d3cbca703f7cfd7d0c3062f948f440f19037654f82a80ea54b4281c283'
    )
  })
})
