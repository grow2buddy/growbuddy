export type InkIcon =
  | 'book'
  | 'palette'
  | 'coin'
  | 'receipt'
  | 'ball'
  | 'broom'
  | 'music'
  | 'leaf'
  | 'spark'

/**
 * 国风主题的线描图标映射。
 * 优先按孩子实际选择的表情和项目名称命中，命中不了再按分类兜底。
 */
export function inkIconFor(input: { emoji?: string; name?: string; category?: string }): InkIcon {
  const trace = `${input.emoji ?? ''} ${input.name ?? ''}`
  if (/📚|📖|📕|📗|📘|📙|阅读|读书|绘本/.test(trace)) return 'book'
  if (/🎨|🖌|🖍|画画|绘画|美术|手工/.test(trace)) return 'palette'
  if (/💰|💴|💵|🪙|硬币|收入|零花|存钱/.test(trace)) return 'coin'
  if (/🧾|📝|📒|🧮|记账|支出|账单/.test(trace)) return 'receipt'
  if (/⚽|🏀|🏃|🤸|🤾|跳绳|运动|跑步|游泳|骑车/.test(trace)) return 'ball'
  if (/🧹|🧺|🧽|🪣|扫|收拾|整理|家务|洗碗|拖地/.test(trace)) return 'broom'
  if (/🎵|🎶|🎹|🎻|🎤|🎷|音乐|钢琴|唱歌|乐器/.test(trace)) return 'music'
  if (/🏅|🏆|🎖|勋章|奖章/.test(trace)) return 'spark'
  if (input.category === 'reading') return 'book'
  if (input.category === 'sport') return 'ball'
  if (input.category === 'chores') return 'broom'
  if (input.category === 'talent') return 'music'
  if (input.category === 'create') return 'palette'
  return 'leaf'
}
