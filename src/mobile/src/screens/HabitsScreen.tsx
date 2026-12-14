import { useEffect, useMemo, useState } from 'react'
import type {
  HabitObservation,
  HabitObservationStatus,
  HabitRule,
  HabitWeight,
  WorkImage
} from '@shared/types'
import {
  HABIT_DEFAULT_SETTINGS,
  HABIT_LIMITS,
  civilCount,
  habitDailyUsed,
  habitWeekReport,
  isClosedHabitStatus
} from '@shared/habits'
import ConnectionBadge from '../components/ConnectionBadge'
import ChildSwitch from '../components/ChildSwitch'
import EmptyState from '../components/EmptyState'
import Sheet from '../components/Sheet'
import PhotoPicker from '../components/PhotoPicker'
import { syncEngine, useMobileStore } from '../lib/store'
import { confirm } from '../lib/confirm'
import { deleteLocalImage } from '../lib/image'
import { dayLabel, formatTime, todayKey } from '../lib/format'

type Kind = 'reminder' | 'civil'
type SubTab = 'today' | 'rules' | 'weekly'

const SUB_TABS: Array<{ key: SubTab; label: string }> = [
  { key: 'today', label: '今日' },
  { key: 'rules', label: '公约' },
  { key: 'weekly', label: '周报' }
]

const STATUS_LABEL: Record<HabitObservationStatus, string> = {
  pending_repair: '等收拾',
  pending_help: '等家长一起弄',
  pending_confirm: '等家长确认',
  disputed: '等家长裁定',
  repaired: '已收拾',
  expired_no_deduct: '超时·未扣章',
  expired_deducted: '超时·已扣章',
  excused: '这次不算',
  revoked: '已撤销',
  logged: '文明瞬间'
}

const WEIGHT_LABEL: Record<HabitWeight, string> = { 1: '轻', 2: '中', 3: '重' }

function deadlineText(observation: HabitObservation): string {
  if (observation.kind === 'civil') return '只记录，不进结算'
  if (isClosedHabitStatus(observation.status)) return ''
  const diff = new Date(observation.repairDeadline).getTime() - Date.now()
  if (diff <= 0) return '已超时，等电脑端结算'
  const hours = Math.floor(diff / 3_600_000)
  const minutes = Math.floor((diff % 3_600_000) / 60_000)
  return hours >= 1 ? `还剩 ${hours} 小时 ${minutes} 分` : `还剩 ${minutes} 分钟`
}

function canRevoke(observation: HabitObservation): boolean {
  if (observation.status === 'revoked' || observation.status === 'excused') return false
  if (observation.status === 'repaired' || observation.status === 'logged') return false
  if (observation.status === 'expired_deducted') return true
  return Date.now() - new Date(observation.at).getTime() < HABIT_LIMITS.cooloffMinutes * 60_000
}

/** 习惯照片走电脑端媒体链路，按需拉缩略图 */
function HabitThumb({ name }: { name: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void syncEngine.mediaUrl(name, 'thumb').then((next) => {
      if (alive) setUrl(next)
    })
    return () => {
      alive = false
    }
  }, [name])
  if (!url) return null
  return <img className="habits-photo" src={url} alt="定位照" loading="lazy" />
}

