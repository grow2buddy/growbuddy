import { useMemo, useRef, useState } from 'react'
import type { HabitObservation, HabitObservationStatus, HabitRule, HabitWeight } from '@shared/types'
import {
  HABIT_LIMITS,
  HABIT_LOCATIONS,
  HABIT_ROOM_LIMIT,
  addHabitRoom,
  civilCount,
  habitDailyUsed,
  habitLocationOptions,
  habitNoBalanceLabel,
  habitObservationDay,
  habitSettings,
  habitWeekReport,
  isClosedHabitStatus,
  normalizeHabitRooms
} from '@shared/habits'
import { useApp } from '../store'
import { todayKey } from '../lib/date'
import Modal from './Modal'
import CameraCapture from './CameraCapture'
import { confirm } from '../lib/confirm'

type SubTab = 'today' | 'rules' | 'weekly' | 'settings'

const SUB_TABS: { key: SubTab; label: string; icon: string }[] = [
  { key: 'today', label: '今日', icon: '📋' },
  { key: 'rules', label: '公约', icon: '📜' },
  { key: 'weekly', label: '周报', icon: '📊' },
  { key: 'settings', label: '设置', icon: '⚙️' }
]

const STATUS_LABEL: Record<HabitObservationStatus, string> = {
  pending_repair: '等收拾',
  pending_help: '孩子说弄不了',
  pending_confirm: '等家长确认',
  disputed: '孩子说不是他的',
  repaired: '已收拾',
  expired_no_deduct: '超时·未扣章',
  expired_deducted: '超时·已扣章',
  excused: '这次不算',
  revoked: '已撤销',
  logged: '文明瞬间'
}

const STATUS_TONE: Record<HabitObservationStatus, string> = {
  pending_repair: 'warn',
  pending_help: 'info',
  pending_confirm: 'info',
  disputed: 'info',
  repaired: 'good',
  expired_no_deduct: 'muted',
  expired_deducted: 'bad',
  excused: 'muted',
  revoked: 'muted',
  logged: 'good'
}

const WEIGHT_LABEL: Record<HabitWeight, string> = { 1: '轻', 2: '中', 3: '重' }

