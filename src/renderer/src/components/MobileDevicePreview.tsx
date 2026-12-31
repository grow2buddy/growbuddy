import { useMemo, useState } from 'react'
import type { Activity, LedgerEntry } from '@shared/types'
import { useApp } from '../store'
import { activityAppliesToChild } from '@shared/activityScope'
import { formatCN, todayKey } from '../lib/date'

type Mode = 'phone' | 'tablet'

const TABS = [
  { icon: '🏡', label: '首页' },
  { icon: '🖼️', label: '作品' },
  { icon: '💰', label: '记账' },
  { icon: '✨', label: '动态' },
  { icon: '⚙️', label: '设置' }
]

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

function formatMoneyCents(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const yuan = Math.abs(cents) / 100
  return `${sign}¥${yuan.toFixed(2).replace(/\.00$/, '')}`
}

/** SVG 进度环：value 0~1 */
function Ring({ value }: { value: number }) {
  const size = 84
  const stroke = 9
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(1, value))
  const offset = circumference * (1 - clamped)
  const pct = Math.round(clamped * 100)
  return (
    <svg className="mpv-ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#ff7a45"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset 0.5s ease' }}
      />
      <text x="50%" y="46%" textAnchor="middle" className="mpv-ring-num">
        {pct}%
      </text>
    </svg>
  )
}

