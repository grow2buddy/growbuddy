import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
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
  habitNoBalanceLabel,
  habitObservationDay,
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
import { formatTime, todayKey } from '../lib/format'
import { weekdayShort } from '@shared/date'

type Kind = 'reminder' | 'civil'
type SubTab = 'today' | 'rules' | 'weekly'
/** 周报明细的筛选口径 */
type WeekFilter = 'all' | 'expired' | 'done'

const WEEK_FILTERS: Array<{ key: WeekFilter; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'expired', label: '超时' },
  { key: 'done', label: '按时' }
]

/** 超时未扣章/扣章的原因，用来核对周报里那些数字 */
const SETTLE_HINT: Record<string, string> = {
  below_threshold: '次数没到门槛',
  rule_capped: '单条规则已扣满 2 次',
  total_capped: '本周已扣满 5 枚',
  no_balance: '勋章余额不足'
}

function groupByDay(rows: HabitObservation[]): Array<[string, HabitObservation[]]> {
  const map = new Map<string, HabitObservation[]>()
  for (const row of rows) {
    const list = map.get(row.date)
    if (list) list.push(row)
    else map.set(row.date, [row])
  }
  return [...map.entries()].sort((left, right) => right[0].localeCompare(left[0]))
}

function weekDayLabel(date: string): string {
  return `${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日 ${weekdayShort(date)}`
}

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

/** 习惯照片走电脑端媒体链路，按需拉缩略图；点一下看大图 */
function HabitThumb({
  name,
  onOpen,
  size = 'md'
}: {
  name: string
  onOpen: () => void
  /** md：今日页签 64×64；sm：周报明细行 40×40 */
  size?: 'md' | 'sm'
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    setFailed(false)
    void syncEngine.mediaUrl(name, 'thumb').then((next) => {
      if (!alive) return
      if (next) setUrl(next)
      else setFailed(true)
    })
    return () => {
      alive = false
    }
  }, [name])
  const sizeClass = size === 'sm' ? ' sm' : ''
  // 取不到图也要留个占位：直接 return null 会让「定位照」凭空消失，
  // 家长会以为是记录丢了，其实只是电脑端没连上或照片还没同步过来。
  if (!url) {
    return (
      <button
        type="button"
        className={`habits-photo${sizeClass} habits-photo-pending ${failed ? 'failed' : ''}`}
        onClick={onOpen}
        aria-label={failed ? '定位照还没同步过来，点开看看' : '定位照加载中'}
      >
        <span>{failed ? '照片未同步' : '加载中'}</span>
      </button>
    )
  }
  return (
    <button
      type="button"
      className={`habits-photo${sizeClass}`}
      onClick={onOpen}
      aria-label="看大图"
    >
      <img src={url} alt="定位照" loading="lazy" />
    </button>
  )
}

