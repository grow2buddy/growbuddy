import type { Child } from '@shared/types'

interface Props {
  children: Child[]
  activeId: string | null
  onChange: (id: string) => void
}

export default function ChildSwitch({ children, activeId, onChange }: Props) {
  if (children.length <= 1) return null
  return (
    <div className="child-switch" role="tablist" aria-label="切换孩子">
      {children.map((child) => (
        <button
          key={child.id}
          type="button"
          role="tab"
          aria-selected={child.id === activeId}
          className={`child-chip tone-${child.color} ${child.id === activeId ? 'active' : ''}`}
          onClick={() => onChange(child.id)}
        >
          <span className="child-chip-avatar">{child.avatar || child.name.slice(0, 1)}</span>
          <span>{child.name}</span>
        </button>
      ))}
    </div>
  )
}
