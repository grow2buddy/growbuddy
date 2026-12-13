import type { Child, ChildChannel, ChildChannels } from './types'

/** 各端的展示标签，桌面端孩子档案里按这个顺序渲染勾选项 */
export const CHILD_CHANNELS: ReadonlyArray<{
  key: ChildChannel
  label: string
  short: string
  hint: string
}> = [
  { key: 'phone', label: '手机 · 平板端', short: '手机', hint: '手机和平板上的打卡页' },
  { key: 'tv', label: '电视端', short: '电视', hint: '电视大屏的四个频道' },
  { key: 'cast', label: '投屏端', short: '投屏', hint: '投到电视的今日看板画面' },
  { key: 'desktop', label: '电脑端', short: '电脑', hint: '电脑上的打卡与看板' },
  { key: 'desk', label: '书桌端', short: '书桌', hint: '书桌上的桌面终端信息板' }
]

/** 把可能缺省的开关补齐成五项明确的布尔值，缺省视为展示 */
export function resolveChannels(channels: ChildChannels | undefined): Record<ChildChannel, boolean> {
  return {
    phone: channels?.phone !== false,
    tv: channels?.tv !== false,
    cast: channels?.cast !== false,
    desktop: channels?.desktop !== false,
    desk: channels?.desk !== false
  }
}

/** 孩子是否在指定端展示 */
export function childShownOn(child: Pick<Child, 'channels'>, channel: ChildChannel): boolean {
  return resolveChannels(child.channels)[channel]
}

/** 过滤出在指定端要展示的孩子；顺序保持不变 */
export function childrenForChannel<T extends Pick<Child, 'channels'>>(
  children: readonly T[],
  channel: ChildChannel
): T[] {
  return children.filter((child) => childShownOn(child, channel))
}

/** 四个端都关掉时给家长一句提醒用的文案（空数组表示至少开了一个端） */
export function channelSummary(channels: ChildChannels | undefined): string[] {
  const resolved = resolveChannels(channels)
  return CHILD_CHANNELS.filter((item) => resolved[item.key]).map((item) => item.short)
}