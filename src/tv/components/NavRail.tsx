import { useEffect, useState } from 'react'
import { navigate, ROUTES, type RouteId } from '../routes'

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

export function NavRail({ route, pending }: { route: RouteId; pending: number }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 20_000)
    return () => window.clearInterval(timer)
  }, [])
  const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  return (
    <aside className="nav-rail">
      <div className="brand">
        <span className="brand-logo">🌱</span>
        <span className="brand-text">
          <span className="brand-name">宝贝快长大</span>
          <span className="brand-sub">家庭成长电视台</span>
        </span>
      </div>
      <nav className="nav-list">
        {ROUTES.map((item) => (
          <button
            key={item.id}
            type="button"
            data-focusable
            className={`nav-item${item.id === route ? ' is-active' : ''}`}
            onClick={() => navigate(item.id)}
          >
            <span className="nav-emoji">{item.emoji}</span>
            <span className="nav-label">{item.label}</span>
            {item.id === 'epic' && pending > 0 ? (
              <span className="nav-badge">{pending > 9 ? '9+' : pending}</span>
            ) : null}
          </button>
        ))}
      </nav>
      <div className="rail-foot">
        <div className="rail-clock">{clock}</div>
        <div className="rail-date">
          {now.getMonth() + 1}月{now.getDate()}日 {WEEKDAYS[now.getDay()]}
        </div>
      </div>
    </aside>
  )
}
