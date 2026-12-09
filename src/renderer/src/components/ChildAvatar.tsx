import type { JSX } from 'react'
import type { Child } from '@shared/types'
import { childPhotoSrc } from '../lib/image'

/** 孩子头像：有照片时显示照片，否则退回 emoji */
export default function ChildAvatar({
  child,
  className
}: {
  child: Child
  className?: string
}): JSX.Element {
  const src = childPhotoSrc(child.photo)
  return (
    <span className={className}>
      {src ? <img className="child-photo" src={src} alt={`${child.name}的照片`} /> : child.avatar}
    </span>
  )
}
