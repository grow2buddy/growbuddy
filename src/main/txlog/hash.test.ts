import { describe, expect, it } from 'vitest'
import { entryHashInput, hashEntry, sha256Hex } from './hash'

describe('txlog hash 向量', () => {
  it('固定 10 字段顺序 + SHA-256 小写 hex', () => {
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
      '{"seq":1,"ts":1700000000000,"chainId":"chain-a","op":"create","entity":"children","entityId":"c1","before":null,"after":{"id":"c1","name":"小明"},"changed":null,"prevHash":null}'
    )
    // docs/txlog-spec.md 中的期望向量
    expect(sha256Hex(payload)).toBe(
      'b285f184e5d17f47f6b46014abe0983c629c4f74cdfd25a771ec7b4952275074'
    )
    expect(hashEntry(input)).toBe(
      'b285f184e5d17f47f6b46014abe0983c629c4f74cdfd25a771ec7b4952275074'
    )
  })
})
