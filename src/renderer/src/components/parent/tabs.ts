import type { IconName } from '../Icon'
import type { PanelTab } from './types'

/** 家长中心页签入口：侧栏与「今日动态」的使用引导共用 */
export const TABS: { key: PanelTab; label: string; icon: IconName }[] = [
  { key: 'assistant', label: '小芽助手', icon: 'sprout' },
  { key: 'daily', label: '今日动态', icon: 'news' },
  { key: 'checkin', label: '打卡管理', icon: 'checkCircle' },
  { key: 'timers', label: '计时器', icon: 'timer' },
  { key: 'devices', label: '设备', icon: 'router' },
  { key: 'children', label: '孩子档案', icon: 'child' },
  { key: 'growth', label: '成长档案', icon: 'growth' },
  { key: 'study', label: '学习管理', icon: 'book' },
  { key: 'activities', label: '打卡项目', icon: 'target' },
  { key: 'goals', label: '目标管理', icon: 'flag' },
  { key: 'ledger', label: '记账本', icon: 'wallet' },
  { key: 'works', label: '作品集', icon: 'image' },
  { key: 'badges', label: '勋章规则', icon: 'medal' },
  { key: 'habits', label: '习惯提醒', icon: 'target' },
  { key: 'rewards', label: '奖励库', icon: 'gift' },
  { key: 'medals', label: '勋章调整', icon: 'coin' },
  { key: 'relay', label: '中转服务', icon: 'cloud' },
  { key: 'txlog', label: '事务日志', icon: 'database' },
  { key: 'settings', label: '设置', icon: 'settings' }
]
