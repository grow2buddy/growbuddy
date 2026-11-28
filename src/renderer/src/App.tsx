import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from './store'
import KidHome from './components/KidHome'
import BadgeWall from './components/BadgeWall'
import RewardsPage from './components/RewardsPage'
import PetsPage from './components/PetsPage'
import WorksGallery from './components/WorksGallery'
import GoalsPage from './components/GoalsPage'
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
import TimerPage from './components/TimerPage'
import MobileSyncModal from './components/MobileSyncModal'
import { shouldShowBoard } from './lib/display'
import { isAndroid, onAndroidBack } from './lib/native'
import { useMobileLink } from './lib/mobilelink/useMobileLink'
import { useAssistantEngine } from './lib/assistant/useAssistantEngine'
import { Icon, type IconName } from './components/Icon'

type Tab = 'home' | 'timers' | 'goals' | 'epics' | 'ledger' | 'works' | 'badges' | 'pets' | 'rewards'

const TABS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'home', label: '打卡', icon: 'home' },
  { key: 'timers', label: '计时', icon: 'timer' },
  { key: 'goals', label: '目标', icon: 'target' },
  { key: 'epics', label: '史诗', icon: 'map' },
  { key: 'ledger', label: '记账', icon: 'wallet' },
  { key: 'works', label: '作品', icon: 'image' },
  { key: 'badges', label: '勋章', icon: 'medal' },
  { key: 'pets', label: '养成', icon: 'paw' },
  { key: 'rewards', label: '商店', icon: 'cart' }
]

export default function App() {
  const { data, ready, activeChild, toast, actions } = useApp()
  const [tab, setTab] = useState<Tab>('home')
  const [pinOpen, setPinOpen] = useState(false)
  const [parentOpen, setParentOpen] = useState(false)
  const [parentInitialTab, setParentInitialTab] = useState<'assistant' | undefined>(undefined)
  const [parentSession, setParentSession] = useState(0)
  const [holding, setHolding] = useState(false)
  const holdTimer = useRef<number | null>(null)
  const [displayMode, setDisplayMode] = useState(false)
  const [syncOpen, setSyncOpen] = useState(false)
  const [snoozeUntil, setSnoozeUntil] = useState(0)
  const lastActivity = useRef(Date.now())
  const [bootGuardUntil, setBootGuardUntil] = useState(0)
  const activeChildRef = useRef(activeChild)
  const link = useMobileLink()

  useEffect(() => {
    activeChildRef.current = activeChild
  }, [activeChild])

  const openAssistant = useCallback(() => {
    setDisplayMode(false)
    setParentOpen(false)
    setParentInitialTab('assistant')
    setParentSession((value) => value + 1)
    setPinOpen(true)
  }, [])

  useAssistantEngine({ onOpenAssistant: openAssistant })

  useEffect(() => {
    const api = window.babyAPI
    if (!api) return
    let alive = true
    api
      .isHiddenLaunch()
      .then((hidden) => {
        // 开机静默启动先给 2 分钟缓冲，避免一开机就弹看板；之后展示设置照常生效
        if (alive && hidden) setBootGuardUntil(Date.now() + 2 * 60 * 1000)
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
      setDisplayMode(true)
    })
  }, [])

  useEffect(() => {
    return window.babyAPI?.onAutoLaunchChanged?.((enabled) => {
      actions.updateSettings({ autoLaunch: enabled })
    })
  }, [actions])

  useEffect(() => {
    const mark = () => {
      lastActivity.current = Date.now()
    }
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'pointermove', 'keydown', 'wheel']
    events.forEach((event) => window.addEventListener(event, mark, { passive: true }))
    return () => events.forEach((event) => window.removeEventListener(event, mark))
  }, [])

  const displaySettings = data?.settings.display

  useEffect(() => {
    if (!displaySettings?.enabled || displayMode || parentOpen || pinOpen) return
    const check = () => {
      if (Date.now() < bootGuardUntil) return
      if (Date.now() < snoozeUntil) return
      if (shouldShowBoard(displaySettings)) {
        setDisplayMode(true)
        return
      }
      if (
        displaySettings.idleMinutes > 0 &&
        Date.now() - lastActivity.current >= displaySettings.idleMinutes * 60000
      ) {
        setDisplayMode(true)
      }
    }
    check()
    const timer = window.setInterval(check, 20000)
    return () => window.clearInterval(timer)
  }, [displaySettings, displayMode, parentOpen, pinOpen, snoozeUntil, bootGuardUntil])

  useEffect(() => {
    if (displayMode) void window.babyAPI?.enterDisplayMode()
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
      if (syncOpen) {
        setSyncOpen(false)
        return true
      }
      return false
    })
  }, [displayMode, pinOpen, parentOpen, syncOpen])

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
    <div className="app-shell">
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
                setTab('home')
              }}
              aria-pressed={child.id === activeChild.id}
            >
              <ChildAvatar child={child} className="child-avatar" />
              <span className="child-name">{child.name}</span>
            </button>
          ))}
        </div>

        <div className="topbar-actions">
          {isAndroid() && (
            <button
              type="button"
              className={`mobile-sync-chip ${!link.paired ? 'unpaired' : link.status}`}
              onClick={() => setSyncOpen(true)}
              aria-label="手机与电脑同步"
            >
              <span className="mobile-sync-icon" aria-hidden="true">
                {!link.paired ? '🔗' : link.status === 'syncing' ? <i className="sync-spinner" /> : link.status === 'offline' ? '📴' : '✓'}
              </span>
              <span className="mobile-sync-text">
                {!link.paired
                  ? '连接电脑'
                  : link.status === 'syncing'
                    ? '同步中'
                    : link.status === 'offline'
                      ? '离线'
                      : '已连接'}
              </span>
              {link.pending > 0 && <span className="mobile-sync-badge">{link.pending > 99 ? '99+' : link.pending}</span>}
            </button>
          )}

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

      <main className="page" key={tab}>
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
        {tab === 'ledger' && <LedgerPage />}
        {tab === 'works' && <WorksGallery mode="child" />}
        {tab === 'badges' && <BadgeWall />}
        {tab === 'pets' && <PetsPage />}
        {tab === 'rewards' && <RewardsPage />}
      </main>

      <nav className="tabbar" aria-label="主导航">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            data-testid={`tab-${item.key}`}
            className={`tab-item ${tab === item.key ? 'active' : ''}`}
            onClick={() => setTab(item.key)}
            aria-current={tab === item.key}
          >
            <span className="tab-icon" aria-hidden="true">
              <Icon name={item.icon} size={19} />
            </span>
            <span className="tab-label">{item.label}</span>
          </button>
        ))}
      </nav>

      <TimerDock />
      <RecorderDock />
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
            setDisplayMode(true)
          }}
        />
      )}
      {syncOpen && <MobileSyncModal onClose={() => setSyncOpen(false)} />}
    </div>
  )
}
