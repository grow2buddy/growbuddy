import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EpicPoem } from '@shared/epic'
import type {
  EpicReciteRecord,
  ReciteMiss,
  SpeechEvaluateResult,
  SpeechStatus
} from '@shared/speech'
import {
  formatReciteScore,
  RECITE_PASS_SCORE,
  mergeSegmentResults,
  reciteFailText,
  reciteMissDetails,
  reciteMissLabel,
  resolveRecitePassScore,
  splitPoemSegments
} from '@shared/speech'
import { WavRecorder, type WavRecording } from '@shared/voice/wavRecorder'
import { ReciteCountdown } from '@shared/ui/ReciteCountdown'
import { ReciteMeter } from '@shared/ui/ReciteMeter'
import { useReciteCountdown } from '@shared/ui/useReciteCountdown'
import { playPoetryAudio, speak, stopPoetryAudio } from '../../lib/sound'
import { PoetryText } from './PoetryText'

interface StoryCardsProps {
  poem: EpicPoem
  /** 每句诗的水彩场景图，null/undefined 的句子回退 emoji 展示 */
  scenes: (string | null | undefined)[]
  /** 每句诗的真人领读 MP3，缺句回退系统 TTS */
  lineAudio?: (string | null | undefined)[]
  showPinyin: boolean
  rate: number
  /** 翻完最后一句（或点跳过）后进入闯关 */
  onDone: () => void
}

/** 诗句故事：每句诗一张水彩场景卡，看图讲诗，支持自动跟读与逐句翻页 */
export function StoryCards({ poem, scenes, lineAudio, showPinyin, rate, onDone }: StoryCardsProps) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [autoPlay, setAutoPlay] = useState(true)
  const total = poem.lines.length
  const isLast = index >= total - 1
  const scene = scenes[index]
  const audioUrl = lineAudio?.[index]
  const lineText = poem.lines[index]

  useEffect(() => {
    setIndex(0)
    stopPoetryAudio()
    setPlaying(false)
  }, [poem.title])

  const playLine = useCallback(
    async (url: string | null | undefined, text: string) => {
      setPlaying(true)
      if (url) {
        const ok = await playPoetryAudio(url, { rate })
        if (ok) {
          setPlaying(false)
          return
        }
      }
      await new Promise<void>((resolve) => {
        const ok = speak(text, { rate, onEnd: () => resolve() })
        if (!ok) resolve()
      })
      setPlaying(false)
    },
    [rate]
  )

  useEffect(() => {
    stopPoetryAudio()
    setPlaying(false)
    if (autoPlay && lineText) {
      const timer = window.setTimeout(() => {
        void playLine(audioUrl, lineText)
      }, 180)
      return () => {
        window.clearTimeout(timer)
        stopPoetryAudio()
      }
    }
    return () => stopPoetryAudio()
  }, [index, autoPlay, audioUrl, lineText, playLine])

  async function togglePlayCurrentLine() {
    if (playing) {
      stopPoetryAudio()
      setPlaying(false)
      return
    }
    await playLine(audioUrl, lineText)
  }

  return (
    <div className="poem-story" data-testid="poem-story">
      <div className="poem-story-bar">
        <p className="poem-story-progress">
          第 {index + 1} / {total} 句
        </p>
        <label className="poem-story-auto">
          <input
            type="checkbox"
            checked={autoPlay}
            onChange={(event) => setAutoPlay(event.target.checked)}
          />
          翻页自动读
        </label>
      </div>
      <figure className="poem-story-card" data-testid="story-card">
        {scene ? (
          <img
            key={scene}
            className="poem-story-image"
            src={scene}
            alt=""
            onError={(event) => {
              event.currentTarget.style.display = 'none'
            }}
          />
        ) : (
          <span className="poem-story-fallback" aria-hidden="true">
            ✨
          </span>
        )}
        <figcaption className="poem-story-verse">
          <PoetryText
            text={lineText}
            overrides={poem.pinyin}
            showPinyin={showPinyin}
            rate={rate}
            size="md"
          />
        </figcaption>
      </figure>
      <div className="poem-story-dots" aria-hidden="true">
        {poem.lines.map((line, dot) => (
          <button
            key={`${line}-${dot}`}
            type="button"
            className={`poem-story-dot${dot === index ? ' is-active' : ''}`}
            onClick={() => setIndex(dot)}
            aria-label={`跳到第 ${dot + 1} 句`}
          />
        ))}
      </div>
      <div className="poem-story-actions">
        <button
          type="button"
          className="btn ghost"
          onClick={() => void togglePlayCurrentLine()}
          data-testid="story-listen"
        >
          {playing ? '⏹ 停止' : '🔊 听这句'}
        </button>
        {index > 0 ? (
          <button type="button" className="btn ghost" onClick={() => setIndex((v) => v - 1)}>
            ← 上一句
          </button>
        ) : null}
        {isLast ? (
          <button type="button" className="btn primary" onClick={onDone} data-testid="story-finish">
            开始闯关 ▸
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={() => setIndex((v) => v + 1)} data-testid="story-next">
            下一句 ▸
          </button>
        )}
        <button type="button" className="btn btn-ghost small" onClick={onDone} data-testid="story-skip">
          跳过故事
        </button>
      </div>
    </div>
  )
}

