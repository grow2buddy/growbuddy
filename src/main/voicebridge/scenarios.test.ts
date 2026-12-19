import { describe, expect, it, vi } from 'vitest'
import type { AppData } from '../../shared/types'
import { DEFAULT_SETTINGS } from '../../renderer/src/lib/seed'
import { AUDIO_RATE } from './protocol'
import { buildWav } from './audio'
import { runTurn, type TurnDeps } from './pipeline'
import { createVoiceBrain } from './brain'
import { reciteFeedback } from './recite'

/**
 * 真机对话记录回放（2026-12-16 ~ 12-17，46 轮里的典型 14 句）。
 *
 * 这里不复述实现，只钉行为：哪句该本地答、哪句该问模型、答出来的东西对不对。
 * 以后改提示词或加规则，跑这个文件就能看出有没有把记录里的老毛病带回来。
 */

const CHILD_ID = 'child_1'
const OTHER_ID = 'child_2'
// 本地时间锚点：各时区下本地时刻都固定为 19:30，避免期望文案随进程时区漂移
const NOW = new Date(2026, 11, 16, 19, 30).getTime()

function replayData(): AppData {
  const data = {
    schemaVersion: 1,
    children: [
      { id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-12-01T00:00:00.000Z' },
      { id: OTHER_ID, name: '东东', avatar: '🦖', color: 'mint', createdAt: '2026-12-01T00:00:00.000Z' }
    ],
    activities: [
      { id: 'act_read', name: '阅读', emoji: '📖', category: 'reading', type: 'behavior', weeklyGoal: 5 },
      { id: 'act_out', name: '户外运动', emoji: '🏃', category: 'sport', type: 'behavior', weeklyGoal: 5 },
      { id: 'act_brush', name: '睡前刷牙', emoji: '🪥', category: 'habit', type: 'behavior', weeklyGoal: 7 }
    ],
    goals: [],
    checkins: [
      { id: 'c1', childId: CHILD_ID, activityId: 'act_read', date: '2026-12-16', at: '2026-12-16T11:00:00.000Z' }
    ],
    ledger: [],
    rules: [],
    awards: [
      { id: 'a1', childId: CHILD_ID, ruleId: 'r1', date: '2026-12-16', at: '2026-12-16T10:00:00.000Z', medals: 7 },
      { id: 'a2', childId: OTHER_ID, ruleId: 'r1', date: '2026-12-16', at: '2026-12-16T10:05:00.000Z', medals: 3 }
    ],
    rewards: [
      { id: 'rew1', name: '看动画片 20 分钟', emoji: '📺', type: 'screen', cost: 10, device: '电视', minutes: 20 }
    ],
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
  } as unknown as AppData
  // 声纹库里两个人都录了：这样「认不准」才有第二种可能，才值得问一句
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

const permissiveMode = {
  check: () => ({ action: 'ok', reply: '' }),
  filterReply: (text: string) => text
} as never

interface ReplayCase {
  text: string
  /** 这句该不该问模型 */
  chat: boolean
  want: RegExp
  /** 不该出现的内容 */
  not?: RegExp
}

const REPLAY: ReplayCase[] = [
  { text: '你好', chat: true, want: /我在/ },
  { text: '几点呢？', chat: false, want: /^现在是晚上 7 点 30 分。$/ },
  { text: '今天有哪些打卡？', chat: false, want: /户外运动、睡前刷牙.*2 项/, not: /口算/ },
  { text: '我今天还有什么没有做？', chat: false, want: /2 项/ },
  { text: '我还有多少没算账？', chat: false, want: /2 项/ },
  { text: '我还有几个勋章，你帮我数一数。', chat: false, want: /7 枚/ },
  { text: '今天有几枚勋章？', chat: false, want: /7 枚/ },
  { text: '你能做些什么？', chat: false, want: /打卡.*念诗/ },
  { text: '你能念一首古诗吗？', chat: false, want: /我给你念《/ },
  { text: '播放上下五千年', chat: true, want: /我在/ },
  { text: '勋章有什么用', chat: true, want: /我在/ },
  { text: '退出。', chat: false, want: /安静/ },
  { text: '小弟弟现在有多少个勋章？', chat: false, want: /7 枚/ },
  { text: '东东有多少个勋章？', chat: false, want: /3 枚/ }
]

describe('真机对话记录回放', () => {
  it.each(REPLAY)('「$text」', async ({ text, chat, want, not }) => {
    const chatSpy = vi.fn(async () => ({ ok: true, text: '{"say":"我在"}' }))
    const brain = createVoiceBrain({
      getData: () => replayData(),
      chat: chatSpy,
      now: () => new Date(NOW),
      childMode: permissiveMode
    })

    const result = await brain.reply('dev1', text)

    expect(result.text).toMatch(want)
    if (not) expect(result.text).not.toMatch(not)
    if (chat) expect(chatSpy).toHaveBeenCalledTimes(1)
    else expect(chatSpy).not.toHaveBeenCalled()
  })

  it('同一台设备连着问，不会越答越跑偏', async () => {
    const chatSpy = vi.fn(async () => ({ ok: true, text: '{"say":"我在"}' }))
    const brain = createVoiceBrain({
      getData: () => replayData(),
      chat: chatSpy,
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    await brain.reply('dev1', '你好')
    expect((await brain.reply('dev1', '现在几点了')).text).toContain('晚上 7 点 30 分')
    expect((await brain.reply('dev1', '今天还有几项没打卡')).text).toContain('2 项')
    expect((await brain.reply('dev1', '我还有几个勋章')).text).toContain('7 枚')
    expect((await brain.reply('dev1', '你能念一首古诗吗')).text).toContain('我给你念')
    expect((await brain.reply('dev1', '退出')).text).toContain('安静')
    expect(chatSpy).toHaveBeenCalledTimes(1)
  })
})

/* 下面把同一批话放进一轮完整对话（静音闸门 → 识别 → 大脑 → 合成），确认中间层没把结论改掉 */

function pcm(ms: number, amplitude = 1200): Buffer {
  const samples = Math.round((AUDIO_RATE * ms) / 1000)
  const buffer = Buffer.alloc(samples * 2)
  for (let i = 0; i < samples; i++) {
    buffer.writeInt16LE(Math.round(amplitude * Math.sin((2 * Math.PI * 220 * i) / AUDIO_RATE)), i * 2)
  }
  return buffer
}

function turnDeps(overrides: Partial<TurnDeps> = {}): TurnDeps {
  return {
    transcribe: async () => '',
    reply: async () => ({ text: 'x' }),
    synthesize: async (text) => buildWav(pcm(Math.max(120, text.length * 8)), AUDIO_RATE),
    ...overrides
  }
}

describe('整轮对话里的场景', () => {
  it('「退出」：认不准也直接结束，不出确认追问、不问模型', async () => {
    const chatSpy = vi.fn(async () => ({ ok: true, text: '{"say":"我在"}' }))
    const brain = createVoiceBrain({
      getData: () => replayData(),
      chat: chatSpy,
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await runTurn(
      pcm(600),
      turnDeps({
        transcribe: async () => '退出。',
        reply: (text, speaker) => brain.reply('dev1', text, speaker),
        identify: async () => ({ status: 'unsure', childId: CHILD_ID, score: 0.6 })
      })
    )
    expect(result.reply).toContain('安静')
    expect(result.reply).not.toContain('你是')
    expect(chatSpy).not.toHaveBeenCalled()
    expect(result.pcm.length).toBeGreaterThan(0)
  })

  it('问打卡：本地查库，回应里是真实项目，且整轮产出音频', async () => {
    const chatSpy = vi.fn(async () => ({ ok: true, text: '{"say":"阅读、口算和背古诗"}' }))
    const brain = createVoiceBrain({
      getData: () => replayData(),
      chat: chatSpy,
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await runTurn(
      pcm(600),
      turnDeps({
        transcribe: async () => '今天有哪些打卡？',
        reply: (text, speaker) => brain.reply('dev1', text, speaker),
        identify: async () => ({ status: 'match', childId: CHILD_ID, score: 0.82 })
      })
    )
    expect(result.reply).toContain('户外运动')
    expect(result.reply).not.toContain('口算')
    expect(chatSpy).not.toHaveBeenCalled()
    expect(result.pcm.length).toBeGreaterThan(0)
  })

  it('背诗评分很低：拦截这一轮不识别，回话是「没听清」而不是「读错 17 个字」', async () => {
    let transcribed = 0
    const result = await runTurn(
      pcm(600),
      turnDeps({
        transcribe: async () => {
          transcribed += 1
          return '床前明月光'
        },
        intercept: async () => ({
          transcript: '（背诵）静夜思',
          reply: reciteFeedback({
            title: '静夜思',
            refText: '床前明月光疑是地上霜举头望明月低头思故乡',
            firstLine: '床前明月光，',
            evaluation: { score: 4, pass: false, missCount: 17, unclearCount: 0, weakCount: 0 }
          })
        })
      })
    )
    expect(transcribed).toBe(0)
    expect(result.transcript).toBe('（背诵）静夜思')
    expect(result.reply).toContain('没听清')
    expect(result.reply).not.toContain('17 个字读错了')
    expect(result.pcm.length).toBeGreaterThan(0)
  })

  it('问时间：认不准也直接报时，不出「你是测试吗」', async () => {
    const chatSpy = vi.fn(async () => ({ ok: true, text: '{"say":"现在是下午哦"}' }))
    const brain = createVoiceBrain({
      getData: () => replayData(),
      chat: chatSpy,
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await runTurn(
      pcm(600),
      turnDeps({
        transcribe: async () => '现在是几点？',
        reply: (text, speaker) => brain.reply('dev1', text, speaker),
        identify: async () => ({ status: 'unsure', childId: CHILD_ID, score: 0.62 })
      })
    )
    expect(result.reply).toContain('7 点 30 分')
    expect(result.reply).not.toContain('你是')
    expect(chatSpy).not.toHaveBeenCalled()
    expect(result.pcm.length).toBeGreaterThan(0)
  })

  it('闲聊：认不准也照常答，不拿声纹确认挡路', async () => {
    const chatSpy = vi.fn(async () => ({
      ok: true,
      text: '{"say":"因为地球转到背对太阳的那一边啦。"}'
    }))
    const brain = createVoiceBrain({
      getData: () => replayData(),
      chat: chatSpy,
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await runTurn(
      pcm(600),
      turnDeps({
        transcribe: async () => '为什么晚上天会黑',
        reply: (text, speaker) => brain.reply('dev1', text, speaker),
        identify: async () => ({ status: 'unsure', childId: CHILD_ID, score: 0.61 })
      })
    )
    expect(result.reply).toContain('背对太阳')
    expect(result.reply).not.toContain('你是')
    expect(chatSpy).toHaveBeenCalledTimes(1)
    expect(result.pcm.length).toBeGreaterThan(0)
  })

  it('问自己的勋章：认不准的是另一个孩子，才问一句并提示按按钮', async () => {
    const brain = createVoiceBrain({
      getData: () => replayData(),
      chat: async () => ({ ok: true, text: '{"say":"我看看"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await runTurn(
      pcm(600),
      turnDeps({
        transcribe: async () => '我还有多少勋章',
        reply: (text, speaker) => brain.reply('dev1', text, speaker),
        // 候选是东东，终端默认孩子是小满：这一问才值得问
        identify: async () => ({ status: 'unsure', childId: OTHER_ID, score: 0.63 })
      })
    )
    expect(result.reply).toContain('你是东东吗')
    expect(result.reply).toContain('按钮')
    expect(result.pcm.length).toBeGreaterThan(0)
  })

  it('认不准但候选就是默认孩子（真机 12-17 那次）：直接答，不问', async () => {
    const brain = createVoiceBrain({
      getData: () => replayData(),
      chat: async () => ({ ok: true, text: '{"say":"我看看"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const result = await runTurn(
      pcm(600),
      turnDeps({
        transcribe: async () => '我现在还有多少勋章？',
        reply: (text, speaker) => brain.reply('dev1', text, speaker),
        identify: async () => ({ status: 'unsure', childId: CHILD_ID, score: 0.63 })
      })
    )
    expect(result.reply).toContain('7 枚')
    expect(result.reply).not.toContain('你是')
    expect(result.pcm.length).toBeGreaterThan(0)
  })

  it('等着孩子回「是」时，很短的录音也要能进来', async () => {
    let waiting = true
    const brain = createVoiceBrain({
      getData: () => replayData(),
      chat: async () => ({ ok: true, text: '{"say":"我看看"}' }),
      now: () => new Date(NOW),
      childMode: permissiveMode
    })
    const deps = turnDeps({
      transcribe: async () => '是',
      reply: (text, speaker) => brain.reply('dev1', text, speaker),
      identify: async () => ({ status: 'unsure', childId: OTHER_ID, score: 0.6 }),
      expectShortAnswer: () => waiting
    })
    // 300ms 的「是」：平时会被当成太短，等确认时应该照收
    const short = pcm(300)
    const result = await runTurn(short, deps)
    expect(result.transcript).toBe('是')
    waiting = false
    await expect(runTurn(short, deps)).rejects.toMatchObject({ code: 'TooShort' })
  })

  it('声音太小的一轮不送识别，提示靠近一点', async () => {
    let transcribed = 0
    await expect(
      runTurn(
        pcm(600, 0),
        turnDeps({
          transcribe: async () => {
            transcribed += 1
            return '你好'
          }
        })
      )
    ).rejects.toMatchObject({ code: 'NoSpeech' })
    expect(transcribed).toBe(0)
  })
})
