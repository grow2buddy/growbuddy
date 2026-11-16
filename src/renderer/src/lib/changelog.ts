export interface ChangelogRelease {
  version: string
  date: string
  items: string[]
}

/** 版本更新日志，新的版本追加在数组最前面 */
export const CHANGELOG: ChangelogRelease[] = [
  {
    version: '1.1.0',
    date: '2026-11-16',
    items: [
      '家长端设置页展示应用版本号',
      '新增更新日志，随时查看每个版本的变化',
      '冰激凌兑换门槛调整为 2 枚勋章'
    ]
  },
  {
    version: '1.0.0',
    date: '2026-11-10',
    items: [
      '今日打卡、作品集、勋章墙与目标管理',
      '通用计时器与屏幕时间到点提醒',
      '记账本与奖励兑换（分类、库存、一键模板）',
      '家长模式与全屏成长看板',
      '米家小爱音箱播报与自动关电视',
      '数据本地 SQLite 存储，旧数据自动迁移'
    ]
  }
]
