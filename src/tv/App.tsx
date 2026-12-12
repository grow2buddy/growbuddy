import { useEffect, useState } from 'react'
import { sayHello, hasToken, ping } from './api'
import { NavRail } from './components/NavRail'
import { currentRoute, navigate, type RouteId } from './routes'
import { EpicScreen } from './screens/EpicScreen'
import { GalleryScreen } from './screens/GalleryScreen'
import { GrowthScreen } from './screens/GrowthScreen'
import { StudyScreen } from './screens/StudyScreen'
import { TodayScreen } from './screens/TodayScreen'
import { focusDefault, installSpatialNav, useBack } from './spatialNav'
import { fetchEpicPending } from './api'
import { usePolling } from './usePolling'

export function App() {
  const [route, setRoute] = useState<RouteId>(() => currentRoute())
  const [online, setOnline] = useState(true)
  const epic = usePolling(fetchEpicPending, 15_000)

  useEffect(() => installSpatialNav(), [])

  useEffect(() => {
    const onHashChange = (): void => {
      setRoute(currentRoute())
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    focusDefault()
  }, [route])

  useEffect(() => {
    // 首次加载主动上报一次：电脑端「连接电视」向导在等这个信号
    void sayHello().catch(() => undefined)
  }, [])

  useEffect(() => {
    let alive = true
    const check = async (): Promise<void> => {
      try {
        await ping()
        if (alive) setOnline(true)
      } catch {
        if (alive) setOnline(false)
      }
    }
    void check()
    const timer = window.setInterval(check, 10_000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [])

  useBack(() => {
    if (route === 'today') return false
    navigate('today')
    return true
  })

  if (!hasToken()) {
    return (
      <div className="tv-app">
        <div className="empty-state">
          <div className="empty-emoji">📺</div>
          <div className="empty-title">电视还没有连接电脑</div>
          <div className="empty-text">
            请在电脑上打开「宝贝快长大」→ 家长中心 → 设置 → 智能家居 → 家庭电视大屏，
            点击「连接电视」，按提示完成安装后会自动打开这个页面。
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="tv-app">

      <NavRail route={route} pending={epic.data?.items.length ?? 0} online={online} />
      <main className="tv-main">
        {!online ? <div className="offline-strip">连接中断，正在自动重试…</div> : null}
        {route === 'today' ? <TodayScreen /> : null}
        {route === 'study' ? <StudyScreen /> : null}
        {route === 'growth' ? <GrowthScreen /> : null}
        {route === 'epic' ? <EpicScreen /> : null}
        {route === 'gallery' ? <GalleryScreen /> : null}
        <footer className="hint-bar">
          <span className="hint-key">← → ↑ ↓</span>
          移动
          <span className="hint-key">OK</span>
          确认
          <span className="hint-key">返回</span>
          上一层
        </footer>
      </main>
    </div>
  )
}
