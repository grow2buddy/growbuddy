import { useEffect, useLayoutEffect, useState } from 'react'
import TabBar, { type TabKey } from './components/TabBar'
import EmptyState from './components/EmptyState'
import HomeScreen from './screens/HomeScreen'
import BuddyScreen from './screens/BuddyScreen'
import HabitsScreen from './screens/HabitsScreen'
import WorksScreen from './screens/WorksScreen'
import StudyScreen from './screens/StudyScreen'
import LedgerScreen from './screens/LedgerScreen'
import BadgesScreen from './screens/BadgesScreen'
import PetsScreen from './screens/PetsScreen'
import FeedScreen from './screens/FeedScreen'
import SettingsScreen from './screens/SettingsScreen'
import PairScreen from './screens/PairScreen'
import PoemScreen from './screens/PoemScreen'
import ScreenTimeWatcher from './components/ScreenTimeWatcher'
import ErrorBoundary from './components/ErrorBoundary'
import SproutCompanion from './components/SproutCompanion'
import MoreSheet from './components/MoreSheet'
import Skeleton from './components/Skeleton'
import type { SproutPage } from '@shared/sprout'
import { syncEngine, useMobileStore } from './lib/store'
import { installVoiceHeardSink } from './lib/voiceSink'
import { onAppResume, onSystemBack, setupNative } from './lib/native'
import {
  applyMobileTheme,
  loadMobileTheme,
  saveMobileTheme,
  type MobileThemeId
} from './lib/theme'

function Splash({ text }: { text: string }) {
  return (
    <div className="splash" role="status" aria-live="polite">
      <span className="splash-logo" aria-hidden="true">
        🌱
      </span>
      <p>{text}</p>
    </div>
  )
}

/** 手机端的页签 → 小芽认识的页面；习惯、动态与设置没有独立的芽台词 */
const SPROUT_PAGE_OF: Record<TabKey, SproutPage> = {
  buddy: 'buddy',
  home: 'home',
  habits: 'home',
  works: 'works',
  study: 'study',
  ledger: 'ledger',
  badges: 'badges',
  feed: 'home',
  settings: 'home',
  pets: 'home'
}

export default function App() {
  const state = useMobileStore()
  const [tab, setTab] = useState<TabKey>('buddy')
  const [poemOpen, setPoemOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [workPrefill, setWorkPrefill] = useState<string | null>(null)
  const [theme, setTheme] = useState<MobileThemeId>(() => loadMobileTheme())

  useLayoutEffect(() => {
    applyMobileTheme(theme)
  }, [theme])

  const changeTheme = (next: MobileThemeId) => {
    setTheme(next)
    saveMobileTheme(next)
  }

  useEffect(() => {
    void setupNative()
    void syncEngine.start()
    return () => syncEngine.stop()
  }, [])

  // 播放器播过的台词落到本机孩子的 voice_heard，再随 voice.heard 同步给电脑
  useEffect(() => installVoiceHeardSink(), [])

  useEffect(() => onAppResume(() => void syncEngine.sync()), [])

  useEffect(
    () =>
      onSystemBack(() => {
        if (moreOpen) {
          setMoreOpen(false)
          return true
        }
        if (poemOpen) {
          setPoemOpen(false)
          return true
        }
        if (tab !== 'buddy') {
          setTab('buddy')
          return true
        }
        return false
      }),
    [tab, poemOpen, moreOpen]
  )

  if (!state.ready) return <Splash text="正在打开小花园…" />
  if (!state.config?.deviceToken) return <PairScreen />

  // 首屏加载与空态互斥：还没失败过就先给骨架，只有确实拉不到数据时才出「重新同步」空态。
  // 骨架必须先于空态判断，否则冷启动永远走不到。
  if (!state.parts && (state.syncing || (!state.error && !state.lastSyncAt))) {
    return (
      <div className="app-shell">
        <main className="app-main">
          <div className="screen pets-screen" role="status" aria-busy="true" aria-label="正在同步">
            <p className="screen-kicker">正在同步</p>
            <Skeleton rows={6} />
          </div>
        </main>
      </div>
    )
  }

  if (!state.parts) {
    return (
      <div className="screen">
        <EmptyState
          emoji="📡"
          title="还没有同步到数据"
          hint="请确认电脑已开机并联网，然后点击下方重新同步"
        />
        <div className="center">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void syncEngine.sync()}
            disabled={state.syncing}
          >
            {state.syncing ? '正在连接…' : '重新同步'}
          </button>
        </div>
        {state.error && <p className="banner warn">{state.error}</p>}
      </div>
    )
  }

  return (
    <div className="app-shell">
      <ScreenTimeWatcher />
      <div className="bg-deco" aria-hidden="true">
        <span className="blob blob-a" />
        <span className="blob blob-b" />
      </div>
      <main className="app-main" key={tab}>
        <ErrorBoundary>
          {tab === 'buddy' && <BuddyScreen onGoHome={() => setTab('home')} />}
          {tab === 'home' && (
            <HomeScreen
              onOpenWorks={(activityId) => {
                setWorkPrefill(activityId)
                setTab('works')
              }}
              onOpenFeed={() => setTab('feed')}
              onOpenPoem={() => setPoemOpen(true)}
            />
          )}
          {tab === 'habits' && <HabitsScreen />}
          {tab === 'works' && (
            <WorksScreen
              initialActivityId={workPrefill}
              onConsumedInitial={() => setWorkPrefill(null)}
            />
          )}
          {tab === 'study' && <StudyScreen />}
          {tab === 'ledger' && <LedgerScreen />}
          {tab === 'badges' && <BadgesScreen />}
          {tab === 'pets' && <PetsScreen onOpenBadges={() => setTab('badges')} />}
          {tab === 'feed' && <FeedScreen />}
          {tab === 'settings' && <SettingsScreen theme={theme} onThemeChange={changeTheme} />}
        </ErrorBoundary>
      </main>
      <TabBar
        tab={tab}
        moreOpen={moreOpen}
        onChange={setTab}
        onMore={() => setMoreOpen((open) => !open)}
      />
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} onSelect={setTab} />
      <SproutCompanion
        page={SPROUT_PAGE_OF[tab]}
        hidden={tab === 'buddy' || tab === 'settings' || tab === 'pets' || poemOpen || moreOpen}
        onNavigate={(target) => {
          const next = (Object.keys(SPROUT_PAGE_OF) as TabKey[]).find(
            (key) => SPROUT_PAGE_OF[key] === target
          )
          if (next) setTab(next)
        }}
      />
      {poemOpen ? <PoemScreen onClose={() => setPoemOpen(false)} /> : null}
    </div>
  )
}
