import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { SproutBubble } from '@shared/sprout'
import { useApp } from '../../store'
import { activityAppliesToChild } from '@shared/activityScope'
import { todayKey } from '../../lib/date'
import { playSproutSound } from '../../lib/sound'
import {
  canBubble,
  isQuiet,
  reportSproutInteract,
  resolveSproutSettings,
  SPROUT_SIZE_PX
} from '@shared/sprout'
import { buildBuddyDailySummary } from '@shared/buddy/summary'
import {
  markDailyBriefDone,
  readDailyBriefDate
} from '../../lib/buddy/dailyBrief'
import { useSprout } from '../../lib/sprout/useSprout'
import { useSproutVoice, type UseSproutVoiceResult } from '../../lib/sprout/voiceTurn'
import { SproutArt } from '@shared/sprout/SproutArt'
import type { SproutHiddenReason, SproutPage } from '@shared/sprout'
import { easterLineFor, voiceTextHash } from '@shared/voice'
import { sproutVoiceGate, voicePlayer } from '../../lib/voice'

/**
 * 孩子端的全局小芽：每个一级页面都在，只有一个实例。
 *
 * 交互约定（和方案文档一致）：
 * - 单击：跳一下、说一句；
 * - 连点三下：惊讶；
 * - 双击：展开四个快捷入口（今天 / 勋章 / 计时 / 奖励）；
 * - 长按：说话（松手结束）；
 * - 拖动：把它拖到顺手的一边，位置记在本机。
 */

const LONG_PRESS_MS = 520
const DOUBLE_TAP_MS = 280
const DRAG_THRESHOLD = 8

export interface SproutCompanionProps {
  page: SproutPage
  displayMode?: boolean
  parentOpen?: boolean
  pinOpen?: boolean
  gameOpen?: boolean
  onNavigate?: (page: SproutPage) => void
}

interface Particle {
  id: number
  emoji: string
}

