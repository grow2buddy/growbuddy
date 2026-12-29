import { describe, expect, it } from 'vitest'
import { canonicalHashPayload, canonicalJson } from './canonical'
import { changedFields, entityIdOf, sanitizeRecord, isSensitiveField } from './privacy'
import { diffAppData, isHighRiskChange } from './diff'

describe('txlog canonical json', () => {
  it('键按字典序、无空白、显式 null、整数不加小数点', () => {
    expect(canonicalJson({ z: 1, a: null, n: 1.0, b: [2, { y: 1, x: 2 }] })).toBe(
      '{"a":null,"b":[2,{"x":2,"y":1}],"n":1,"z":1}'
    )
  })

  it('哈希输入除 hash 外 10 字段按字典序，缺失显式 null', () => {
    const input = canonicalHashPayload({
      seq: 1,
      ts: 1700000000000,
      chainId: 'chain-a',
      op: 'create',
      entity: 'children',
      entityId: 'c1',
      before: null,
      after: { name: '小明', id: 'c1' },
      changed: null,
      prevHash: null
    })
    expect(input).toBe(
      '{"after":{"id":"c1","name":"小明"},"before":null,"chainId":"chain-a","changed":null,"entity":"children","entityId":"c1","op":"create","prevHash":null,"seq":1,"ts":1700000000000}'
    )
    // 缺字段补 null；hash 字段被忽略
    expect(canonicalHashPayload({ seq: 1, hash: 'should-not-appear' })).toBe(
      '{"after":null,"before":null,"chainId":null,"changed":null,"entity":null,"entityId":null,"op":null,"prevHash":null,"seq":1,"ts":null}'
    )
  })

  it('不做 Unicode 归一化', () => {
    expect(canonicalJson({ s: 'é' })).toBe('{"s":"é"}')
    expect(canonicalJson({ s: 'e\u0301' })).not.toBe(canonicalJson({ s: 'é' }))
  })
})

describe('txlog privacy whitelist', () => {
  it('名称白名单与业务 ID 明文；敏感字段只留 [redacted]', () => {
    const sanitized = sanitizeRecord('children', {
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: '小明',
      photo: 'child-photos/a.jpg',
      birthday: '2016-05-01',
      stage: 'primary_low',
      grade: 3
    })
    expect(sanitized).toEqual({
      birthday: '2016-05-01',
      grade: 3,
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: '小明',
      photo: '[redacted]',
      stage: 'primary_low'
    })
  })

  it('自由文本不记录，钱包备注例外', () => {
    expect(
      sanitizeRecord('checkins', {
        id: 'k1',
        childId: 'c1',
        note: '今天读了《西游记》很开心',
        minutes: 30
      })
    ).toEqual({ childId: 'c1', id: 'k1', minutes: 30 })
    expect(
      sanitizeRecord('ledger', {
        id: 'l1',
        childId: 'c1',
        amount: 500,
        direction: 'in',
        note: '奶奶给的零花钱'
      })
    ).toEqual({ amount: 500, childId: 'c1', direction: 'in', id: 'l1', note: '奶奶给的零花钱' })
  })

  it('changed 中敏感字段为 field:[redacted]，自由文本完全不出现', () => {
    expect(
      changedFields(
        'children',
        { name: '小明', photo: 'a.jpg', note: '旧' },
        { name: '小月', photo: 'b.jpg', note: '新' }
      )
    ).toEqual(['name', 'photo:[redacted]'])
    expect(
      sanitizeRecord('children', { id: 'c1', avatar: 'C:/Users/mom/Pictures/a.png' })
    ).toEqual({ avatar: '[redacted]', id: 'c1' })
  })

  it('录音/语音/令牌字段识别', () => {
    for (const key of ['avatar', 'audioPath', 'transcript', 'ttsText', 'apiToken', 'parentPin', 'phone', 'email']) {
      expect(isSensitiveField(key)).toBe(true)
    }
    expect(isSensitiveField('name')).toBe(false)
  })

  it('entityId 使用原始业务 ID', () => {
    expect(entityIdOf('checkins', { id: 'abc', childId: 'c1' })).toBe('abc')
    expect(entityIdOf('petDex', { childId: 'c1', speciesId: 's1' })).toBe('c1::s1')
  })
})

