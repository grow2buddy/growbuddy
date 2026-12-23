/**
 * 主题可用性判定（引擎级规则，不按主题 id 特判）。
 *
 * - 免费主题（`availability = 'free'`）恒可装备，不依赖 owned 占位、不伪造 9 张碎片；
 * - 收集主题（`collectible`）沿用碎片集齐判定。
 *
 * 装备、生效、导入存档复核、列表按钮统一调用本函数，避免各处各自判断出现回切 / 恢复失效。
 */

import { fragmentsOf, isThemeComplete } from '../fragments'
import type { FragmentState } from '../fragments'
import type { ThemeAvailability } from './types'

export interface AvailabilityTarget {
  id: string
  availability: ThemeAvailability
}

/** 主题当前是否可装备 / 生效 */
export function isThemeAvailable(
  theme: AvailabilityTarget,
  state: FragmentState | undefined | null
): boolean {
  if (theme.availability === 'free') return true
  if (!state) return false
  const total = fragmentsOf(theme.id).length || 9
  return isThemeComplete(state, theme.id, total)
}
