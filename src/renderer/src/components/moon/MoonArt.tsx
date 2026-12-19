import { useState, type ReactNode } from 'react'
import { moonPersonArt, moonXiaonianArt } from '../../lib/epics/moonArt'

interface MoonArtProps {
  kind: 'people' | 'xiaonian'
  id: string
  alt: string
  className?: string
  /** 图没生成好或加载失败时显示的内容（emoji / 首字） */
  fallback?: ReactNode
  /** 未点亮/未解锁时不出图 */
  hidden?: boolean
}

/**
 * 立绘/插画容器：统一处理取址、懒加载与缺图回退。
 * 96 人 96 张已齐（孙中山是一张不画面孔的书房场景卡），仍不写死名单，缺图交给 onError 兜住。
 */
export function MoonArt({ kind, id, alt, className = '', fallback, hidden }: MoonArtProps) {
  const [broken, setBroken] = useState(false)
  if (hidden || broken || !id) {
    return <span className={`moon-art is-fallback ${className}`.trim()}>{fallback ?? '🌙'}</span>
  }
  const src = kind === 'people' ? moonPersonArt(id) : moonXiaonianArt(id)
  return (
    <img
      className={`moon-art ${className}`.trim()}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
      data-testid={`moon-art-${id}`}
    />
  )
}
