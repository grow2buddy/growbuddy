import type { CSSProperties, ReactNode } from 'react'

export type TabKey =
  | 'home'
  | 'habits'
  | 'works'
  | 'study'
  | 'ledger'
  | 'badges'
  | 'feed'
  | 'settings'

interface TabItem {
  key: TabKey
  label: string
  icon: ReactNode
}

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d={path} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

const TABS: TabItem[] = [
  {
    key: 'home',
    label: '首页',
    icon: <Icon path="M4 11.2 12 4l8 7.2M6 10v9h12v-9" />
  },
  {
    key: 'habits',
    label: '收拾',
    icon: <Icon path="M12 3.5 14.4 8l5 .8-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.6 8.8l5-.8L12 3.5Z" />
  },
  {
    key: 'works',
    label: '作品',
    icon: (
      <Icon path="M4 6.5h16v11H4zM4 14l4.2-3.6L12 13l3-2.4 5 3.9M15.5 9.2h.01" />
    )
  },
  {
    key: 'study',
    label: '学习',
    icon: (
      <Icon path="M5 4.5A1.5 1.5 0 0 0 3.5 6v12A1.5 1.5 0 0 0 5 19.5h5v-15H5Zm8.5 0H19v15h-5.5A1.5 1.5 0 0 1 12 18V6a1.5 1.5 0 0 1 1.5-1.5Z" />
    )
  },
  {
    key: 'ledger',
    label: '记账',
    icon: <Icon path="M5 6.5h13a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17V8A1.5 1.5 0 0 1 5 6.5Zm10 5h4.5M5 6.5 15 4" />
  },
  {
    key: 'badges',
    label: '勋章',
    icon: <Icon path="M12 14.2a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4ZM9.6 13.6 8 21l4-2 4 2-1.6-7.4" />
  },
  {
    key: 'feed',
    label: '动态',
    icon: <Icon path="M12 20s-7-4.3-7-9a4 4 0 0 1 7-2.5A4 4 0 0 1 19 11c0 4.7-7 9-7 9Z" />
  },
  {
    key: 'settings',
    label: '设置',
    icon: (
      <Icon path="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Zm8-3.2-.1-1 1.6-1.2-1.7-3-1.9.7-1.7-1-.3-2h-3.4l-.3 2-1.7 1-1.9-.7-1.7 3L9.1 11l-.1 1 .1 1L7.5 14l1.7 3 1.9-.7 1.7 1 .3 2h3.4l.3-2 1.7-1 1.9.7 1.7-3-1.6-1.2.1-1Z" />
    )
  }
]

interface TabBarProps {
  tab: TabKey
  onChange: (tab: TabKey) => void
}

export default function TabBar({ tab, onChange }: TabBarProps) {
  const index = Math.max(
    0,
    TABS.findIndex((item) => item.key === tab)
  )
  return (
    <nav
      className="tabbar"
      role="tablist"
      aria-label="主导航"
      // 胶囊宽度按标签数量折算，避免新增底部标签后高亮块与实际格子错位
      style={
        {
          '--tab-count': String(TABS.length),
          '--tab-index': String(index)
        } as CSSProperties
      }
    >
      <span className="tabbar-pill" aria-hidden="true" />
      {TABS.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          aria-selected={tab === item.key}
          className={`tabbar-item ${tab === item.key ? 'active' : ''}`}
          onClick={() => onChange(item.key)}
        >
          <span className="tabbar-icon">{item.icon}</span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  )
}
