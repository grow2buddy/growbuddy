import type { SproutSettings } from '../types'
import { greetingScene, pickLine, remainingLine } from './lines'
import {
  SLEEP_AFTER_MS,
  TAP_COOLDOWN_MS,
  TAP_WINDOW_MS,
  canBubble,
  emptyBudget,
  isQuiet,
  markIntroduced,
  rollBudget,
  shouldIntroduce
} from './policy'
import type {
  ReduceContext,
  SproutBubble,
  SproutEffect,
  SproutEvent,
  SproutFace,
  SproutPage,
  SproutPose,
  SproutReduceResult,
  SproutState
} from './types'

/**
 * 小芽的状态机：纯函数，输入当前状态与一个事件，输出新状态与要执行的效果。
 *
 * 三条规矩：
 * 1. 任何事件都先过一遍「外部隐藏条件」，看板/家长端/游戏里一律不响应；
 * 2. 说话要过配额（policy），动作不用——所以孩子可以一直逗它，但它不会一直说；
 * 3. 免打扰时段只收声音，不收动作：点它还会跳，只是不出声、不弹气泡。
 */

export function createInitialState(now: number, page: SproutPage, settings: SproutSettings): SproutState {
  return {
    phase: settings.enabled ? 'idle' : 'hidden',
    face: 'idle',
    pose: 'idle',
    bubble: null,
    page,
    resume: isQuiet(settings, now) ? 'sleeping' : 'idle',
    budget: emptyBudget(now),
    lastTapAt: 0,
    taps: 0,
    lastActiveAt: now,
    hiddenReason: settings.enabled ? null : 'disabled'
  }
}

function withBubble(
  state: SproutState,
  bubble: SproutBubble | null,
  ctx: ReduceContext,
  effects: SproutEffect[],
  options: { quietSafe?: boolean } = {}
): SproutState {
  if (!bubble) {
    effects.push({ kind: 'bubble', bubble: null })
    return { ...state, bubble: null }
  }
  // 免打扰：主动与点击都不弹；只有孩子自己按住说话的那一轮照常回应
  if (!options.quietSafe && isQuiet(ctx.settings, ctx.now)) return state
  if (bubble.proactive) {
    // 引导关闭、配额用完：主动气泡一律不出
    if (!ctx.settings.guideEnabled || !canBubble(ctx.settings, state.budget)) {
      return state
    }
    state = { ...state, budget: { ...state.budget, bubbles: state.budget.bubbles + 1 } }
  }
  effects.push({ kind: 'bubble', bubble })
  return { ...state, bubble }
}

function hidden(state: SproutState, reason: SproutState['hiddenReason'], effects: SproutEffect[]): SproutReduceResult {
  effects.push({ kind: 'stopSpeak' })
  return {
    state: { ...state, phase: 'hidden', pose: 'idle', face: 'idle', bubble: null, hiddenReason: reason },
    effects
  }
}

function act(
  state: SproutState,
  patch: { phase?: SproutState['phase']; pose?: SproutPose; face?: SproutFace },
  effects: SproutEffect[]
): SproutState {
  const next: SproutState = { ...state, ...patch }
  if (patch.pose) effects.push({ kind: 'pose', pose: patch.pose })
  if (patch.face) effects.push({ kind: 'face', face: patch.face })
  return next
}

/** 免打扰里不出声，但动作照做 */
function sound(state: SproutState, ctx: ReduceContext, effects: SproutEffect[], name: 'pop' | 'cheer' | 'sad' | 'wake'): void {
  if (ctx.settings.muted || isQuiet(ctx.settings, ctx.now)) return
  effects.push({ kind: 'sound', name })
}

