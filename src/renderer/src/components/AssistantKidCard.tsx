import { useMemo } from 'react'
import { useApp } from '../store'
import { isTaskScheduledToday, taskStepsForDate } from '@shared/ai/task'
import { dateKey } from '@shared/ai/time'

export default function AssistantKidCard() {
  const { data, activeChild, actions } = useApp()

  const tasks = useMemo(() => {
    if (!data || !activeChild) return []
    const now = new Date()
    return data.assistantTasks
      .filter(
        (task) =>
          task.status === 'active' &&
          (task.childId === null || task.childId === activeChild.id) &&
          isTaskScheduledToday(task, now)
      )
      .slice(0, 3)
  }, [data, activeChild])

  const encouragement = useMemo(() => {
    if (!data || !activeChild) return undefined
    return [...data.insights]
      .filter(
        (insight) =>
          insight.childId === activeChild.id &&
          insight.audience === 'child' &&
          !insight.read &&
          !insight.dismissed
      )
      .sort((a, b) => b.at.localeCompare(a.at))[0]
  }, [data, activeChild])

  if (!data || !activeChild) return null
  if (!data.settings.assistant?.enabled) return null
  if (tasks.length === 0 && !encouragement) return null

  return (
    <section className="section assistant-kid-card">
      <div className="section-head row">
        <div>
          <h3>今天的小任务</h3>
          <p>一步一步完成，就很了不起</p>
        </div>
      </div>
      {encouragement && (
        <button
          type="button"
          className={`assistant-kid-cheer ${encouragement.read ? 'read' : ''}`}
          onClick={() => actions.markInsightRead(encouragement.id)}
        >
          <span>🌱</span>
          <span>{encouragement.content}</span>
        </button>
      )}
      {tasks.map((task) => {
        const now = new Date()
        const steps = taskStepsForDate(task, now)
        const done = steps.filter((step) => step.done).length
        const completedToday = data.taskRuns.some(
          (run) => run.taskId === task.id && run.date === dateKey(now) && run.status === 'done'
        )
        return (
          <div key={task.id} className="assistant-kid-task">
            <div className="assistant-kid-task-head">
              <strong>{task.title}</strong>
              <span>
                {completedToday
                  ? '今天已完成'
                  : steps.length > 0
                    ? `${done}/${steps.length} 步`
                    : '待完成'}
              </span>
            </div>
            {steps.length > 0 ? (
              <div className="assistant-kid-steps">
                {steps.map((step) => (
                  <label key={step.id} className={step.done ? 'done' : ''}>
                    <input
                      type="checkbox"
                      checked={step.done}
                      onChange={(event) =>
                        actions.toggleTaskStep(task.id, step.id, event.target.checked)
                      }
                    />
                    <span>{step.title}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="assistant-actions">
                <button
                  type="button"
                  className="btn ghost"
                  disabled={completedToday}
                  onClick={() => actions.recordTaskRun(task.id, 'done')}
                >
                  {completedToday ? '今天已完成' : '完成今天'}
                </button>
              </div>
            )}
          </div>
        )
      })}
    </section>
  )
}
