import { useEffect, useState } from 'react'
import type { WorkImage } from '@shared/types'
import { habitLocationOptions } from '@shared/habits'
import PhotoPicker from '../components/PhotoPicker'
import { useMobileStore, syncEngine } from '../lib/store'
import { deleteLocalImage } from '../lib/image'
import { todayKey } from '../lib/format'

const STATUS_LABEL: Record<string, string> = {
  pending_repair: '等收拾',
  pending_help: '已告诉家长弄不了',
  pending_confirm: '等家长确认',
  disputed: '已申诉，等家长裁定',
  repaired: '已收拾好',
  expired_no_deduct: '超时了，下次注意',
  expired_deducted: '超时了',
  excused: '这次不算',
  revoked: '已撤销',
  logged: '文明瞬间'
}

function leftText(deadline: string): string {
  const diff = new Date(deadline).getTime() - Date.now()
  if (diff <= 0) return '时间到了'
  const hours = Math.floor(diff / 3600000)
  const minutes = Math.floor((diff % 3600000) / 60000)
  return hours >= 1 ? `还有 ${hours} 小时` : `还有 ${minutes} 分钟`
}

/** 手机端只看自己拍的（保存在 works 目录），电脑端拍的拿不到就静默不显示 */
function HabitPhoto({ name }: { name: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void syncEngine.mediaUrl(name, 'thumb').then((result) => {
      if (alive) setUrl(result)
    })
    return () => {
      alive = false
    }
  }, [name])
  if (!url) return null
  return <img className="habits-photo" src={url} alt="定位照" />
}

