/**
 * 移动端设备性能分档。
 *
 * 低端 Android WebView 上，术法的星星 / 光晕 / 整图滤镜是主要掉帧源。
 * 这里只按可用的硬件线索粗分三档，并把结果缓存在 localStorage，
 * 避免每次进页面都重新采样：
 * - full：完整动效（法阵 + 8 颗星星 + 弹跳）
 * - lite：精简动效（光晕与形态切换，星星减半、去掉弹跳）
 * - off：只做淡入淡出（系统「减弱动态效果」时也归到这一档）
 */
export type DeviceTier = 'full' | 'lite' | 'off'

const TIER_KEY = 'growbuddy-device-tier'
const VALID: DeviceTier[] = ['full', 'lite', 'off']

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function detect(): DeviceTier {
  if (typeof navigator === 'undefined') return 'lite'
  if (prefersReducedMotion()) return 'off'
  const nav = navigator as Navigator & { deviceMemory?: number }
  const cores = Number(nav.hardwareConcurrency) || 0
  const memory = Number(nav.deviceMemory) || 0
  if ((cores > 0 && cores <= 4) || (memory > 0 && memory <= 3)) return 'lite'
  return 'full'
}

export function getDeviceTier(): DeviceTier {
  if (typeof window === 'undefined') return 'lite'
  // 系统「减弱动态效果」优先级最高：命中时直接 off，且不写回缓存，
  // 这样用户关掉系统设置后还能恢复原来的性能档位，不会被缓存永久覆盖。
  if (prefersReducedMotion()) return 'off'
  try {
    const saved = window.localStorage.getItem(TIER_KEY) as DeviceTier | null
    if (saved && VALID.includes(saved)) return saved
  } catch {
    // 读不到就重新采样
  }
  const tier = detect()
  try {
    window.localStorage.setItem(TIER_KEY, tier)
  } catch {
    // 存不下不影响本次使用
  }
  return tier
}

/** 监听系统「减弱动态效果」切换：开启 / 关闭后立即重新分档 */
export function onReducedMotionChange(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', listener)
    return () => query.removeEventListener('change', listener)
  }
  // 旧 WebView 只支持 addListener
  query.addListener(listener)
  return () => query.removeListener(listener)
}