export default function HabitsScreen() {
  const state = useMobileStore()
  const parts = state.parts
  const children = parts?.meta.children ?? []
  const habits = parts?.habits
  const observations = habits?.observations ?? []
  const rules = habits?.rules ?? []
  const settings = { ...HABIT_DEFAULT_SETTINGS, ...(habits?.settings ?? {}) }
  const rooms = settings.rooms ?? []
  const activeChildId = state.activeChildId
  const today = todayKey()

  const [sub, setSub] = useState<SubTab>('today')
  const [kind, setKind] = useState<Kind>('reminder')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [selectedKids, setSelectedKids] = useState<string[]>([])
  const [selectedRules, setSelectedRules] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const [action, setAction] = useState('')
  const [location, setLocation] = useState('')
  const [customLocation, setCustomLocation] = useState('')
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<WorkImage[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [detailId, setDetailId] = useState<string | null>(null)

  const source = useMemo(() => ({ habitObservations: observations }), [observations])
  const weekRows = useMemo(
    () => children.map((child) => ({ child, report: habitWeekReport(source, { childId: child.id }) })),
    [children, source]
  )

  /** 今日列表跟着顶部孩子切换走：只展示当前孩子的记录 */
  const visibleChildren = useMemo(() => {
    const active = children.find((child) => child.id === activeChildId)
    return active ? [active] : children
  }, [children, activeChildId])

  const childNames = useMemo(() => {
    const map: Record<string, string> = {}
    for (const child of children) map[child.id] = child.name
    return map
  }, [children])

  const detail = detailId ? observations.find((item) => item.id === detailId) ?? null : null
  const detailSiblings = detail?.batchId
    ? observations.filter((item) => item.batchId === detail.batchId && item.id !== detail.id)
    : []

  const todayOf = (childId: string) =>
    observations
      .filter((item) => item.childId === childId && item.date === today && item.childVisible !== false)
      .sort((left, right) => right.at.localeCompare(left.at))

  const family = useMemo(() => {
    const rows = observations.filter((item) => item.date === today && item.childVisible !== false)
    return {
      reminders: rows.filter((item) => item.kind === 'reminder').length,
      civil: rows.filter((item) => item.kind === 'civil').length,
      pending: rows.filter((item) => item.status === 'pending_repair').length
    }
  }, [observations, today])

  const openComposer = (next: Kind, presetChildId?: string) => {
    const preset = presetChildId ?? activeChildId ?? children[0]?.id
    setKind(next)
    setSelectedKids(preset ? [preset] : [])
    setSelectedRules([])
    setTitle('')
    setAction('')
    setLocation(rooms[0] ?? '')
    setCustomLocation('')
    setNote('')
    setPhotos([])
    setError(null)
    setSheetOpen(true)
  }

  const closeComposer = () => {
    if (busy) return
    for (const image of photos) {
      if (image.path.startsWith('local:')) void deleteLocalImage(image.path)
    }
    setPhotos([])
    setSheetOpen(false)
  }

  const toggleKid = (childId: string) => {
    const next = selectedKids.includes(childId)
      ? selectedKids.filter((id) => id !== childId)
      : [...selectedKids, childId]
    setSelectedKids(next)
    // 专属公约只对该孩子生效：换孩子后把不再适用的已选公约去掉
    setSelectedRules((prev) =>
      prev.filter((ruleId) => {
        const rule = rules.find((item) => item.id === ruleId)
        if (!rule || !rule.enabled) return false
        return !rule.childId || (next.length === 1 && next[0] === rule.childId)
      })
    )
  }

  const rulesForKids = rules.filter(
    (rule) =>
      rule.enabled &&
      (!rule.childId || (selectedKids.length === 1 && selectedKids[0] === rule.childId))
  )

  const toggleRule = (ruleId: string) => {
    setSelectedRules((prev) =>
      prev.includes(ruleId) ? prev.filter((id) => id !== ruleId) : [...prev, ruleId]
    )
  }

  const submit = async () => {
    if (busy) return
    if (!settings.enabled) {
      setError('电脑端把习惯提醒暂停了，先在家长中心打开')
      return
    }
    if (selectedKids.length === 0) {
      setError(kind === 'civil' ? '先勾选是哪个孩子的文明瞬间' : '先勾选这条提醒记给谁')
      return
    }
    if (kind === 'reminder' && selectedRules.length === 0 && !title.trim()) {
      setError('选一条公约，或者写一句发生了什么')
      return
    }
    if (kind === 'civil' && !title.trim()) {
      setError('写一句做对了什么，孩子更知道被夸在哪')
      return
    }
    setBusy(true)
    setError(null)
    try {
      let photoName: string | undefined
      if (kind === 'reminder' && photos[0]) {
        const uploaded = await syncEngine.uploadHabitPhoto(photos[0].path, photos[0].mime)
        if (uploaded) photoName = uploaded
      }
      const manual = customLocation.trim()
      const outcome = await syncEngine.recordHabits({
        childIds: selectedKids,
        ruleIds: kind === 'reminder' && selectedRules.length > 0 ? selectedRules : undefined,
        kind,
        title: kind === 'civil' || selectedRules.length === 0 ? title.trim() || undefined : undefined,
        expectedAction:
          kind === 'civil' || selectedRules.length === 0 ? action.trim() || undefined : undefined,
        location: kind === 'reminder' ? manual || location.trim() || undefined : undefined,
        note: note.trim() || undefined,
        photoName
      })
      if (outcome.created.length === 0) {
        setError(
          outcome.skipped.some((item) => item.reason === 'daily_limit')
            ? '选的孩子今天已经记满了，明天再记'
            : '刚记过同一条，过一会儿再试'
        )
        return
      }
      if (manual) void syncEngine.addHabitRoom(manual)
      for (const image of photos) {
        if (image.path.startsWith('local:')) void deleteLocalImage(image.path)
      }
      setPhotos([])
      setSheetOpen(false)
      const skipped = outcome.skipped.length
      const base =
        kind === 'civil'
          ? `记下了 ${outcome.created.length} 个文明瞬间 ✨`
          : `记下 ${outcome.created.length} 条，先给时间收拾`
      setFeedback(
        skipped > 0 ? `${base}；${skipped} 个孩子跳过（今天记满或刚记过）` : base
      )
    } finally {
      setBusy(false)
    }
  }

  const revokeOne = async (observation: HabitObservation) => {
    const okay = await confirm({
      title: '撤销这条记录？',
      message: '记错了可以撤销。撤销后不扣章，也不计入周报。',
      confirmText: '撤销',
      tone: 'danger'
    })
    if (okay) await syncEngine.revokeHabit(observation.id)
  }

  const revokeBatch = async (batchId: string) => {
    const okay = await confirm({
      title: '整批撤销？',
      message: '同一批给孩子记下的几条会一起撤销，不扣章、不计入周报。',
      confirmText: '整批撤销',
      tone: 'danger'
    })
    if (okay) await syncEngine.revokeHabitBatch(batchId)
  }

  const excuseOne = async (observation: HabitObservation) => {
    await syncEngine.excuseHabit(observation.id)
  }

  const toggleRuleEnabled = async (rule: HabitRule) => {
    if (rule.enabled) {
      const okay = await confirm({
        title: `停用「${rule.title}」？`,
        message: '停用后记录时不再出现这条公约，历史记录不受影响。',
        confirmText: '停用',
        tone: 'warn'
      })
      if (!okay) return
    }
    await syncEngine.toggleHabitRule(rule.id, !rule.enabled)
  }

  const renderRow = (observation: HabitObservation) => {
    const isMine = observation.childId === activeChildId
    const showPhoto = settings.showPhotoToChild !== false && observation.photoName
    const kidCanAct = isMine && observation.status === 'pending_repair'
    return (
      <li key={observation.id} className={`habits-item state-${observation.status}`}>
        <button
          type="button"
          className="habits-item-open"
          onClick={() => setDetailId(observation.id)}
          aria-label={`查看「${observation.title}」详情`}
        >
          <span className="habits-item-head">
            <strong>
              {observation.kind === 'civil' ? '✨ ' : ''}
              {observation.title}
              {observation.location && (
                <span className="habits-item-place">（{observation.location}）</span>
              )}
            </strong>
            <span className={`habits-state state-${observation.status}`}>
              {STATUS_LABEL[observation.status]}
            </span>
          </span>
          <span className="habits-item-sub">
            {formatTime(observation.at)}
            {observation.kind === 'reminder' && deadlineText(observation)
              ? ` · ${deadlineText(observation)}`
              : ''}
          </span>
        </button>
        {observation.kind === 'reminder' && observation.expectedAction && (
          <p className="habits-item-do">要做：{observation.expectedAction}</p>
        )}
        {observation.note && <p className="habits-item-note">{observation.note}</p>}
        {showPhoto && <HabitThumb name={observation.photoName!} />}

        {kidCanAct && (
          <div className="habits-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void syncEngine.repairHabit(observation.id)}
            >
              我修好了
            </button>
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => void syncEngine.requestHabitHelp(observation.id)}
            >
              弄不了
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void syncEngine.disputeHabit(observation.id)}
            >
              不是我的
            </button>
          </div>
        )}

        {(observation.status === 'pending_repair' ||
          observation.status === 'pending_help' ||
          observation.status === 'expired_deducted') && (
          <div className="habits-parent-actions">
            <button type="button" onClick={() => void excuseOne(observation)}>
              这次不算
            </button>
            {observation.batchId && observation.status === 'pending_repair' && (
              <button type="button" onClick={() => void revokeBatch(observation.batchId!)}>
                整批撤销
              </button>
            )}
            {canRevoke(observation) && (
              <button type="button" onClick={() => void revokeOne(observation)}>
                记错了
              </button>
            )}
          </div>
        )}

        {!isMine && observation.status === 'pending_repair' && (
          <p className="habits-item-hint">切换到 {childName(children, observation.childId)} 后，可以让孩子自己点“我修好了”</p>
        )}
        {isMine &&
          (observation.status === 'pending_confirm' || observation.status === 'disputed') && (
            <p className="habits-item-hint">
              {observation.status === 'pending_confirm' ? '等家长确认照片或现场' : '等家长裁定'}，在电脑端处理
            </p>
          )}
      </li>
    )
  }

  if (!parts || !habits || children.length === 0) {
    return (
      <div className="screen">
        <EmptyState emoji="🧹" title="正在准备习惯提醒" hint="等电脑同步完成后就能看到孩子和家庭公约" />
      </div>
    )
  }

  const childNameOf = (id: string) => childName(children, id)

  return (
    <div className="screen habits-screen">
      <header className="screen-head">
        <div>
          <p className="screen-kicker">习惯提醒</p>
          <h1 className="screen-title">收拾一下</h1>
        </div>
        <ConnectionBadge
          channel={state.channel}
          channelLabel={state.channelLabel}
          syncing={state.syncing}
          pending={state.pending}
          desktopOnline={state.desktopOnline}
        />
      </header>

      <ChildSwitch
        children={children}
        activeId={activeChildId}
        onChange={(id) => void syncEngine.setActiveChild(id)}
      />

      <section className="habits-hero card">
        <div className="habits-hero-main">
          <span className="habits-hero-icon" aria-hidden="true">
            🧹
          </span>
          <div className="habits-hero-text">
            <p className="habits-hero-kicker">{settings.enabled ? '家庭公约进行中' : '已暂停记录'}</p>
            <h2>
              今天记了 <em>{family.reminders}</em> 条，文明瞬间 <em>{family.civil}</em> 次
            </h2>
            <p className="habits-hero-tip">
              {family.pending > 0
                ? `还有 ${family.pending} 件在等收拾，超时才结算；同一规则 7 天内第 ${HABIT_LIMITS.singleRuleDeductCap} 次超时才扣章。`
                : '没有待收拾的事，做到了就记一个文明瞬间。'}
            </p>
          </div>
        </div>
        <div className="habits-hero-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => openComposer('reminder')}
            disabled={!settings.enabled}
          >
            + 记一条
          </button>
          <button
            type="button"
            className="btn btn-soft"
            onClick={() => openComposer('civil')}
            disabled={!settings.enabled}
          >
            ✨ 文明瞬间
          </button>
        </div>
        {feedback && <p className="habits-feedback">{feedback}</p>}
      </section>

      <div className="segmented habits-tabs" role="tablist" aria-label="习惯提醒分区">
        {SUB_TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={sub === item.key}
            className={sub === item.key ? 'active' : ''}
            onClick={() => setSub(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {sub === 'today' && (
        <div className="habits-children">
          {visibleChildren.map((child) => {
            const rows = todayOf(child.id)
            const used = habitDailyUsed(source, child.id, today)
            const civilToday = rows.filter((item) => item.kind === 'civil').length
            const full = used >= settings.dailyLimit
            return (
              <section
                key={child.id}
                className={`habits-child card ${child.id === activeChildId ? 'active' : ''}`}
              >
                <header className="habits-child-head">
                  <p className="habits-child-meta">
                    今日提醒 {used}/{settings.dailyLimit} · 文明 {civilToday} 次 · 累计{' '}
                    {civilCount(source, child.id)} 次
                  </p>
                  <div className="habits-child-quick">
                    <button
                      type="button"
                      className="habits-mini-btn"
                      onClick={() => openComposer('reminder', child.id)}
                      disabled={!settings.enabled || full}
                    >
                      {full ? '记满了' : '+ 提醒'}
                    </button>
                    <button
                      type="button"
                      className="habits-mini-btn civil"
                      onClick={() => openComposer('civil', child.id)}
                      disabled={!settings.enabled}
                    >
                      ✨ 文明
                    </button>
                  </div>
                </header>
                <div className="habits-meter" aria-hidden="true">
                  <span
                    style={{
                      width: `${Math.min(100, (used / Math.max(1, settings.dailyLimit)) * 100)}%`
                    }}
                  />
                </div>
                {rows.length === 0 ? (
                  <p className="habits-empty-line">今天还没有记录，挺好。</p>
                ) : (
                  <ul className="habits-list">{rows.map((row) => renderRow(row))}</ul>
                )}
              </section>
            )
          })}
        </div>
      )}

      {sub === 'rules' && (
        <section className="habits-block">
          <p className="habits-tab-hint">
            公约的具体要求由电脑端家长中心维护；这里可以看每条要求，也能临时停用。
          </p>
          {rules.length === 0 ? (
            <EmptyState emoji="📜" title="还没有家庭公约" hint="在电脑端家长中心添加，手机会自动同步" />
          ) : (
            <ul className="habits-rules">
              {rules.map((rule) => (
                <li key={rule.id} className={`habits-rule card ${rule.enabled ? '' : 'off'}`}>
                  <span className="habits-rule-icon" aria-hidden="true">
                    {rule.icon}
                  </span>
                  <div className="habits-rule-text">
                    <strong>{rule.title}</strong>
                    <small>
                      {rule.expectedAction} · {WEIGHT_LABEL[rule.weight]} · 扣 {rule.deductMedals} 枚 ·{' '}
                      {rule.repairWindowHours}h 内修好
                    </small>
                    <small>
                      {rule.childId ? `${childNameOf(rule.childId)} 专属` : '全家共用'} · 7 天内第{' '}
                      {rule.repeatThreshold} 次超时才扣章
                    </small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.enabled}
                    aria-label={`${rule.enabled ? '停用' : '启用'}${rule.title}`}
                    className={`habits-switch ${rule.enabled ? 'on' : ''}`}
                    onClick={() => void toggleRuleEnabled(rule)}
                  >
                    <span />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {sub === 'weekly' && (
        <div className="habits-week-grid">
          {weekRows.map(({ child, report }) => {
            const expired = report.expiredDeducted + report.expiredNoDeduct
            return (
              <section key={child.id} className="habits-week card">
                <header className="habits-week-head">
                  <span className={`habits-child-avatar tone-${child.color}`} aria-hidden="true">
                    {child.avatar || child.name.slice(0, 1)}
                  </span>
                  <div>
                    <strong>{child.name}</strong>
                    <small>近 7 天</small>
                  </div>
                  <span className="habits-week-rate">修复率 {Math.round(report.repairRate * 100)}%</span>
                </header>
                <div className="habits-week-stats">
                  <div>
                    <em>{report.total}</em>
                    <span>提醒</span>
                  </div>
                  <div>
                    <em>{report.repaired}</em>
                    <span>按时收拾</span>
                  </div>
                  <div>
                    <em>{expired}</em>
                    <span>超时</span>
                  </div>
                  <div>
                    <em>{report.deducted}</em>
                    <span>扣章</span>
                  </div>
                  <div>
                    <em>{report.civil}</em>
                    <span>文明</span>
                  </div>
                </div>
                <p className="habits-week-note">
                  {report.topScenes[0]
                    ? `最常出现：${report.topScenes[0].title} ${report.topScenes[0].count} 次`
                    : '这周没有需要特别留意的事'}
                  {report.needsHelp > 0 ? ` · 找家长帮忙 ${report.needsHelp} 次` : ''}
                </p>
                {(report.ruleCapped || report.totalCapped) && (
                  <p className="habits-week-guard">本周已触发保护，不再继续扣章</p>
                )}
              </section>
            )
          })}
        </div>
      )}

      <Sheet
        open={sheetOpen}
        title={kind === 'civil' ? '记录文明瞬间' : '记一条需要收拾的'}
        onClose={closeComposer}
        className="habits-sheet"
      >
        <div className="segmented">
          <button
            type="button"
            className={kind === 'reminder' ? 'active' : ''}
            onClick={() => {
              setKind('reminder')
              setError(null)
            }}
          >
            要收拾
          </button>
          <button
            type="button"
            className={kind === 'civil' ? 'active' : ''}
            onClick={() => {
              setKind('civil')
              setSelectedRules([])
              setError(null)
            }}
          >
            ✨ 文明
          </button>
        </div>

        <div className="field">
          <span>记给谁（可多选）</span>
          <div className="habits-pick-row">
            {children.map((child) => {
              const used = habitDailyUsed(source, child.id, today)
              const full = kind === 'reminder' && used >= settings.dailyLimit
              const on = selectedKids.includes(child.id)
              return (
                <button
                  key={child.id}
                  type="button"
                  className={`habits-pick-kid ${on ? 'active' : ''} ${full ? 'full' : ''}`}
                  onClick={() => toggleKid(child.id)}
                  aria-pressed={on}
                >
                  <span className={`habits-pick-avatar tone-${child.color}`} aria-hidden="true">
                    {child.avatar || child.name.slice(0, 1)}
                  </span>
                  <span className="habits-pick-name">{child.name}</span>
                  <span className="habits-pick-meta">
                    {kind === 'reminder'
                      ? full
                        ? '今天记满了'
                        : `${used}/${settings.dailyLimit}`
                      : '文明'}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {kind === 'reminder' ? (
          <>
            <div className="field">
              <span>是哪条公约（可多选）</span>
              {rulesForKids.length === 0 ? (
                <p className="habits-form-hint">还没有适用的公约，直接在下面写一句也行。</p>
              ) : (
                <div className="habits-pick-rules">
                  {rulesForKids.map((rule) => {
                    const on = selectedRules.includes(rule.id)
                    return (
                      <button
                        key={rule.id}
                        type="button"
                        className={`habits-pick-rule ${on ? 'active' : ''}`}
                        onClick={() => toggleRule(rule.id)}
                        aria-pressed={on}
                      >
                        <span aria-hidden="true">{rule.icon}</span>
                        <span className="habits-pick-rule-text">
                          <strong>{rule.title}</strong>
                          <small>
                            {rule.expectedAction} · {rule.repairWindowHours}h 内修好
                          </small>
                        </span>
                        <span className="habits-pick-check" aria-hidden="true">
                          {on ? '✓' : ''}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            {rules.some((rule) => rule.enabled && rule.childId) && (
              <p className="habits-form-hint">
                专属公约只在选中对应孩子时出现；多选孩子时只列全家共用的。
              </p>
            )}

            {selectedRules.length === 0 && (
              <>
                <label className="field">
                  <span>发生了什么</span>
                  <input
                    type="text"
                    value={title}
                    maxLength={30}
                    placeholder="例如：书包和外套丢在沙发上"
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>应该怎么做（可选）</span>
                  <input
                    type="text"
                    value={action}
                    maxLength={40}
                    placeholder="例如：挂回玄关的钩子上"
                    onChange={(event) => setAction(event.target.value)}
                  />
                </label>
              </>
            )}

            <div className="field">
              <span>在哪儿</span>
              <div className="chip-row">
                {rooms.map((room) => (
                  <button
                    key={room}
                    type="button"
                    className={`chip ${location === room ? 'active' : ''}`}
                    onClick={() => setLocation(location === room ? '' : room)}
                  >
                    {room}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={customLocation}
                maxLength={20}
                placeholder="其它地方，例如：奶奶家"
                onChange={(event) => setCustomLocation(event.target.value)}
              />
            </div>
          </>
        ) : (
          <>
            <label className="field">
              <span>做对了什么</span>
              <input
                type="text"
                value={title}
                maxLength={30}
                placeholder="例如：主动把碗端进厨房"
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label className="field">
              <span>想夸他一句（可选）</span>
              <input
                type="text"
                value={action}
                maxLength={40}
                placeholder="例如：手稳，还顺手擦了桌子"
                onChange={(event) => setAction(event.target.value)}
              />
            </label>
          </>
        )}

        <label className="field">
          <span>备注（可选）</span>
          <input
            type="text"
            value={note}
            maxLength={60}
            placeholder="补充一句，方便晚上复盘"
            onChange={(event) => setNote(event.target.value)}
          />
        </label>

        {kind === 'reminder' && (
          <div className="field">
            <span>定位照（可选）</span>
            <PhotoPicker value={photos} onChange={setPhotos} max={1} />
            <p className="habits-form-hint">多人一起记时共用一张照片，拍现场更容易找到问题。</p>
          </div>
        )}

        {error && <p className="field-error">{error}</p>}

        <div className="habits-sheet-actions">
          <button type="button" className="btn btn-ghost" onClick={closeComposer} disabled={busy}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={busy}>
            {busy
              ? '提交中…'
              : selectedKids.length > 1
                ? `记给 ${selectedKids.length} 个孩子`
                : kind === 'civil'
                  ? '记下文明瞬间'
                  : '记下了'}
          </button>
        </div>
      </Sheet>

      <HabitDetailSheet
        observation={detail}
        rules={rules}
        siblings={detailSiblings}
        childNames={childNames}
        activeChildId={activeChildId}
        showPhoto={settings.showPhotoToChild !== false}
        onClose={() => setDetailId(null)}
        onRepair={(id) => {
          setDetailId(null)
          void syncEngine.repairHabit(id)
        }}
        onHelp={(id) => {
          setDetailId(null)
          void syncEngine.requestHabitHelp(id)
        }}
        onDispute={(id) => {
          setDetailId(null)
          void syncEngine.disputeHabit(id)
        }}
        onExcuse={(observation) => {
          setDetailId(null)
          void excuseOne(observation)
        }}
        onRevoke={(observation) => {
          setDetailId(null)
          void revokeOne(observation)
        }}
        onRevokeBatch={(batchId) => {
          setDetailId(null)
          void revokeBatch(batchId)
        }}
      />
    </div>
  )
}

interface HabitDetailProps {
  observation: HabitObservation | null
  rules: HabitRule[]
  siblings: HabitObservation[]
  childNames: Record<string, string>
  activeChildId: string | null
  showPhoto: boolean
  onClose: () => void
  onRepair: (id: string) => void
  onHelp: (id: string) => void
  onDispute: (id: string) => void
  onExcuse: (observation: HabitObservation) => void
  onRevoke: (observation: HabitObservation) => void
  onRevokeBatch: (batchId: string) => void
}

/** 详情页的定位照：按需拉原图，区分加载中与拉取失败 */
function HabitPhotoBlock({ name }: { name: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    setFailed(false)
    void syncEngine.mediaUrl(name, 'full').then((next) => {
      if (!alive) return
      if (next) setUrl(next)
      else setFailed(true)
    })
    return () => {
      alive = false
    }
  }, [name])
  return (
    <section className="hd-block">
      <span className="hd-label">定位照</span>
      {url ? (
        <div className="hd-photos" data-count={1}>
          <img src={url} alt="定位照" loading="lazy" />
        </div>
      ) : (
        <p className="hd-text">{failed ? '照片还没同步过来，稍后再打开看看' : '照片加载中…'}</p>
      )}
    </section>
  )
}

function HabitDetailSheet({
  observation,
  rules,
  siblings,
  childNames,
  activeChildId,
  showPhoto,
  onClose,
  onRepair,
  onHelp,
  onDispute,
  onExcuse,
  onRevoke,
  onRevokeBatch
}: HabitDetailProps) {
  if (!observation) return null

  const rule = rules.find((item) => item.id === observation.ruleId) ?? null
  const isMine = observation.childId === activeChildId
  const deadline = observation.kind === 'reminder' ? deadlineText(observation) : ''
  const deadlineDay = todayKey(new Date(observation.repairDeadline))
  const deadlineLabel =
    deadlineDay === observation.date
      ? formatTime(observation.repairDeadline)
      : `${dayLabel(deadlineDay)} ${formatTime(observation.repairDeadline)}`
  const parentActions =
    observation.status === 'pending_repair' ||
    observation.status === 'pending_help' ||
    observation.status === 'expired_deducted'

  return (
    <Sheet open title="记录详情" className="sheet-detail" onClose={onClose}>
      <header className="hd-hero">
        <span className="hd-emoji" aria-hidden="true">
          {observation.kind === 'civil' ? '✨' : rule?.icon || '🧹'}
        </span>
        <div className="hd-hero-body">
          <h4 className="hd-title">{observation.title}</h4>
          <p className="hd-meta">
            <span className="hd-meta-group">
              {observation.kind === 'civil' ? '文明瞬间' : '需要收拾'}
            </span>
            <span className="hd-meta-group">
              {dayLabel(observation.date)} · {formatTime(observation.at)}
            </span>
          </p>
        </div>
        <span className={`habits-state state-${observation.status}`}>
          {STATUS_LABEL[observation.status]}
        </span>
      </header>

      {observation.expectedAction && (
        <section className="hd-block">
          <span className="hd-label">要做</span>
          <p className="hd-text">{observation.expectedAction}</p>
        </section>
      )}

      <section className="hd-block">
        <span className="hd-label">时间</span>
        <p className="hd-text">记于 {formatTime(observation.at)}</p>
        {observation.kind === 'reminder' && (
          <p className="hd-text">
            期限 {deadlineLabel}
            {deadline ? ` · ${deadline}` : ''}
          </p>
        )}
        {observation.repairedAt && (
          <p className="hd-text">
            修好于 {formatTime(observation.repairedAt)} ·{' '}
            {observation.repairedBy === 'parent' ? '家长确认' : '孩子自己点好'}
          </p>
        )}
      </section>

      {(observation.location || observation.note) && (
        <section className="hd-block">
          <span className="hd-label">现场</span>
          <p className="hd-text">
            {[observation.location, observation.note].filter(Boolean).join(' · ')}
          </p>
        </section>
      )}

      {observation.photoName && showPhoto && <HabitPhotoBlock name={observation.photoName} />}

      {rule && (
        <section className="hd-block">
          <span className="hd-label">公约</span>
          <p className="hd-text">
            {rule.title} · {rule.expectedAction}
          </p>
          <p className="hd-text">
            {rule.childId ? `${childNames[rule.childId] ?? '孩子'} 专属` : '全家共用'} ·{' '}
            {WEIGHT_LABEL[rule.weight]} · 扣 {rule.deductMedals} 枚 · {rule.repairWindowHours}h 内修好
            · 7 天内第 {rule.repeatThreshold} 次超时才扣章
          </p>
        </section>
      )}

      {observation.status === 'expired_deducted' && (
        <section className="hd-block">
          <span className="hd-label">结算</span>
          <p className="hd-text">
            超时未收拾，已扣 {observation.actualDeducted ?? rule?.deductMedals ?? 1} 枚勋章
          </p>
        </section>
      )}

      {siblings.length > 0 && (
        <section className="hd-block">
          <span className="hd-label">同批记录</span>
          <div className="hd-tags">
            {siblings.map((item) => (
              <span key={item.id} className="hd-tag">
                {childNames[item.childId] ?? '孩子'} · {item.title}
              </span>
            ))}
          </div>
        </section>
      )}

      {isMine && observation.status === 'pending_repair' && (
        <div className="habits-actions">
          <button type="button" className="btn btn-primary" onClick={() => onRepair(observation.id)}>
            我修好了
          </button>
          <button type="button" className="btn btn-soft" onClick={() => onHelp(observation.id)}>
            弄不了
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => onDispute(observation.id)}>
            不是我的
          </button>
        </div>
      )}

      {parentActions && (
        <div className="habits-parent-actions">
          <button type="button" onClick={() => onExcuse(observation)}>
            这次不算
          </button>
          {observation.batchId && observation.status === 'pending_repair' && (
            <button type="button" onClick={() => onRevokeBatch(observation.batchId!)}>
              整批撤销
            </button>
          )}
          {canRevoke(observation) && (
            <button type="button" onClick={() => onRevoke(observation)}>
              记错了
            </button>
          )}
        </div>
      )}
    </Sheet>
  )
}

function childName(children: Array<{ id: string; name: string }>, id: string): string {
  return children.find((child) => child.id === id)?.name ?? '孩子'
}