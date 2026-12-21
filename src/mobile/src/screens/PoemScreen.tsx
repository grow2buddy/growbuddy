import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReciteMiss, SpeechEvaluateResult, SpeechStatus } from '@shared/speech'
import {
  formatReciteScore,
  RECITE_PASS_SCORE,
  reciteFailText,
  reciteMissDetails,
  reciteMissLabel,
  resolveRecitePassScore,
  sanitizeMissDetails
} from '@shared/speech'
import { WavRecorder } from '@shared/voice/wavRecorder'
import { ReciteCountdown } from '@shared/ui/ReciteCountdown'
import { ReciteMeter } from '@shared/ui/ReciteMeter'
import { useReciteCountdown } from '@shared/ui/useReciteCountdown'
import { useMobileStore } from '../lib/store'
import {
  MOBILE_POEMS,
  POEM_BAND_LABEL,
  poemRefText,
  type MobilePoem,
  type PoemBand
} from '../lib/poemCatalog'
import {
  evaluatePoemRecite,
  fetchPoemRecordingUrl,
  fetchPoemSpeechStatus,
  loadReciteLogs,
  saveReciteLog,
  type PoemReciteLog
} from '../lib/poemRecite'

type Phase = 'idle' | 'countdown' | 'recording' | 'scoring' | 'result'

type PoemFilter = 'all' | 'todo' | 'done'

const BAND_ORDER: (PoemBand | 'all')[] = ['all', 'lower', 'middle', 'upper']
const FILTER_ORDER: PoemFilter[] = ['all', 'todo', 'done']

function bandLabel(band: PoemBand | 'all'): string {
  return band === 'all' ? '全部学段' : POEM_BAND_LABEL[band]
}

function filterLabel(filter: PoemFilter): string {
  if (filter === 'todo') return '还没背'
  if (filter === 'done') return '已背过'
  return '全部'
}

