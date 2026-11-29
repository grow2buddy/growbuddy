interface Props {
  emoji?: string
  title: string
  hint?: string
}

export default function EmptyState({ emoji = '🌱', title, hint }: Props) {
  return (
    <div className="empty-state">
      <span className="empty-emoji" aria-hidden="true">
        {emoji}
      </span>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
    </div>
  )
}
