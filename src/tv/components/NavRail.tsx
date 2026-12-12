import { useEffect, useState } from 'react'
import { navigate, ROUTES, type RouteId } from '../routes'

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

export function NavRail({
  route,
  pending,
  online
}: {
  route: RouteId
  pending: number
  online: boolean
}) {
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
      <div className="rail-live">
        <i className={online ? 'is-online' : ''} />
        <span>{online ? '家庭频道直播中' : '正在连接电脑'}</span>
      </div>
      <nav className="nav-list" aria-label="电视频道">
        {ROUTES.map((item) => (
          <button
            key={item.id}
            type="button"
            data-focusable
            data-focus-default={item.id === route ? 'true' : undefined}
            className={`nav-item${item.id === route ? ' is-active' : ''}${item.id === 'epic' && pending > 0 ? ' has-badge' : ''}`}
            onClick={() => navigate(item.id)}
          >
            <span className="nav-emoji">{item.emoji}</span>
            <span className="nav-copy">
              <span className="nav-label">{item.label}</span>
              <span className="nav-hint">{item.hint}</span>
            </span>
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
        <div className="rail-tip">用遥控器方向键切换频道</div>
      </div>
    </aside>
  )
}
