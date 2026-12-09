import type { Activity } from '@shared/types'
import { useTheme } from '../theme/ThemeProvider'
import { PixelIcon, hasPixelIcon, type PixelIconName } from './PixelIcon'

/**
 * 打卡项目的图标：方块大陆下优先用像素图标，其它主题（或没选图标）继续用 emoji。
 *
 * 为什么不能只留像素图标：emoji 是家长自己挑的、跨主题都认得的兜底，
 * 而像素图标是主题资产。两者并存，主题坏了界面也不会变成一排空方块。
 */

/** 家长可选的像素图标，顺序按使用频率排 */
export const ACTIVITY_ICON_OPTIONS: { id: PixelIconName; label: string }[] = [
  { id: 'book', label: '阅读' },
  { id: 'ball', label: '运动' },
  { id: 'brush', label: '刷牙' },
  { id: 'pencil', label: '作业' },
  { id: 'palette', label: '才艺' },
  { id: 'broom', label: '家务' },
  { id: 'moon', label: '睡觉' },
  { id: 'cup', label: '喝水' }
]

/** emoji → 像素图标的兜底映射：老数据里没有 icon 字段，靠它也能直接变成像素图标 */
const EMOJI_TO_ICON: Record<string, PixelIconName> = {
  '📚': 'book',
  '📖': 'book',
  '📕': 'book',
  '⚽': 'ball',
  '🏀': 'ball',
  '🏃': 'ball',
  '🚴': 'ball',
  '🏊': 'ball',
  '🪥': 'brush',
  '🦷': 'brush',
  '🧹': 'broom',
  '🧺': 'broom',
  '🎨': 'palette',
  '🎹': 'palette',
  '🎵': 'palette',
  '🎤': 'palette',
  '✍️': 'pencil',
  '✏️': 'pencil',
  '📝': 'pencil',
  '🌙': 'moon',
  '😴': 'moon',
  '🥤': 'cup',
  '💧': 'cup'
}

interface Props {
  activity: Pick<Activity, 'emoji' | 'icon'>
  /** 像素图标建议传 12 的整数倍 */
  size?: number
  className?: string
}

export function ActivityIcon({ activity, size = 24, className }: Props) {
  const { theme } = useTheme()
  if (theme.id !== 'block-world') {
    return (
      <span className={className} aria-hidden="true">
        {activity.emoji}
      </span>
    )
  }
  const candidate = activity.icon ?? EMOJI_TO_ICON[activity.emoji]
  if (candidate && hasPixelIcon(candidate)) {
    return <PixelIcon name={candidate} size={size} className={className} />
  }
  return (
    <span className={className} aria-hidden="true">
      {activity.emoji}
    </span>
  )
}