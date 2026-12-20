import type { SproutSettings } from '../types'

/**
 * 小芽角色内核的类型。三端共用（桌面 / 手机 / TV），不依赖 DOM 与 React。
 *
 * 设计约束：
 * - 这里只有数据与纯函数签名；状态迁移在 machine.ts，台词在 lines.ts，配额在 policy.ts。
 * - 组件只负责把 effects 变成动画、气泡、声音，不自己判断「该不该说话」。
 */

/** 孩子端一级页面，与 App.tsx 的 Tab 保持一致 */
export type SproutPage =
  | 'today'
  | 'home'
  | 'study'
  | 'timers'
  | 'goals'
  | 'epics'
  | 'ledger'
  | 'works'
  | 'badges'
  | 'pets'
  | 'rewards'

export type SproutPhase =
  | 'hidden'
  | 'idle'
  | 'interact'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'sleeping'
  | 'dragging'
  | 'celebrating'

export type SproutFace =
  | 'idle'
  | 'blink'
  | 'happy'
  | 'calm'
  | 'sad'
  | 'sleepy'
  | 'think'
  | 'listen'
  | 'surprised'

export type SproutPose =
  | 'idle'
  | 'wave'
  | 'hop'
  | 'cheer'
  | 'think'
  | 'lean'
  | 'speak'
  | 'sleep'
  | 'drag'
  | 'sad'
  | 'surprised'

/** 隐藏原因：外部条件优先于角色自身状态 */
export type SproutHiddenReason =
  | 'disabled'
  | 'display'
  | 'parent'
  | 'pin'
  | 'game'
  | 'epic'
  | 'recording'

export interface SproutBubbleAction {
  id: 'today' | 'medals' | 'timer' | 'close'
  label: string
}

export interface SproutBubble {
  text: string
  tone?: 'idle' | 'happy' | 'sad'
  actions?: SproutBubbleAction[]
  /** 主动气泡才计入每日配额 */
  proactive?: boolean
}

/** 每日配额：跨天自动清零 */
export interface SproutBudget {
  day: string
  /** 今天已说的主动气泡 */
  bubbles: number
  /** 今天已用的语音轮次 */
  voiceTurns: number
  /** 冷却截止时间戳；0 表示可以聊 */
  cooldownUntil: number
  /** 最近 10 分钟的语音轮次时间戳，用于「10 分钟 3 轮」 */
  recentTurns: number[]
  /** 进过的页面（用于「每页每天介绍一次」） */
  introduced: string[]
}

export interface SproutState {
  phase: SproutPhase
  face: SproutFace
  pose: SproutPose
  bubble: SproutBubble | null
  page: SproutPage
  /** 一次动作结束后回到哪 */
  resume: 'idle' | 'sleeping'
  budget: SproutBudget
  lastTapAt: number
  /** 连续点击次数；超过 1.6 秒重新计数 */
  taps: number
  /** 上次互动时间，用于静置入睡 */
  lastActiveAt: number
  hiddenReason: SproutHiddenReason | null
}

export type SproutEffect =
  | { kind: 'pose'; pose: SproutPose }
  | { kind: 'face'; face: SproutFace }
  | { kind: 'bubble'; bubble: SproutBubble | null }
  | { kind: 'sound'; name: 'pop' | 'cheer' | 'sad' | 'wake' }
  | { kind: 'particle'; emoji: string }
  | { kind: 'speak'; text: string }
  | { kind: 'stopSpeak' }
  | { kind: 'openVoice' }
  | { kind: 'navigate'; page: SproutPage }

export type SproutEvent =
  | { type: 'enter'; page: SproutPage }
  | { type: 'tap' }
  | { type: 'doubleTap' }
  | { type: 'longPress' }
  | { type: 'dragStart' }
  | { type: 'dragEnd'; edge: 'left' | 'right' }
  | { type: 'care'; zone: 'head' | 'leaf' | 'belly' }
  | {
      type: 'celebrate'
      reason: 'checkin' | 'goal' | 'badge' | 'petStage' | 'epic'
    }
  | { type: 'deny'; reason: 'medals' | 'window' | 'soldOut' }
  | { type: 'voiceStart' }
  | { type: 'voiceThinking' }
  | { type: 'voiceReply'; text: string; emotion?: 'happy' | 'calm' | 'thinking' }
  | { type: 'voiceError'; code: string }
  | { type: 'voiceStop' }
  | { type: 'idle'; ms: number }
  | { type: 'say'; text: string; face?: SproutFace; proactive?: boolean }
  | { type: 'mute'; muted: boolean }
  | { type: 'hide'; reason: SproutHiddenReason }
  | { type: 'show' }
  | { type: 'budget'; budget: SproutBudget }

export interface ReduceContext {
  now: number
  settings: SproutSettings
  childName?: string
  /** 外部隐藏条件（看板 / 家长端 / 游戏 / 关卡），由容器算好传进来 */
  hiddenReason?: SproutHiddenReason | null
  /** 今天要做的项里还剩几项，用于「还有 N 项」这类台词 */
  remaining?: number
}

export interface SproutReduceResult {
  state: SproutState
  effects: SproutEffect[]
}

/** 语音面板的状态（与主进程 VoiceState 语义对齐） */
export type SproutVoicePhase = 'idle' | 'listening' | 'thinking' | 'speaking'