function timeText(iso: string): string {
  const date = new Date(iso)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function deadlineText(observation: HabitObservation): string {
  if (observation.kind === 'civil') return '仅记录'
  if (isClosedHabitStatus(observation.status)) return ''
  const deadline = new Date(observation.repairDeadline)
  const now = Date.now()
  const diff = deadline.getTime() - now
  if (diff <= 0) return '已超时，等结算'
  const hours = Math.floor(diff / 3600000)
  const minutes = Math.floor((diff % 3600000) / 60000)
  return hours >= 1 ? `还剩 ${hours} 小时` : `还剩 ${minutes} 分钟`
}

export default function HabitsPage() {
  const { data, activeChild, actions } = useApp()
  const children = data?.children ?? []
  const [sub, setSub] = useState<SubTab>('today')
  const [recording, setRecording] = useState(false)
  const [editing, setEditing] = useState<HabitRule | null>(null)
  const [showRuleModal, setShowRuleModal] = useState(false)

  // 记录表单
  const [selectedRules, setSelectedRules] = useState<string[]>([])
  const [customTitle, setCustomTitle] = useState('')
  const [customAction, setCustomAction] = useState('')
  const [selectedKids, setSelectedKids] = useState<string[]>([])
  const [location, setLocation] = useState<string>('')
  const [customLocation, setCustomLocation] = useState<string>('')
  const [roomsBusy, setRoomsBusy] = useState(false)
  const [newRoom, setNewRoom] = useState('')
  const [note, setNote] = useState('')
  const [photoName, setPhotoName] = useState<string>('')
  const [photoPreview, setPhotoPreview] = useState<string>('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [kind, setKind] = useState<'reminder' | 'civil'>('reminder')

  // 公约表单
  const [ruleForm, setRuleForm] = useState({
    icon: '✨',
    title: '',
    expectedAction: '',
    weight: 1 as HabitWeight,
    deductMedals: 1,
    repairWindowHours: 12,
    repeatThreshold: 3,
    childId: ''
  })

  const settings = useMemo(() => (data ? habitSettings(data) : null), [data])
  const today = todayKey()

  if (!data || !settings) return null
  const rules = (data.habitRules ?? []).filter((rule) => rule.enabled)
  const observations = (data.habitObservations ?? []).slice().sort((a, b) => b.at.localeCompare(a.at))
  const todayList = observations.filter(
    (item) => habitObservationDay(item) === today && item.status !== 'revoked'
  )
  const printRules = (data.habitRules ?? [])
    .filter((rule) => rule.enabled && (!rule.childId || rule.childId === activeChild?.id))
    .slice()
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))

  /** 家庭空间：全端共享的一份清单（settings.habit.rooms），没配过时退回常用位置 */
  const familyRooms = normalizeHabitRooms(settings.rooms)
  const locationOptions = habitLocationOptions(settings)

  /** 真正提交的位置：自定义优先，其次标签；自定义同时并进共享清单，下次所有端都能直接点 */
  const resolvedLocation = () => {
    const manual = customLocation.trim()
    if (!manual) return location || undefined
    const nextRooms = addHabitRoom(familyRooms, manual)
    if (nextRooms) actions.updateHabitSettings({ rooms: nextRooms })
    return manual
  }

  /** 设置页：手工加一个空间（写进共享清单，全端可见） */
  const addRoomManually = () => {
    const name = newRoom.trim()
    if (!name) return
    const next = addHabitRoom(familyRooms, name)
    if (!next) {
      actions.showToast(
        familyRooms.length >= HABIT_ROOM_LIMIT ? `最多 ${HABIT_ROOM_LIMIT} 个空间` : '这个空间已经在清单里了'
      )
      return
    }
    actions.updateHabitSettings({ rooms: next })
    setNewRoom('')
  }

  /** 设置页：从米家再同步一次房间（并集，不删除已有空间） */
  const refreshRoomsFromMi = async () => {
    if (roomsBusy) return
    setRoomsBusy(true)
    try {
      const homes = (await window.babyAPI?.miListHomes?.()) ?? []
      const names: string[] = []
      for (const home of homes) for (const room of home.rooms ?? []) names.push(room.name ?? '')
      const merged = normalizeHabitRooms([...familyRooms, ...names])
      if (merged.length === familyRooms.length && merged.every((item, idx) => item === familyRooms[idx])) {
        actions.showToast('米家房间没有变化')
      } else {
        actions.updateHabitSettings({ rooms: merged })
        actions.showToast(`家庭空间已同步（${merged.length} 个）`)
      }
    } catch {
      actions.showToast('读取米家房间失败，先确认已登录小米账号')
    } finally {
      setRoomsBusy(false)
    }
  }

  const openRecord = (presetKind: 'reminder' | 'civil' = 'reminder', presetChildId?: string) => {
    setKind(presetKind)
    setSelectedRules([])
    setCustomTitle('')
    setCustomAction('')
    setSelectedKids(
      presetChildId
        ? [presetChildId]
        : activeChild
          ? [activeChild.id]
          : children.slice(0, 1).map((item) => item.id)
    )
    setLocation('')
    setCustomLocation('')
    setNote('')
    if (photoName) void window.babyAPI?.deleteHabitPhoto?.(photoName)
    setPhotoName('')
    setPhotoPreview('')
    setRecording(true)
  }

  const closeRecord = () => {
    if (photoName) void window.babyAPI?.deleteHabitPhoto?.(photoName)
    setPhotoName('')
    setPhotoPreview('')
    setRecording(false)
  }

  const submitRecord = async () => {
    if (selectedKids.length === 0) {
      actions.showToast('先选是哪个孩子的')
      return
    }
    if (selectedRules.length === 0 && !customTitle.trim()) {
      actions.showToast('选一条公约，或者写一句"发生了什么"')
      return
    }
    // 定位照是提醒的必填凭证，没拍就不让提交
    if (kind === 'reminder' && !photoName) {
      actions.showToast('先拍一张定位照，这是提醒的凭证')
      return
    }
    if (kind === 'civil') {
      const created = actions.recordHabit({
        childIds: selectedKids,
        ruleId: selectedRules[0],
        kind: 'civil',
        title: customTitle.trim() || undefined,
        expectedAction: customAction.trim() || undefined,
        sceneId: 'civil',
        location: resolvedLocation(),
        note: note || undefined,
        photoName: photoName || undefined,
        source: 'desktop'
      })
      if (!created || created.created.length === 0) return
      setPhotoName('')
      setPhotoPreview('')
      setRecording(false)
      return
    }
    // 多选孩子 = 一次创建 N 条独立记录（各自超时、各自结算），batchId 仅用于整批撤销
    let first = true
    for (const ruleId of selectedRules.length > 0 ? selectedRules : ['']) {
      const result = actions.recordHabit({
        childIds: selectedKids,
        ruleId: ruleId || undefined,
        kind: 'reminder',
        title: ruleId ? undefined : customTitle.trim(),
        expectedAction: ruleId ? undefined : customAction.trim() || undefined,
        sceneId: ruleId ? undefined : 'custom',
        location: resolvedLocation(),
        note: note || undefined,
        // 一次记多条公约时，同一张定位照要挂到每一条上（多选孩子由 recordHabits 内部逐条复制）
        photoName: photoName || undefined,
        source: 'desktop'
      })
      if (result && result.created.length > 0) first = false
    }
    if (!first) {
      setPhotoName('')
      setPhotoPreview('')
      setRecording(false)
    }
  }

  const capture = async (image: { dataUrl: string }) => {
    setCameraOpen(false)
    const saved = await window.babyAPI?.saveHabitPhoto?.(image.dataUrl)
    if (!saved) {
      actions.showToast('照片没存下来，先不拍照也能记')
      return
    }
    if (photoName) void window.babyAPI?.deleteHabitPhoto?.(photoName)
    setPhotoName(saved.path)
    setPhotoPreview(image.dataUrl)
  }

  const openRule = (rule?: HabitRule) => {
    setEditing(rule ?? null)
    setRuleForm({
      icon: rule?.icon ?? '✨',
      title: rule?.title ?? '',
      expectedAction: rule?.expectedAction ?? '',
      weight: rule?.weight ?? 1,
      deductMedals: rule?.deductMedals ?? 1,
      repairWindowHours: rule?.repairWindowHours ?? 12,
      repeatThreshold: rule?.repeatThreshold ?? 3,
      childId: rule?.childId ?? ''
    })
    setShowRuleModal(true)
  }

  const submitRule = () => {
    const ok = actions.saveHabitRule({
      id: editing?.id,
      childId: ruleForm.childId || undefined,
      icon: ruleForm.icon,
      title: ruleForm.title,
      expectedAction: ruleForm.expectedAction,
      weight: ruleForm.weight,
      deductMedals: ruleForm.deductMedals,
      repairWindowHours: ruleForm.repairWindowHours,
      repeatThreshold: ruleForm.repeatThreshold
    })
    if (ok) setShowRuleModal(false)
  }

  const renderActions = (observation: HabitObservation) => {
    const cooling = Date.now() - new Date(observation.at).getTime() < HABIT_LIMITS.cooloffMinutes * 60000
    if (observation.status === 'pending_repair') {
      return (
        <div className="habit-actions">
          <button className="btn btn-primary btn-sm" onClick={() => actions.repairHabit(observation.id, 'parent')}>
            已经收拾好了
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => actions.excuseHabit(observation.id)}>
            这次不算
          </button>
          {cooling && (
            <button className="btn btn-ghost btn-sm" onClick={() => actions.revokeHabit(observation.id)}>
              记错了
            </button>
          )}
        </div>
      )
    }
    if (observation.status === 'pending_help') {
      return (
        <div className="habit-actions">
          <button className="btn btn-primary btn-sm" onClick={() => actions.excuseHabit(observation.id)}>
            确实弄不了，免除
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => actions.excuseHabit(observation.id)}>
            一起想办法
          </button>
        </div>
      )
    }
    if (observation.status === 'pending_confirm') {
      return (
        <div className="habit-actions">
          <button className="btn btn-primary btn-sm" onClick={() => actions.confirmHabitProof(observation.id)}>
            确认收拾好了
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => actions.rejectHabitProof(observation.id)}>
            还没收拾
          </button>
        </div>
      )
    }
    if (observation.status === 'disputed') {
      return (
        <div className="habit-actions">
          <button className="btn btn-primary btn-sm" onClick={() => actions.resolveHabitDispute(observation.id, 'keep')}>
            是他的，继续修
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => actions.resolveHabitDispute(observation.id, 'excuse')}>
            不是他的，免除
          </button>
        </div>
      )
    }
    if (observation.status === 'expired_deducted') {
      return (
        <div className="habit-actions">
          <button className="btn btn-ghost btn-sm" onClick={() => actions.makeupHabit(observation.id)}>
            {habitNoBalanceLabel(observation.status, observation.actualDeducted)
              ? '未扣章无需退回'
              : '补修退回'}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => actions.excuseHabit(observation.id)}>
            这次不算
          </button>
        </div>
      )
    }
    return null
  }

  return (
    <div className="habits-page">
      <section className="habits-head card">
        <div className="habits-head-main">
          <span className="habits-head-icon">🧹</span>
          <div className="habits-head-text">
            <p className="hero-kicker">习惯提醒</p>
            <h2>
              今天记了 <em>{todayList.filter((item) => item.kind === 'reminder').length}</em> 条，文明瞬间{' '}
              <em>{todayList.filter((item) => item.kind === 'civil').length}</em> 次
            </h2>
            <p className="habits-tip">
              先给时间收拾，超时才结算；只有同一个规则 7 天内第 {HABIT_LIMITS.singleRuleDeductCap} 次超时才扣章。
            </p>
          </div>
        </div>
        <div className="habits-head-actions">
          <button className="btn btn-primary" onClick={() => openRecord('reminder')} disabled={!settings.enabled}>
            + 记一条
          </button>
          <button className="btn btn-ghost" onClick={() => openRecord('civil')} disabled={!settings.enabled}>
            ✨ 记文明瞬间
          </button>
        </div>
      </section>

      <div className="habits-tabs">
        {SUB_TABS.map((item) => (
          <button
            key={item.key}
            className={`habits-tab ${sub === item.key ? 'active' : ''}`}
            onClick={() => setSub(item.key)}
          >
            <span>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </div>

      {sub === 'today' && (
        <div className="habits-today">
          {children.map((child) => {
            const used = habitDailyUsed(data, child.id, today)
            const list = observations.filter(
              (item) => item.childId === child.id && habitObservationDay(item) === today
            )
            return (
              <section key={child.id} className="card habit-child-card">
                <header className="habit-child-head">
                  <span className="habit-child-avatar">{child.avatar}</span>
                  <div className="habit-child-id">
                    <strong className="habit-child-name">{child.name}</strong>
                    <span className="habit-child-meter">
                      提醒 {used}/{settings.dailyLimit} · 文明 {civilCount(data, child.id)} 次
                    </span>
                  </div>
                  <div className="habit-child-quick">
                    <button
                      className="habit-quick-btn"
                      onClick={() => openRecord('reminder', child.id)}
                      disabled={!settings.enabled}
                    >
                      + 提醒
                    </button>
                    <button
                      className="habit-quick-btn civil"
                      onClick={() => openRecord('civil', child.id)}
                      disabled={!settings.enabled}
                    >
                      ✨ 文明
                    </button>
                  </div>
                </header>
                <div className="habit-child-bar">
                  <i style={{ width: `${Math.min(100, (used / Math.max(1, settings.dailyLimit)) * 100)}%` }} />
                </div>
                {list.length === 0 ? (
                  <div className="habit-empty">
                    <span className="habit-empty-icon">🌤️</span>
                    <div>
                      <strong>今天还没有记录，挺好。</strong>
                      <em>做到了就记一个文明瞬间，攒着换小标兵。</em>
                    </div>
                  </div>
                ) : (
                  <ul className="habit-timeline">
                    {list.map((observation) => (
                      <li key={observation.id} className={`habit-item tone-${STATUS_TONE[observation.status]}`}>
                        <div className="habit-item-main">
                          <span className="habit-item-time">{timeText(observation.at)}</span>
                          <span className="habit-item-icon">{observation.kind === 'civil' ? '✨' : '•'}</span>
                          <div className="habit-item-text">
                            <strong>{observation.title}</strong>
                            <span className="habit-item-sub">
                              {observation.expectedAction}
                              {observation.location ? ` · ${observation.location}` : ''}
                              {observation.note ? ` · ${observation.note}` : ''}
                            </span>
                          </div>
                          <span className={`habit-chip ${STATUS_TONE[observation.status]}`}>
                            {habitNoBalanceLabel(observation.status, observation.actualDeducted) ??
                              STATUS_LABEL[observation.status]}
                          </span>
                        </div>
                        {(observation.kind === 'civil' || !isClosedHabitStatus(observation.status)) && (
                          <div className="habit-item-foot">
                            <span className="habit-item-deadline">{deadlineText(observation)}</span>
                            {observation.photoName && (
                              <img
                                className="habit-photo"
                                src={`app-media://habits/${encodeURIComponent(observation.photoName)}`}
                                alt="定位照"
                              />
                            )}
                            {observation.batchId && observation.status === 'pending_repair' && (
                              <button
                                className="btn btn-ghost btn-sm"
                                onClick={() => actions.revokeHabitBatch(observation.batchId!)}
                              >
                                整批撤销
                              </button>
                            )}
                          </div>
                        )}
                        {renderActions(observation)}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      )}

      {sub === 'rules' && (
        <div className="habits-rules">
          <div className="habits-rules-head">
            <p className="habits-tip">
              公约写清"应该怎么做"，孩子才知道怎么改。同一规则 7 天内第 {HABIT_LIMITS.singleRuleDeductCap} 次超时才扣章。
            </p>
            <div className="habits-head-actions">
              <button className="btn btn-ghost" onClick={() => window.print()}>
                🖨 打印公约卡
              </button>
              <button className="btn btn-primary" onClick={() => openRule()}>
                + 新增公约
              </button>
            </div>
          </div>
          {(data.habitRules ?? []).length === 0 && <div className="empty-card">还没有公约，先加一条吧。</div>}
          <div className="habit-rule-list">
            {(data.habitRules ?? [])
              .slice()
              .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
              .map((rule) => (
                <article key={rule.id} className={`card habit-rule ${rule.enabled ? '' : 'disabled'}`}>
                  <span className="habit-rule-icon">{rule.icon}</span>
                  <div className="habit-rule-text">
                    <strong>{rule.title}</strong>
                    <span>
                      {rule.expectedAction} · {WEIGHT_LABEL[rule.weight]} · 扣 {rule.deductMedals} 枚 · {rule.repairWindowHours}h 内修好
                      {rule.childId ? ` · 仅 ${children.find((item) => item.id === rule.childId)?.name ?? '某个孩子'}` : ' · 全家共用'}
                    </span>
                  </div>
                  <div className="habit-rule-actions">
                    <button className="btn btn-ghost btn-sm" onClick={() => openRule(rule)}>
                      编辑
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => actions.toggleHabitRule(rule.id, !rule.enabled)}
                    >
                      {rule.enabled ? '停用' : '启用'}
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={async () => {
                        const ok = await confirm({
                          title: `删除「${rule.title}」？`,
                          message: '已经记下的记录会保留，只是以后不再出现这条公约。',
                          confirmText: '删除',
                          tone: 'danger',
                          icon: '🗑️'
                        })
                        if (ok) actions.deleteHabitRule(rule.id)
                      }}
                    >
                      删除
                    </button>
                  </div>
                </article>
              ))}
          </div>
        </div>
      )}

      {sub === 'weekly' && (
        <div className="habits-weekly">
          {children.map((child) => {
            const report = habitWeekReport(data, { childId: child.id })
            return (
              <section key={child.id} className="card habit-report">
                <header className="habit-child-head">
                  <span className="habit-child-name">
                    {child.avatar} {child.name}
                  </span>
                  <span className="habit-child-meter">近 7 天</span>
                </header>
                <div className="habit-report-grid">
                  <div>
                    <strong>{report.total}</strong>
                    <span>提醒</span>
                  </div>
                  <div>
                    <strong>{report.repaired}</strong>
                    <span>按时收拾</span>
                  </div>
                  <div>
                    <strong>{report.expiredDeducted + report.expiredNoDeduct}</strong>
                    <span>超时</span>
                  </div>
                  <div>
                    <strong>{report.deducted}</strong>
                    <span>扣章</span>
                  </div>
                  <div>
                    <strong>{report.civil}</strong>
                    <span>文明瞬间</span>
                  </div>
                </div>
                {report.topScenes[0] && (
                  <p className="habit-report-tip">
                    最常出问题的地方：{report.topScenes[0].title}（{report.topScenes[0].count} 次）
                  </p>
                )}
              </section>
            )
          })}
        </div>
      )}

      {sub === 'settings' && (
        <div className="habits-settings">
          <section className="habit-set-card">
            <header className="habit-set-head">
              <span className="habit-set-icon">🎚️</span>
              <div className="habit-set-title">
                <strong>开关</strong>
                <em>总开关关掉后，记录与结算一起停下</em>
              </div>
              <span className={`habit-set-badge ${settings.enabled ? 'is-on' : ''}`}>
                {settings.enabled ? '运行中' : '已暂停'}
              </span>
            </header>
            <div className="habit-set-list">
              <div className="habit-set-row">
                <span className="habit-set-text">
                  <strong>开启习惯提醒</strong>
                  <em>关掉后不再记录，也不再结算</em>
                </span>
                <label className="habit-switch">
                  <input
                    type="checkbox"
                    checked={settings.enabled}
                    onChange={(event) => actions.updateHabitSettings({ enabled: event.target.checked })}
                  />
                  <span className="habit-switch-track" aria-hidden="true" />
                  <span className="habit-switch-text">{settings.enabled ? '开' : '关'}</span>
                </label>
              </div>
              <div className="habit-set-row">
                <span className="habit-set-text">
                  <strong>孩子说“修好了”就算通过</strong>
                  <em>默认开启；关掉后需要家长确认照片或现场</em>
                </span>
                <label className="habit-switch">
                  <input
                    type="checkbox"
                    checked={settings.autoApproveProof}
                    onChange={(event) => actions.updateHabitSettings({ autoApproveProof: event.target.checked })}
                  />
                  <span className="habit-switch-track" aria-hidden="true" />
                  <span className="habit-switch-text">{settings.autoApproveProof ? '开' : '关'}</span>
                </label>
              </div>
            </div>
          </section>

          <section className="habit-set-card">
            <header className="habit-set-head">
              <span className="habit-set-icon">🎯</span>
              <div className="habit-set-title">
                <strong>每天记多少</strong>
                <em>按孩子分别计算，达到上限当天就不再让记</em>
              </div>
            </header>
            <div className="habit-set-list">
              <div className="habit-set-row">
                <span className="habit-set-text">
                  <strong>不文明行为 · 每天最多</strong>
                  <em>默认 3 条，避免一天连着记把孩子记烦</em>
                </span>
                <div className="habit-stepper">
                  <button
                    type="button"
                    aria-label="减少"
                    disabled={settings.dailyLimit <= 1}
                    onClick={() => actions.updateHabitSettings({ dailyLimit: Math.max(1, settings.dailyLimit - 1) })}
                  >
                    −
                  </button>
                  <span className="habit-stepper-value">
                    {settings.dailyLimit}
                    <i>条</i>
                  </span>
                  <button
                    type="button"
                    aria-label="增加"
                    disabled={settings.dailyLimit >= 9}
                    onClick={() => actions.updateHabitSettings({ dailyLimit: Math.min(9, settings.dailyLimit + 1) })}
                  >
                    +
                  </button>
                </div>
              </div>
              <div className="habit-set-row">
                <span className="habit-set-text">
                  <strong>文明瞬间 · 每天最多</strong>
                  <em>正向记录放宽一些，默认 9 次，夸得多一点不吃亏</em>
                </span>
                <div className="habit-stepper">
                  <button
                    type="button"
                    aria-label="减少"
                    disabled={settings.civilDailyLimit <= 1}
                    onClick={() =>
                      actions.updateHabitSettings({ civilDailyLimit: Math.max(1, settings.civilDailyLimit - 1) })
                    }
                  >
                    −
                  </button>
                  <span className="habit-stepper-value">
                    {settings.civilDailyLimit}
                    <i>次</i>
                  </span>
                  <button
                    type="button"
                    aria-label="增加"
                    disabled={settings.civilDailyLimit >= 9}
                    onClick={() =>
                      actions.updateHabitSettings({ civilDailyLimit: Math.min(9, settings.civilDailyLimit + 1) })
                    }
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="habit-set-card">
            <header className="habit-set-head">
              <span className="habit-set-icon">📷</span>
              <div className="habit-set-title">
                <strong>定位照</strong>
                <em>拍一张现场，孩子更容易找到问题在哪</em>
              </div>
              <span className={`habit-set-badge ${settings.showPhotoToChild ? 'is-on' : ''}`}>
                {settings.showPhotoToChild ? '孩子可见' : '孩子不可见'}
              </span>
            </header>
            <div className="habit-set-list">
              <div className="habit-set-row">
                <span className="habit-set-text">
                  <strong>把定位照给孩子看</strong>
                  <em>关掉只影响照片；文字与位置照常展示</em>
                </span>
                <label className="habit-switch">
                  <input
                    type="checkbox"
                    checked={settings.showPhotoToChild}
                    onChange={(event) => actions.updateHabitSettings({ showPhotoToChild: event.target.checked })}
                  />
                  <span className="habit-switch-track" aria-hidden="true" />
                  <span className="habit-switch-text">{settings.showPhotoToChild ? '开' : '关'}</span>
                </label>
              </div>
              <div className={`habit-set-row ${settings.showPhotoToChild ? '' : 'is-muted'}`}>
                <span className="habit-set-text">
                  <strong>保留多久后清理</strong>
                  <em>照片只在本机；设为 0 表示跟着这条记录一起消失</em>
                </span>
                <div className="habit-stepper">
                  <button
                    type="button"
                    aria-label="减少"
                    disabled={settings.photoRetentionDays <= 0}
                    onClick={() =>
                      actions.updateHabitSettings({
                        photoRetentionDays: Math.max(0, settings.photoRetentionDays - 1)
                      })
                    }
                  >
                    −
                  </button>
                  <span className="habit-stepper-value">
                    {settings.photoRetentionDays === 0 ? '跟随记录' : settings.photoRetentionDays}
                    {settings.photoRetentionDays === 0 ? null : <i>天</i>}
                  </span>
                  <button
                    type="button"
                    aria-label="增加"
                    disabled={settings.photoRetentionDays >= 30}
                    onClick={() =>
                      actions.updateHabitSettings({
                        photoRetentionDays: Math.min(30, settings.photoRetentionDays + 1)
                      })
                    }
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section className="habit-set-card">
            <header className="habit-set-head">
              <span className="habit-set-icon">🏠</span>
              <div className="habit-set-title">
                <strong>家庭空间</strong>
                <em>记录「在哪儿」的候选，全端共用；手机 / 平板会跟着同步</em>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm habit-set-action"
                disabled={roomsBusy}
                onClick={() => void refreshRoomsFromMi()}
              >
                {roomsBusy ? '同步中…' : '从米家同步'}
              </button>
            </header>
            {familyRooms.length === 0 ? (
              <p className="habit-set-empty">
                还没有空间清单。点「从米家同步」按家里房间自动导入，或在下面直接添加。
              </p>
            ) : (
              <div className="habit-room-list">
                {familyRooms.map((room) => (
                  <span key={room} className="habit-room-tag">
                    {room}
                    <button
                      type="button"
                      aria-label={`删除 ${room}`}
                      onClick={() =>
                        actions.updateHabitSettings({
                          rooms: familyRooms.filter((item) => item !== room)
                        })
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="habit-room-add">
              <input
                className="habit-input"
                maxLength={12}
                value={newRoom}
                placeholder="添加一个空间，如「阳台」「车上」"
                onChange={(event) => setNewRoom(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') addRoomManually()
                }}
              />
              <button type="button" className="btn btn-secondary btn-sm" onClick={addRoomManually}>
                添加
              </button>
            </div>
            <p className="habit-set-note">
              按「米家房间 + 手工添加」合并去重，最多 {HABIT_ROOM_LIMIT} 个；弹窗里临时写的空间也会自动进来。
            </p>
          </section>

          <p className="habits-tip habit-set-footnote">
            7 天内总量最多扣 {HABIT_LIMITS.totalDeductCap} 枚勋章，单条规则最多扣 {HABIT_LIMITS.singleRuleDeductCap} 次；
            到顶后自动转成「只提醒不扣章」，不会一直往下扣。
          </p>
        </div>
      )}

      {recording && (
        <Modal
          title={kind === 'civil' ? '记一个文明瞬间' : '记一条不文明行为'}
          subtitle={
            kind === 'civil' ? '顺手做对的小事，也值得被看见' : '先说清楚问题在哪，再给孩子一点时间自己收拾'
          }
          icon={<span>{kind === 'civil' ? '✨' : '🧹'}</span>}
          variant="habit"
          onClose={closeRecord}
          footer={
            <div className="habit-form-foot">
              <button className="btn btn-ghost" onClick={closeRecord}>
                取消
              </button>
              <button className="btn btn-primary" onClick={submitRecord}>
                {kind === 'civil' ? '记下这个瞬间' : '记下，给他时间收拾'}
              </button>
            </div>
          }
        >
          <div className="habit-form">
            {kind === 'reminder' && (
              <div className="habit-form-block">
                <p className="habit-form-label">发生了什么</p>
                <div className="habit-scene-grid">
                  {rules.map((rule) => (
                    <button
                      key={rule.id}
                      className={`habit-scene ${selectedRules.includes(rule.id) ? 'active' : ''}`}
                      onClick={() =>
                        setSelectedRules((prev) =>
                          prev.includes(rule.id) ? prev.filter((id) => id !== rule.id) : [...prev, rule.id]
                        )
                      }
                    >
                      <span className="habit-scene-icon">{rule.icon}</span>
                      <span className="habit-scene-text">
                        <strong>{rule.title}</strong>
                        <em>{rule.expectedAction}</em>
                      </span>
                      <i className="habit-scene-check">✓</i>
                    </button>
                  ))}
                </div>
                <div className="habit-custom">
                  <input
                    className="habit-input"
                    placeholder="或者自己写一句（如：水杯放在沙发上）"
                    value={customTitle}
                    maxLength={24}
                    onChange={(event) => setCustomTitle(event.target.value)}
                  />
                  {customTitle.trim() && (
                    <input
                      className="habit-input"
                      placeholder="应该怎么做（如：放回厨房沥水架）"
                      value={customAction}
                      maxLength={30}
                      onChange={(event) => setCustomAction(event.target.value)}
                    />
                  )}
                </div>
              </div>
            )}

            {kind === 'civil' && (
              <div className="habit-form-block">
                <p className="habit-form-label">做对了什么</p>
                <div className="habit-custom">
                  <input
                    className="habit-input"
                    placeholder="如：主动把鞋摆整齐 / 垃圾顺手带下楼"
                    value={customTitle}
                    maxLength={24}
                    onChange={(event) => setCustomTitle(event.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="habit-form-block">
              <p className="habit-form-label">是谁</p>
              <div className="habit-kid-chips">
                {children.map((child) => {
                  const used = habitDailyUsed(data, child.id, today)
                  const full = kind === 'civil' ? false : used >= settings.dailyLimit
                  const active = selectedKids.includes(child.id)
                  return (
                    <button
                      key={child.id}
                      className={`habit-kid ${active ? 'active' : ''} ${full ? 'disabled' : ''}`}
                      disabled={full}
                      onClick={() =>
                        setSelectedKids((prev) =>
                          prev.includes(child.id) ? prev.filter((id) => id !== child.id) : [...prev, child.id]
                        )
                      }
                    >
                      <span>{child.avatar}</span>
                      {child.name}
                      <em>{full ? '今天已到上限' : `已记 ${used}/${settings.dailyLimit}`}</em>
                    </button>
                  )
                })}
              </div>
              {selectedKids.length > 1 && (
                <p className="habit-form-hint">
                  会为 {selectedKids.length} 个孩子各生成一条独立记录，各自计时、各自结算。
                </p>
              )}
            </div>

            {kind === 'reminder' && (
              <div className="habit-form-block">
                <p className="habit-form-label">
                  在哪儿
                  {familyRooms.length > 0 && (
                    <em className="habit-form-source">🏠 家庭空间 · 全端同步</em>
                  )}
                </p>
                <div className="habit-loc-chips">
                  {locationOptions.map((item) => (
                    <button
                      key={item}
                      className={`habit-loc ${familyRooms.includes(item) ? 'habit-loc-mi' : ''} ${
                        location === item ? 'active' : ''
                      }`}
                      onClick={() => {
                        setLocation(location === item ? '' : item)
                        setCustomLocation('')
                      }}
                    >
                      {item}
                    </button>
                  ))}
                </div>
                <input
                  className="habit-input"
                  value={customLocation}
                  maxLength={12}
                  onChange={(event) => {
                    setCustomLocation(event.target.value)
                    if (event.target.value.trim()) setLocation('')
                  }}
                  placeholder="也可以自己写，比如「奶奶家」「车上」"
                />
                {customLocation.trim() && (
                  <p className="habit-form-hint">
                    「{customLocation.trim()}」将加入家庭空间，下次所有设备都能直接点
                  </p>
                )}
              </div>
            )}

            <div className="habit-form-block">
              <p className="habit-form-label">备注（可选，60 字内）</p>
              <input
                className="habit-input"
                value={note}
                maxLength={60}
                onChange={(event) => setNote(event.target.value)}
                placeholder="不写也可以"
              />
            </div>

            {kind === 'reminder' && (
              <div className="habit-form-block">
                <p className="habit-form-label">定位照（必填，现场凭证）</p>
                {photoPreview ? (
                  <div className="habit-photo-edit">
                    <img src={photoPreview} alt="定位照" />
                    <button className="btn btn-ghost btn-sm" onClick={() => setCameraOpen(true)}>
                      重拍
                    </button>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        if (photoName) void window.babyAPI?.deleteHabitPhoto?.(photoName)
                        setPhotoName('')
                        setPhotoPreview('')
                      }}
                    >
                      删除
                    </button>
                  </div>
                ) : (
                  <button className="habit-photo-btn" onClick={() => setCameraOpen(true)}>
                    <span>📷</span>
                    <strong>拍一张</strong>
                    <em>只拍物品和位置，尽量别拍脸</em>
                  </button>
                )}
              </div>
            )}

          </div>
        </Modal>
      )}

      {cameraOpen && (
        <CameraCapture
          title="拍一张定位照"
          hint="只拍物品和位置，尽量别拍脸；照片仅存在本机"
          onCapture={capture}
          onClose={() => setCameraOpen(false)}
        />
      )}

      {showRuleModal && (
        <Modal title={editing ? '编辑公约' : '新增公约'} onClose={() => setShowRuleModal(false)}>
          <div className="habit-form">
            <div className="habit-form-block">
              <p className="habit-form-label">图标</p>
              <div className="habit-loc-chips">
                {['🧦', '👟', '🗑️', '🧸', '📚', '🍚', '🪥', '🎒', '✨'].map((icon) => (
                  <button
                    key={icon}
                    className={`habit-loc ${ruleForm.icon === icon ? 'active' : ''}`}
                    onClick={() => setRuleForm((prev) => ({ ...prev, icon }))}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </div>
            <div className="habit-form-block">
              <p className="habit-form-label">公约名字</p>
              <input
                value={ruleForm.title}
                maxLength={16}
                placeholder="如：袜子不乱丢"
                onChange={(event) => setRuleForm((prev) => ({ ...prev, title: event.target.value }))}
              />
            </div>
            <div className="habit-form-block">
              <p className="habit-form-label">应该怎么做（孩子看得懂的一句话）</p>
              <input
                value={ruleForm.expectedAction}
                maxLength={30}
                placeholder="如：脱下来放进脏衣篮"
                onChange={(event) => setRuleForm((prev) => ({ ...prev, expectedAction: event.target.value }))}
              />
            </div>
            <div className="habit-form-row">
              <label>
                权重
                <select
                  value={ruleForm.weight}
                  onChange={(event) =>
                    setRuleForm((prev) => ({ ...prev, weight: Number(event.target.value) as HabitWeight }))
                  }
                >
                  <option value={1}>轻</option>
                  <option value={2}>中</option>
                  <option value={3}>重</option>
                </select>
              </label>
              <label>
                扣几枚
                <input
                  type="number"
                  min={1}
                  max={3}
                  value={ruleForm.deductMedals}
                  onChange={(event) => setRuleForm((prev) => ({ ...prev, deductMedals: Number(event.target.value) }))}
                />
              </label>
              <label>
                修复窗口(小时)
                <input
                  type="number"
                  min={1}
                  max={48}
                  value={ruleForm.repairWindowHours}
                  onChange={(event) =>
                    setRuleForm((prev) => ({ ...prev, repairWindowHours: Number(event.target.value) }))
                  }
                />
              </label>
              <label>
                第几次超时才扣
                <input
                  type="number"
                  min={1}
                  max={9}
                  value={ruleForm.repeatThreshold}
                  onChange={(event) => setRuleForm((prev) => ({ ...prev, repeatThreshold: Number(event.target.value) }))}
                />
              </label>
            </div>
            <div className="habit-form-block">
              <p className="habit-form-label">适用谁</p>
              <div className="habit-loc-chips">
                <button
                  className={`habit-loc ${ruleForm.childId === '' ? 'active' : ''}`}
                  onClick={() => setRuleForm((prev) => ({ ...prev, childId: '' }))}
                >
                  全家共用
                </button>
                {children.map((child) => (
                  <button
                    key={child.id}
                    className={`habit-loc ${ruleForm.childId === child.id ? 'active' : ''}`}
                    onClick={() => setRuleForm((prev) => ({ ...prev, childId: child.id }))}
                  >
                    {child.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="habit-form-foot">
              <button className="btn btn-ghost" onClick={() => setShowRuleModal(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={submitRule}>
                保存
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* 只在打印时出现：贴冰箱的那张公约卡 */}
      <section className="habit-print-card">
        <h1>我们家的小公约</h1>
        <p className="habit-print-sub">
          {activeChild ? `${activeChild.name} · ` : ''}
          {today} 起生效
        </p>
        <ol>
          {printRules.map((rule) => (
            <li key={rule.id}>
              <span className="habit-print-icon">{rule.icon}</span>
              <div>
                <strong>{rule.title}</strong>
                <span className="habit-print-do">要做的是：{rule.expectedAction}</span>
              </div>
            </li>
          ))}
        </ol>
        {printRules.length === 0 && <p>还没有写公约。</p>}
        <p className="habit-print-foot">
          看到就记一下 · 记账前先给时间收拾 · 收拾好了这件事就算过去
        </p>
        <div className="habit-print-sign">
          <span>孩子签名：____________</span>
          <span>家长签名：____________</span>
        </div>
      </section>
    </div>
  )
}
