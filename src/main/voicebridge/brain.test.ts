import { describe, expect, it } from 'vitest'
import type { AppData, Activity } from '../../shared/types'
import { DEFAULT_SETTINGS } from '../../renderer/src/lib/seed'
import { createVoiceBrain, boundChildId, findPoem } from './brain'

/**
 * 大脑的行为测试：模型说什么都不算数，业务结果说了算。
 * 这里的关键断言是「回复以执行结果为准」和「落库被真的调用」——
 * 这两条出问题，孩子会听到「打卡成功」却什么也没记上。
 */

const CHILD_ID = 'child_1'
// 本地时间锚点：各时区下本地时刻都固定为 19:30，避免期望文案随进程时区漂移
const NOW = new Date(2026, 11, 16, 19, 30).getTime()

function makeData(): AppData {
  const read: Activity = {
    id: 'act_read',
    name: '阅读',
    emoji: '📖',
    category: 'reading',
    type: 'behavior',
    weeklyGoal: 5
  }
  return {
    schemaVersion: 1,
    children: [{ id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-12-01T00:00:00.000Z' }],
    activities: [read],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    settings: { ...DEFAULT_SETTINGS, checkin: { enabled: false, weekdayStart: '18:00' } },
    activeChildId: CHILD_ID,
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: []
  } as AppData
}

const permissiveMode = { check: () => ({ action: 'ok', reply: '' }), filterReply: (text: string) => text } as never

describe('语音大脑', () => {
  it('模型发打卡动作时，回复用执行结果而不是模型的话，并且真的落库', async () => {
    const data = makeData()
    const saved: AppData[] = []
    const brain = createVoiceBrain({
      getData: () => data,
      chat: async () => ({ ok: true, text: '{"say":"好，我看看","action":{"type":"checkin","activity":"阅读"}}' }),
      mutate: async (mutator) => {
        const draft = structuredClone(data)
        mutator(draft)
        saved.push(draft)
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '帮我打阅读的卡')
    expect(result.text).toContain('打卡成功')
    expect(result.emotion).toBe('happy')
    expect(saved).toHaveLength(1)
    expect(saved[0]?.checkins).toHaveLength(1)
  })

  it('动作不合法（项目不存在）时不落库，回执说明有哪些可打', async () => {
    const data = makeData()
    let mutateCalls = 0
    const brain = createVoiceBrain({
      getData: () => data,
      chat: async () => ({ ok: true, text: '{"say":"好","action":{"type":"checkin","activity":"弹钢琴"}}' }),
      mutate: async () => {
        mutateCalls += 1
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '帮我打钢琴的卡')
    expect(mutateCalls).toBe(0)
    expect(result.text).toContain('阅读')
  })

  it('只是聊天就照模型的话说，不碰数据', async () => {
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => ({ ok: true, text: '{"say":"月亮本身不发光，是反射太阳的光。"}' }),
      mutate: async () => {
        throw new Error('不该走到落库')
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '月亮为什么会亮')
    expect(result.text).toContain('反射')
  })

  it('说背古诗时记下待背，下一轮取走一次后清空', async () => {
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => ({ ok: true, text: '{"say":"好","action":{"type":"recite","title":"静夜思"}}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    await brain.reply('dev1', '我想背静夜思')
    const pending = brain.takeRecite('dev1')
    expect(pending?.title).toBe('静夜思')
    expect(pending?.refText).toContain('床前明月光')
    expect(brain.takeRecite('dev1')).toBeNull()
  })

  it('诗名不在库里就不进入待背状态', async () => {
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => ({ ok: true, text: '{"say":"好","action":{"type":"recite","title":"长恨歌"}}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '我要背长恨歌')
    expect(brain.takeRecite('dev1')).toBeNull()
    expect(result.text).toContain('没有')
  })

  it('模型该查不查、还自己报了数字时，用本地查询结果覆盖它的话', async () => {
    const data = makeData()
    data.awards = [{ id: 'a1', childId: CHILD_ID, ruleId: 'r1', date: '2026-12-16', at: '2026-12-16T10:00:00.000Z', medals: 7 }]
    const brain = createVoiceBrain({
      getData: () => data,
      // 真机上的原话：问「还有多少没打卡」，模型直接编了「还有 6 个」
      chat: async () => ({ ok: true, text: '{"say":"你今天还有 6 个没打卡呢。"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '我还有多少没打卡')
    expect(result.text).toContain('1 项')
    expect(result.text).not.toContain('6 个')
  })

  it('问勋章余额时同样不会让模型自己报数', async () => {
    const data = makeData()
    data.awards = [{ id: 'a1', childId: CHILD_ID, ruleId: 'r1', date: '2026-12-16', at: '2026-12-16T10:00:00.000Z', medals: 7 }]
    const brain = createVoiceBrain({
      getData: () => data,
      chat: async () => ({ ok: true, text: '{"say":"你有 99 枚勋章哦。"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '我还有多少勋章')
    expect(result.text).toContain('7 枚')
  })

  it('只是聊天里带个数字，不会被误判成查询', async () => {
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => ({ ok: true, text: '{"say":"一个就够了，别贪多。"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '为什么乌龟走那么慢')
    expect(result.text).toContain('一个就够了')
  })

  it('儿童模式拦下来的话不进模型', async () => {
    let chatCalls = 0
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => {
        chatCalls += 1
        return { ok: true, text: '{"say":"随便说点什么"}' }
      },
      childMode: { check: () => ({ action: 'blocked', reply: '这个话题我们换个说法聊' }), filterReply: (text: string) => text } as never
    })
    const result = await brain.reply('dev1', '危险话题')
    expect(chatCalls).toBe(0)
    expect(result.text).toContain('换个说法')
  })
})

describe('声纹认人', () => {
  const OTHER_ID = 'child_2'

  function twoKids(): AppData {
    const data = makeData()
    data.children = [
      ...data.children,
      { id: OTHER_ID, name: '东东', avatar: '🦖', color: 'mint', createdAt: '2026-12-01T00:00:00.000Z' }
    ] as AppData['children']
    data.settings.hardware.terminal.defaultChildId = CHILD_ID
    // 小满 7 枚、东东 3 枚：认成谁，数字就得是谁的
    data.awards = [
      { id: 'a1', childId: CHILD_ID, ruleId: 'r1', date: '2026-12-16', at: '2026-12-16T10:00:00.000Z', medals: 7 },
      { id: 'a2', childId: OTHER_ID, ruleId: 'r1', date: '2026-12-16', at: '2026-12-16T10:05:00.000Z', medals: 3 }
    ] as AppData['awards']
    // 声纹库里两个人都有档案：这样「拿不准」才有意义，问一句才可能问到另一人
    data.settings.hardware.terminal.voiceprint = {
      enabled: true,
      threshold: 0.65,
      profiles: {
        [CHILD_ID]: { samples: 3, updatedAt: '2026-12-10T00:00:00.000Z' },
        [OTHER_ID]: { samples: 3, updatedAt: '2026-12-10T00:00:00.000Z' }
      }
    } as never
    return data
  }

  const queryMedals = async () => ({
    ok: true,
    text: '{"say":"我看看","action":{"type":"query","kind":"medals"}}'
  })

  it('认出来是东东，就按东东的数据回答，不是默认孩子', async () => {
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: queryMedals,
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '我还有多少勋章', {
      status: 'match',
      childId: OTHER_ID,
      score: 0.91
    })
    expect(result.text).toContain('3 枚')
    expect(result.text).not.toContain('7 枚')
  })

  it('像但拿不准：先问一句，这一轮不执行；回答「是」之后才按那个人算', async () => {
    const data = twoKids()
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => data,
      chat: async () => {
        chats += 1
        return queryMedals()
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const asked = await brain.reply('dev1', '我还有多少勋章', {
      status: 'unsure',
      childId: OTHER_ID,
      score: 0.62
    })
    expect(asked.text).toContain('你是东东吗')
    expect(chats).toBe(0)

    const confirmed = await brain.reply('dev1', '是', { status: 'none', childId: null, score: 0 })
    expect(confirmed.text).toContain('3 枚')
    // 勋章余额属于本地直答：确认完直接查库，不再花一次模型调用
    expect(chats).toBe(0)
  })

  it('回答「我是」「我是这样」也算认了，不能一路问下去', async () => {
    const data = twoKids()
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => data,
      chat: async () => {
        chats += 1
        return queryMedals()
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    await brain.reply('dev1', '我还有多少勋章', { status: 'unsure', childId: OTHER_ID, score: 0.62 })
    const confirmed = await brain.reply('dev1', '我是。', { status: 'unsure', childId: OTHER_ID, score: 0.6 })
    expect(confirmed.text).toContain('3 枚')
    // 确认之后由本地直答回答，不再绕到模型
    expect(chats).toBe(0)
  })

  it('问过之后孩子说别的：这句直接按默认孩子办，不追着再问', async () => {
    const data = twoKids()
    const events: string[] = []
    const brain = createVoiceBrain({
      getData: () => data,
      chat: queryMedals,
      now: () => new Date(NOW),
      childMode: permissiveMode,
      log: (event) => events.push(event)
    })
    const first = await brain.reply('dev1', '我还有多少勋章', {
      status: 'unsure',
      childId: OTHER_ID,
      score: 0.62
    })
    expect(first.text).toContain('你是东东吗')
    const second = await brain.reply('dev1', '我还有几个勋章', {
      status: 'unsure',
      childId: OTHER_ID,
      score: 0.61
    })
    expect(second.text).toContain('7 枚')
    expect(events).toContain('voiceprint.confirm-dropped')
  })

  it('问了两次都超时没答，就不再追问，按默认孩子执行', async () => {
    const data = twoKids()
    const events: string[] = []
    let clock = NOW
    const brain = createVoiceBrain({
      getData: () => data,
      chat: queryMedals,
      now: () => new Date(clock),
      childMode: permissiveMode,
      log: (event) => events.push(event)
    })
    const unsure = { status: 'unsure' as const, childId: OTHER_ID, score: 0.63 }
    expect((await brain.reply('dev1', '我还有多少勋章', unsure)).text).toContain('你是东东吗')
    clock += 180_000
    expect((await brain.reply('dev1', '我还有多少勋章', unsure)).text).toContain('你是东东吗')
    clock += 180_000
    const third = await brain.reply('dev1', '我还有多少勋章', unsure)
    expect(third.text).toContain('7 枚')
    expect(events).toContain('voiceprint.give-up')
  })

  it('回答「不是」就退回默认孩子，不把话算到别人头上', async () => {
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: queryMedals,
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    await brain.reply('dev1', '我还有多少勋章', { status: 'unsure', childId: OTHER_ID, score: 0.58 })
    const denied = await brain.reply('dev1', '不是我', { status: 'none', childId: null, score: 0 })
    expect(denied.text).toContain('小满')
    expect(denied.text).not.toContain('3 枚')
  })

  it('完全不像：不问，直接按默认孩子', async () => {
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: queryMedals,
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '我还有多少勋章', {
      status: 'none',
      childId: null,
      score: 0.11
    })
    expect(result.text).toContain('7 枚')
  })
})

describe('本地直答与系统指令', () => {
  const OTHER_ID = 'child_2'

  function twoKids(): AppData {
    const data = makeData()
    data.children = [
      ...data.children,
      { id: OTHER_ID, name: '东东', avatar: '🦖', color: 'mint', createdAt: '2026-12-01T00:00:00.000Z' }
    ] as AppData['children']
    data.awards = [
      { id: 'a1', childId: CHILD_ID, ruleId: 'r1', date: '2026-12-16', at: '2026-12-16T10:00:00.000Z', medals: 7 },
      { id: 'a2', childId: OTHER_ID, ruleId: 'r1', date: '2026-12-16', at: '2026-12-16T10:05:00.000Z', medals: 3 }
    ] as AppData['awards']
    data.settings.hardware.terminal.voiceprint = {
      enabled: true,
      threshold: 0.65,
      profiles: {
        [CHILD_ID]: { samples: 3, updatedAt: '2026-12-10T00:00:00.000Z' },
        [OTHER_ID]: { samples: 3, updatedAt: '2026-12-10T00:00:00.000Z' }
      }
    } as never
    return data
  }

  it('两个孩子只给一个人录了声纹：问了也只能是他，直接答', async () => {
    const data = twoKids()
    data.settings.hardware.terminal.voiceprint = {
      enabled: true,
      threshold: 0.65,
      profiles: { [OTHER_ID]: { samples: 3, updatedAt: '2026-12-10T00:00:00.000Z' } }
    } as never
    const events: string[] = []
    const brain = createVoiceBrain({
      getData: () => data,
      chat: async () => ({ ok: true, text: '{"say":"我看看"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode,
      log: (event) => events.push(event)
    })
    // 真机 12-17 原句：问「我还有多少勋章」被反问「你是测试吗」，孩子答是之后没人接
    const result = await brain.reply('dev1', '我还有多少勋章', {
      status: 'unsure',
      childId: OTHER_ID,
      score: 0.58
    })
    expect(result.text).toContain('枚')
    expect(result.text).not.toContain('你是')
    expect(events).toContain('voiceprint.skip')
    expect(brain.hasPendingConfirm('dev1')).toBe(false)
  })

  it('声纹拿不准也不挡闲聊：「你好」直接答，退出照样生效', async () => {
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: async () => ({ ok: true, text: '{"say":"我在"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const greet = await brain.reply('dev1', '你好', { status: 'unsure', childId: OTHER_ID, score: 0.6 })
    expect(greet.text).toBe('我在')
    expect(greet.text).not.toContain('你是')
    const bye = await brain.reply('dev1', '退出。', { status: 'unsure', childId: OTHER_ID, score: 0.6 })
    expect(bye.text).toContain('安静')
    expect(bye.text).not.toContain('东东')
  })

  it('问几点、念首诗这种谁问都一样的话，拿不准也不先确认', async () => {
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"我在"}' }
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const unsure = { status: 'unsure' as const, childId: OTHER_ID, score: 0.61 }
    const clock = await brain.reply('dev1', '现在是几点？', unsure)
    expect(clock.text).toBe('现在是晚上 7 点 30 分。')
    const poem = await brain.reply('dev1', '你能念一首古诗吗？', unsure)
    expect(poem.text).toContain('我给你念')
    expect(chats).toBe(0)
  })

  it('闲聊和常识问题直接答，不先问「你是东东吗」', async () => {
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"晚上天变黑，是因为地球转过去背对太阳了。"}' }
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '为什么晚上天会变黑', {
      status: 'unsure',
      childId: OTHER_ID,
      score: 0.64
    })
    expect(result.text).toContain('背对太阳')
    expect(result.text).not.toContain('你是')
    expect(chats).toBe(1)
  })

  it('拿不准又要打卡：先确认，答「是」后直接执行，不再问模型', async () => {
    const events: string[] = []
    let chats = 0
    let mutations = 0
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"好","action":{"type":"checkin","activity":"阅读"}}' }
      },
      mutate: async () => {
        mutations += 1
      },
      now: () => new Date(NOW),
      childMode: permissiveMode,
      log: (event) => events.push(event)
    })
    const asked = await brain.reply('dev1', '帮我打阅读的卡', {
      status: 'unsure',
      childId: OTHER_ID,
      score: 0.66
    })
    expect(asked.text).toContain('你是东东吗')
    expect(mutations).toBe(0)
    const done = await brain.reply('dev1', '是我', { status: 'none', childId: null, score: 0 })
    expect(done.text).not.toContain('你是')
    expect(mutations).toBe(1)
    // 动作在确认前已经解析好，确认后直接执行，模型只调了一次
    expect(chats).toBe(1)
    expect(events).toContain('voiceprint.ask')
    expect(events).toContain('voiceprint.confirmed')
  })

  it('拿不准又问我自己的事（没被本地规则接住）：仍然先确认', async () => {
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"你今天挺棒的"}' }
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '我今天表现怎么样', {
      status: 'unsure',
      childId: OTHER_ID,
      score: 0.7
    })
    expect(result.text).toContain('你是东东吗')
    expect(chats).toBe(0)
  })

  it('点名问别的孩子：没有身份歧义，拿不准也直接查', async () => {
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"我看看"}' }
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '东东有多少个勋章', {
      status: 'unsure',
      childId: CHILD_ID,
      score: 0.63
    })
    expect(result.text).toContain('3 枚')
    expect(result.text).not.toContain('你是')
    expect(chats).toBe(0)
  })

  it('终端上只有一个孩子：问了也还是他，干脆不问', async () => {
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"我看看"}' }
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '我还有多少勋章', {
      status: 'unsure',
      childId: CHILD_ID,
      score: 0.6
    })
    expect(result.text).toContain('枚')
    expect(result.text).not.toContain('你是')
    expect(chats).toBe(0)
  })

  it('拿不准的人就是这台终端的默认孩子：问了也不会换人，不问', async () => {
    const events: string[] = []
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: async () => ({ ok: true, text: '{"say":"我看看"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode,
      log: (event) => events.push(event)
    })
    // 默认孩子是小满，声纹候选也是小满：这跟「认准了」没区别
    const result = await brain.reply('dev1', '我还有多少勋章', {
      status: 'unsure',
      childId: CHILD_ID,
      score: 0.61
    })
    expect(result.text).toContain('7 枚')
    expect(result.text).not.toContain('你是')
    expect(events).toContain('voiceprint.skip')
    expect(brain.hasPendingConfirm('dev1')).toBe(false)
  })

  it('问过之后要知道「还在等回答」，答完就清掉', async () => {
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: async () => ({ ok: true, text: '{"say":"我看看"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    expect(brain.hasPendingConfirm('dev1')).toBe(false)
    await brain.reply('dev1', '我还有多少勋章', { status: 'unsure', childId: OTHER_ID, score: 0.62 })
    expect(brain.hasPendingConfirm('dev1')).toBe(true)
    await brain.reply('dev1', '是', { status: 'none', childId: null, score: 0 })
    expect(brain.hasPendingConfirm('dev1')).toBe(false)
  })

  it('问几点直接本地答，不调模型', async () => {
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"现在是下午哦"}' }
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '现在几点了')
    expect(result.text).toBe('现在是晚上 7 点 30 分。')
    expect(chats).toBe(0)
  })

  it('问今天有哪些打卡直接查库：项目名与数量都来自本地，不让模型编', async () => {
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"今天有阅读、口算和背古诗哦"}' }
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '今天有哪些打卡？', { status: 'match', childId: CHILD_ID, score: 0.9 })
    expect(result.text).toContain('阅读')
    expect(result.text).toContain('1 项')
    expect(result.text).not.toContain('口算')
    expect(chats).toBe(0)
  })

  it('「你能做些什么」用固定话术，省一轮模型与声纹确认', async () => {
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"我什么都会"}' }
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '你能做些什么？', { status: 'unsure', childId: CHILD_ID, score: 0.55 })
    expect(result.text).toContain('打卡')
    expect(result.text).not.toContain('你是')
    expect(chats).toBe(0)
  })

  it('「你念一首古诗」是小芽念，不进入待背状态', async () => {
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"那你背吧"}' }
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '你能念一首古诗吗？')
    expect(result.text).toContain('我给你念')
    expect(brain.takeRecite('dev1')).toBeNull()
    expect(chats).toBe(0)
  })

  it('点名另一个孩子时只读他的数据，不改默认孩子', async () => {
    let mutations = 0
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: async () => ({ ok: true, text: '{"say":"我看看"}' }),
      mutate: async () => {
        mutations += 1
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '东东有多少个勋章？', { status: 'none', childId: null, score: 0.1 })
    expect(result.text).toContain('东东')
    expect(result.text).toContain('3 枚')
    expect(result.text).not.toContain('7 枚')
    expect(mutations).toBe(0)
  })

  it('重名时宁可按默认孩子，也不把话算到别人头上', async () => {
    const data = twoKids()
    data.children = [
      ...data.children,
      { id: 'child_3', name: '东东', avatar: '🐼', color: 'mint', createdAt: '2026-12-01T00:00:00.000Z' }
    ] as AppData['children']
    const brain = createVoiceBrain({
      getData: () => data,
      chat: async () => ({ ok: true, text: '{"say":"我看看"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '东东有多少个勋章？', { status: 'none', childId: null, score: 0.1 })
    expect(result.text).toContain('7 枚')
  })

  it('确认没回答就换了话题：旧的追问作废，下一句直接办', async () => {
    const brain = createVoiceBrain({
      getData: () => twoKids(),
      chat: async () => ({ ok: true, text: '{"say":"我在"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    // 候选是东东、默认孩子是小满：这种情况才值得问
    const asked = await brain.reply('dev1', '我还有多少勋章', { status: 'unsure', childId: OTHER_ID, score: 0.62 })
    expect(asked.text).toContain('你是东东吗')
    const other = await brain.reply('dev1', '今天还有几项没打卡', { status: 'unsure', childId: OTHER_ID, score: 0.62 })
    expect(other.text).not.toContain('你是')
    expect(other.text).toContain('1 项')
  })

  it('退出顺手清掉待背，别让孩子下一句被当成背诵', async () => {
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => ({ ok: true, text: '{"say":"好","action":{"type":"recite","title":"静夜思"}}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    await brain.reply('dev1', '我背静夜思')
    expect(brain.takeRecite('dev1')).not.toBeNull()
    const bye = await brain.reply('dev1', '退出。')
    expect(bye.text).toContain('安静')
    expect(brain.takeRecite('dev1')).toBeNull()
  })

  it('孩子模式到限额时，问时间也得先休息', async () => {
    const limited = {
      check: () => ({ action: 'limited', reply: '今天聊得够多啦，先去玩一会儿' }),
      filterReply: (text: string) => text
    } as never
    const brain = createVoiceBrain({
      getData: () => makeData(),
      chat: async () => ({ ok: true, text: '{"say":"我在"}' }),
      now: () => new Date(NOW),
      childMode: limited
    })
    const result = await brain.reply('dev1', '现在几点了')
    expect(result.text).toContain('先去玩一会儿')
    expect(result.text).not.toContain('点')
  })

  it('没有数据时本地查询不硬答，回落给模型', async () => {
    let chats = 0
    const brain = createVoiceBrain({
      getData: () => null,
      chat: async () => {
        chats += 1
        return { ok: true, text: '{"say":"我还不知道你的打卡记录"}' }
      },
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await brain.reply('dev1', '今天有哪些打卡')
    expect(result.text).toContain('打卡')
    expect(chats).toBe(1)
  })
})

describe('绑定孩子与诗库', () => {
  it('终端默认孩子优先，其次当前孩子', () => {
    const data = makeData()
    expect(boundChildId(data)).toBe(CHILD_ID)
    const withDefault = makeData()
    withDefault.settings.hardware.terminal.defaultChildId = CHILD_ID
    expect(boundChildId(withDefault)).toBe(CHILD_ID)
  })

  it('诗名带书名号也能找到，原文按句拼起来', () => {
    expect(findPoem('《静夜思》')?.refText).toContain('低头思故乡')
    expect(findPoem('不存在的诗')).toBeNull()
  })
})
