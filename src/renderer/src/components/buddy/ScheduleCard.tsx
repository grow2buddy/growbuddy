/**
 * 对话流内嵌的「今日安排」虚拟卡。
 *
 * 只读派生：数据来自当天打卡项目与当天打卡记录（见 shared/buddy/schedule），
 * 不取自 assistantTasks，不写入聊天历史或模型上下文。
 * 按钮只做导航跳转打卡页，不在此重复打卡逻辑。
 *
 * 条目超过每页 5 条时分页翻页，不在列表内纵向滚动。
 */
import { useState } from 'react'
import type { ScheduleItem, TodaySchedule } from '@shared/buddy/schedule'
import { Icon } from '../Icon'

const PAGE_SIZE = 6

type RowState = 'done' | 'active' | 'pending'

interface ScheduleRow {
  item: ScheduleItem
  state: RowState
}

interface ScheduleCardProps {
  schedule: TodaySchedule
  onGoHome: () => void
  /** 对话进行中时收成一行摘要，点一下跳打卡页 */
  compact?: boolean
}

export default function ScheduleCard({ schedule, onGoHome, compact = false }: ScheduleCardProps) {
  const [page, setPage] = useState(0)

  const rows: ScheduleRow[] = [
    ...(schedule.active ? [{ item: schedule.active, state: 'active' as RowState }] : []),
    ...schedule.pending.map((item) => ({ item, state: 'pending' as RowState })),
    ...schedule.done.map((item) => ({ item, state: 'done' as RowState })),
  ]
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const pageRows = rows.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE)
  const doneCount = schedule.done.length
  const donePercent = schedule.total > 0 ? Math.round((doneCount / schedule.total) * 100) : 0

  const head = (
    <div className="buddy-schedule-head">
      <span className="buddy-schedule-title">
        <span className="buddy-schedule-title-icon" aria-hidden="true">☀️</span>
        今日安排
        <span className="buddy-schedule-count">
          {doneCount}/{schedule.total}
        </span>
        <span className="buddy-schedule-progress" aria-hidden="true">
          <span className="buddy-schedule-progress-bar" style={{ width: `${donePercent}%` }} />
        </span>
      </span>
      <div className="buddy-schedule-meter">
        {pageCount > 1 && (
          <span className="buddy-schedule-pager">
            <button
              type="button"
              className="buddy-schedule-page"
              disabled={safePage === 0}
              onClick={() => setPage(safePage - 1)}
              aria-label="上一页"
            >
              <Icon name="chevronLeft" size={13} />
            </button>
            <span className="buddy-schedule-page-info">{safePage + 1} / {pageCount}</span>
            <button
              type="button"
              className="buddy-schedule-page"
              disabled={safePage === pageCount - 1}
              onClick={() => setPage(safePage + 1)}
              aria-label="下一页"
            >
              <Icon name="chevronRight" size={13} />
            </button>
          </span>
        )}
      </div>
    </div>
  )

  if (schedule.total === 0) {
    return (
      <div className="buddy-schedule" data-testid="buddy-schedule">
        {head}
        <p className="buddy-schedule-empty">今天还没有打卡项目，先跟小芽聊聊吧。</p>
      </div>
    )
  }

  if (compact) {
    const next = rows.find((row) => row.state !== 'done')
    const summary = next
      ? `下一件：${next.item.name}`
      : doneCount > 0
        ? '今天的安排都打卡完啦'
        : '今天还没有安排'
    return (
      <button
        type="button"
        className="buddy-schedule is-compact"
        data-testid="buddy-schedule"
        onClick={onGoHome}
        title="查看今日安排"
      >
        <span className="buddy-schedule-title">
          <span className="buddy-schedule-title-icon" aria-hidden="true">☀️</span>
          今日安排
          <span className="buddy-schedule-count">
            {doneCount}/{schedule.total}
          </span>
          <span className="buddy-schedule-progress" aria-hidden="true">
            <span className="buddy-schedule-progress-bar" style={{ width: `${donePercent}%` }} />
          </span>
        </span>
        <span className={`buddy-schedule-next ${next ? '' : 'is-quiet'}`}>{summary}</span>
        <span className="buddy-schedule-go">
          去打卡
          <Icon name="chevronRight" size={13} />
        </span>
      </button>
    )
  }

  return (
    <div className="buddy-schedule" data-testid="buddy-schedule">
      {head}

      <ul className="buddy-schedule-list">
        {pageRows.map(({ item, state }) => (
          <li key={item.id} className={`buddy-schedule-item ${state}`}>
            <button
              type="button"
              className="buddy-schedule-card"
              onClick={onGoHome}
              disabled={state === 'done'}
              title={state === 'done' ? `${item.name}：今天已完成` : `去打卡：${item.name}`}
            >
              <span className="buddy-schedule-emoji" aria-hidden="true">
                {item.emoji || '📌'}
              </span>
              <span className="buddy-schedule-heading">
                <span className="buddy-schedule-name">{item.name}</span>
                {item.requiredToday && (
                  <span className="buddy-schedule-required" title="今天属于必打卡日">
                    必打卡
                  </span>
                )}
              </span>
              <span className="buddy-schedule-goal">
                <span className="buddy-schedule-dots" aria-hidden="true">
                  {Array.from({ length: Math.min(item.weeklyGoal, 12) }).map((_, index) => (
                    <i key={index} className={index < item.weekCount ? 'on' : undefined} />
                  ))}
                </span>
                <span className="buddy-schedule-goal-text">
                  本周 {item.weekCount}/{item.weeklyGoal} {item.type === 'work' ? '件' : '次'}
                </span>
              </span>
              {state === 'done' ? (
                <span className="buddy-schedule-state done">
                  <Icon name="checkCircle" size={13} />
                  已完成
                </span>
              ) : state === 'active' ? (
                <span className="buddy-schedule-state active">开始</span>
              ) : (
                <span className="buddy-schedule-state pending" aria-hidden="true">
                  <Icon name="chevronRight" size={14} />
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
