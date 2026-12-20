import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from './store'
import KidHome from './components/KidHome'
import TodayPage from './components/TodayPage'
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
import type { TermKey } from '@shared/theme'
import type { DisplayEntrySource } from '@shared/types'

type Tab = 'today' | 'home' | 'timers' | 'goals' | 'epics' | 'study' | 'ledger' | 'works' | 'badges' | 'pets' | 'rewards'
type TabBarItem = Tab | 'more'
type ParentTab = import('./components/parent/types').PanelTab

/** 启动后的静默期：刚打开程序先给用户看主窗口，不要立刻抢屏切到成长看板 */
const BOOT_BOARD_GRACE_MS = 3 * 60 * 1000
/** 开机静默自启（--hidden）再额外延长一点缓冲，避免一开机就弹看板 */
const HIDDEN_LAUNCH_GRACE_MS = 2 * 60 * 1000

/** 底栏 5 格：首页/今日、打卡、零花钱、宠物、更多；其余入口收进「更多」 */
const TABS: { key: TabBarItem; label: string; icon: IconName; term?: TermKey }[] = [
  { key: 'today', label: '首页', icon: 'home' },
  { key: 'home', label: '打卡', icon: 'checkCircle', term: 'checkin' },
  { key: 'ledger', label: '零花钱', icon: 'wallet', term: 'pocketMoney' },
  { key: 'pets', label: '宠物', icon: 'paw', term: 'pet' },
  { key: 'more', label: '更多', icon: 'news' }
]

/** 更多面板：保持现有 IA 全量可达，不删功能 */
const MORE_TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'study', label: '学习', icon: 'book' },
  { key: 'timers', label: '计时', icon: 'timer' },
  { key: 'goals', label: '目标', icon: 'target' },
  { key: 'epics', label: '史诗', icon: 'map' },
  { key: 'works', label: '作品', icon: 'image' },
  { key: 'badges', label: '勋章', icon: 'medal' },
  { key: 'rewards', label: '商店', icon: 'cart' }
]

export default function App() {
  const { data, ready, activeChild, toast, actions, gameOpen } = useApp()
  const [tab, setTab] = useState<Tab>('today')
  const [moreOpen, setMoreOpen] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [parentOpen, setParentOpen] = useState(false)
  const [parentInitialTab, setParentInitialTab] = useState<ParentTab | undefined>(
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
      // 闲置退出等于把孩子一个人留在屏幕前：一律回到孩子的首页（时间、零钱、今天要做的事），
      // 不把家长刚才看的那一页（记账、作品、设备之类）留给孩子
      const childId = activeChildRef.current?.id
      if (childId) delete tabByChild.current[childId]
      setTab('home')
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
      setTab('home')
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
  const activeThemeId = fragmentState ? effectiveThemeId(fragmentState, nowTick) : 'default'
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

      <header className="topbar">
        <div className="brand">
          <div className="brand-logo">🌱</div>
          <div>
            <h1>宝贝快长大</h1>
            <p>每天一点点，长大一大步</p>
          </div>
        </div>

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
        {tab === 'today' && (
          <TodayPage
            onGoCheckin={() => setTab('home')}
            onGoLedger={() => setTab('ledger')}
            onGoPets={() => setTab('pets')}
            onGoBadges={() => setTab('badges')}
          />
        )}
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

      <TabBar
        tab={moreOpen ? 'more' : tab}
        onPick={(next) => {
          if (next === 'more') {
            setMoreOpen(true)
            return
          }
          setMoreOpen(false)
          setTab(next)
        }}
      />
      {moreOpen && (
        <MorePanel
          onPick={(next) => {
            setMoreOpen(false)
            setTab(next)
          }}
          onOpenParent={() => {
            setMoreOpen(false)
            setParentInitialTab(undefined)
            setPinOpen(true)
          }}
          onOpenGrowth={() => {
            setMoreOpen(false)
            setParentInitialTab('growth')
            setPinOpen(true)
          }}
          onOpenSettings={() => {
            setMoreOpen(false)
            setParentInitialTab('settings')
            setPinOpen(true)
          }}
          onClose={() => setMoreOpen(false)}
        />
      )}

      <TimerDock />
      <RecorderDock />
      {/* 全局小芽：每个一级页面都在，只有一个实例 */}
      <SproutCompanion
        page={tab}
        displayMode={displayMode}
        parentOpen={parentOpen}
        pinOpen={pinOpen}
        gameOpen={gameOpen}
        onNavigate={setTab}
      />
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
function TabBar({ tab, onPick }: { tab: TabBarItem; onPick: (tab: TabBarItem) => void }) {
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

/** 更多面板：底栏只留 5 格后，其余入口全部在这里保持可达 */
function MorePanel({
  onPick,
  onOpenParent,
  onOpenGrowth,
  onOpenSettings,
  onClose
}: {
  onPick: (tab: Tab) => void
  onOpenParent: () => void
  onOpenGrowth: () => void
  onOpenSettings: () => void
  onClose: () => void
}) {
  return (
    <div className="more-backdrop" onMouseDown={onClose}>
      <section
        className="more-panel card"
        aria-label="更多功能"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="more-panel-head">
          <strong>更多</strong>
          <button type="button" className="icon-btn" aria-label="关闭更多" onClick={onClose}>
            ✕
          </button>
        </header>
        <div className="more-grid">
          {MORE_TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              className="more-item"
              data-testid={`more-${item.key}`}
              onClick={() => onPick(item.key)}
            >
              <Icon name={item.icon} size={22} />
              <span>{item.label}</span>
            </button>
          ))}
          <button type="button" className="more-item" onClick={onOpenGrowth}>
            <Icon name="growth" size={22} />
            <span>成长</span>
          </button>
          <button type="button" className="more-item" onClick={onOpenSettings}>
            <Icon name="settings" size={22} />
            <span>设置</span>
          </button>
          <button type="button" className="more-item" onClick={onOpenParent}>
            <Icon name="child" size={22} />
            <span>家长中心</span>
          </button>
        </div>
        <p className="more-hint">成长、设置与家长中心需要家长 PIN。</p>
      </section>
    </div>
  )
}