export default function MobileDevicePreview() {
  const { data, activeChild } = useApp()
  const [mode, setMode] = useState<Mode>('phone')

  const today = todayKey()

  const { activities, doneIds, doneCount, total, ratio, recent } = useMemo(() => {
    if (!data || !activeChild) {
      return {
        activities: [] as Activity[],
        doneIds: new Set<string>(),
        doneCount: 0,
        total: 0,
        ratio: 0,
        recent: [] as { id: string; emoji: string; text: string; time: string }[]
      }
    }
    const list = data.activities.filter(
      (a) => !a.archived && activityAppliesToChild(a, activeChild.id)
    )
    const done = new Set(
      data.checkins
        .filter((c) => c.childId === activeChild.id && c.date === today)
        .map((c) => c.activityId)
    )
    const doneCount = list.filter((a) => done.has(a.id)).length
    const activityById = new Map(list.map((a) => [a.id, a]))
    const checkinItems = data.checkins
      .filter((c) => c.childId === activeChild.id)
      .map((c) => ({
        id: c.id,
        at: c.at,
        emoji: c.repair ? '🩹' : activityById.get(c.activityId)?.emoji ?? '✅',
        text: c.repair
          ? `补签 · 连续打卡${c.note ? ` · ${c.note}` : ''}`
          : `${activityById.get(c.activityId)?.name ?? '打卡'}${c.note ? ` · ${c.note}` : ''}`
      }))
    const ledgerItems: { id: string; at: string; emoji: string; text: string }[] = (
      data.ledger ?? []
    )
      .filter((e: LedgerEntry) => e.childId === activeChild.id)
      .map((e) => ({
        id: e.id,
        at: e.at,
        emoji: e.direction === 'income' ? '💰' : '🧾',
        text: `${e.note} ${e.direction === 'income' ? '+' : '-'}${formatMoneyCents(e.amount)}`
      }))
    const recent = [...checkinItems, ...ledgerItems]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 4)
      .map((item) => ({
        id: item.id,
        emoji: item.emoji,
        text: item.text,
        time: new Date(item.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
      }))
    return {
      activities: list,
      doneIds: done,
      doneCount,
      total: list.length,
      ratio: list.length ? doneCount / list.length : 0,
      recent
    }
  }, [data, activeChild, today])

  if (!data || !activeChild) return null

  const todayMessage =
    total === 0
      ? '电脑上还没有打卡项目，请家长在家长中心添加。'
      : doneCount === total
        ? '今天全部完成啦，给自己一个拥抱！'
        : ratio > 0
          ? '继续保持，快完成啦'
          : '从第一件小事开始吧'

  const shownActivities = activities.slice(0, mode === 'tablet' ? 6 : 5)

  return (
    <div className="settings-card mobile-preview-card" id="set-mobile-preview">
      <div className="settings-card-head">
        <h4>手机 / 平板端预览</h4>
        <div className="mpv-toggle" role="tablist" aria-label="预览设备类型">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'phone'}
            className={mode === 'phone' ? 'active' : ''}
            onClick={() => setMode('phone')}
          >
            手机
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'tablet'}
            className={mode === 'tablet' ? 'active' : ''}
            onClick={() => setMode('tablet')}
          >
            平板
          </button>
        </div>
      </div>
      <p className="hint">
        下面按{mode === 'phone' ? '手机竖屏' : '平板横屏'}比例生成的界面预览，展示的是当前孩子「{activeChild.name}
        」的真实打卡状态；真机上可以滚动、拍照上传作品并使用全部功能。
      </p>

      <div className="mpv-shell">
        <div className={`mpv-frame ${mode}`}>
          {mode === 'phone' && <span className="mpv-notch" aria-hidden="true" />}
          <div className="mpv-screen">
            <div className="mpv-statusbar">
              <span>9:41</span>
              <span className="mpv-status-right">📶 🔋</span>
            </div>

            <div className="mpv-topbar">
              <div className="mpv-child">
                <span className="mpv-avatar" aria-hidden="true">
                  {activeChild.avatar || '🐻'}
                </span>
                <div>
                  <strong>{activeChild.name}的小花园</strong>
                  <small>{greeting()}，今天也要加油</small>
                </div>
              </div>
              <span className="mpv-chip" title="已连接电脑">
                ☁️
              </span>
            </div>

            {mode === 'phone' ? (
              <div className="mpv-body phone">
                <div className="mpv-today">
                  <Ring value={ratio} />
                  <div className="mpv-today-text">
                    <span className="mpv-today-tag">今日打卡</span>
                    <strong>{doneCount}/{total}</strong>
                    <p>{todayMessage}</p>
                  </div>
                  <span className="mpv-today-deco" aria-hidden="true">
                    🌿
                  </span>
                </div>

                <div className="mpv-section">
                  <div className="mpv-section-head">
                    <h5>今天要做的</h5>
                    <span>点一下完成</span>
                  </div>
                  <div className="mpv-activity-list">
                    {shownActivities.map((activity) => {
                      const finished = doneIds.has(activity.id)
                      return (
                        <div key={activity.id} className={`mpv-activity row ${finished ? 'done' : ''}`}>
                          <span className="mpv-act-emoji">{activity.emoji}</span>
                          <div className="mpv-act-text">
                            <strong>{activity.name}</strong>
                            <small>{finished ? '已完成' : '点一下完成打卡'}</small>
                          </div>
                          <span className={`mpv-check ${finished ? 'on' : ''}`}>{finished ? '✓' : '○'}</span>
                        </div>
                      )
                    })}
                    {shownActivities.length === 0 && <p className="mpv-empty">还没有打卡项目</p>}
                  </div>
                </div>

                <div className="mpv-section">
                  <div className="mpv-section-head">
                    <h5>最近动态</h5>
                  </div>
                  <ul className="mpv-recent">
                    {recent.slice(0, 3).map((item) => (
                      <li key={item.id}>
                        <span className="mpv-recent-emoji">{item.emoji}</span>
                        <div>
                          <strong>{item.text}</strong>
                          <small>{item.time}</small>
                        </div>
                      </li>
                    ))}
                    {recent.length === 0 && <li className="mpv-empty">今天还没有动态</li>}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="mpv-body tablet">
                <div className="mpv-main">
                  <div className="mpv-today">
                    <Ring value={ratio} />
                    <div className="mpv-today-text">
                      <span className="mpv-today-tag">今日打卡</span>
                      <strong>
                        {doneCount}/{total}
                      </strong>
                      <p>{todayMessage}</p>
                    </div>
                    <span className="mpv-today-deco" aria-hidden="true">
                      🌿
                    </span>
                  </div>

                  <div className="mpv-section">
                    <div className="mpv-section-head">
                      <h5>今天要做的</h5>
                      <span>点一下完成</span>
                    </div>
                    <div className="mpv-activity-grid">
                      {shownActivities.map((activity) => {
                        const finished = doneIds.has(activity.id)
                        return (
                          <div
                            key={activity.id}
                            className={`mpv-activity tile ${finished ? 'done' : ''}`}
                          >
                            <span className="mpv-act-emoji">{activity.emoji}</span>
                            <strong>{activity.name}</strong>
                            <small>{finished ? '已完成' : '未完成'}</small>
                          </div>
                        )
                      })}
                      {shownActivities.length === 0 && <p className="mpv-empty">还没有打卡项目</p>}
                    </div>
                  </div>
                </div>

                <aside className="mpv-side">
                  <div className="mpv-side-block">
                    <h5>切换孩子</h5>
                    <div className="mpv-child-chips">
                      {data.children.map((child) => (
                        <span
                          key={child.id}
                          className={`mpv-child-chip ${child.id === activeChild.id ? 'active' : ''}`}
                        >
                          {child.avatar} {child.name}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="mpv-side-block">
                    <h5>最近动态</h5>
                    <ul className="mpv-recent">
                      {recent.map((item) => (
                        <li key={item.id}>
                          <span className="mpv-recent-emoji">{item.emoji}</span>
                          <div>
                            <strong>{item.text}</strong>
                            <small>{item.time}</small>
                          </div>
                        </li>
                      ))}
                      {recent.length === 0 && <li className="mpv-empty">今天还没有动态</li>}
                    </ul>
                  </div>
                </aside>
              </div>
            )}

            <nav className="mpv-tabbar" aria-label="手机端底部导航预览">
              {TABS.map((tab, index) => (
                <span key={tab.label} className={`mpv-tab ${index === 0 ? 'active' : ''}`}>
                  <i aria-hidden="true">{tab.icon}</i>
                  <em>{tab.label}</em>
                </span>
              ))}
            </nav>
          </div>
        </div>
      </div>

      <p className="hint mobile-preview-note">
        手机为竖屏单列、平板为横屏三列布局；预览展示主要元素，真实界面以安装包为准（{formatCN(today)}）。
      </p>
    </div>
  )
}
