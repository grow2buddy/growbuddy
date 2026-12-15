import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReciteRecording } from '@shared/speech'

/**
 * 家长面板 ·「背诵录音」。
 *
 * 孩子在手机 / 平板 / 电脑上每背一遍古诗，录音都会存到家里的服务器；
 * 这里列出最近的录音，家长点一下就能听到当时是怎么背的、在哪里卡住。
 * 电视和硬件小屏不做这个区块。
 */

function formatWhen(iso: string): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  const now = new Date()
  const sameDay =
    at.getFullYear() === now.getFullYear() &&
    at.getMonth() === now.getMonth() &&
    at.getDate() === now.getDate()
  const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  if (sameDay) return `今天 ${hhmm}`
  const yesterday = new Date(now.getTime() - 86_400_000)
  if (
    at.getFullYear() === yesterday.getFullYear() &&
    at.getMonth() === yesterday.getMonth() &&
    at.getDate() === yesterday.getDate()
  ) {
    return `昨天 ${hhmm}`
  }
  return `${at.getMonth() + 1} 月 ${at.getDate()} 日 ${hhmm}`
}

function formatLength(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return ''
  const total = Math.round(ms / 1000)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function titleOf(item: ReciteRecording): string {
  if (item.title) return item.title
  return item.refText.length > 10 ? `${item.refText.slice(0, 10)}…` : item.refText
}

interface Props {
  /** 当前选中的孩子，列表只出这个孩子的录音 */
  childId: string | null
  childName: string
}

export default function ParentReciteRecordings({ childId, childName }: Props) {
  const [items, setItems] = useState<ReciteRecording[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [archive, setArchive] = useState(true)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const cacheRef = useRef<Map<string, string>>(new Map())
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      audioRef.current?.pause()
      audioRef.current = null
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    // 换了孩子就停掉上一个孩子正在放的录音
    audioRef.current?.pause()
    audioRef.current = null
    setPlayingId(null)
    const api = window.babyAPI
    if (!api?.speechRecordings) {
      setLoading(false)
      setItems([])
      setError('这台电脑还没有开启云端同步，配置好之后就能听到孩子的录音')
      return
    }
    const result = await api.speechRecordings({ limit: 50, childId: childId ?? undefined })
    if (!mountedRef.current) return
    setLoading(false)
    if (!result.ok) {
      setItems([])
      setError(result.error || '取不到录音列表')
      return
    }
    setArchive(result.archive)
    setItems(result.items)
  }, [childId])

  useEffect(() => {
    void load()
  }, [load])

  async function toggle(item: ReciteRecording) {
    if (playingId === item.id) {
      audioRef.current?.pause()
      audioRef.current = null
      setPlayingId(null)
      return
    }
    audioRef.current?.pause()
    audioRef.current = null
    setPlayingId(null)
    setError('')

    let url = cacheRef.current.get(item.id)
    if (!url) {
      const api = window.babyAPI
      if (!api?.speechRecordingAudio) return
      setLoadingId(item.id)
      const result = await api.speechRecordingAudio(item.id)
      if (!mountedRef.current) return
      setLoadingId(null)
      if (!result.ok || !result.dataUrl) {
        setError(result.error || '这条录音暂时听不了')
        return
      }
      url = result.dataUrl
      cacheRef.current.set(item.id, url)
    }

    const audio = new Audio(url)
    audioRef.current = audio
    audio.onended = () => {
      if (mountedRef.current) setPlayingId(null)
    }
    audio.onerror = () => {
      if (!mountedRef.current) return
      setPlayingId(null)
      setError('这段录音播不出来，可能已经被清理了')
    }
    setPlayingId(item.id)
    try {
      await audio.play()
    } catch {
      if (!mountedRef.current) return
      setPlayingId(null)
      setError('系统没让播放，再点一次试试')
    }
  }

  return (
    <section className="panel-section recite-recordings" data-testid="parent-recite-recordings">
      <div className="panel-section-head">
        <div>
          <h3>{childName ? `${childName}的背诵录音` : '背诵录音'}</h3>
          <p>
            {childName ? `${childName}` : '孩子'}
            在手机、平板或电脑上脱稿背古诗时录的音都在这里，点一下就能听当时是怎么背的
            {archive ? '' : '（录音存档已关闭，只有分数）'}
          </p>
        </div>
        <div className="panel-section-actions">
          <button type="button" className="ghost-btn" onClick={() => void load()} disabled={loading}>
            {loading ? '读取中…' : '刷新'}
          </button>
        </div>
      </div>

      {error ? <p className="recite-recordings-error">{error}</p> : null}

      {!loading && items.length === 0 && !error ? (
        <p className="recite-recordings-empty">
          {childName ? `${childName}还` : '还'}没有录音。在「古诗背诵」里背完一遍，这里就会出现那一段，可以回听。
        </p>
      ) : null}

      {items.length > 0 ? (
        <ul className="recite-recordings-list">
          {items.map((item) => {
            const playing = playingId === item.id
            const busy = loadingId === item.id
            return (
              <li key={item.id} className={`recite-recording${playing ? ' is-playing' : ''}`}>
                <button
                  type="button"
                  className="recite-recording-play"
                  onClick={() => void toggle(item)}
                  aria-label={playing ? '暂停' : '播放这段录音'}
                  disabled={busy}
                >
                  {busy ? '…' : playing ? '⏸' : '▶'}
                </button>
                <div className="recite-recording-body">
                  <strong>
                    {titleOf(item)}
                    <span className={`recite-recording-score${item.pass ? ' is-pass' : ''}`}>
                      {typeof item.score === 'number' ? `${Math.round(item.score)} 分` : '未评分'}
                    </span>
                  </strong>
                  <span>
                    {formatWhen(item.createdAt)}
                    {formatLength(item.durationMs) ? ` · ${formatLength(item.durationMs)}` : ''}
                    {item.deviceName ? ` · ${item.deviceName}` : ''}
                    {item.pass ? ' · 过关' : ' · 没过'}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
      ) : null}

      <p className="recite-recordings-note">
        每个家最近留 200 条、最多 400MB，更早的会自动清掉；录音只给家里人听。
      </p>
    </section>
  )
}
