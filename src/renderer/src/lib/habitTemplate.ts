import type { Activity, AppData, BadgeRule, Category } from '@shared/types'

export interface HabitTemplateItem {
  key: string
  activity: Activity
  criterion: string
  badge: BadgeRule
}

export interface HabitTemplateGroup {
  key: string
  label: string
  defaultSelected: boolean
  items: HabitTemplateItem[]
}

export interface HabitTemplateMergeResult {
  activities: Activity[]
  rules: BadgeRule[]
  addedActivities: number
  restoredActivities: number
  addedRules: number
  /** 旧版三级模板在再次套用时补上第 4 级 */
  upgradedRules: number
}

function habitItem(
  key: string,
  name: string,
  emoji: string,
  category: Category,
  weeklyGoal: number,
  criterion: string,
  badgeName: string,
  levels: number[]
): HabitTemplateItem {
  const activityId = `act_tpl_${key}`
  return {
    key,
    activity: {
      id: activityId,
      name,
      emoji,
      category,
      type: 'behavior',
      weeklyGoal
    },
    criterion,
    badge: {
      id: `rule_tpl_${key}`,
      name: badgeName,
      emoji,
      description: `累计完成「${name}」，依次获得铜章、银章、金章和彩虹章`,
      type: 'activity',
      threshold: levels[0],
      activityId,
      levels: [...levels],
      tier: 'bronze',
      enabled: true
    }
  }
}

export const HABIT_TEMPLATE_GROUPS: HabitTemplateGroup[] = [
  {
    key: 'basic',
    label: '基础项目',
    defaultSelected: true,
    items: [
      habitItem(
        'bed',
        '床铺整理',
        '🛏️',
        'chores',
        7,
        '起床后自己拉平床单，把被子和枕头放好，不追求成人式完美整理',
        '床铺小能手',
        [7, 21, 60, 120]
      ),
      habitItem(
        'vitd',
        '每天吃维D',
        '💊',
        'habit',
        7,
        '按医生或家长既定方案服用后记录；不决定剂量，不因漏打卡补服或加量',
        '健康小卫士',
        [7, 21, 60, 120]
      ),
      habitItem(
        'desk',
        '整理书桌',
        '🪑',
        'chores',
        5,
        '学习结束后书本、文具归位，桌面无杂物；无学习安排的日期不作硬性要求',
        '书桌小管家',
        [5, 20, 60, 120]
      ),
      habitItem(
        'bag',
        '整理书包',
        '🎒',
        'habit',
        5,
        '上学日前一晚按课程表收齐课本、作业和文具；周末可自愿打卡',
        '书包小管家',
        [5, 20, 60, 120]
      ),
      habitItem(
        'sleep',
        '21点前就寝',
        '😴',
        'habit',
        7,
        '21:00 前完成洗漱、上床并熄灯，由孩子当时打卡、家长抽查',
        '准时晚安星',
        [7, 21, 60, 120]
      )
    ]
  },
  {
    key: 'morning',
    label: '晨起自理',
    defaultSelected: false,
    items: [
      habitItem(
        'wake',
        '按时起床',
        '⏰',
        'habit',
        7,
        '在家庭约定时间前自己起床，不需要反复催促；具体时间由家庭约定',
        '晨光小达人',
        [7, 21, 60, 120]
      ),
      habitItem(
        'clothes',
        '准备明日衣物',
        '👕',
        'habit',
        5,
        '上学日前一晚按天气和第二天安排，把要穿的衣物放在固定位置',
        '衣着小管家',
        [5, 20, 60, 120]
      )
    ]
  },
  {
    key: 'family',
    label: '家庭责任',
    defaultSelected: false,
    items: [
      habitItem(
        'table_set',
        '餐前摆碗筷',
        '🍽️',
        'chores',
        3,
        '饭前按人数摆好碗筷和纸巾；热水、热汤和重物由家长处理',
        '餐桌小帮手',
        [3, 12, 36, 72]
      ),
      habitItem(
        'table_clear',
        '饭后收拾餐桌',
        '🧽',
        'chores',
        3,
        '饭后把自己的餐具送到指定位置并擦净桌面；易碎或重物由家长协助',
        '餐后小能手',
        [3, 12, 36, 72]
      )
    ]
  },
  {
    key: 'eye-care',
    label: '健康护眼',
    defaultSelected: false,
    items: [
      habitItem(
        'eye',
        '学习后远眺护眼',
        '👀',
        'habit',
        5,
        '学习间隙离开屏幕，远眺或看窗外让眼睛休息；不为打卡额外增加屏幕时间',
        '护眼小卫士',
        [5, 20, 60, 120]
      )
    ]
  },
  {
    key: 'advanced-chores',
    label: '进阶家务',
    defaultSelected: false,
    items: [
      habitItem(
        'trash',
        '分类倒垃圾',
        '🗑️',
        'chores',
        2,
        '按家庭分类要求处理垃圾并扔到指定位置，完成后洗手；过重垃圾由家长协助',
        '环保小卫士',
        [2, 8, 24, 48]
      ),
      habitItem(
        'laundry',
        '清洗小件衣物',
        '🧦',
        'chores',
        1,
        '在家长约定下清洗自己的袜子等小件衣物并晾好，注意安全及洗涤剂用量',
        '洗护小能手',
        [1, 4, 12, 24]
      )
    ]
  }
]

export const HABIT_TEMPLATE_ITEMS: HabitTemplateItem[] = HABIT_TEMPLATE_GROUPS.flatMap(
  (group) => group.items
)

/** 只补齐所选条目，保留家长对同 ID 项目、规则的已有修改 */
export function mergeHabitTemplate(data: AppData, selectedKeys: string[]): HabitTemplateMergeResult {
  const selected = new Set(selectedKeys)
  const activities = [...data.activities]
  const rules = [...data.rules]
  let addedActivities = 0
  let restoredActivities = 0
  let addedRules = 0
  let upgradedRules = 0

  for (const item of HABIT_TEMPLATE_ITEMS) {
    if (!selected.has(item.key)) continue

    let activityIndex = activities.findIndex((activity) => activity.id === item.activity.id)
    if (activityIndex < 0) {
      activityIndex = activities.findIndex((activity) => activity.name === item.activity.name)
    }

    let activityId: string
    if (activityIndex < 0) {
      activityId = item.activity.id
      activities.push({ ...item.activity })
      addedActivities += 1
    } else {
      const existing = activities[activityIndex]
      activityId = existing.id
      if (existing.archived) {
        activities[activityIndex] = { ...existing, archived: false }
        restoredActivities += 1
      }
    }

    const existingRuleIndex = rules.findIndex((rule) => rule.id === item.badge.id)
    if (existingRuleIndex >= 0) {
      const existingRule = rules[existingRuleIndex]
      const legacyLevels = item.badge.levels?.slice(0, 3) ?? []
      const untouchedLegacy =
        legacyLevels.length === 3 &&
        existingRule.threshold === legacyLevels[0] &&
        existingRule.levels?.length === 3 &&
        existingRule.levels.every((level, index) => level === legacyLevels[index])
      if (untouchedLegacy && item.badge.levels) {
        rules[existingRuleIndex] = { ...existingRule, levels: [...item.badge.levels] }
        upgradedRules += 1
      }
      continue
    }
    rules.push({
      ...item.badge,
      activityId,
      levels: item.badge.levels ? [...item.badge.levels] : undefined
    })
    addedRules += 1
  }

  return { activities, rules, addedActivities, restoredActivities, addedRules, upgradedRules }
}