describe('txlog diff', () => {
  const base = {
    schemaVersion: 1,
    children: [{ id: 'c1', name: '小明' }],
    activities: [{ id: 'a1', name: '阅读' }],
    ledger: [{ id: 'l1', childId: 'c1', amount: 100, note: '奖励' }],
    settings: { parentPin: '1234', autoLaunch: false }
  }

  it('新增/更新/删除各生成一条，更新带 before 旧值 + after+changed', () => {
    const changes = diffAppData(base, {
      ...base,
      children: [{ id: 'c1', name: '小月' }],
      activities: [],
      ledger: [...base.ledger, { id: 'l2', childId: 'c1', amount: 200, note: '转账' }]
    })
    const child = changes.find((item) => item.entity === 'children')
    expect(child?.op).toBe('update')
    expect(child?.before?.name).toBe('小明')
    expect(child?.after?.name).toBe('小月')
    expect(child?.changed).toContain('name')
    const activity = changes.find((item) => item.entity === 'activities')
    expect(activity?.op).toBe('delete')
    expect(activity?.before?.name).toBe('阅读')
    expect(activity?.after).toBeNull()
    expect(changes.find((item) => item.entity === 'ledger' && item.op === 'create')?.after?.note).toBe(
      '转账'
    )
  })

  it('settings 只记字段名，不落值；meta/activeChildId 不入日志', () => {
    const changes = diffAppData(base, {
      ...base,
      activeChildId: 'c1',
      meta: { schemaVersion: 2 },
      settings: { parentPin: '2468', autoLaunch: true }
    })
    expect(changes).toHaveLength(1)
    expect(changes[0].entity).toBe('settings')
    expect(changes[0].after).toBeNull()
    expect(changes[0].changed).toEqual(['autoLaunch', 'parentPin:[redacted]'])
  })

  it('纯派生值无变化时不产生条目', () => {
    expect(diffAppData(base, structuredClone(base))).toEqual([])
  })

  it('空字段键缺失与显式 null 视为同值：奖励整表不再每次记更新', () => {
    const beforeReward = { id: 'r1', name: '买一本新书', cost: 10, stock: 1, type: 'item' }
    const afterReward = {
      ...beforeReward,
      allowedDays: null,
      allowedMonths: null,
      dailyLimit: null,
      stockLimit: null,
      stockPeriod: null
    }
    expect(diffAppData({ ...base, rewards: [beforeReward] }, { ...base, rewards: [afterReward] })).toEqual(
      []
    )
    expect(
      changedFields('rewards', beforeReward, afterReward)
    ).toEqual([])
  })

  it('只改库存时只记 1 条 rewards 更新，changed 只有 stock', () => {
    const beforeReward = { id: 'r1', name: '家庭旅行日', cost: 30, stock: 1, type: 'item' }
    const afterReward = { ...beforeReward, stock: 0, stockLimit: null, allowedDays: null }
    const changes = diffAppData(
      { ...base, rewards: [beforeReward] },
      { ...base, rewards: [afterReward] }
    )
    expect(changes).toHaveLength(1)
    expect(changes[0].entity).toBe('rewards')
    expect(changes[0].changed).toEqual(['stock'])
    expect(changes[0].before?.stock).toBe(1)
    expect(changes[0].after?.stock).toBe(0)
  })

  it('只有被裁掉的自由文本变化时不落空更新', () => {
    const changes = diffAppData(
      { ...base, checkins: [{ id: 'k1', childId: 'c1', note: '旧备注' }] },
      { ...base, checkins: [{ id: 'k1', childId: 'c1', note: '新备注' }] }
    )
    expect(changes).toEqual([])
  })

  it('settings 只跑运行态（每日总结日期、聊天记录）时不落条目', () => {
    const withAssistant = (assistant: Record<string, unknown>) => ({
      ...base,
      settings: { ...base.settings, assistant }
    })
    const before = withAssistant({
      enabled: true,
      digestTime: '20:00',
      lastDigestDate: '2026-12-28',
      chatMessages: [{ id: 'm1', text: '在吗' }]
    })
    const afterRunning = withAssistant({
      enabled: true,
      digestTime: '20:00',
      lastDigestDate: '2026-12-29',
      chatMessages: [{ id: 'm1', text: '在吗' }, { id: 'm2', text: '睡啦' }]
    })
    expect(diffAppData(before, afterRunning)).toEqual([])
  })

  it('settings 嵌套配置按 组.字段 记录，只记路径不落值', () => {
    const before = {
      ...base,
      settings: { ...base.settings, assistant: { enabled: true, digestTime: '20:00' } }
    }
    const after = {
      ...base,
      settings: { ...base.settings, assistant: { enabled: false, digestTime: '20:00' } }
    }
    const changes = diffAppData(before, after)
    expect(changes).toHaveLength(1)
    expect(changes[0].entity).toBe('settings')
    expect(changes[0].changed).toEqual(['assistant.enabled'])
  })

  it('删孩子/账目或一次删 10 条以上判高危', () => {
    expect(
      isHighRiskChange([
        { op: 'delete', entity: 'children', entityId: 'c1', before: {}, after: null, changed: null }
      ])
    ).toBe(true)
    expect(
      isHighRiskChange(
        Array.from({ length: 10 }, (_, index) => ({
          op: 'delete' as const,
          entity: 'checkins',
          entityId: String(index),
          before: {},
          after: null,
          changed: null
        }))
      )
    ).toBe(true)
    expect(
      isHighRiskChange([
        { op: 'create', entity: 'checkins', entityId: 'k1', before: null, after: {}, changed: null }
      ])
    ).toBe(false)
  })
})
