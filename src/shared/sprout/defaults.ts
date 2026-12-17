import type { SproutSettings } from '../types'

/**
 * 小芽的默认偏好。
 *
 * 放在渲染层（而不是 shared）是因为 seed 与 storage 都用它，
 * 手机端只读不写，直接引用同一份即可。
 */
export const DEFAULT_SPROUT_SETTINGS: SproutSettings = {
  enabled: true,
  size: 'm',
  edge: 'right',
  /** 竖直位置：默认落在右下、录屏浮钮上方那一档，孩子也能拖到别处 */
  offsetY: 0.44,
  muted: false,
  /** 桌面默认能说话；手机端在移动端容器里按需关掉 */
  voiceEnabled: true,
  voiceVolume: 0.9,
  /** 三类角色默认都能出声；家长可以按类关掉 */
  voiceRoles: { sprout: true, pet: true, plant: true },
  /** 一天主动说话上限：多了会烦 */
  dailyBubbles: 6,
  guideEnabled: true,
  sleepFrom: '21:30',
  sleepTo: '07:00',
  skin: 'default',
  reduceMotion: false
}

const SIZES: SproutSettings['size'][] = ['s', 'm', 'l']

/** 读设置时兜一层：老数据没有 sprout，字段也可能缺 */
export function resolveSproutSettings(value?: Partial<SproutSettings> | null): SproutSettings {
  if (!value || typeof value !== 'object') return { ...DEFAULT_SPROUT_SETTINGS }
  const merged = { ...DEFAULT_SPROUT_SETTINGS, ...value }
  return {
    ...merged,
    size: SIZES.includes(merged.size) ? merged.size : DEFAULT_SPROUT_SETTINGS.size,
    edge: merged.edge === 'left' ? 'left' : 'right',
    offsetY:
      typeof merged.offsetY === 'number' && Number.isFinite(merged.offsetY)
        ? Math.min(0.92, Math.max(0.08, merged.offsetY))
        : DEFAULT_SPROUT_SETTINGS.offsetY,
    voiceVolume:
      typeof merged.voiceVolume === 'number' && Number.isFinite(merged.voiceVolume)
        ? Math.min(1, Math.max(0, merged.voiceVolume))
        : DEFAULT_SPROUT_SETTINGS.voiceVolume,
    voiceRoles: {
      sprout: merged.voiceRoles?.sprout !== false,
      pet: merged.voiceRoles?.pet !== false,
      plant: merged.voiceRoles?.plant !== false
    },
    dailyBubbles:
      typeof merged.dailyBubbles === 'number' && Number.isFinite(merged.dailyBubbles)
        ? Math.min(20, Math.max(0, Math.round(merged.dailyBubbles)))
        : DEFAULT_SPROUT_SETTINGS.dailyBubbles,
    sleepFrom: /^\d{2}:\d{2}$/.test(merged.sleepFrom ?? '')
      ? merged.sleepFrom
      : DEFAULT_SPROUT_SETTINGS.sleepFrom,
    sleepTo: /^\d{2}:\d{2}$/.test(merged.sleepTo ?? '')
      ? merged.sleepTo
      : DEFAULT_SPROUT_SETTINGS.sleepTo,
    skin:
      merged.skin === 'block-world' || merged.skin === 'pet-garden'
        ? merged.skin
        : DEFAULT_SPROUT_SETTINGS.skin
  }
}

/** 三档尺寸对应的像素 */
export const SPROUT_SIZE_PX: Record<SproutSettings['size'], number> = {
  s: 64,
  m: 88,
  l: 116
}