interface RecallBoardProps {
  poem: EpicPoem
  scenes: (string | null | undefined)[]
  /** 每句诗的真人领读 MP3，点单卡看提示时顺便读出该句 */
  lineAudio?: (string | null | undefined)[]
  rate?: number
  /** 谁在背：录音存档按孩子存，家长回听才对得上人 */
  childId?: string | null
  childName?: string
  /** 评测成功后把分数交给关卡，收星时一并落库 */
  onScored?: (result: EpicReciteRecord) => void
  /** 每一次评测（不管过没过）都回调一次，用于逐次留痕与复背排期 */
  onAttempt?: (result: EpicReciteRecord, detail: SpeechEvaluateResult) => void
  /**
   * 家长设置的过关线（60–100）。传了就以此为准，没传才用服务端默认，
   * 保证家长调低到 80 分时孩子端文案与判定同时改口径。
   */
  passScore?: number
  /** 背出来后进入收星 */
  onDone: () => void
}

type RecitePhase = 'idle' | 'countdown' | 'recording' | 'scoring' | 'result'

const DEFAULT_STATUS: SpeechStatus = {
  ok: false,
  enabled: false,
  passScore: RECITE_PASS_SCORE,
  maxSeconds: 55,
  error: '还没打开自动测评'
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
 * 脱稿背诵：只给插画提示不给文字，默认开启语音自动测评——
 * 点一下开始背，背完再点一下就自动上传评分，不需要家长手动打分。
 * 服务端没配密钥 / 没联网时降级成「家人陪着确认」。
 */
export function RecallBoard({
  poem,
  scenes,
  lineAudio,
  rate = 0.9,
  childId,
  childName,
  onScored,
  onAttempt,
  passScore,
  onDone
}: RecallBoardProps) {
  const [showAll, setShowAll] = useState(false)
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set())
  const [status, setStatus] = useState<SpeechStatus | null>(null)
  const [phase, setPhase] = useState<RecitePhase>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')
  const [result, setResult] = useState<SpeechEvaluateResult | null>(null)
  const [lastRecord, setLastRecord] = useState<EpicReciteRecord | null>(null)
  /** 这一遍具体错在哪几个字，逐字列出 */
  const [missDetails, setMissDetails] = useState<ReciteMiss[]>([])
  /** 长诗会自动切成多段，一段一段背 */
  const segments = useMemo(() => splitPoemSegments(poem.lines), [poem.lines])
  const [segmentIndex, setSegmentIndex] = useState(0)
  const [segmentResults, setSegmentResults] = useState<SpeechEvaluateResult[]>([])
  const recorderRef = useRef<WavRecorder | null>(null)
  const attemptsRef = useRef(0)
  const mountedRef = useRef(true)
  /** 3、2、1 的准备时间：麦克风先开着，音量条这段就是活的 */
  const countdown = useReciteCountdown()
  /** 实时音量 0~1 与峰值，驱动音量条 */
  const [meter, setMeter] = useState({ level: 0, peak: 0 })
  /** 这一关的过关线：家长设置优先，其次服务端默认，最后 90 */
  const passLine = resolveRecitePassScore(passScore ?? status?.passScore)

  useEffect(() => {
    return () => {
      mountedRef.current = false
      recorderRef.current?.cancel()
    }
  }, [])

  useEffect(() => {
    return () => stopPoetryAudio()
  }, [])

  const loadStatus = useCallback(async () => {
    const api = window.babyAPI
    if (!api?.speechStatus) {
      setStatus({ ...DEFAULT_STATUS, error: '这个环境不支持自动测评，可以让家人陪着确认' })
      return
    }
    try {
      const next = await api.speechStatus()
      if (!mountedRef.current) return
      setStatus(next?.ok === false && next.enabled ? { ...next, enabled: false } : next ?? DEFAULT_STATUS)
    } catch (caught) {
      if (!mountedRef.current) return
      setStatus({
        ...DEFAULT_STATUS,
        error: caught instanceof Error ? caught.message : '自动测评暂时不可用'
      })
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  function toggleCard(index: number) {
    const nextOpen = !revealed.has(index)
    setRevealed((current) => {
      const next = new Set(current)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
    if (nextOpen) {
      const url = lineAudio?.[index]
      if (url) {
        void playPoetryAudio(url, { rate }).then((ok) => {
          if (!ok) speak(poem.lines[index], { rate })
        })
      } else {
        speak(poem.lines[index], { rate })
      }
    }
  }

  const stopRecorder = useCallback(async (): Promise<WavRecording | null> => {
    const recorder = recorderRef.current
    if (!recorder) return null
    recorderRef.current = null
    try {
      return await recorder.stop()
    } catch {
      return null
    }
  }, [])

  async function startRecite() {
    setError('')
    setResult(null)
    setElapsed(0)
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
          : '打不开麦克风，请检查系统或浏览器是否允许录音'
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

  async function cancelRecite() {
    countdown.stop()
    recorderRef.current?.cancel()
    recorderRef.current = null
    setPhase('idle')
    setElapsed(0)
    setMeter({ level: 0, peak: 0 })
  }

  async function finishRecite() {
    const recording = await stopRecorder()
    setMeter({ level: 0, peak: 0 })
    if (!recording) {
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
    const api = window.babyAPI
    if (!api?.speechEvaluate) {
      setPhase('idle')
      setError('这个环境不支持自动测评，可以让家人陪着确认')
      return
    }
    const current = segments[segmentIndex] ?? poem.lines.join('')
    const response = await api.speechEvaluate({
      refText: current,
      audio: recording.base64,
      passScore: passLine,
      // 存档用：家长在面板里按诗名找得到这一段录音，按孩子找得到谁背的
      title: segments.length > 1 ? `${poem.title}（第 ${segmentIndex + 1} 段）` : poem.title,
      poemId: poem.title,
      childId: childId ?? undefined,
      childName: childName || undefined
    })
    if (!mountedRef.current) return
    setResult(response)
    setPhase('result')
    if (!response.ok) {
      setMissDetails([])
      setError(response.error ?? '这次没有评测成功，请再背一次')
      return
    }
    // 每一次真实评测都留痕（过没过都记）：没过的尝试也要进家长端趋势和复背队列
    const attemptMisses = reciteMissDetails(response, current)
    onAttempt?.(
      {
        at: new Date().toISOString(),
        score: response.score ?? 0,
        accuracy: response.accuracy ?? 0,
        fluency: response.fluency ?? 0,
        completion: response.completion ?? 0,
        pass: Boolean(response.pass),
        passScore: response.passScore ?? passLine,
        provider: response.provider ?? 'tencent-soe',
        attempts: attemptsRef.current + 1,
        misses: attemptMisses.map((item) => item.word),
        missDetails: attemptMisses
      },
      response
    )
    if (!response.pass) {
      // 这一段没过：把没背准的字逐个列出来，可以只重背这一段
      setMissDetails(attemptMisses)
      return
    }
    const nextResults = [...segmentResults, response]
    setSegmentResults(nextResults)
    if (segmentIndex < segments.length - 1) {
      // 还有下一段，等孩子点「背下一段」
      setMissDetails([])
      return
    }

    attemptsRef.current += 1
    const merged = mergeSegmentResults(nextResults, segments.slice(0, nextResults.length))
    const record: EpicReciteRecord = {
      at: new Date().toISOString(),
      score: merged.score,
      accuracy: merged.accuracy,
      fluency: merged.fluency,
      completion: merged.completion,
      pass: merged.pass,
      passScore: response.passScore ?? passLine,
      provider: response.provider ?? 'tencent-soe',
      attempts: attemptsRef.current,
      misses: merged.misses,
      missDetails: merged.missDetails
    }
    setLastRecord(record)
    setMissDetails(merged.missDetails)
    onScored?.(record)
    // 长诗多段时，结果卡展示整首的平均分
    if (segments.length > 1) {
      setResult({
        ok: true,
        score: merged.score,
        accuracy: merged.accuracy,
        fluency: merged.fluency,
        completion: merged.completion,
        pass: merged.pass,
        passScore: record.passScore,
        provider: record.provider,
        words: response.words
      })
    }
    if (record.pass) speak('背得真好，过关啦', { rate })
  }

  function retry() {
    setResult(null)
    setError('')
    setMissDetails([])
    setPhase('idle')
  }

  /** 长诗：这一段过了，接着背下一段 */
  function nextSegment() {
    setSegmentIndex((index) => index + 1)
    setResult(null)
    setError('')
    setMissDetails([])
    setPhase('idle')
  }

  const autoEnabled = status?.enabled === true
  const isLastSegment = segmentIndex >= segments.length - 1

  return (
    <div className="poem-recall" data-testid="poem-recall">
      <p className="poem-recall-lead">
        看着画面，把《{poem.title}》背给家人听吧！忘词时点一下对应画面就能偷看并听读。
      </p>
      <div className="poem-recall-grid">
        {poem.lines.map((line, index) => {
          const isOpen = showAll || revealed.has(index)
          return (
            <button
              key={`${line}-${index}`}
              type="button"
              className={`poem-recall-card${isOpen ? ' is-revealed' : ''}`}
              onClick={() => toggleCard(index)}
              data-testid={`recall-card-${index}`}
              aria-pressed={isOpen}
            >
              <span className="poem-recall-no">{index + 1}</span>
              {scenes[index] ? (
                <img
                  className="poem-recall-image"
                  src={scenes[index] ?? undefined}
                  alt=""
                  onError={(event) => {
                    event.currentTarget.style.display = 'none'
                  }}
                />
              ) : (
                <span className="poem-recall-fallback" aria-hidden="true">
                  ✨
                </span>
              )}
              {isOpen ? (
                <span className="poem-recall-hint">{line}</span>
              ) : (
                <span className="poem-recall-peek">点此看提示 🔊</span>
              )}
            </button>
          )
        })}
      </div>

      <section
        className={`poem-recite${autoEnabled ? '' : ' is-manual'}`}
        data-testid="poem-recite"
        data-phase={phase}
      >
        {status === null ? (
          <p className="poem-recite-note">正在准备自动测评…</p>
        ) : autoEnabled ? (
          <>
            {phase === 'idle' ? (
              <>
                {segments.length > 1 ? (
                  <p className="poem-recite-segment" data-testid="recite-segment">
                    这首诗比较长，分 {segments.length} 段背 · 现在是第 {segmentIndex + 1} 段
                  </p>
                ) : null}
                <button
                  type="button"
                  className="btn primary large poem-recite-record"
                  onClick={() => void startRecite()}
                  data-testid="recite-start"
                >
                  🎤 {segments.length > 1 ? `开始背第 ${segmentIndex + 1} 段` : '开始背（自动评分）'}
                </button>
                <p className="poem-recite-note">
                  点一下开始，背完再点一下停止；{passLine}{' '}
                  分以上、没有背错的字就算过关，自动计入完成，不用家人再点。
                </p>
              </>
            ) : null}

            {phase === 'countdown' ? (
              <ReciteCountdown count={countdown.count}>
                <ReciteMeter level={meter.level} peak={meter.peak} />
                <button type="button" className="btn ghost small" onClick={() => void cancelRecite()}>
                  取消
                </button>
              </ReciteCountdown>
            ) : null}

            {phase === 'recording' ? (
              <>
                <div className="poem-recite-timer" data-testid="recite-timer">
                  <span className="poem-recite-dot" aria-hidden="true" />
                  正在听你背 · {formatSeconds(elapsed)}
                </div>
                <ReciteMeter level={meter.level} peak={meter.peak} />
                <div className="poem-recite-actions">
                  <button
                    type="button"
                    className="btn primary large"
                    onClick={() => void finishRecite()}
                    data-testid="recite-stop"
                  >
                    ⏹ 我背完了
                  </button>
                  <button type="button" className="btn ghost" onClick={() => void cancelRecite()}>
                    取消
                  </button>
                </div>
                <p className="poem-recite-note">忘了可以偷看上面的画面，但别读出来哦。</p>
              </>
            ) : null}

            {phase === 'scoring' ? (
              <p className="poem-recite-note" data-testid="recite-scoring">
                小芽正在听你背…（几秒就好）
              </p>
            ) : null}

            {phase === 'result' && result ? (
              result.ok ? (
                <div className={`poem-recite-result${result.pass ? ' is-pass' : ''}`} data-testid="recite-result">
                  <div className="poem-recite-score">
                    <strong>{formatReciteScore(result.score)}</strong>
                    <span>分</span>
                  </div>
                  <div className="poem-recite-metrics">
                    <span>准确度 {Math.round(result.accuracy ?? 0)}</span>
                    <span>完整度 {percent(result.completion)}</span>
                    <span>流利度 {percent(result.fluency)}</span>
                  </div>
                  <p className={`poem-recite-verdict${result.pass ? ' is-pass' : ''}`}>
                    {result.pass
                      ? isLastSegment
                        ? '🎉 背得真好，过关！自动计入完成，不用家人再点'
                        : `✅ 第 ${segmentIndex + 1} 段背对了，接着背下一段`
                      : `${segments.length > 1 ? '这一段' : '这遍'}没过：${reciteFailText(result)}`}
                  </p>
                  {segments.length > 1 ? (
                    <p className="poem-recite-note">
                      第 {segmentIndex + 1} / {segments.length} 段
                    </p>
                  ) : null}
                  {missDetails.length > 0 ? (
                    <div className="poem-recite-misses" data-testid="recite-misses">
                      <p className="poem-recite-misses-title">
                        下面这 {missDetails.length} 处照着改一改：
                      </p>
                      <ul className="poem-recite-miss-list">
                        {missDetails.map((miss) => (
                          <li
                            key={`${miss.index}-${miss.word}`}
                            className={`poem-recite-miss is-${miss.kind}`}
                          >
                            <b>{miss.word}</b>
                            <span className="poem-recite-miss-kind">{reciteMissLabel(miss.kind)}</span>
                            <span className="poem-recite-miss-score">
                              {miss.kind === 'unclear'
                                ? '没评出来'
                                : miss.kind === 'missing'
                                  ? '没听到'
                                  : `${miss.accuracy} 分`}
                            </span>
                            {miss.context ? (
                              <em className="poem-recite-miss-context">…{miss.context}…</em>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div className="poem-recite-actions">
                    {result.pass && isLastSegment ? (
                      <button
                        type="button"
                        className="btn primary"
                        onClick={onDone}
                        data-testid="recite-finish"
                      >
                        继续收星 ▸
                      </button>
                    ) : null}
                    {result.pass && !isLastSegment ? (
                      <button
                        type="button"
                        className="btn primary"
                        onClick={nextSegment}
                        data-testid="recite-next-segment"
                      >
                        背下一段 ▸
                      </button>
                    ) : null}
                    <button type="button" className="btn ghost" onClick={retry} data-testid="recite-retry">
                      {result.pass && !isLastSegment ? '重背这一段' : '再背一次'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="poem-recite-result" data-testid="recite-error">
                  <p className="poem-recite-error" role="alert">
                    {error || '这次没有评测成功，请再背一次'}
                  </p>
                  <div className="poem-recite-actions">
                    <button type="button" className="btn primary" onClick={retry}>
                      再试一次
                    </button>
                  </div>
                </div>
              )
            ) : null}

            {error && phase !== 'result' ? (
              <p className="poem-recite-error" role="alert">
                {error}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <p className="poem-recite-note">
              {status.error || '自动测评还没准备好，先请家人听着你背完这一首吧。'}
            </p>
            <button
              type="button"
              className="btn ghost small"
              onClick={() => void loadStatus()}
              data-testid="recite-recheck"
            >
              再检查一次自动测评
            </button>
          </>
        )}
      </section>

      <div className="poem-recall-actions">
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            setShowAll((v) => !v)
            setRevealed(new Set())
          }}
          data-testid="recall-hint"
        >
          {showAll ? '💡 收起全部提示' : '💡 看全部提示'}
        </button>
        {autoEnabled && phase !== 'result' ? (
          <button
            type="button"
            className="btn btn-ghost small"
            onClick={onDone}
            data-testid="recall-finish"
            title="麦克风坏了或环境太吵时，可以请家人听完直接确认"
          >
            家人陪我确认
          </button>
        ) : null}
        {!autoEnabled ? (
          <button type="button" className="btn primary" onClick={onDone} data-testid="recall-finish">
            我背出来了 ▸
          </button>
        ) : null}
      </div>

      {lastRecord && !lastRecord.pass && autoEnabled ? (
        <p className="poem-recite-note">这已经是第 {lastRecord.attempts} 次啦，慢一点、清楚一点更容易过。</p>
      ) : null}
    </div>
  )
}

