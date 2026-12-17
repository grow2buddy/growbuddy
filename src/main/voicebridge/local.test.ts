import { describe, expect, it } from 'vitest'
import type { AppData } from '../../shared/types'
import {
  answerTime,
  isCapabilityAsk,
  isExitCommand,
  isReadPoemAsk,
  matchQuickQuery,
  matchTimeAsk,
  namedChildId,
  pickPoemForReading,
  poemReadingReply
} from './local'

/**
 * 本地直答的规则测试。用例全部来自 2026-12-16/17 的真机对话记录：
 * 哪一句被模型答慢、答错，就在哪一句上钉一条。
 */

describe('系统指令', () => {
  it('退出、不聊了、再见都算结束这一轮', () => {
    expect(isExitCommand('退出。')).toBe(true)
    expect(isExitCommand('不聊了')).toBe(true)
    expect(isExitCommand('再见')).toBe(true)
    expect(isExitCommand('先这样吧')).toBe(true)
  })

  it('带别的意思的不算：退出计时、结束倒计时不能当成退出', () => {
    expect(isExitCommand('退出计时')).toBe(false)
    expect(isExitCommand('结束倒计时')).toBe(false)
    expect(isExitCommand('今天还有几项没打卡')).toBe(false)
  })
})

describe('时间问答', () => {
  const now = new Date('2026-12-17T11:42:00+08:00')

  it('几点 / 今天几号 / 今天星期几分别是三种问法', () => {
    expect(matchTimeAsk('几点？')).toBe('clock')
    expect(matchTimeAsk('现在几点了')).toBe('clock')
    expect(matchTimeAsk('今天几号')).toBe('date')
    expect(matchTimeAsk('今天星期几')).toBe('weekday')
    expect(matchTimeAsk('什么时间不能兑换')).toBeNull()
  })

  it('回答带上午下午与时分，不再是「现在是下午哦」', () => {
    expect(answerTime('clock', now)).toBe('现在是上午 11 点 42 分。')
    expect(answerTime('date', now)).toBe('今天是 12 月 17 日，星期四。')
    expect(answerTime('weekday', now)).toBe('今天是星期四。')
  })
})

describe('本地查询', () => {
  it('真机上被模型答慢、答错的那几句都走本地查询', () => {
    expect(matchQuickQuery('今天有哪些打卡？')).toBe('today')
    expect(matchQuickQuery('我今天还有什么没有做？')).toBe('today')
    expect(matchQuickQuery('我还有多少没算账？')).toBe('today')
    expect(matchQuickQuery('我还有几个勋章，你帮我数一数。')).toBe('medals')
    expect(matchQuickQuery('今天有几枚勋章？')).toBe('medals')
    expect(matchQuickQuery('能换什么')).toBe('rewards')
    expect(matchQuickQuery('写作业还剩几分钟')).toBe('timers')
  })

  it('聊知识、问作业不抢成查询', () => {
    expect(matchQuickQuery('勋章有什么用')).toBeNull()
    expect(matchQuickQuery('今天有哪些作业')).toBeNull()
    expect(matchQuickQuery('播放上下五千年')).toBeNull()
    expect(matchQuickQuery('月亮为什么会亮')).toBeNull()
  })

  it('点名另一个孩子时按那个孩子查，但只有明确名字才算', () => {
    const data = {
      children: [
        { id: 'c1', name: '小满' },
        { id: 'c2', name: '东东' }
      ]
    } as AppData
    expect(namedChildId(data, '东东有多少个勋章', 'c1')).toBe('c2')
    expect(namedChildId(data, '我还有多少勋章', 'c1')).toBeNull()
    expect(namedChildId(data, '小弟弟有多少个勋章', 'c1')).toBeNull()
  })
})

