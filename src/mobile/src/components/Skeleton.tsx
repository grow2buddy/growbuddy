interface SkeletonProps {
  /** 占位块数量，默认 3 */
  rows?: number
  /** 额外类名，便于局部布局 */
  className?: string
}

/** 养成页首屏骨架：避免分区缓存未命中时白屏 */
export default function Skeleton({ rows = 3, className }: SkeletonProps) {
  return (
    <div className={`skeleton${className ? ` ${className}` : ''}`} role="status" aria-label="正在加载">
      {Array.from({ length: rows }).map((_, index) => (
        <span key={index} className="skeleton-row" style={{ width: `${92 - index * 9}%` }} />
      ))}
    </div>
  )
}