export function SproutCompanion({
  page,
  displayMode,
  parentOpen,
  pinOpen,
  gameOpen,
  onNavigate
}: SproutCompanionProps): React.ReactElement | null {
  const app = useApp()
  const data = app.data
  const settings = resolveSproutSettings(data?.settings?.sprout)
  const childId = app.activeChild?.id ?? null

  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const [particles, setParticles] = useState<Particle[]>([])
  const [menuOpen, setMenuOpen] = useState(false)
  const [pos, setPos] = useState<{ edge: 'left' | 'right'; offsetY: number }>({
    edge: settings.edge,
    offsetY: settings.offsetY
  })

  useEffect(() => {
    setPos({ edge: settings.edge, offsetY: settings.offsetY })
  }, [settings.edge, settings.offsetY])

  const addParticle = useCallback((emoji: string) => {
    const id = Date.now() + Math.random()
    setParticles((list) => [...list.slice(-6), { id, emoji }])
    window.setTimeout(() => {
      setParticles((list) => list.filter((item) => item.id !== id))
    }, 1400)
  }, [])

  /** 今天还剩几项没打卡，用来挑「还有 N 项」这句台词 */
  const remaining = useMemo(() => {
    if (!data || !childId) return undefined
    const activities = (data.activities ?? []).filter(
      (item) => !item.archived && activityAppliesToChild(item, childId)
    )
    const today = todayKey()
    const done = new Set(
      (data.checkins ?? [])
        .filter((item) => item.childId === childId && item.date === today)
        .map((item) => item.activityId)
    )
    return Math.max(0, activities.filter((item) => !done.has(item.id)).length)
  }, [data, childId])

  const hiddenReason: SproutHiddenReason | null = !settings.enabled
    ? 'disabled'
    : displayMode
      ? 'display'
      : parentOpen
        ? 'parent'
        : pinOpen
          ? 'pin'
          : gameOpen
            ? 'game'
            : null

  const voiceRef = useRef<UseSproutVoiceResult | null>(null)

  const { state, dispatch } = useSprout({
    page,
    settings,
    childId,
    childName: app.activeChild?.name,
    remaining,
    hiddenReason,
    handlers: {
      onSpeak: (text) => voiceRef.current?.speak(text),
      onStopSpeak: () => voiceRef.current?.stopSpeak(),
      onOpenVoice: () => {
        if (settingsRef.current.voiceEnabled) voiceRef.current?.start()
      },
      onSound: (name) => {
        if (!settingsRef.current.muted) playSproutSound(name)
      },
      onNavigate: (target) => onNavigate?.(target),
      onParticle: (emoji) => addParticle(emoji)
    }
  })

  const voice = useSproutVoice({
    app,
    settings,
    childId,
    dispatch,
    onNavigate
  })
  voiceRef.current = voice

  /**
   * 气泡出声：预合成语音包命中就播，没命中只留文字。
   * 语音对话（按住说话）自己会出声，这里让位；免打扰、静音、角色开关都走同一套闸门。
   */
  const lastSpokenBubble = useRef('')
  useEffect(() => {
    const bubble = state.bubble
    if (!bubble || hiddenReason) return
    const key = `${bubble.text}|${bubble.tone}|${bubble.proactive}`
    if (lastSpokenBubble.current === key) return
    lastSpokenBubble.current = key
    if (voice.phase !== 'idle') return
    const priority = state.phase === 'celebrating' ? 2 : bubble.proactive ? 1 : 3
    void voicePlayer.speak(bubble.text, {
      role: 'sprout',
      id: voiceTextHash(bubble.text),
      priority,
      delayMs: priority === 3 ? 60 : 240,
      ...sproutVoiceGate(settingsRef.current, false)
    })
  }, [state.bubble, state.phase, hiddenReason, voice.phase])

  // 开始说话 / 躲起来 / 静音：手上的气泡语音立刻停
  useEffect(() => {
    if (voice.phase !== 'idle' || hiddenReason || settings.muted) voicePlayer.stop()
  }, [voice.phase, hiddenReason, settings.muted])

  useEffect(() => () => voicePlayer.stop(), [page])

  /** 彩蛋：一年里只有几天能听到的那一句，一天最多一次 */
  useEffect(() => {
    if (page !== 'home' || hiddenReason || settings.muted) return
    const storageKey = `growbuddy-sprout-easter-${todayKey()}`
    try {
      if (window.localStorage.getItem(storageKey)) return
    } catch {
      // 存不下就每次都试，最多说一句
    }
    const line = easterLineFor({
      now: Date.now(),
      birthday: app.activeChild?.birthday
    })
    if (!line) return
    // 今天的打卡小结还没播时，彩蛋必须让路：否则 2.6s 的彩蛋会盖掉 2.4s 刚接上的小结，
    // 孩子一天就只看得到「新的一年，我们慢慢来」这类节庆话，看不到自己的打卡情况。
    const briefPending =
      Boolean(data && childId) && readDailyBriefDate('sprout', childId ?? '') !== todayKey()
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(storageKey, '1')
      } catch {
        // 忽略
      }
      dispatch({ type: 'say', text: line.text, face: 'happy', proactive: true })
    }, briefPending ? 12_000 : 2_600)
    return () => window.clearTimeout(timer)
  }, [page, hiddenReason, settings.muted, app.activeChild?.birthday, data, childId, dispatch])

  /**
   * 每天的第一次见面：小芽先把近期打卡总结简短播报一句。
   *
   * 和首页聊天里那份小结同源（同一份本地派生），这里压成两句：今天还差多少 + 近期趋势。
   * 数字是现算的，预合成语音包命不中，所以走合成语音播报；
   * 静音、免打扰、主动气泡配额用尽、角色声音关掉时让位，不记「已播」，换个时段还能补上。
   */
  const briefedDate = useRef('')
  const briefScheduled = useRef('')
  const briefTimer = useRef(0)
  useEffect(() => {
    if (!data || !childId || hiddenReason) return
    const date = todayKey()
    if (briefedDate.current === date) return
    if (readDailyBriefDate('sprout', childId) === date) {
      briefedDate.current = date
      return
    }
    const stamp = `${childId}:${date}`
    if (briefScheduled.current === stamp) return
    const nowSettings = settingsRef.current
    if (isQuiet(nowSettings, Date.now())) return
    if (!canBubble(nowSettings, state.budget)) return
    briefScheduled.current = stamp
    const summary = buildBuddyDailySummary({
      childId,
      today: date,
      childName: app.activeChild?.name,
      activities: data.activities,
      checkins: data.checkins,
      holidays: data.settings.display?.holidays ?? []
    })
    // 先让进页面的问候露个面，再把小结接上
    briefTimer.current = window.setTimeout(() => {
      briefedDate.current = date
      markDailyBriefDone('sprout', childId, date)
      dispatch({ type: 'say', text: summary.brief, face: 'happy', proactive: true })
      if (nowSettings.muted || nowSettings.voiceRoles?.sprout === false) return
      briefTimer.current = window.setTimeout(() => voice.speak(summary.speech), 900)
    }, 2400)
  }, [app.activeChild?.name, childId, data, dispatch, hiddenReason, page, state.budget, voice])

  // 卸载时把还没播的那一段取消，别对着已经关掉的页面说话
  useEffect(() => () => window.clearTimeout(briefTimer.current), [])

  // 打卡 / 目标 / 勋章 / 实物装置：界面在庆祝，小芽一起高兴
  const lastCelebration = useRef('')
  useEffect(() => {
    const celebration = app.celebration
    if (!celebration) {
      lastCelebration.current = ''
      return
    }
    const key = `${celebration.activityName}|${celebration.kind ?? 'checkin'}|${celebration.badgeRules.length}`
    if (lastCelebration.current === key) return
    lastCelebration.current = key
    const reason =
      celebration.kind === 'goal'
        ? 'goal'
        : celebration.kind === 'epic'
          ? 'epic'
          : celebration.badgeRules.length > 0
            ? 'badge'
            : 'checkin'
    dispatch({ type: 'celebrate', reason })
  }, [app.celebration, dispatch])

  // 养成物升级：孩子端最有成就感的时刻，值得让它说话
  const petSignature = useMemo(
    () =>
      (data?.pets ?? [])
        .filter((pet) => pet.childId === childId)
        .map((pet) => `${pet.id}:${pet.stageIndex}`)
        .join(','),
    [data?.pets, childId]
  )
  const lastPetSignature = useRef<string | null>(null)
  useEffect(() => {
    if (lastPetSignature.current === null) {
      lastPetSignature.current = petSignature
      return
    }
    if (lastPetSignature.current !== petSignature) {
      lastPetSignature.current = petSignature
      dispatch({ type: 'celebrate', reason: 'petStage' })
    }
  }, [petSignature, dispatch])

  // 计时结束：小芽替界面喊一声（界面自己的提醒照旧）
  const endedSignature = useMemo(
    () =>
      (data?.timers ?? [])
        .filter((timer) => timer.status === 'finished')
        .map((timer) => timer.id)
        .join(','),
    [data?.timers]
  )
  const lastEnded = useRef<string | null>(null)
  useEffect(() => {
    if (lastEnded.current === null) {
      lastEnded.current = endedSignature
      return
    }
    if (lastEnded.current === endedSignature) return
    const fresh = endedSignature.split(',').filter(Boolean)
    const before = new Set(lastEnded.current.split(',').filter(Boolean))
    const added = fresh.filter((id) => !before.has(id))
    lastEnded.current = endedSignature
    if (added.length === 0) return
    const timer = (data?.timers ?? []).find((item) => item.id === added[added.length - 1])
    dispatch({
      type: 'say',
      text: timer ? `${timer.title}时间到啦。` : '时间到啦。',
      face: 'happy'
    })
  }, [endedSignature, data?.timers, dispatch])

  /** 手势：单击 / 双击 / 长按 / 拖动，四种互斥 */
  const gesture = useRef({
    downAt: 0,
    startX: 0,
    startY: 0,
    moved: false,
    longFired: false,
    timer: 0,
    lastTapAt: 0
  })

  const clearLongPress = () => {
    if (gesture.current.timer) {
      window.clearTimeout(gesture.current.timer)
      gesture.current.timer = 0
    }
  }

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    // 孩子一碰就把上一句停下，避免叠着说
    voicePlayer.stop()
    const target = event.currentTarget
    try {
      target.setPointerCapture(event.pointerId)
    } catch {
      // 老环境不支持捕获，不影响点击
    }
    gesture.current.downAt = Date.now()
    gesture.current.startX = event.clientX
    gesture.current.startY = event.clientY
    gesture.current.moved = false
    gesture.current.longFired = false
    clearLongPress()
    // 家长关掉语音后，长按不再开麦，只保留点按与拖动
    if (!settingsRef.current.voiceEnabled) return
    gesture.current.timer = window.setTimeout(() => {
      gesture.current.longFired = true
      setMenuOpen(false)
      reportSproutInteract('long-press', page)
      dispatch({ type: 'longPress' })
    }, LONG_PRESS_MS)
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g.downAt) return
    const dx = event.clientX - g.startX
    const dy = event.clientY - g.startY
    if (!g.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    if (g.longFired) return
    if (!g.moved) {
      g.moved = true
      clearLongPress()
      setMenuOpen(false)
      reportSproutInteract('drag', page)
      dispatch({ type: 'dragStart' })
    }
    const height = window.innerHeight || 800
    const width = window.innerWidth || 1200
    setPos({
      edge: event.clientX < width / 2 ? 'left' : 'right',
      offsetY: Math.min(0.92, Math.max(0.08, event.clientY / height))
    })
  }

  const finishDrag = (next: { edge: 'left' | 'right'; offsetY: number }) => {
    dispatch({ type: 'dragEnd', edge: next.edge })
    app.actions.updateSettings({
      sprout: { ...settingsRef.current, edge: next.edge, offsetY: next.offsetY }
    })
  }

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    const wasLong = g.longFired
    const wasMoved = g.moved
    const dayTap = g.lastTapAt
    clearLongPress()
    g.downAt = 0
    g.longFired = false
    g.moved = false
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // 忽略
    }

    if (wasLong) {
      voice.stop()
      return
    }
    if (wasMoved) {
      finishDrag(pos)
      return
    }

    const now = Date.now()
    if (dayTap && now - dayTap < DOUBLE_TAP_MS) {
      g.lastTapAt = 0
      reportSproutInteract('menu', page)
      dispatch({ type: 'doubleTap' })
      setMenuOpen((open) => !open)
      return
    }
    g.lastTapAt = now
    reportSproutInteract('tap', page)
    dispatch({ type: 'tap' })
  }

  const onPointerCancel = () => {
    clearLongPress()
    if (gesture.current.moved) finishDrag(pos)
    gesture.current.moved = false
    gesture.current.longFired = false
    gesture.current.downAt = 0
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      reportSproutInteract('keyboard', page)
      dispatch({ type: 'tap' })
    }
  }

  /** 气泡里的四个快捷动作 */
  const bubbleAction = (id: NonNullable<SproutBubble['actions']>[number]['id']) => {
    switch (id) {
      case 'today':
        onNavigate?.('home')
        break
      case 'medals':
        onNavigate?.('badges')
        break
      case 'timer':
        onNavigate?.('timers')
        break
      default:
        dispatch({ type: 'doubleTap' })
        break
    }
  }

  if (!settings.enabled || state.phase === 'hidden') return null

  const sizePx = SPROUT_SIZE_PX[settings.size]
  const bubble = state.bubble
  const voicePhase = voice.phase
  const lyric =
    voicePhase === 'listening'
      ? `松手就好 · ${Math.max(0, Math.round(voice.elapsedMs / 1000))}s`
      : voicePhase === 'thinking'
        ? '我在想…'
        : voicePhase === 'speaking'
          ? '我在说…'
          : ''

  return (
    <>
      {menuOpen && <div className="sprout-scrim" onClick={() => setMenuOpen(false)} />}
      <div
        className={[
          'sprout-dock',
          `sprout-dock--${pos.edge}`,
          `sprout-dock--${settings.size}`,
          `sprout-dock--${settings.skin}`,
          state.phase === 'sleeping' ? 'is-sleeping' : '',
          state.phase === 'dragging' ? 'is-dragging' : '',
          menuOpen ? 'is-menu-open' : ''
        ]
          .filter(Boolean)
          .join(' ')}
        style={
          {
            top: `${pos.offsetY * 100}%`,
            '--sprout-size': `${sizePx}px`
          } as React.CSSProperties
        }
      >
        {particles.length > 0 && (
          <div className="sprout-particles" aria-hidden>
            {particles.map((item) => (
              <span key={item.id}>{item.emoji}</span>
            ))}
          </div>
        )}

        {lyric && (
          <div className={`sprout-voice sprout-voice--${voicePhase}`} role="status">
            <span className="sprout-voice-bars" aria-hidden>
              <i />
              <i />
              <i />
            </span>
            <b>{lyric}</b>
          </div>
        )}

        {!lyric && bubble && (
          <div className={`sprout-bubble sprout-bubble--${bubble.tone ?? 'idle'}`} role="status">
            <p>{bubble.text}</p>
            {voice.error && <small>{voice.error}</small>}
            {bubble.actions && bubble.actions.length > 0 && (
              <div className="sprout-bubble-actions">
                {bubble.actions.map((action) => (
                  <button key={action.id} type="button" onClick={() => bubbleAction(action.id)}>
                    {action.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {menuOpen && (
          <div className="sprout-menu" role="menu">
            <button type="button" onClick={() => { setMenuOpen(false); onNavigate?.('home') }}>
              <em>✅</em>今天
            </button>
            <button type="button" onClick={() => { setMenuOpen(false); onNavigate?.('timers') }}>
              <em>⏳</em>计时
            </button>
            <button type="button" onClick={() => { setMenuOpen(false); onNavigate?.('badges') }}>
              <em>🏅</em>勋章
            </button>
            <button
              type="button"
              className="sprout-menu-mic"
              onClick={() => {
                setMenuOpen(false)
                reportSproutInteract('voice', page)
                if (voice.phase === 'listening') voice.stop()
                else voice.start()
              }}
              disabled={
                !settings.voiceEnabled ||
                !voice.supported ||
                voice.phase === 'thinking' ||
                voice.phase === 'speaking'
              }
              title={voice.supported ? '按住或点我说话' : '云端耳朵还没接好'}
            >
              <em>🎤</em>
              {voice.supported ? '说话' : '未连接'}
            </button>
          </div>
        )}

        <div
          className="sprout-body"
          role="button"
          tabIndex={0}
          aria-label="小芽"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onKeyDown={onKeyDown}
        >
          <SproutArt
            face={state.face}
            pose={state.pose}
            reduceMotion={settings.reduceMotion}
            baseUrl="./sprout/base.png"
          />
        </div>
      </div>
    </>
  )
}

