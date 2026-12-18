import Sheet from './Sheet'
import type { TabKey } from './TabBar'

interface MoreItem {
  key: TabKey
  emoji: string
  title: string
  hint: string
}

const GROUPS: { title: string; items: MoreItem[] }[] = [
  {
    title: '回顾与分享',
    items: [
      { key: 'works', emoji: '🖼️', title: '作品', hint: '看看拍下的作品和小成果' },
      { key: 'feed', emoji: '💛', title: '动态', hint: '打卡、勋章与兑换的时间线' }
    ]
  },
  {
    title: '家长工具',
    items: [
      { key: 'ledger', emoji: '🧾', title: '记账', hint: '零花钱收入与支出' },
      { key: 'settings', emoji: '⚙️', title: '设置', hint: '配对、同步与主题' }
    ]
  }
]

interface MoreSheetProps {
  open: boolean
  onClose: () => void
  onSelect: (key: TabKey) => void
}

/**
 * 底栏「更多」：底部半屏 Sheet，分「回顾与分享」「家长工具」两组。
 * 底栏冻结为 5 页签 + 更多，后续新增入口只能进这里，不再加第 7 格。
 */
export default function MoreSheet({ open, onClose, onSelect }: MoreSheetProps) {
  return (
    <Sheet open={open} title="更多" onClose={onClose} className="more-sheet">
      {GROUPS.map((group, index) => (
        <section key={group.title} className="more-group">
          {index > 0 && <span className="more-divider" aria-hidden="true" />}
          <p className="more-group-title">{group.title}</p>
          {group.items.map((item) => (
            <button
              key={item.key}
              type="button"
              className="more-item"
              onClick={() => {
                onSelect(item.key)
                onClose()
              }}
            >
              <span className="more-item-icon" aria-hidden="true">
                {item.emoji}
              </span>
              <span className="more-item-text">
                <strong>{item.title}</strong>
                <small>{item.hint}</small>
              </span>
              <span className="more-item-arrow" aria-hidden="true">
                ›
              </span>
            </button>
          ))}
        </section>
      ))}
    </Sheet>
  )
}