describe('能力介绍与念诗', () => {
  const now = new Date('2026-12-17T11:42:00+08:00')

  it('「你能做些什么」用固定话术，不再卡在声纹确认里', () => {
    expect(isCapabilityAsk('你能做些什么？')).toBe(true)
    expect(isCapabilityAsk('你能干些什么')).toBe(true)
    expect(isCapabilityAsk('你会什么')).toBe(true)
    expect(isCapabilityAsk('你会背诗吗')).toBe(false)
  })

  it('「你念一首古诗」是小芽念，不是让孩子背', () => {
    expect(isReadPoemAsk('你能念一首古诗吗？')).toBe(true)
    expect(isReadPoemAsk('念给我听')).toBe(true)
    expect(isReadPoemAsk('念一首古诗')).toBe(true)
    expect(isReadPoemAsk('我背静夜思')).toBe(false)
    expect(isReadPoemAsk('我要背《静夜思》')).toBe(false)
  })

  it('点了诗名念那首，没点名按日期换一首', () => {
    expect(pickPoemForReading('你念一首《静夜思》', now).title).toBe('静夜思')
    const first = pickPoemForReading('你念一首古诗', now)
    const nextDay = pickPoemForReading('你念一首古诗', new Date('2026-12-18T11:42:00+08:00'))
    expect(first.title).toBeTruthy()
    expect(first.title).not.toBe(nextDay.title)
  })

  it('播报文本带标题和诗句，长度受控', () => {
    const poem = pickPoemForReading('念一首《静夜思》', now)
    const text = poemReadingReply(poem)
    expect(text).toContain('《静夜思》')
    expect(text).toContain('床前明月光')
    expect(text.length).toBeLessThanOrEqual(100)
  })
})

describe('更多真机说法与边界', () => {
  it('问时间的其他说法，长句不拦', () => {
    expect(matchTimeAsk('现在几点钟？')).toBe('clock')
    expect(matchTimeAsk('小芽现在几点')).toBe('clock')
    expect(matchTimeAsk('今天几月几号')).toBe('date')
    expect(matchTimeAsk('今天周几')).toBe('weekday')
    expect(matchTimeAsk('睡觉前几点可以看电视')).toBeNull()
  })

  it('追问完一句之后孩子开口带的「那 / 嗯 / 诶」不影响提问', () => {
    expect(matchTimeAsk('那现在几点了')).toBe('clock')
    expect(matchTimeAsk('嗯，几点了？')).toBe('clock')
    expect(matchTimeAsk('诶，今天几号了')).toBe('date')
    expect(matchTimeAsk('那么今天星期几呢')).toBe('weekday')
    expect(matchTimeAsk('好，现在什么时间')).toBe('clock')
    expect(isCapabilityAsk('那你能做什么')).toBe(true)
    expect(isCapabilityAsk('嗯，你会些什么')).toBe(true)
  })

  it('时段与整点边界', () => {
    expect(answerTime('clock', new Date('2026-12-17T00:05:00+08:00'))).toBe('现在是凌晨 12 点 5 分。')
    expect(answerTime('clock', new Date('2026-12-17T06:30:00+08:00'))).toBe('现在是早上 6 点 30 分。')
    expect(answerTime('clock', new Date('2026-12-17T12:00:00+08:00'))).toBe('现在是中午 12 点整。')
    expect(answerTime('clock', new Date('2026-12-17T23:59:00+08:00'))).toBe('现在是深夜 11 点 59 分。')
  })

  it('查询的其他说法能命中，聊知识和成绩不会被抢', () => {
    expect(matchQuickQuery('我现在有多少个勋章')).toBe('medals')
    expect(matchQuickQuery('我今天还没打卡')).toBe('today')
    expect(matchQuickQuery('还有几项没做')).toBe('today')
    expect(matchQuickQuery('计时还剩几分钟')).toBe('timers')
    expect(matchQuickQuery('勋章能换什么')).toBe('rewards')
    expect(matchQuickQuery('勋章是什么')).toBeNull()
    expect(matchQuickQuery('我考了多少分')).toBeNull()
  })

  it('孩子自己要背、替别人背时不让小芽抢着念', () => {
    expect(isReadPoemAsk('你背首诗给我听')).toBe(true)
    expect(isReadPoemAsk('给我念一首诗')).toBe(true)
    expect(isReadPoemAsk('我给你背一首古诗')).toBe(false)
    expect(isReadPoemAsk('老师让我读首诗')).toBe(false)
    expect(isReadPoemAsk('我读一首给你听')).toBe(false)
    expect(isReadPoemAsk('我想听你念一首诗')).toBe(true)
  })

  it('「关闭」算退出，但「关闭计时」不算', () => {
    expect(isExitCommand('关闭')).toBe(true)
    expect(isExitCommand('关掉吧')).toBe(true)
    expect(isExitCommand('关闭计时')).toBe(false)
  })
})