function formatSeconds(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function percent(value: number | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  return `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`
}

/**
 * 手机 / 平板「古诗背诵」：选诗 → 脱稿背 → 录音上传服务端 → 腾讯云 SOE 自动评分。
 * 桌面史诗与这里共用同一套服务端接口和 WAV 录音实现。
 */
export default function PoemScreen({ onClose }: { onClose: () => void }) {
  const state = useMobileStore()
  const config = state.config
  // 一台平板两个孩子轮流用：背诵进度和录音都按当前孩子分开存
  const childId = state.activeChildId ?? null
  const childName =
    state.parts?.meta.children.find((child) => child.id === childId)?.name ?? ''
  const [band, setBand] = useState<PoemBand | 'all'>('all')
  const [filter, setFilter] = useState<PoemFilter>('all')
  const [active, setActive] = useState<MobilePoem | null>(null)
  const [logs, setLogs] = useState<Record<string, PoemReciteLog>>(() => loadReciteLogs(childId))
  const [status, setStatus] = useState<SpeechStatus | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')
  const [result, setResult] = useState<SpeechEvaluateResult | null>(null)
  const [showHint, setShowHint] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [missDetails, setMissDetails] = useState<ReciteMiss[]>([])
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [playError, setPlayError] = useState('')
  const recorderRef = useRef<WavRecorder | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const mountedRef = useRef(true)
  /** 3、2、1 的准备时间：麦克风先开着，音量条这段就是活的 */
  const countdown = useReciteCountdown()
  /** 实时音量 0~1 与峰值，驱动音量条 */
  const [meter, setMeter] = useState({ level: 0, peak: 0 })
  /**
   * 过关线：家长在电脑端「设置 → 史诗探险」调好后随同步下发，
   * 手机端优先用它；没同步到（旧版电脑端）再退回服务端默认。
   */
  const parentPassScore = state.parts?.meta.settings.epic?.recitePassScore
  const passLine = resolveRecitePassScore(parentPassScore ?? status?.passScore ?? RECITE_PASS_SCORE)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      recorderRef.current?.cancel()
      audioRef.current?.pause()
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetchPoemSpeechStatus(config ? { serverUrl: config.serverUrl, deviceToken: config.deviceToken } : null).then(
      (next) => {
        if (!cancelled) setStatus(next)
      }
    )
    return () => {
      cancelled = true
    }
  }, [config])

  // 切了孩子就换一份进度，别把哥哥的成绩算到弟弟头上
  useEffect(() => {
    setLogs(loadReciteLogs(childId))
    setActive(null)
    setResult(null)
    setPhase('idle')
  }, [childId])

  const bandPoems = useMemo(
    () => (band === 'all' ? MOBILE_POEMS : MOBILE_POEMS.filter((poem) => poem.band === band)),
    [band]
  )

  const poems = useMemo(() => {
    if (filter === 'todo') return bandPoems.filter((poem) => !logs[poem.id])
    if (filter === 'done') return bandPoems.filter((poem) => Boolean(logs[poem.id]))
    return bandPoems
  }, [bandPoems, filter, logs])

  const countFor = (target: PoemFilter): number => {
    if (target === 'todo') return bandPoems.filter((poem) => !logs[poem.id]).length
    if (target === 'done') return bandPoems.filter((poem) => Boolean(logs[poem.id])).length
    return bandPoems.length
  }

  // 老记录里可能有增读产生的「*」，回看时统一滤掉
  const lastMisses = sanitizeMissDetails(active ? logs[active.id]?.missDetails : null)

  function resetRecite() {
    countdown.stop()
    recorderRef.current?.cancel()
    recorderRef.current = null
    setPhase('idle')
    setElapsed(0)
    setMeter({ level: 0, peak: 0 })
    setError('')
    setResult(null)
    setShowHint(false)
    setMissDetails([])
    setPlayingId(null)
    setPlayError('')
    audioRef.current?.pause()
    audioRef.current = null
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }
  }

  /** 回听存档：带 Authorization 取回 blob，再交给 Audio 播放 */
  async function playRecording(recordingId: string) {
    if (playingId === recordingId) {
      audioRef.current?.pause()
      setPlayingId(null)
      return
    }
    setPlayError('')
    audioRef.current?.pause()
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current)
      audioUrlRef.current = null
    }
    setPlayingId(recordingId)
    try {
      const url = await fetchPoemRecordingUrl(
        config ? { serverUrl: config.serverUrl, deviceToken: config.deviceToken } : null,
        recordingId
      )
      if (!mountedRef.current) {
        URL.revokeObjectURL(url)
        return
      }
      audioUrlRef.current = url
      const audio = new Audio(url)
      audioRef.current = audio
      audio.onended = () => {
        if (mountedRef.current) setPlayingId(null)
      }
      audio.onerror = () => {
        if (!mountedRef.current) return
        setPlayingId(null)
        setPlayError('这段录音听不出来，可能已经被清理了')
      }
      await audio.play()
    } catch (caught) {
      if (!mountedRef.current) return
      setPlayingId(null)
      setPlayError(caught instanceof Error ? caught.message : '这段录音暂时听不了')
    }
  }

  function openPoem(poem: MobilePoem) {
    resetRecite()
    setAttempts(logs[poem.id]?.attempts ?? 0)
    setActive(poem)
  }

  async function startRecite() {
    if (!active) return
    setError('')
    setResult(null)
    setElapsed(0)
    setShowHint(false)
    setMeter({ level: 0, peak: 0 })
    const recorder = new WavRecorder({
      maxSeconds: status?.maxSeconds ?? 55,
      onTick: (ms) => {
        if (mountedRef.current) setElapsed(ms)
      },
      onLevel: (level, peak) => {
        if (mountedRef.current) setMeter({ level, peak })
      },
      onLimit: () => {
        void finishRecite()
      }
    })
    try {
      await recorder.start()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : '打不开麦克风，请在系统设置里允许录音后再试'
      )
      setPhase('idle')
      return
    }
    recorderRef.current = recorder
    // 麦克风先开着：倒计时这几秒音量条是活的，孩子一眼知道有没有收音
    setPhase('countdown')
    countdown.begin(() => {
      // 丢掉准备阶段的音频，正式计时从 0 开始
      recorderRef.current?.restart()
      setElapsed(0)
      setPhase('recording')
    })
  }

  function cancelRecite() {
    countdown.stop()
    recorderRef.current?.cancel()
    recorderRef.current = null
    setPhase('idle')
    setElapsed(0)
    setMeter({ level: 0, peak: 0 })
  }

  async function finishRecite() {
    if (!active) return
    const recorder = recorderRef.current
    if (!recorder) return
    recorderRef.current = null
    setMeter({ level: 0, peak: 0 })
    let recording
    try {
      recording = await recorder.stop()
    } catch {
      setPhase('idle')
      return
    }
    if (recording.durationMs < 1200 || recording.silent) {
      setPhase('idle')
      setError('没听见声音，靠近一点、大声一点再背一次')
      return
    }
    setPhase('scoring')
    setError('')
    const response = await evaluatePoemRecite(
      config ? { serverUrl: config.serverUrl, deviceToken: config.deviceToken } : null,
      {
        refText: poemRefText(active),
        audio: recording.base64,
        passScore: passLine,
        title: active.title,
        poemId: active.id,
        childId: childId ?? undefined,
        childName: childName || undefined
      }
    )
    if (!mountedRef.current) return
    setResult(response)
    setPhase('result')
    if (!response.ok) {
      setError(response.error ?? '这次没有评测成功，请再背一次')
      return
    }
    const nextAttempts = attempts + 1
    setAttempts(nextAttempts)
    const details = reciteMissDetails(response, poemRefText(active))
    setMissDetails(details)
    const log: PoemReciteLog = {
      poemId: active.id,
      at: new Date().toISOString(),
      score: response.score ?? 0,
      accuracy: response.accuracy ?? 0,
      fluency: response.fluency ?? 0,
      completion: response.completion ?? 0,
      pass: Boolean(response.pass),
      attempts: nextAttempts,
      misses: details.map((item) => item.word),
      missDetails: details,
      recordingId: response.recordingId ?? null
    }
    setLogs(saveReciteLog(log, childId))
  }

  const autoReady = status?.enabled === true

  return (
    <div className="poem-screen" role="dialog" aria-label="古诗背诵">
      <header className="poem-head">
        <button
          type="button"
          className="poem-back"
          onClick={() => {
            if (active) {
              resetRecite()
              setActive(null)
              return
            }
            onClose()
          }}
        >
          ←
        </button>
        <div>
          <h1>{active ? '脱稿背诵' : '古诗背诵'}</h1>
          <p>
            {active
              ? `${active.title} · ${active.dynasty} · ${active.author}`
              : `${childName ? `${childName} · ` : ''}背完自动打分，看看能得多少分`}
          </p>
        </div>
        <button type="button" className="poem-close" onClick={onClose} aria-label="关闭">
          ✕
        </button>
      </header>

      {!active ? (
        <>
          <div className={`poem-status${autoReady ? ' is-ready' : ''}`}>
            {status === null
              ? '正在准备自动测评…'
              : autoReady
                ? `自动测评已就绪 · ${passLine} 分以上、没有背错的字才算过`
                : status.error || '自动测评还没准备好，可以让家人听着你背'}
          </div>

          <div className="poem-bands is-status" role="tablist" aria-label="背诵进度">
            {FILTER_ORDER.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={filter === item}
                className={`poem-band${filter === item ? ' is-active' : ''}`}
                onClick={() => setFilter(item)}
              >
                {filterLabel(item)}
                <span className="poem-band-count">{countFor(item)}</span>
              </button>
            ))}
          </div>

          <div className="poem-bands is-band" role="tablist" aria-label="学段">
            {BAND_ORDER.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={band === item}
                className={`poem-band${band === item ? ' is-active' : ''}`}
                onClick={() => setBand(item)}
              >
                {bandLabel(item)}
              </button>
            ))}
          </div>

          {poems.length === 0 ? (
            <p className="poem-empty">
              {filter === 'done'
                ? '这个范围里还没有背过的诗，挑一首开始吧'
                : filter === 'todo'
                  ? '这个范围的古诗都背过了，换一换学段接着练'
                  : '这个学段暂时没有收录古诗'}
            </p>
          ) : null}

          <ul className="poem-list">
            {poems.map((poem) => {
              const log = logs[poem.id]
              return (
                <li key={poem.id}>
                  <button type="button" className="poem-card" onClick={() => openPoem(poem)}>
                    <span className="poem-card-emoji" aria-hidden="true">
                      📜
                    </span>
                    <span className="poem-card-text">
                      <strong>{poem.title}</strong>
                      <small>
                        {poem.dynasty} · {poem.author} · {POEM_BAND_LABEL[poem.band]}
                      </small>
                    </span>
                    {log ? (
                      <span className={`poem-card-score${log.pass ? ' is-pass' : ''}`}>
                        {formatReciteScore(log.score)}
                        <small>分</small>
                      </span>
                    ) : (
                      <span className="poem-card-go">去背 ▸</span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="poem-tip">先在电脑的史诗里学过这首诗，再来这里脱稿背一遍，记得更牢。</p>
        </>
      ) : (
        <div className="poem-recite-panel">
          <div className="poem-recite-title">
            <h2>{active.title}</h2>
            <p>
              {active.dynasty} · {active.author}
            </p>
          </div>

          {active.pinyin && Object.keys(active.pinyin).length > 0 ? (
            <p className="poem-reads">
              <span>读音提醒</span>
              {Object.entries(active.pinyin).map(([char, pinyin]) => (
                <b key={char}>
                  {char} {pinyin}
                </b>
              ))}
            </p>
          ) : null}

          {phase !== 'result' && lastMisses.length ? (
            <p className="poem-last-score">
              上次 <b>{formatReciteScore(logs[active.id]?.score)} 分</b>，这 {lastMisses.length} 处要练：
              {lastMisses.map((miss) => miss.word).join('、')}
            </p>
          ) : null}

          {phase !== 'result' && logs[active.id]?.recordingId ? (
            <button
              type="button"
              className={`poem-listen-link${playingId === logs[active.id]?.recordingId ? ' is-playing' : ''}`}
              onClick={() => void playRecording(logs[active.id]?.recordingId as string)}
            >
              {playingId === logs[active.id]?.recordingId ? '⏸ 停一下上次的录音' : '🔊 听上次背的那一遍'}
            </button>
          ) : null}
          {phase !== 'result' && playError ? <p className="poem-result-error">{playError}</p> : null}

          <button
            type="button"
            className="poem-hint-btn"
            onClick={() => setShowHint((value) => !value)}
          >
            {showHint ? '收起提示' : '😵 忘词了，提示第一句'}
          </button>
          {showHint ? <p className="poem-hint-text">{active.hint}……</p> : null}

          <div className="poem-recite-stage">
            {phase === 'idle' ? (
              <>
                <button type="button" className="poem-mic" onClick={() => void startRecite()}>
                  <span aria-hidden="true">🎤</span>
                  开始背
                </button>
                <p className="poem-recite-note">
                  {autoReady
                    ? `点一下开始，背完再点一下结束；${passLine} 分以上才算过`
                    : '现在还不能自动打分，先背给家人听也可以'}
                </p>
              </>
            ) : null}

            {phase === 'countdown' ? (
              <ReciteCountdown count={countdown.count} hint="深呼吸，大声背">
                <ReciteMeter level={meter.level} peak={meter.peak} />
                <button type="button" className="poem-ghost" onClick={cancelRecite}>
                  取消
                </button>
              </ReciteCountdown>
            ) : null}

            {phase === 'recording' ? (
              <>
                <div className="poem-recording">
                  <span className="poem-rec-dot" aria-hidden="true" />
                  正在听你背 · {formatSeconds(elapsed)}
                </div>
                <ReciteMeter level={meter.level} peak={meter.peak} />
                <button type="button" className="poem-mic is-stop" onClick={() => void finishRecite()}>
                  <span aria-hidden="true">⏹</span>
                  我背完了
                </button>
                <button type="button" className="poem-ghost" onClick={cancelRecite}>
                  取消这次录音
                </button>
              </>
            ) : null}

            {phase === 'scoring' ? <p className="poem-recite-note">小芽正在听你背…几秒就好</p> : null}

            {phase === 'result' && result ? (
              result.ok ? (
                <div className={`poem-result${result.pass ? ' is-pass' : ''}`}>
                  <div className="poem-result-score">
                    <strong>{formatReciteScore(result.score)}</strong>
                    <span>分</span>
                  </div>
                  <div className="poem-result-metrics">
                    <span>准确度 {Math.round(result.accuracy ?? 0)}</span>
                    <span>完整度 {percent(result.completion)}</span>
                    <span>流利度 {percent(result.fluency)}</span>
                  </div>
                  <p className="poem-result-verdict">
                    {result.pass ? '🎉 背得真好，过关！' : `这遍没过：${reciteFailText(result)}`}
                  </p>
                  {missDetails.length > 0 ? (
                    <div className="poem-result-misses">
                      <p className="poem-result-misses-title">
                        下面这 {missDetails.length} 处照着改一改：
                      </p>
                      <ul>
                        {missDetails.map((miss) => (
                          <li key={`${miss.index}-${miss.word}`} className={`is-${miss.kind}`}>
                            <b>{miss.word}</b>
                            <span className="poem-miss-kind">{reciteMissLabel(miss.kind)}</span>
                            <span className="poem-miss-score">
                              {miss.kind === 'unclear'
                                ? '没评出来'
                                : miss.kind === 'missing'
                                  ? '没听到'
                                  : `${miss.accuracy} 分`}
                            </span>
                            {miss.context ? <em>…{miss.context}…</em> : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {result.recordingId ? (
                    <div className="poem-listen">
                      <button
                        type="button"
                        className={`poem-listen-btn${playingId === result.recordingId ? ' is-playing' : ''}`}
                        onClick={() => void playRecording(result.recordingId as string)}
                      >
                        {playingId === result.recordingId ? '⏸ 停一下' : '🔊 听一遍我刚背的'}
                      </button>
                      <small>这段录音已经存到家里，家长在电脑上也能回听</small>
                    </div>
                  ) : null}
                  {playError ? <p className="poem-result-error">{playError}</p> : null}
                  <div className="poem-result-actions">
                    <button type="button" className="poem-primary" onClick={resetRecite}>
                      再背一次
                    </button>
                    <button type="button" className="poem-ghost" onClick={() => setActive(null)}>
                      换一首
                    </button>
                  </div>
                  <p className="poem-recite-note">
                    已记录到本机 · 第 {attempts} 次{result.recordingId ? ' · 录音已存档' : ''}
                  </p>
                </div>
              ) : (
                <div className="poem-result">
                  <p className="poem-result-error">{error || '这次没有评测成功，请再背一次'}</p>
                  <div className="poem-result-actions">
                    <button type="button" className="poem-primary" onClick={resetRecite}>
                      再试一次
                    </button>
                    <button type="button" className="poem-ghost" onClick={() => setActive(null)}>
                      换一首
                    </button>
                  </div>
                </div>
              )
            ) : null}

            {error && phase !== 'result' ? <p className="poem-result-error">{error}</p> : null}
          </div>

          <p className="poem-tip">
            {config?.deviceToken
              ? '每次背完的录音都存在家里的服务器上，家长可以随时回听你当时是怎么背的。'
              : '还没有和电脑配对，自动评分不可用。'}
          </p>
        </div>
      )}
    </div>
  )
}