/** 定位照大图预览：点背景或按 Esc 关闭 */
function PhotoPreview({ name, onClose }: { name: string; onClose: () => void }) {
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
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [onClose])
  // 页面主体带入场动画（transform）会形成新的包含块，fixed 层必须挂到 body 才铺满视口
  return createPortal(
    <div className="habits-photo-view" role="dialog" aria-modal="true" aria-label="定位照预览" onClick={onClose}>
      {url ? (
        <img src={url} alt="定位照" onClick={(event) => event.stopPropagation()} />
      ) : (
        <p className="habits-photo-view-tip">
          {failed ? '照片还没同步过来，稍后再看看' : '照片加载中…'}
        </p>
      )}
    </div>,
    document.body
  )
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
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null)
  const [weekOpenId, setWeekOpenId] = useState<string | null>(null)
  const [weekFilter, setWeekFilter] = useState<WeekFilter>('all')

  const source = useMemo(() => ({ habitObservations: observations }), [observations])
  const weekRows = useMemo(
    () =>
      children.map((child) => {
        const report = habitWeekReport(source, { childId: child.id })
        // 明细与汇总同一口径：都按 at >= report.from 圈定，避免「数字 3、列表 5」
        const rows = observations
          .filter((item) => item.childId === child.id && item.at >= report.from)
          .sort((left, right) => right.at.localeCompare(left.at))
        return { child, report, rows }
      }),
    [children, source, observations]
  )

  /** 今日列表跟着顶部孩子切换走：只展示当前孩子的记录 */
  const visibleChildren = useMemo(() => {
    const active = children.find((child) => child.id === activeChildId)
    return active ? [active] : children
  }, [children, activeChildId])

  const todayOf = (childId: string) =>
    observations
      .filter((item) => item.childId === childId && habitObservationDay(item) === today)
      .sort((left, right) => right.at.localeCompare(left.at))

  // 家长端只按孩子和日期筛选：childVisible 目前没有任何界面能写成 false，
  // 在这里过滤只会让家长自己记的东西凭空消失（孩子端的清单另有 habitChecklist 把关）。
  const family = useMemo(() => {
    const rows = observations.filter((item) => habitObservationDay(item) === today)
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
      // 定位照是提醒的必填凭证：既要求先拍，也要求真的传上去，
      // 否则离线记下的记录会永远缺一张现场图，事后追不回来。
      if (kind === 'reminder' && !photos[0]) {
        setError('先拍一张现场照片，定位照是必填的')
        return
      }
      let photoName: string | undefined
      if (kind === 'reminder' && photos[0]) {
        const uploaded = await syncEngine.uploadHabitPhoto(photos[0].path, photos[0].mime)
        if (!uploaded) {
          setError('定位照没传上去（电脑未连接），连上电脑再记；只想夸一句可以先记文明瞬间')
          return
        }
        photoName = uploaded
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
      setFeedback(skipped > 0 ? `${base}；${skipped} 个孩子跳过（今天记满或刚记过）` : base)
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
        <span className="habits-item-head">
          <strong>
            {observation.kind === 'civil' ? '✨ ' : ''}
            {observation.title}
            {observation.location && (
              <span className="habits-item-place">（{observation.location}）</span>
            )}
          </strong>
          <span className={`habits-state state-${observation.status}`}>
            {habitNoBalanceLabel(observation.status, observation.actualDeducted) ??
              STATUS_LABEL[observation.status]}
          </span>
        </span>
        <span className="habits-item-sub">
          {formatTime(observation.at)}
          {observation.kind === 'reminder' &&
          observation.status !== 'pending_help' &&
          deadlineText(observation)
            ? ` · ${deadlineText(observation)}`
            : ''}
          {observation.status === 'pending_help' && observation.updatedAt
            ? ` · 弄不了 ${formatTime(observation.updatedAt)}`
            : ''}
        </span>
        {observation.kind === 'reminder' && observation.expectedAction && (
          <p className="habits-item-do">要做：{observation.expectedAction}</p>
        )}
        {observation.note && <p className="habits-item-note">{observation.note}</p>}
        {showPhoto && (
          <HabitThumb
            name={observation.photoName!}
            onOpen={() => setPreviewPhoto(observation.photoName!)}
          />
        )}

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

        {isMine && observation.status === 'pending_help' && (
          <p className="habits-item-hint">已经跟爸爸妈妈说了，等一起弄；想自己先试试也可以。</p>
        )}
        {isMine && observation.status === 'pending_help' && (
          <div className="habits-actions">
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => void syncEngine.retryHabit(observation.id)}
            >
              我再试试
            </button>
          </div>
        )}

        {observation.status === 'pending_help' ? (
          <div className="habits-parent-actions">
            <button type="button" onClick={() => void syncEngine.confirmHabitRepair(observation.id)}>
              已经一起弄好了
            </button>
            <button type="button" onClick={() => void excuseOne(observation)}>
              确实弄不了，免除
            </button>
            {canRevoke(observation) && (
              <button type="button" onClick={() => void revokeOne(observation)}>
                记错了
              </button>
            )}
          </div>
        ) : (
          (observation.status === 'pending_repair' || observation.status === 'expired_deducted') && (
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
          )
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
              今天
              {children.length > 1
                ? children.length === 2
                  ? '两个孩子'
                  : `${children.length} 个孩子`
                : ''}
              记了 <em>{family.reminders}</em> 条，文明瞬间 <em>{family.civil}</em> 次
            </h2>
            <p className="habits-hero-tip">
              {family.pending > 0
                ? `全家还有 ${family.pending} 件在等收拾，超时才结算；同一件事 7 天内反复超时才扣章（按公约设置，默认第 3 次起）。`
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
          {weekRows.map(({ child, report, rows }) => {
            const expired = report.expiredDeducted + report.expiredNoDeduct
            const open = weekOpenId === child.id
            const expiredRows = rows.filter(
              (item) => item.status === 'expired_deducted' || item.status === 'expired_no_deduct'
            )
            const doneRows = rows.filter((item) => item.status === 'repaired')
            const shown =
              weekFilter === 'expired' ? expiredRows : weekFilter === 'done' ? doneRows : rows
            const countOf = (key: WeekFilter) =>
              key === 'expired' ? expiredRows.length : key === 'done' ? doneRows.length : rows.length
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
                {report.totalCapped ? (
                  <p className="habits-week-guard">
                    本周扣章已满 5 枚，超时只记录、不再往下扣
                  </p>
                ) : report.ruleCapped ? (
                  <p className="habits-week-guard">
                    同一件事本周已扣满 2 次，超时只记录、不再往下扣
                  </p>
                ) : report.noBalance ? (
                  <p className="habits-week-guard">勋章已经扣到 0，本周不再继续扣章</p>
                ) : report.belowThreshold > 0 ? (
                  <p className="habits-week-quiet">
                    超时 {report.belowThreshold} 次都在容错范围内：同类问题 7 天内反复出现才扣章
                  </p>
                ) : null}
                {rows.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="habits-week-more"
                      aria-expanded={open}
                      onClick={() => {
                        if (open) {
                          setWeekOpenId(null)
                        } else {
                          setWeekOpenId(child.id)
                          setWeekFilter('all')
                        }
                      }}
                    >
                      <span>{open ? '收起本周记录' : `查看本周 ${rows.length} 条记录`}</span>
                      <span className={`habits-week-more-arrow ${open ? 'open' : ''}`} aria-hidden="true">
                        ›
                      </span>
                    </button>
                    {open && (
                      <div className="habits-week-list">
                        <div className="habits-week-chips" role="group" aria-label="筛选本周记录">
                          {WEEK_FILTERS.map((option) => (
                            <button
                              key={option.key}
                              type="button"
                              className={`chip ${weekFilter === option.key ? 'active' : ''}`}
                              aria-pressed={weekFilter === option.key}
                              onClick={() => setWeekFilter(option.key)}
                            >
                              {option.label} {countOf(option.key)}
                            </button>
                          ))}
                        </div>
                        {shown.length === 0 ? (
                          <p className="habits-week-empty">这一类本周没有记录</p>
                        ) : (
                          groupByDay(shown).map(([date, list]) => (
                            <div key={date} className="habits-week-day">
                              <p className="habits-week-day-label">
                                {weekDayLabel(date)}
                                <span>{list.length} 条</span>
                              </p>
                              <ul className="habits-week-rows">
                                {list.map((item) => (
                                  <li key={item.id} className={`habits-week-row state-${item.status}`}>
                                    <div className="habits-week-row-text">
                                      <strong>
                                        {item.kind === 'civil' ? '✨ ' : ''}
                                        {item.title}
                                        {item.location && (
                                          <span className="habits-item-place">（{item.location}）</span>
                                        )}
                                      </strong>
                                      <small>
                                        {formatTime(item.at)} ·{' '}
                                        {habitNoBalanceLabel(item.status, item.actualDeducted) ??
                                          STATUS_LABEL[item.status]}
                                        {item.status === 'expired_deducted' &&
                                        (item.actualDeducted ?? 0) > 0
                                          ? ` · 扣 ${Math.abs(item.actualDeducted!)} 枚`
                                          : ''}
                                        {item.settleReason && SETTLE_HINT[item.settleReason]
                                          ? ` · ${SETTLE_HINT[item.settleReason]}`
                                          : ''}
                                      </small>
                                    </div>
                                    {settings.showPhotoToChild !== false && item.photoName && (
                                      <HabitThumb
                                        size="sm"
                                        name={item.photoName}
                                        onOpen={() => setPreviewPhoto(item.photoName!)}
                                      />
                                    )}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </>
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
            <span>定位照（必填）</span>
            <PhotoPicker value={photos} onChange={setPhotos} max={1} />
            <p className="habits-form-hint">
              拍一张现场，作为这条提醒的凭证；多人一起记时共用这一张。
            </p>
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

      {previewPhoto && (
        <PhotoPreview name={previewPhoto} onClose={() => setPreviewPhoto(null)} />
      )}
    </div>
  )
}

function childName(children: Array<{ id: string; name: string }>, id: string): string {
  return children.find((child) => child.id === id)?.name ?? '孩子'
}