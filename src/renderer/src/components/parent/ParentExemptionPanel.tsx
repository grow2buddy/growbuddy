import { useMemo, useState } from 'react'
import { useApp } from '../../store'
import { activityAppliesToChild } from '@shared/activityScope'
import { todayKey } from '../../lib/date'
import {
  EXEMPT_KIND_LABEL,
  EXEMPT_MONTHLY_QUOTA,
  exemptionRangeLabel,
  exemptionScopeLabel,
  listExemptions,
  monthExemptDays,
  type DayExemptionScope
} from '@shared/exemptions'

/**
 * 外出 / 请假面板：家长登记一段「人不在家」的日期，
 * 这段日子里不产生漏打扣减，连续天数也不会断。
 */
export default function ParentExemptionPanel() {
  const { data, activeChild, actions } = useApp()
  const today = todayKey()
  const [start, setStart] = useState(today)
  const [end, setEnd] = useState(today)
  const [kind, setKind] = useState<'trip' | 'sick' | 'school' | 'other'>('trip')
  const [scope, setScope] = useState<DayExemptionScope>('required')
  const [activityId, setActivityId] = useState('')
  const [note, setNote] = useState('')

  const activities = useMemo(
    () =>
      (data?.activities ?? []).filter(
        (item) => !item.archived && activityAppliesToChild(item, activeChild?.id)
      ),
    [data, activeChild?.id]
  )
  const requiredActivities = useMemo(
    () => activities.filter((item) => item.required),
    [activities]
  )

  if (!data || !activeChild) return null

  const exemptions = listExemptions(data, activeChild.id).sort((a, b) =>
    b.startDate.localeCompare(a.startDate)
  )
  const usedDays = monthExemptDays(data.dayExemptions ?? [], activeChild.id, today.slice(0, 7))
  const remaining = Math.max(0, EXEMPT_MONTHLY_QUOTA - usedDays)

  const submit = () => {
    const ok = actions.saveDayExemption({
      childId: activeChild.id,
      startDate: start,
      endDate: end,
      kind,
      scope: scope === 'activity:custom' ? `activity:${activityId}` : scope,
      note
    })
    if (ok) {
      setNote('')
      setScope('required')
      setActivityId('')
    }
  }

  return (
    <section className="daily-block exemption-panel">
      <div className="daily-block-head">
        <h4>外出 / 请假</h4>
        <span>
          本月还剩 {remaining} 天额度（已用 {usedDays}/{EXEMPT_MONTHLY_QUOTA}）
        </span>
      </div>
      <p className="exemption-hint">
        出门、生病、学校活动这些「人不在家」的日子登记后：不扣勋章、连续打卡不断、当天也不算缺勤。
      </p>

      <div className="exemption-form">
        <label>
          从
          <input
            type="date"
            value={start}
            max={end}
            onChange={(event) => setStart(event.target.value)}
          />
        </label>
        <label>
          到
          <input
            type="date"
            value={end}
            min={start}
            onChange={(event) => setEnd(event.target.value)}
          />
        </label>
        <label>
          原因
          <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
            {Object.entries(EXEMPT_KIND_LABEL).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          范围
          <select
            value={scope === 'activity:custom' ? 'activity:custom' : scope}
            onChange={(event) => setScope(event.target.value as DayExemptionScope)}
          >
            <option value="required">只放过必打卡项</option>
            <option value="all">整天都放过</option>
            {requiredActivities.length > 0 && <option value="activity:custom">只放过某一项</option>}
          </select>
        </label>
        {scope === 'activity:custom' && (
          <label>
            项目
            <select value={activityId} onChange={(event) => setActivityId(event.target.value)}>
              <option value="">选一个项目</option>
              {requiredActivities.map((activity) => (
                <option key={activity.id} value={activity.id}>
                  {activity.emoji} {activity.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="exemption-note">
          备注
          <input
            type="text"
            value={note}
            maxLength={20}
            placeholder="例如：去外婆家"
            onChange={(event) => setNote(event.target.value)}
          />
        </label>
        <button type="button" className="btn-primary" onClick={submit}>
          登记豁免
        </button>
      </div>

      {exemptions.length === 0 ? (
        <p className="exemption-empty">还没有登记过外出。孩子出门前记一下，回来就不用补签了。</p>
      ) : (
        <ul className="exemption-list">
          {exemptions.map((item) => {
            const active = item.startDate <= today && today <= item.endDate
            const activityName = item.scope.startsWith('activity:')
              ? activities.find((activity) => activity.id === item.scope.slice(9))?.name
              : undefined
            return (
              <li key={item.id} className={active ? 'active' : ''}>
                <span className="exemption-emoji" aria-hidden="true">
                  {item.kind === 'trip' ? '🧳' : item.kind === 'sick' ? '🤒' : '📅'}
                </span>
                <div>
                  <strong>
                    {exemptionRangeLabel(item)} · {EXEMPT_KIND_LABEL[item.kind]}
                    {active && <em className="exemption-now">生效中</em>}
                    {item.backfill && <em className="exemption-backfill">补登记</em>}
                  </strong>
                  <span>
                    {exemptionScopeLabel(item.scope, activityName)}
                    {item.note ? ` · ${item.note}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  className="link-danger"
                  onClick={() => actions.deleteDayExemption(item.id)}
                >
                  撤销
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