export function reduce(state: SproutState, event: SproutEvent, ctx: ReduceContext): SproutReduceResult {
  const effects: SproutEffect[] = []
  const budget = rollBudget(state.budget, ctx.now)
  let next: SproutState = budget === state.budget ? state : { ...state, budget }

  // 1. 外部条件优先
  const external = ctx.hiddenReason ?? null
  if (!ctx.settings.enabled) return hidden(next, 'disabled', effects)
  if (external) return hidden(next, external, effects)

  // 从隐藏恢复：只有 show 或 enter 才回到 idle
  if (next.phase === 'hidden') {
    if (event.type !== 'show' && event.type !== 'enter') return { state: next, effects }
    next = {
      ...next,
      phase: 'idle',
      pose: 'wave',
      face: 'happy',
      hiddenReason: null,
      lastActiveAt: ctx.now
    }
    effects.push({ kind: 'pose', pose: 'wave' }, { kind: 'face', face: 'happy' })
  }

  switch (event.type) {
    case 'enter': {
      const pageChanged = next.page !== event.page
      next = { ...next, page: event.page, lastActiveAt: ctx.now }
      if (!pageChanged) return { state: next, effects }

      // 切页：挥一下手；每页每天最多介绍一次
      next = act(next, { phase: 'idle', pose: 'wave', face: 'idle' }, effects)

      if (shouldIntroduce(ctx.settings, next.budget, event.page)) {
        const line = pageIntro(event.page, ctx.now)
        if (line) {
          next = withBubble(next, { text: line, proactive: true, tone: 'idle' }, ctx, effects)
          next = { ...next, budget: markIntroduced(next.budget, event.page) }
        }
      } else if (event.page === 'home') {
        // 回首页时提醒还剩几项；一天总量由 dailyBubbles 统一收口
        const line = remainingLine(ctx.remaining)
        if (line) next = withBubble(next, { text: line, proactive: true, tone: 'idle' }, ctx, effects)
      }
      return { state: next, effects }
    }

    case 'tap': {
      const withinWindow = ctx.now - next.lastTapAt < TAP_WINDOW_MS
      const taps = withinWindow ? next.taps + 1 : 1
      const cooling = ctx.now - next.lastTapAt < TAP_COOLDOWN_MS
      next = { ...next, lastTapAt: ctx.now, taps, lastActiveAt: ctx.now }

      if (taps >= 3) {
        // 连点三下：吓一跳，睁大眼、后仰
        next = act(next, { phase: 'interact', pose: 'surprised', face: 'surprised' }, effects)
        sound(next, ctx, effects, 'pop')
        next = withBubble(next, { text: pickLine('tapMany', {}, ctx.now), tone: 'idle' }, ctx, effects)
        next = { ...next, taps: 0 }
        return { state: next, effects }
      }

      next = act(next, { phase: 'interact', pose: 'hop', face: 'happy' }, effects)
      if (next.resume === 'sleeping') {
        next = { ...next, resume: 'idle' }
        sound(next, ctx, effects, 'wake')
        next = withBubble(next, { text: pickLine('wake', {}, ctx.now), tone: 'happy' }, ctx, effects)
        return { state: next, effects }
      }
      sound(next, ctx, effects, 'pop')
      // 冷却内的连点只跳不动嘴，避免点一下说一句
      if (!cooling) {
        next = withBubble(next, { text: pickLine('tap', {}, ctx.now), tone: 'idle' }, ctx, effects)
      }
      return { state: next, effects }
    }

    case 'doubleTap': {
      next = act(next, { pose: 'idle', face: 'calm' }, effects)
      effects.push({ kind: 'bubble', bubble: null })
      return { state: { ...next, bubble: null, taps: 0 }, effects }
    }

    case 'longPress': {
      next = act(next, { phase: 'listening', pose: 'lean', face: 'listen' }, effects)
      effects.push({ kind: 'openVoice' }, { kind: 'stopSpeak' })
      sound(next, ctx, effects, 'pop')
      return { state: { ...next, lastActiveAt: ctx.now, resume: 'idle' }, effects }
    }

    case 'dragStart': {
      next = act(next, { phase: 'dragging', pose: 'drag', face: 'calm' }, effects)
      effects.push({ kind: 'stopSpeak' })
      return { state: { ...next, bubble: null, lastActiveAt: ctx.now }, effects }
    }

    case 'dragEnd': {
      next = act(next, { phase: 'idle', pose: 'idle', face: 'idle' }, effects)
      next = withBubble(next, { text: pickLine('drag', {}, ctx.now), tone: 'idle' }, ctx, effects)
      return { state: next, effects }
    }

    case 'care': {
      next = act(next, { phase: 'interact', pose: 'hop', face: 'happy' }, effects)
      sound(next, ctx, effects, 'pop')
      const line =
        event.zone === 'head'
          ? '别摸头，会乱。'
          : event.zone === 'leaf'
            ? '叶子有点痒。'
            : '我吃饱啦。'
      next = withBubble(next, { text: line, tone: 'happy' }, ctx, effects)
      return { state: { ...next, lastActiveAt: ctx.now }, effects }
    }

    case 'celebrate': {
      next = act(next, { phase: 'celebrating', pose: 'cheer', face: 'happy' }, effects)
      effects.push({ kind: 'particle', emoji: '✨' })
      sound(next, ctx, effects, 'cheer')
      const scene =
        event.reason === 'checkin'
          ? 'celebrate.checkin'
          : event.reason === 'goal'
            ? 'celebrate.goal'
            : event.reason === 'badge'
              ? 'celebrate.badge'
              : event.reason === 'petStage'
                ? 'celebrate.petStage'
                : 'celebrate.epic'
      next = withBubble(next, { text: pickLine(scene, {}, ctx.now), tone: 'happy', proactive: true }, ctx, effects)
      return { state: next, effects }
    }

    case 'deny': {
      next = act(next, { phase: 'interact', pose: 'sad', face: 'sad' }, effects)
      sound(next, ctx, effects, 'sad')
      const scene =
        event.reason === 'medals'
          ? 'deny.medals'
          : event.reason === 'soldOut'
            ? 'deny.soldOut'
            : 'deny.window'
      next = withBubble(next, { text: pickLine(scene, {}, ctx.now), tone: 'sad', proactive: true }, ctx, effects)
      return { state: next, effects }
    }

    case 'voiceStart': {
      next = act(next, { phase: 'listening', pose: 'lean', face: 'listen' }, effects)
      effects.push({ kind: 'stopSpeak' })
      return { state: { ...next, bubble: null, lastActiveAt: ctx.now }, effects }
    }

    case 'voiceThinking': {
      next = act(next, { phase: 'thinking', pose: 'think', face: 'think' }, effects)
      return { state: next, effects }
    }

    case 'voiceReply': {
      const face: SproutFace =
        event.emotion === 'happy' ? 'happy' : event.emotion === 'thinking' ? 'think' : 'calm'
      // 说话时换成 speak 姿态：嘴跟着开合、身体轻轻晃
      next = act(next, { phase: 'speaking', pose: 'speak', face }, effects)
      effects.push({ kind: 'speak', text: event.text })
      // 回应是被动的，不计入每日主动气泡；免打扰里也照常回应（孩子自己按的麦）
      next = withBubble(
        next,
        { text: event.text, tone: event.emotion === 'happy' ? 'happy' : 'idle' },
        ctx,
        effects,
        { quietSafe: true }
      )
      return { state: { ...next, lastActiveAt: ctx.now }, effects }
    }

    case 'voiceError': {
      next = act(next, { phase: 'idle', pose: 'sad', face: 'sad' }, effects)
      const line =
        event.code === 'TooShort' || event.code === 'NoSpeech'
          ? '我没听清，靠近一点再说一次。'
          : event.code === 'Limited' || event.code === 'Cooldown'
            ? '我们聊了好一会儿啦，先让眼睛休息一下。'
            : event.code === 'NotConfigured' || event.code === 'Unavailable'
              ? '我耳朵还没接好，先点我玩吧。'
              : '刚才没听清，再说一次好吗？'
      next = withBubble(next, { text: line, tone: 'sad' }, ctx, effects, { quietSafe: true })
      return { state: next, effects }
    }

    case 'voiceStop': {
      next = act(next, { phase: 'idle', pose: 'idle', face: 'idle' }, effects)
      effects.push({ kind: 'stopSpeak' })
      return { state: { ...next, bubble: null }, effects }
    }

    case 'idle': {
      // 正在说话/听的时候不入睡
      if (next.phase === 'listening' || next.phase === 'thinking' || next.phase === 'speaking') {
        return { state: next, effects }
      }
      const quiet = isQuiet(ctx.settings, ctx.now)
      if (quiet || event.ms >= SLEEP_AFTER_MS) {
        next = act(next, { phase: 'sleeping', pose: 'sleep', face: 'sleepy' }, effects)
        effects.push({ kind: 'bubble', bubble: null })
        return { state: { ...next, bubble: quiet ? null : next.bubble, resume: 'sleeping' }, effects }
      }
      if (next.phase === 'celebrating' || next.phase === 'interact') {
        return { state: act(next, { phase: 'idle', pose: 'idle', face: 'idle' }, effects), effects }
      }
      return { state: next, effects }
    }

    case 'say': {
      next = act(
        next,
        { phase: 'interact', pose: 'hop', face: event.face ?? 'calm' },
        effects
      )
      next = withBubble(
        next,
        { text: event.text, tone: 'idle', proactive: event.proactive ?? true },
        ctx,
        effects
      )
      return { state: { ...next, lastActiveAt: ctx.now }, effects }
    }

    case 'mute': {
      // 静音只影响声音，不影响状态；这里顺手把手上的播报停掉
      if (event.muted) effects.push({ kind: 'stopSpeak' })
      return { state: next, effects }
    }

    case 'hide': {
      return hidden(next, event.reason, effects)
    }

    case 'show': {
      next = act(next, { phase: 'idle', pose: 'wave', face: 'happy' }, effects)
      return { state: { ...next, hiddenReason: null, lastActiveAt: ctx.now }, effects }
    }

    case 'budget': {
      return { state: { ...next, budget: event.budget }, effects }
    }

    default:
      return { state: next, effects }
  }
}

/** 每个页面第一句话；没有台词的页面返回 null，只挥手不说话 */
function pageIntro(page: SproutPage, now: number): string | null {
  switch (page) {
    case 'home':
      return pickLine(greetingScene(now), {}, now)
    case 'study':
      return '写作业我陪着，不说话。'
    case 'timers':
      return '要计时就告诉我几分钟。'
    case 'goals':
      return '目标在这儿，一格一格来。'
    case 'epics':
      return '这一关我陪你闯。'
    case 'ledger':
      return '记账这本我给你看着。'
    case 'works':
      return pickLine('works', {}, now)
    case 'badges':
      return pickLine('badges', {}, now)
    case 'pets':
      return pickLine('pet', {}, now)
    case 'rewards':
      return pickLine('rewards', {}, now)
    default:
      return null
  }
}
