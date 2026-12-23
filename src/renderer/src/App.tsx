import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from './store'
import KidHome from './components/KidHome'
import BuddyHome from './components/buddy/BuddyHome'
import AssetHud from './components/buddy/AssetHud'
import BadgeWall from './components/BadgeWall'
import RewardsPage from './components/RewardsPage'
import PetsPage from './components/PetsPage'
import WorksGallery from './components/WorksGallery'
import GoalsPage from './components/GoalsPage'
import StudyPage from './components/StudyPage'
import { EpicsPage } from './components/EpicsPage'
import LedgerPage from './components/LedgerPage'
import ParentPanel from './components/ParentPanel'
import ChildAvatar from './components/ChildAvatar'
import PinGate from './components/PinGate'
import Celebration from './components/Celebration'
import Onboarding from './components/Onboarding'
import DisplayBoard from './components/DisplayBoard'
import TimerDock from './components/TimerDock'
import RecorderDock from './components/RecorderDock'
import { SproutCompanion } from './components/sprout/SproutCompanion'
import TimerPage from './components/TimerPage'
import { hasActiveTask, autoBoardEntrySource } from './lib/display'
import { shouldExitParentMode } from './lib/parentIdle'
import { visibleTimers, isTimerEnded } from './lib/timer'
import { onAndroidBack } from './lib/native'
import { useAssistantEngine } from './lib/assistant/useAssistantEngine'
import { Icon, type IconName } from './components/Icon'
import { PixelIcon, hasPixelIcon } from './components/PixelIcon'
import { ThemeProvider, useTheme } from './theme/ThemeProvider'
import { effectiveThemeId } from '@shared/fragments'
import { DEFAULT_THEME_ID } from '@shared/theme'
import type { TermKey } from '@shared/theme'
import type { DisplayEntrySource } from '@shared/types'

type Tab = 'buddy' | 'home' | 'timers' | 'goals' | 'epics' | 'study' | 'ledger' | 'works' | 'badges' | 'pets' | 'rewards'

/** 启动后的静默期：刚打开程序（含更新安装后自动启动）先给用户看主窗口，10 分钟内不抢屏切看板 */
const BOOT_BOARD_GRACE_MS = 10 * 60 * 1000
/** 开机静默自启（--hidden）再额外延长一点缓冲，避免一开机就弹看板 */
const HIDDEN_LAUNCH_GRACE_MS = 5 * 60 * 1000

const TABS: { key: Tab; label: string; icon: IconName; term?: TermKey }[] = [
  { key: 'buddy', label: 'GrowBuddy', icon: 'sprout' },
  { key: 'home', label: '打卡', icon: 'clipboard', term: 'checkin' },
  { key: 'study', label: '学习', icon: 'book' },
  { key: 'timers', label: '计时', icon: 'timer' },
  { key: 'goals', label: '目标', icon: 'target', term: 'quest' },
  { key: 'epics', label: '史诗', icon: 'trophy' },
  { key: 'ledger', label: '记账', icon: 'clipboard' },
  { key: 'works', label: '作品', icon: 'image' },
  { key: 'badges', label: '勋章', icon: 'medal', term: 'medal' },
  { key: 'pets', label: '养成', icon: 'sprout', term: 'pet' },
  { key: 'rewards', label: '商店', icon: 'bag', term: 'shop' }
]

