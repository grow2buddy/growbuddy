import type { CSSProperties, ReactNode } from 'react'

export type TabKey =
  | 'buddy'
  | 'home'
  | 'habits'
  | 'works'
  | 'study'
  | 'ledger'
  | 'badges'
  | 'feed'
  | 'settings'
  | 'pets'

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

/** 底栏：6 个主页签 + 「更多」，共 7 格；其余页面收进更多面板 */
const MAIN_TABS: TabItem[] = [
  {
    key: 'buddy',
    label: 'GrowBuddy',
    icon: <Icon path="M12 21V12M12 12c0-4-3-7-8-7 0 4 3 7 8 7ZM12 12c0-3 2.5-5.5 7-5.5 0 3.5-2.5 5.5-7 5.5Z" />
  },
  {
    key: 'home',
    label: '打卡',
    icon: <Icon path="M4 11.2 12 4l8 7.2M6 10v9h12v-9" />
  },
  {
    key: 'habits',
    label: '收拾',
    icon: <Icon path="M12 3.5 14.4 8l5 .8-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.6 8.8l5-.8L12 3.5Z" />
  },
  {
    key: 'study',
    label: '学习',
    icon: (
      <Icon path="M5 4.5A1.5 1.5 0 0 0 3.5 6v12A1.5 1.5 0 0 0 5 19.5h5v-15H5Zm8.5 0H19v15h-5.5A1.5 1.5 0 0 1 12 18V6a1.5 1.5 0 0 1 1.5-1.5Z" />
    )
  },
  {
    key: 'badges',
    label: '勋章',
    icon: <Icon path="M12 14.2a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4ZM9.6 13.6 8 21l4-2 4 2-1.6-7.4" />
  },
  {
    key: 'pets',
    label: '养成',
    icon: <Icon path="M12 20s-7-4.3-7-9a4 4 0 0 1 7-2.5A4 4 0 0 1 19 11c0 4.7-7 9-7 9Z" />
  }
]

const MORE_ITEM: TabItem = {
  key: 'settings',
  label: '更多',
  icon: <Icon path="M5 7h14M5 12h14M5 17h14" />
}

const MORE_KEYS: TabKey[] = ['works', 'feed', 'ledger', 'settings']

interface TabBarProps {
  tab: TabKey
  moreOpen?: boolean
  onChange: (tab: TabKey) => void
  onMore: () => void
}

export default function TabBar({ tab, moreOpen = false, onChange, onMore }: TabBarProps) {
  const mainIndex = MAIN_TABS.findIndex((item) => item.key === tab)
  const moreActive = mainIndex < 0 && MORE_KEYS.includes(tab)
  const index = moreActive ? MAIN_TABS.length : Math.max(0, mainIndex)
  // 7 格是 320dp 窄屏仍能守住 44dp 横向命中区的上限；超出不再往底栏加
  const tabCount = MAIN_TABS.length + 1

  return (
    <nav
      className="tabbar"
      role="tablist"
      aria-label="主导航"
      style={
        {
          '--tab-count': String(tabCount),
          '--tab-index': String(index)
        } as CSSProperties
      }
    >
      <span className="tabbar-pill" aria-hidden="true" />
      {MAIN_TABS.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          data-key={item.key}
          aria-selected={tab === item.key}
          className={`tabbar-item ${tab === item.key ? 'active' : ''}`}
          onClick={() => onChange(item.key)}
        >
          <span className="tabbar-icon">{item.icon}</span>
          <span>{item.label}</span>
        </button>
      ))}
      <button
        type="button"
        role="tab"
        aria-selected={moreActive}
        aria-expanded={moreOpen}
        className={`tabbar-item ${moreActive ? 'active' : ''}${moreOpen ? ' is-open' : ''}`}
        onClick={onMore}
      >
        <span className="tabbar-icon">{MORE_ITEM.icon}</span>
        <span>更多</span>
      </button>
    </nav>
  )
}