export default function HabitsScreen() {
  const state = useMobileStore()
  const parts = state.parts
  const childId = state.activeChildId
  const habits = parts?.habits
  const settings = habits?.settings
  const rules = habits?.rules ?? []

  const [showRecord, setShowRecord] = useState(false)
  const [showCivil, setShowCivil] = useState(false)
  const [kind, setKind] = useState<'reminder' | 'civil'>('reminder')
  const [title, setTitle] = useState('')
  const [ruleId, setRuleId] = useState('')
  const [location, setLocation] = useState('')
  const [customLocation, setCustomLocation] = useState('')
  const [note, setNote] = useState('')
  const [photos, setPhotos] = useState<WorkImage[]>([])
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  if (!parts || !childId || !settings) return <div className="empty-card">还没有连上电脑，先回首页同步一下。</div>
  if (!settings.enabled) {
    return <div className="empty-card">家长还没开启习惯提醒。</div>
  }

  const mine = (habits?.observations ?? []).filter((item) => item.childId === childId)
  const pending = mine
    .filter((item) => item.status === 'pending_repair' && item.repairDeadline > new Date().toISOString())
    .sort((a, b) => (a.repairDeadline ?? '').localeCompare(b.repairDeadline ?? ''))
  const todayRows = mine
    .filter((item) => item.date === todayKey() || !['repaired', 'expired_deducted', 'expired_no_deduct'].includes(item.status))
    .sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))
    .slice(0, 8)
  const civilToday = mine.filter((item) => item.kind === 'civil' && item.date === todayKey()).length
  /** 家庭空间与电脑端共享：优先米家房间/手工空间，没有时退回常用位置 */
  const locationOptions = habitLocationOptions(settings)

  const resetForm = () => {
    for (const image of photos) {
      if (image.path.startsWith('local:')) void deleteLocalImage(image.path)
    }
    setPhotos([])
    setTitle('')
    setRuleId('')
    setLocation('')
    setCustomLocation('')
    setNote('')
    setShowRecord(false)
    setShowCivil(false)
  }

  const submit = async (recordKind: 'reminder' | 'civil') => {
    if (busy) return
    setBusy(true)
    setFeedback(null)
    try {
      // 照片先上传：成功才带文件名入队；失败就退化成只记文字
      let photoName: string | undefined
      let photoFailed = false
      const first = photos[0]
      if (first) {
        const uploaded = await syncEngine.uploadHabitPhoto(first.path, first.mime)
        if (uploaded) photoName = uploaded
        else photoFailed = true
      }
      const manual = customLocation.trim()
      const ok = await syncEngine.recordHabit({
        kind: recordKind,
        ruleId: ruleId || undefined,
        title: title.trim() || undefined,
        expectedAction: recordKind === 'civil' ? '继续保持' : undefined,
        location: manual || location || undefined,
        note: note || undefined,
        photoName
      })
      // 临时写的位置并进共享家庭空间，电脑端和其它设备下次都能直接点
      if (ok && manual) await syncEngine.addHabitRoom(manual)
      if (ok) {
        for (const image of photos) {
          if (image.path.startsWith('local:')) void deleteLocalImage(image.path)
        }
        setPhotos([])
        setTitle('')
        setRuleId('')
        setLocation('')
        setCustomLocation('')
        setNote('')
        setShowRecord(false)
        setShowCivil(false)
        setFeedback(photoFailed ? '照片没传上去，这次只记了文字' : null)
      } else {
        setFeedback(
          recordKind === 'civil' ? '这条没记上，稍后再试' : '今天的记录到上限了，或者刚记过同一条'
        )
      }
    } finally {
      setBusy(false)
    }
  }

  const recordForm = (recordKind: 'reminder' | 'civil') => (
    <div className="card habits-civil-form">
      {recordKind === 'reminder' && (
        <div className="habits-rule-chips">
          {rules.slice(0, 6).map((rule) => (
            <button
              key={rule.id}
              className={`habits-chip ${ruleId === rule.id ? 'active' : ''}`}
              onClick={() => {
                setRuleId(ruleId === rule.id ? '' : rule.id)
                if (!title.trim()) setTitle(rule.title)
              }}
            >
              {rule.icon} {rule.title}
            </button>
          ))}
        </div>
      )}
      <input
        value={title}
        maxLength={24}
        placeholder={recordKind === 'civil' ? '做对了什么，如：主动把鞋摆整齐' : '发生了什么，如：水杯放在沙发上'}
        onChange={(event) => setTitle(event.target.value)}
      />
      {recordKind === 'reminder' && (
        <>
          <div className="habits-rule-chips">
            {locationOptions.map((item) => (
              <button
                key={item}
                className={`habits-chip ${location === item ? 'active' : ''}`}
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
            value={customLocation}
            maxLength={12}
            placeholder="也可以自己写位置，如「奶奶家」"
            onChange={(event) => {
              setCustomLocation(event.target.value)
              if (event.target.value.trim()) setLocation('')
            }}
          />
        </>
      )}
      <input
        value={note}
        maxLength={60}
        placeholder="备注（可选）"
        onChange={(event) => setNote(event.target.value)}
      />
      {recordKind === 'reminder' && <PhotoPicker value={photos} onChange={setPhotos} max={1} />}
      <div className="habits-actions">
        <button className="btn btn-primary" disabled={busy} onClick={() => void submit(recordKind)}>
          {busy ? '处理中…' : recordKind === 'civil' ? '记下这个瞬间' : '记下，给他时间收拾'}
        </button>
        <button className="btn btn-soft" disabled={busy} onClick={resetForm}>
          取消
        </button>
      </div>
    </div>
  )

  return (
    <div className="habits-screen">
      <section className="card habits-screen-head">
        <div>
          <p className="habits-screen-kicker">习惯提醒</p>
          <h2>{pending.length > 0 ? `${pending.length} 件需要收拾` : '现在很干净，继续保持'}</h2>
          <p className="habits-screen-sub">今天文明瞬间 {civilToday} 次 · 家长会看到你的处理</p>
        </div>
        {!showRecord && !showCivil && (
          <div className="habits-actions">
            <button className="btn btn-primary" onClick={() => setShowRecord(true)}>
              + 记一条
            </button>
            <button className="btn btn-soft" onClick={() => setShowCivil(true)}>
              ✨ 文明瞬间
            </button>
          </div>
        )}
      </section>

      {showRecord && <section className="habits-block">{recordForm('reminder')}</section>}
      {showCivil && <section className="habits-block">{recordForm('civil')}</section>}
      {feedback && <p className="habits-feedback">{feedback}</p>}

      {pending.length > 0 && (
        <section className="habits-block">
          <h3 className="habits-block-title">需要我收拾一下</h3>
          <ul className="habits-list">
            {pending.map((item) => (
              <li key={item.id} className="card habits-item">
                <div className="habits-item-head">
                  <strong>{item.title}</strong>
                  <span className="habits-deadline">{leftText(item.repairDeadline)}</span>
                </div>
                <p className="habits-item-where">📍 {item.location || '家里'}</p>
                <p className="habits-item-do">要做的是：{item.expectedAction}</p>
                {item.note && <p className="habits-item-note">家长备注：{item.note}</p>}
                {item.photoName && (
                  <>
                    <HabitPhoto name={item.photoName} />
                    {!settings.showPhotoToChild && (
                      <p className="habits-item-photo-tip">家长关掉了照片展示，照着说明收拾就好</p>
                    )}
                  </>
                )}
                <div className="habits-actions">
                  <button className="btn btn-primary" onClick={() => void syncEngine.repairHabit(item.id)}>
                    我修好了
                  </button>
                  <button className="btn btn-soft" onClick={() => void syncEngine.requestHabitHelp(item.id)}>
                    这个我弄不了
                  </button>
                  <button className="btn btn-soft" onClick={() => void syncEngine.disputeHabit(item.id)}>
                    我觉得不是我的
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {todayRows.length > 0 && (
        <section className="habits-block">
          <h3 className="habits-block-title">最近记录</h3>
          <ul className="habits-list">
            {todayRows.map((item) => (
              <li key={item.id} className="card habits-history">
                <div className="habits-history-main">
                  <span className="habits-history-title">
                    {item.kind === 'civil' ? '✨ ' : ''}
                    {item.title}
                  </span>
                  <span className={`habits-state state-${item.status}`}>{STATUS_LABEL[item.status] ?? ''}</span>
                </div>
                <p className="habits-history-sub">
                  {item.location ? `${item.location} · ` : ''}
                  {new Date(item.at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
                </p>
                {item.photoName && <HabitPhoto name={item.photoName} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
