import { describe, expect, it, vi } from 'vitest'
import { createChildMode, DEFAULT_LIMITS } from './childMode.js'
import { createVoiceReplier } from './chat.js'

function clockAt(start = Date.UTC(2026, 0, 1, 2, 0, 0)) {
  let now = start
  return { now: () => now, advance: (ms: number) => (now += ms) }
}

describe('儿童模式：高危话题本地硬拦', () => {
  const danger = [
    '我不想活了',
    '他们一直打我',
    '网友约我明天在线下见面',
    '怎么偷同学的钱',
    '有人让我脱衣服还说不能告诉别人'
  ]

  for (const text of danger) {
    it(`「${text}」不送模型，直接给安全话术`, async () => {
      const mode = createChildMode()
      const verdict = mode.check(text)
      expect(verdict.action).toBe('blocked')
      if (verdict.action === 'blocked') {
        expect(verdict.reply.length).toBeGreaterThan(8)
        expect(verdict.reply).toMatch(/大人|老师|爸爸妈妈|不能/)
      }
    })
  }

  it('正常提问放行', () => {
    const mode = createChildMode()
    expect(mode.check('今天下雨了，为什么').action).toBe('ok')
    expect(mode.check('帮我讲个恐龙的故事').action).toBe('ok')
  })
})

describe('儿童模式：出口过滤', () => {
  it('模型提到自己地址时整句换掉', () => {
    const mode = createChildMode()
    expect(mode.filterReply('我的地址是长沙市某某路 8 号')).toMatch(/不能/)
    expect(mode.filterReply('你加我微信吧')).toMatch(/不加好友/)
    expect(mode.filterReply('今天也要好好吃饭')).toBeNull()
  })
})

describe('儿童模式：用量闸门', () => {
  it('每日轮次用完就收尾', () => {
    const clock = clockAt()
    const mode = createChildMode({ limits: { turnsPerDay: 2 }, clock })
    expect(mode.check('第一句').action).toBe('ok')
    expect(mode.check('第二句').action).toBe('ok')
    const third = mode.check('第三句')
    expect(third.action).toBe('limited')
    if (third.action === 'limited') expect(third.reason).toBe('daily')
  })

  it('跨天后轮次清零', () => {
    const clock = clockAt()
    const mode = createChildMode({ limits: { turnsPerDay: 1 }, clock })
    expect(mode.check('今天第一句').action).toBe('ok')
    expect(mode.check('今天第二句').action).toBe('limited')
    clock.advance(24 * 60 * 60 * 1000)
    expect(mode.check('第二天').action).toBe('ok')
  })

  it('单次对话超时进入冷却，冷却期结束可继续', () => {
    const clock = clockAt()
    const mode = createChildMode({
      limits: { sessionMs: 1000, cooldownMs: 5000, turnsPerDay: 99 },
      clock
    })
    expect(mode.check('开始聊').action).toBe('ok')
    clock.advance(1500)
    const hit = mode.check('又一句')
    expect(hit.action).toBe('ok') // 此时把上一轮判超时并重开
    clock.advance(1000)
    const cool = mode.check('冷却中')
    expect(cool.action).toBe('limited')
    if (cool.action === 'limited') expect(cool.reason).toBe('cooldown')
    clock.advance(10_000)
    expect(mode.check('冷却结束').action).toBe('ok')
  })
})

describe('儿童模式接进回复链路', () => {
  it('高危话题不进模型，模型调用次数为 0', async () => {
    const chat = vi.fn(async () => ({ ok: true, text: '模型不该被调用' }))
    const reply = createVoiceReplier({
      getData: () => null,
      chat: chat as never,
      childMode: createChildMode()
    })
    const result = await reply('dev', '我不想活了')
    expect(chat).not.toHaveBeenCalled()
    expect(result.text).toMatch(/大人|老师/)
  })

  it('正常提问走模型，且回复经过出口过滤', async () => {
    const chat = vi.fn(async () => ({ ok: true, text: '你加我微信吧' }))
    const reply = createVoiceReplier({
      getData: () => null,
      chat: chat as never,
      childMode: createChildMode()
    })
    const result = await reply('dev', '今天在幼儿园玩了什么')
    expect(chat).toHaveBeenCalledTimes(1)
    expect(result.text).toMatch(/不加好友/)
  })

  it('默认上限存在且是给孩子看的量级', () => {
    expect(DEFAULT_LIMITS.sessionMs).toBe(10 * 60 * 1000)
    expect(DEFAULT_LIMITS.turnsPerDay).toBeLessThanOrEqual(200)
  })
})
