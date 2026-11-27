import { useApp } from '../store'
import { formatCN, todayKey } from '../lib/date'

const TABS = [
  { icon: '🏡', label: '打卡' },
  { icon: '⏱️', label: '计时' },
  { icon: '🎯', label: '目标' },
  { icon: '🗺️', label: '史诗' },
  { icon: '💰', label: '记账' },
  { icon: '🖼️', label: '作品' },
  { icon: '🏅', label: '勋章' },
  { icon: '🛒', label: '商店' }
]

/** 设置页里的手机端布局预览：按手机竖屏比例展示主要界面元素 */
export default function MobileUiPreview() {
  const { data, activeChild } = useApp()
  if (!data || !activeChild) return null

  const today = todayKey()
  const doneIds = new Set(
    data.checkins
      .filter((checkin) => checkin.childId === activeChild.id && checkin.date === today)
      .map((checkin) => checkin.activityId)
  )
  const activities = data.activities.slice(0, 3)
  const done = activities.filter((activity) => doneIds.has(activity.id)).length
  const percent = activities.length ? Math.round((done / activities.length) * 100) : 0

  return (
    <div className="settings-card mobile-preview-card">
      <div className="settings-card-head">
        <h4>📱 手机端预览</h4>
        <span className="settings-badge">竖屏 390 × 780</span>
      </div>
      <p className="hint">
        手机和平板使用同一套界面，下面是按手机竖屏比例生成的布局预览，展示的是当前孩子的真实打卡状态。
      </p>

      <div className="phone-shell">
        <div className="phone-frame">
          <span className="phone-notch" aria-hidden="true" />
          <div className="phone-screen">
            <div className="phone-status">
              <span>9:41</span>
              <span className="phone-status-right">📶 🔋</span>
            </div>

            <div className="phone-topbar">
              <div className="phone-child">
                <span className="phone-avatar">{activeChild.avatar || '🐻'}</span>
                <div>
                  <strong>{activeChild.name}</strong>
                  <small>今天也要加油呀</small>
                </div>
              </div>
              <span className="mobile-sync-chip idle phone-chip" title="已连接电脑">
                <i className="mobile-sync-icon" aria-hidden="true">
                  ☁️
                </i>
              </span>
            </div>

            <div className="phone-body">
              <div className="phone-hero">
                <div className="phone-hero-head">
                  <strong>今日打卡</strong>
                  <span>{done}/{activities.length}</span>
                </div>
                <small>{formatCN(today)} · 已完成 {percent}%</small>
                <div className="phone-progress">
                  <span style={{ width: `${percent}%` }} />
                </div>
              </div>

              <div className="phone-activities">
                {activities.map((activity) => {
                  const finished = doneIds.has(activity.id)
                  return (
                    <div key={activity.id} className={`phone-activity ${finished ? 'done' : ''}`}>
                      <span className="phone-act-emoji">{activity.emoji}</span>
                      <div className="phone-act-text">
                        <strong>{activity.name}</strong>
                        <small>{finished ? '已完成' : '点一下完成打卡'}</small>
                      </div>
                      <span className="phone-check">{finished ? '✓' : '○'}</span>
                    </div>
                  )
                })}
                {activities.length === 0 && <p className="phone-empty">还没有打卡项目</p>}
              </div>
            </div>

            <nav className="phone-tabbar" aria-label="手机端底部导航预览">
              {TABS.map((tab, index) => (
                <span key={tab.label} className={`phone-tab ${index === 0 ? 'active' : ''}`}>
                  <i aria-hidden="true">{tab.icon}</i>
                  <em>{tab.label}</em>
                </span>
              ))}
            </nav>
          </div>
        </div>
      </div>

      <p className="hint mobile-preview-note">
        预览只展示主要元素；真机上可以滚动、拍照上传作品，并支持全部功能。
      </p>
    </div>
  )
}