export default function App() {
  const { data, ready, activeChild, toast, actions, gameOpen } = useApp()
  const [tab, setTab] = useState<Tab>('buddy')
  const [pinOpen, setPinOpen] = useState(false)
  const [parentOpen, setParentOpen] = useState(false)
  const [parentInitialTab, setParentInitialTab] = useState<'assistant' | 'daily' | undefined>(
    undefined
  )
  const [parentSession, setParentSession] = useState(0)
  const [holding, setHolding] = useState(false)
  const holdTimer = useRef<number | null>(null)
  /** 启动耗时埋点只上报一次 */
  const firstFrameMarked = useRef(false)

  // 数据就绪后连等两帧再上报，量到的是今日清单真正画出来的时刻
  useEffect(() => {
    if (!ready || !data || firstFrameMarked.current) return
    firstFrameMarked.current = true
    const api = window.babyAPI
    if (!api?.perfMark) return
    requestAnimationFrame(() => {
      requestAnimationFrame(() => api.perfMark?.('renderer-first-frame', Date.now()))
    })
  }, [ready, data])
  const [displayMode, setDisplayMode] = useState(false)
  /** 本次进入看板的来源：主进程据此决定要不要 show / 置顶 / 抢焦点 */
  const displaySourceRef = useRef<DisplayEntrySource>('user')
  const enterDisplay = useCallback((source: DisplayEntrySource) => {
    displaySourceRef.current = source
    setDisplayMode(true)
  }, [])
  const [snoozeUntil, setSnoozeUntil] = useState(0)
  // 主题试穿到期需要一个时间基准，30 秒足够精确到分钟级
  const [nowTick, setNowTick] = useState(() => Date.now())
  const lastActivity = useRef(Date.now())
  const parentActiveAt = useRef(Date.now())
  const [bootGuardUntil, setBootGuardUntil] = useState(() => Date.now() + BOOT_BOARD_GRACE_MS)
  const activeChildRef = useRef(activeChild)
  const tabByChild = useRef<Record<string, Tab>>({})
  const prevChildIdRef = useRef<string | null>(activeChild?.id ?? null)

  useEffect(() => {
    activeChildRef.current = activeChild
  }, [activeChild])

  // 切换孩子时记住旧孩子的 tab，并恢复新孩子上次打开的 tab
  useEffect(() => {
    const prevId = prevChildIdRef.current
    const currId = activeChild?.id ?? null
    if (prevId && prevId !== currId) {
      tabByChild.current[prevId] = tab
    }
    if (currId) {
      const remembered = tabByChild.current[currId]
      if (remembered && remembered !== tab) {
        setTab(remembered)
      }
    }
    prevChildIdRef.current = currId
  }, [activeChild?.id])

  const openAssistant = useCallback(() => {
    setDisplayMode(false)
    setParentOpen(false)
    setParentInitialTab('assistant')
    setParentSession((value) => value + 1)
    setPinOpen(true)
  }, [])

  const openParentDaily = useCallback(() => {
    setDisplayMode(false)
    setParentOpen(false)
    setParentInitialTab('daily')
    setParentSession((value) => value + 1)
    setPinOpen(true)
  }, [])

  useAssistantEngine({ onOpenAssistant: openAssistant, onOpenParentDaily: openParentDaily })

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const api = window.babyAPI
    if (!api) return
    let alive = true
    api
      .isHiddenLaunch()
      .then((hidden) => {
        // 开机静默启动再加一段缓冲，避免一开机就弹看板；之后展示设置照常生效
        if (alive && hidden) {
          setBootGuardUntil((prev) => Math.max(prev, Date.now() + HIDDEN_LAUNCH_GRACE_MS))
        }
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    return window.babyAPI?.onOpenBoard?.(() => {
      if (!activeChildRef.current) return
      setParentOpen(false)
      setPinOpen(false)
      setSnoozeUntil(0)
      enterDisplay('user')
    })
  }, [enterDisplay])

  useEffect(() => {
    return window.babyAPI?.onAutoLaunchChanged?.((enabled) => {
      actions.updateSettings({ autoLaunch: enabled })
    })
  }, [actions])

  useEffect(() => {
    const mark = () => {
      lastActivity.current = Date.now()
    }
    const events = [
      'pointerdown',
      'pointerup',
      'pointermove',
      'click',
      'mousedown',
      'mousemove',
      'keydown',
      'keypress',
      'touchstart',
      'touchmove',
      'wheel',
      'scroll',
      'input',
      'focus'
    ] as const
    events.forEach((event) => window.addEventListener(event, mark, { passive: true }))
    return () => events.forEach((event) => window.removeEventListener(event, mark))
  }, [])

  const displaySettings = data?.settings.display
  const parentIdleMinutes = data?.settings.parent?.idleMinutes ?? 0
  const parentSurfaceOpen = parentOpen || pinOpen

  // 家长端每次打开都从零开始计时；effect 因设置变化重启时不清零，避免后台数据刷新把计时一直往后推
  useEffect(() => {
    if (parentSurfaceOpen) {
      parentActiveAt.current = Date.now()
    } else {
      // 从家长端/PIN 退回孩子端时刷新活跃时间，避免旧记录立刻触发空闲看板
      lastActivity.current = Date.now()
    }
  }, [parentSurfaceOpen])

  // 家长端长时间没人动：自动退出家长中心（含还没输完的 PIN 弹层），回到孩子端
  useEffect(() => {
    if (!parentSurfaceOpen) return
    const mark = () => {
      parentActiveAt.current = Date.now()
    }
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'pointermove', 'keydown', 'wheel']
    events.forEach((event) => window.addEventListener(event, mark, { passive: true }))
    const check = () => {
      if (!shouldExitParentMode(parentActiveAt.current, Date.now(), parentIdleMinutes)) return
      setParentOpen(false)
      setParentInitialTab(undefined)
      setPinOpen(false)
      // 闲置退出等于把孩子一个人留在屏幕前：一律回到孩子的 AI 伙伴首页，
      // 不把家长刚才看的那一页（记账、作品、设备之类）留给孩子
      const childId = activeChildRef.current?.id
      if (childId) delete tabByChild.current[childId]
      setTab('buddy')
      actions.showToast(`家长端 ${parentIdleMinutes} 分钟无操作，已回到孩子端`)
    }
    const timer = window.setInterval(check, 15000)
    return () => {
      window.clearInterval(timer)
      events.forEach((event) => window.removeEventListener(event, mark))
    }
  }, [parentSurfaceOpen, parentIdleMinutes, actions.showToast])

  useEffect(() => {
    if (!displaySettings?.enabled || displayMode || parentOpen || pinOpen) return
    const check = () => {
      const now = Date.now()
      // 启动静默期内一律不抢屏：先让用户看到主窗口，之后按时间点/无操作规则照常进入看板
      if (now < bootGuardUntil) return
      if (now < snoozeUntil) return
      // 窗口已收起 / 最小化：不自动进入看板，更不能把后台窗口放出来打扰其他应用
      const windowVisible = document.visibilityState !== 'hidden'
      if (!windowVisible) return
      const runningTimerCount = visibleTimers(data, now).filter(
        (timer) => timer.status === 'running' && !isTimerEnded(timer, now)
      ).length
      // 游戏对局、进行中的专注计时属于主动任务，不被看板打断
      const activeTask = hasActiveTask({ gameOpen, runningTimerCount })
      if (activeTask) return
      const source = autoBoardEntrySource({
        display: displaySettings,
        now,
        windowVisible,
        // 应用不在前台（用户正在别的软件里操作）时 autoBoardEntrySource 直接返回 null，
        // 后续主进程还会再用 isFocused() 复核一次，防止判定与 IPC 之间用户切走
        windowFocused: document.hasFocus(),
        lastActiveAt: lastActivity.current,
        bootGuardUntil,
        snoozeUntil,
        activeTask
      })
      if (source) enterDisplay(source)
    }
    check()
    const timer = window.setInterval(check, 20000)
    return () => window.clearInterval(timer)
  }, [
    displaySettings,
    displayMode,
    parentOpen,
    pinOpen,
    snoozeUntil,
    bootGuardUntil,
    data,
    gameOpen,
    enterDisplay
  ])

  useEffect(() => {
    if (displayMode) void window.babyAPI?.enterDisplayMode(displaySourceRef.current)
  }, [displayMode])

  const exitDisplay = () => {
    setDisplayMode(false)
    setSnoozeUntil(Date.now() + 30 * 60 * 1000)
    void window.babyAPI?.exitDisplayMode()
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 'p') {
        event.preventDefault()
        setParentInitialTab(undefined)
        setPinOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (!activeChild) {
      setTab('buddy')
      setParentOpen(false)
      setPinOpen(false)
    }
  }, [activeChild])

  // Android 返回键：先关弹层，看板内不响应，其余情况最小化应用
  useEffect(() => {
    return onAndroidBack(() => {
      if (displayMode) return true
      if (pinOpen) {
        setPinOpen(false)
        setParentInitialTab(undefined)
        return true
      }
      if (parentOpen) {
        setParentOpen(false)
        return true
      }
      return false
    })
  }, [displayMode, pinOpen, parentOpen])

  const startHold = () => {
    setHolding(true)
    if (holdTimer.current) window.clearTimeout(holdTimer.current)
    holdTimer.current = window.setTimeout(() => {
      setHolding(false)
      setParentInitialTab(undefined)
      setPinOpen(true)
    }, 900)
  }

  const cancelHold = () => {
    setHolding(false)
    if (holdTimer.current) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }

  if (!ready || !data) {
    return (
      <div className="loading-screen" role="status" aria-live="polite">
        <div className="loading-brand">
          <div className="brand-logo big">🌱</div>
          <p>正在给宝贝准备小花园…</p>
        </div>
        <div className="loading-card card">
          <span className="skeleton skeleton-title" />
          <span className="skeleton skeleton-line" />
          <span className="skeleton skeleton-line short" />
          <div className="skeleton-grid">
            {[0, 1, 2].map((index) => (
              <span key={index} className="skeleton skeleton-tile" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  // 当前孩子的碎片状态决定用哪套主题；试穿到期由定时器驱动回退
  const fragmentState = (data.fragmentStates ?? []).find((item) => item?.childId === activeChild?.id)
  const activeThemeId = fragmentState ? effectiveThemeId(fragmentState, nowTick) : DEFAULT_THEME_ID
  const termMode: 'theme' | 'plain' = fragmentState?.termMode === 'plain' ? 'plain' : 'theme'

  if (!activeChild) {
    return (
      <div className="app-shell">
        <div className="bg-deco" aria-hidden="true">
          <span className="blob blob-a" />
          <span className="blob blob-b" />
          <span className="blob blob-c" />
        </div>
        <Onboarding />
        {toast && <div className="toast">{toast}</div>}
      </div>
    )
  }

  if (displayMode) {
    return <DisplayBoard onExit={exitDisplay} />
  }

  return (
    <div className={`app-shell ${tab === 'home' ? 'home-mode' : ''}`}>
      <ThemeProvider themeId={activeThemeId} enabled={!parentOpen} termMode={termMode}>
      <div className="bg-deco" aria-hidden="true">
        <span className="blob blob-a" />
        <span className="blob blob-b" />
        <span className="blob blob-c" />
      </div>

      <div className="app-stage">
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">
          <svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true">
            <path d="M24 28 V16" stroke="#6fb56a" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path d="M24 18 C18 18 13 14 12 8 C19 8 23 12 24 18Z" fill="#8fc96f" />
            <path d="M24 16 C28 10 34 8 37 9 C36 15 30 18 24 16Z" fill="#5ea855" />
            <path d="M15 30 h18 l-2.6 11 a3 3 0 0 1 -2.9 2.4 h-7 a3 3 0 0 1 -2.9 -2.4Z" fill="#fff" stroke="#d9c3a3" strokeWidth="1.8" />
          </svg>
        </div>
          <div>
            <h1>宝贝快长大</h1>
            <p>GrowBuddy</p>
          </div>
        </div>

        {/* AI 伙伴页与其它页同一个顶栏，只是补上勋章 / 零花钱 / 星能三资产 */}
        {tab === 'buddy' && <AssetHud />}

        <div className="child-switch" role="tablist" aria-label="切换孩子">
          {data.children.map((child) => (
            <button
              key={child.id}
              type="button"
              className={`child-chip ${child.id === activeChild.id ? 'active' : ''} tone-${child.color}`}
              onClick={() => {
                actions.switchChild(child.id)
              }}
              aria-pressed={child.id === activeChild.id}
            >
              <ChildAvatar child={child} className="child-avatar" />
              <span className="child-name">{child.name}</span>
            </button>
          ))}
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className={`parent-entry ${holding ? 'holding' : ''}`}
            onPointerDown={startHold}
            onPointerUp={cancelHold}
            onPointerLeave={cancelHold}
            onContextMenu={(e) => e.preventDefault()}
            title="长按 1 秒进入家长模式（Ctrl+Shift+P）"
          >
            <span className="parent-lock">🔒</span>
            <span>{holding ? '继续按住…' : '家长模式'}</span>
            <span className="hold-fill" />
          </button>
        </div>
      </header>

      <main className={`page page-${tab}`} key={tab}>
        {tab === 'buddy' && <BuddyHome onGoHome={() => setTab('home')} />}
        {tab === 'home' && (
          <KidHome
            onGoBadges={() => setTab('badges')}
            onGoRewards={() => setTab('rewards')}
            onGoWorks={() => setTab('works')}
            onGoGoals={() => setTab('goals')}
          />
        )}
        {tab === 'timers' && <TimerPage />}
        {tab === 'goals' && <GoalsPage />}
        {tab === 'epics' && <EpicsPage />}
        {tab === 'study' && <StudyPage mode="child" />}
        {tab === 'ledger' && <LedgerPage />}
        {tab === 'works' && <WorksGallery mode="child" />}
        {tab === 'badges' && <BadgeWall />}
        {tab === 'pets' && <PetsPage onGoShop={() => setTab('rewards')} />}
        {tab === 'rewards' && <RewardsPage />}
      </main>

      <TabBar tab={tab} onPick={setTab} />
      </div>

      <TimerDock />
      <RecorderDock />
      {/* 全局小芽：每个一级页面都在，只有一个实例；AI 伙伴首页本身就是小芽主页，不再重复悬浮 */}
      {tab !== 'buddy' && (
        <SproutCompanion
          page={tab}
          displayMode={displayMode}
          parentOpen={parentOpen}
          pinOpen={pinOpen}
          gameOpen={gameOpen}
          onNavigate={setTab}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
      <Celebration />
      {pinOpen && (
        <PinGate
          onSuccess={() => {
            setPinOpen(false)
            setParentOpen(true)
          }}
          onClose={() => {
            setPinOpen(false)
            setParentInitialTab(undefined)
          }}
        />
      )}
      {parentOpen && (
        <ParentPanel
          key={parentSession}
          initialTab={parentInitialTab}
          onClose={() => {
            setParentOpen(false)
            setParentInitialTab(undefined)
          }}
          onPreviewDisplay={() => {
            setParentOpen(false)
            setSnoozeUntil(0)
            enterDisplay('user')
          }}
        />
      )}
      </ThemeProvider>
    </div>
  )
}

/**
 * 底部导航：单独抽出来，是为了能在 ThemeProvider 内部取到主题术语。
 * 主题换了词（打卡→采集）后，导航会跟着变，家长端在 ParentPanel 里看不到这些词。
 */
function TabBar({ tab, onPick }: { tab: Tab; onPick: (tab: Tab) => void }) {
  const { t, theme } = useTheme()
  // 方块大陆换成手绘像素图标；其它主题仍用细线矢量图标
  const pixel = theme.id === 'block-world'
  return (
    <nav className="tabbar" aria-label="主导航">
      {TABS.map((item) => (
        <button
          key={item.key}
          type="button"
          data-testid={`tab-${item.key}`}
          className={`tab-item ${tab === item.key ? 'active' : ''}`}
          onClick={() => onPick(item.key)}
          aria-current={tab === item.key}
        >
          <span className="tab-icon" aria-hidden="true">
            {pixel && hasPixelIcon(item.icon) ? (
              <PixelIcon name={item.icon} size={24} />
            ) : (
              <Icon name={item.icon} size={19} />
            )}
          </span>
          <span className="tab-label">{item.term ? t(item.term) : item.label}</span>
        </button>
      ))}
    </nav>
  )
}
