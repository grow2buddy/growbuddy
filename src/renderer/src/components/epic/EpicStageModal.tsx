import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ChildStage, EpicPack, EpicStage, EpicStageRecord, EpicWork } from '@shared/epic'
import { formatReciteScore, reciteMissLabel } from '@shared/speech'
import type { WorkImage } from '@shared/types'
import { useApp } from '../../store'
import { prepareImage, persistWorkImage, workImageSrc, type PreparedImage } from '../../lib/image'
import { requestRecording } from '../../lib/recorder'
import { requestEpicStageHint } from '../../lib/assistant/phase2'
import { playPoemWinSound } from '../../lib/sound'
import { poemAsset, POETRY_MASCOT } from '../../lib/epics/poetryAssets'
import { moonOpeningOf } from '../../lib/epics/moonOpening'
import { fingerLabel, fingerOfChar } from '../../lib/epics/typingKeys'
import CameraCapture from '../CameraCapture'
import { EpicGame } from './games'
import { GlossaryText } from './GlossaryText'
import { LinkBoardGame } from './LinkBoardGame'
import { PoemPanel, PoetryText } from './PoetryText'
import { RecallBoard, StoryCards } from './PoemLesson'

interface EpicStageModalProps {
  pack: EpicPack
  stage: EpicStage
  band: ChildStage
  onClose: () => void
}

type Phase = 'intro' | 'story' | 'play' | 'recall' | 'done'

/** 通关特效家族：飘落 / 涟漪 / 光晕（默认） */
function successFxKind(fx?: string): 'fx-fall' | 'fx-ripple' | 'fx-glow' {
  if (fx === 'petal-storm' || fx === 'leaf-fall' || fx === 'snow-fall' || fx === 'kite-rise') {
    return 'fx-fall'
  }
  if (
    fx === 'ink-ripple' ||
    fx === 'bell-ripple' ||
    fx === 'water-flow' ||
    fx === 'wave-gentle' ||
    fx === 'river-glow'
  ) {
    return 'fx-ripple'
  }
  return 'fx-glow'
}

/** 飘落粒子的确定性伪随机参数，避免每次渲染抖动 */
function particleStyle(index: number): Record<string, string> {
  return {
    '--px': `${(index * 7.3 + 4) % 96}%`,
    '--delay': `${((index * 0.31) % 2.4).toFixed(2)}s`,
    '--dur': `${(2.8 + ((index * 0.53) % 1.6)).toFixed(2)}s`,
    '--drift': `${-30 + ((index * 17) % 60)}px`,
    '--size': `${9 + ((index * 3) % 6)}px`
  }
}

export function EpicStageModal({ pack, stage, band, onClose }: EpicStageModalProps) {
  const { data, actions } = useApp()
  const { completeEpicStage, logReciteAttempt } = actions
  const [phase, setPhase] = useState<Phase>('intro')
  const [linkMode, setLinkMode] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 })
  const [stats, setStats] = useState<Record<string, number>>({})
  /** 这一关打错过的键，收星时写进 play.wrongKeys */
  const [wrongKeys, setWrongKeys] = useState<string[]>([])
  const [work, setWork] = useState<EpicWork>({})
  const [note, setNote] = useState('')
  /** 脱稿背诵的自动测评结果，收星时一起写进关卡记录 */
  const [recite, setRecite] = useState<EpicStageRecord['recite']>()
  const [code, setCode] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [titleNames, setTitleNames] = useState<string[]>([])
  const [assistantHints, setAssistantHints] = useState<
    { text: string; source: 'ai' | 'local' }[]
  >([])
  const [assistantBusy, setAssistantBusy] = useState(false)
  const [assistantError, setAssistantError] = useState('')
  const startedAt = useRef(Date.now())
  const finished = useRef(false)

  const showPinyin = data?.settings.epic?.showPinyin ?? true
  const rate = data?.settings.epic?.speakRate ?? 0.9
  const poem = stage.game.data.poem
  const isInk = stage.game.skin === 'ink'
  /** 认人关：引言写成一幅小卷，故事在前，规则在后 */
  const isGuess = stage.game.template === 'guessWho'
  const guess = isGuess ? stage.game.data.guess : undefined
  const hasTruth = Boolean(guess?.people.some((item) => item.truth))
  const asset = poemAsset(stage.id)
  const fxKind = successFxKind(stage.game.fx?.success)
  const fxName = stage.game.fx?.success ?? 'ink-glow'
  /** 水墨诗词关：有逐句场景图时，读诗后先看「诗句故事」，闯关后再「脱稿背诵」 */
  const scenes = isInk && poem ? (asset.scenes ?? []) : []
  const hasScenes = scenes.some(Boolean)
  const lessonSteps: { key: Phase; label: string }[] = useMemo(() => {
    if (!isInk || !poem) return []
    // 古诗关默认都走「脱稿背诵 + 自动测评」，没有场景图时用诗意占位卡
    const steps: { key: Phase; label: string }[] = [{ key: 'intro', label: '跟我读' }]
    if (hasScenes) steps.push({ key: 'story', label: '诗句故事' })
    steps.push(
      { key: 'play', label: '趣味闯关' },
      { key: 'recall', label: '脱稿背诵' },
      { key: 'done', label: '收星' }
    )
    return steps
  }, [isInk, poem, hasScenes])
  const activeStepIndex = lessonSteps.findIndex((step) => step.key === phase)
  const requiredWorkImages =
    stage.verify === 'gameWork' && stage.work?.required ? (stage.work.minImages ?? 1) : 0
  const needWork = requiredWorkImages > 0 && (work.images?.length ?? 0) < requiredWorkImages
  const tellRecord = data?.epicStageRecords?.find(
    (record) =>
      record.childId === data.activeChildId &&
      record.epicId === pack.id &&
      record.stageId === stage.id
  )
  const tellConfirmed = Boolean(tellRecord?.tell?.confirmedAt)

  /** 已收集的碎片：装信封时这些就是可选邮票 */
  const ownedCollectibles = useMemo(() => {
    const ids =
      data?.epicEnrollments?.find(
        (item) => item.epicId === pack.id && item.childId === data.activeChildId
      )?.collectibles ?? []
    return (pack.collectibles ?? [])
      .filter((item) => ids.includes(item.id))
      .map((item) => ({ id: item.id, name: item.name, emoji: item.emoji }))
  }, [data?.epicEnrollments, data?.activeChildId, pack.id, pack.collectibles])

  /** 错字回访：把这个孩子在本书里打错过的键按次数排好，最常错的排前面 */
  const revisitKeys = useMemo(() => {
    const counts = new Map<string, number>()
    for (const record of data?.epicStageRecords ?? []) {
      if (record.epicId !== pack.id || record.childId !== data?.activeChildId) continue
      for (const key of record.play?.wrongKeys ?? []) {
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    return [...counts.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([key]) => key)
      .slice(0, 8)
  }, [data?.epicStageRecords, data?.activeChildId, pack.id])

  const hints = useMemo(() => {
    if (attempts <= 0) return []
    return stage.game.hints.slice(0, Math.min(stage.game.hints.length, attempts))
  }, [attempts, stage.game.hints])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !cameraOpen) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, cameraOpen])

  function handleWin(nextStats: Record<string, number> = {}) {
    if (finished.current) return
    finished.current = true
    setStats(nextStats)
    if (isInk && poem) {
      setPhase('recall')
      return
    }
    if (isInk) playPoemWinSound()
    setPhase('done')
  }

  /** 脱稿背诵完成，进入收星庆祝 */
  function finishRecall() {
    if (isInk) playPoemWinSound()
    setPhase('done')
  }

  function handleArtwork(image: WorkImage) {
    setWork((current) => ({ ...current, images: [...(current.images ?? []), image] }))
  }

  async function uploadWork(input: File | PreparedImage) {
    setUploading(true)
    setUploadError('')
    try {
      const prepared = input instanceof File ? await prepareImage(input) : input
      handleArtwork(await persistWorkImage(prepared))
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : '图片保存失败，请换一张再试')
    } finally {
      setUploading(false)
    }
  }

  async function askAssistant() {
    if (!data || assistantBusy) return
    setAssistantBusy(true)
    setAssistantError('')
    const result = await requestEpicStageHint(data, {
      pack,
      stage,
      band,
      progress,
      code: code || undefined,
      previousHints: [...hints, ...assistantHints.map((item) => item.text)]
    })
    if (result.ok) {
      setAssistantHints((current) => [...current, { text: result.hint, source: result.source }])
    } else {
      setAssistantError(result.error)
    }
    setAssistantBusy(false)
  }

  function finish() {
    const play = {
      template: stage.game.template,
      attempts: attempts + 1,
      durationMs: Date.now() - startedAt.current,
      stats,
      wrongKeys: wrongKeys.length > 0 ? wrongKeys : undefined
    }
    const mergedWork: EpicWork | undefined =
      stage.verify === 'gameWork'
        ? {
            ...work,
            note: note.trim() || undefined,
            code: stage.work?.allowCode ? code || undefined : undefined
          }
        : undefined
    const result = completeEpicStage({ pack, stage, play, work: mergedWork, recite })
    if (result.blocked) return
    setTitleNames(result.newTitles.map((title) => title.name))
    onClose()
  }

  return createPortal(
    <div className="epic-stage-modal" role="dialog" aria-modal="true" data-testid="epic-stage-modal">
      <div className={`epic-stage-panel skin-${stage.game.skin}`}>
        <header className="epic-stage-head">
          <div className="epic-stage-title">
            <span className="epic-stage-emoji">{stage.emoji}</span>
            <div>
              <strong>{stage.title}</strong>
              <span className="epic-stage-chapter">
                {isInk ? stage.summary : <GlossaryText text={stage.summary} />}
              </span>
            </div>
          </div>
          <div className="epic-stage-actions">
            <span className="epic-stage-progress" data-testid="stage-progress">
              {progress.total > 0 ? `${progress.done} / ${progress.total}` : '准备中'}
            </span>
            <button
              type="button"
              className="btn btn-ghost small"
              title="录制这一关的过程"
              onClick={() =>
                requestRecording({
                  kind: 'epic',
                  epicId: pack.id,
                  stageId: stage.id,
                  title: `闯关录制 · ${stage.title}`
                })
              }
            >
              🎥 录屏
            </button>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="退出关卡">
              ✕
            </button>
          </div>
        </header>

        {lessonSteps.length > 0 ? (
          <nav className="poem-stepper" aria-label="学习步骤">
            {lessonSteps.map((step, idx) => {
              const isCurrent = idx === activeStepIndex
              const isPast = idx < activeStepIndex
              const canJump = isPast && phase !== 'done'
              return (
                <button
                  key={step.key}
                  type="button"
                  className={`poem-step${isCurrent ? ' is-current' : ''}${isPast ? ' is-done' : ''}`}
                  disabled={!canJump}
                  onClick={() => {
                    if (canJump) setPhase(step.key)
                  }}
                >
                  <span className="poem-step-num">{isPast ? '✓' : idx + 1}</span>
                  <span>{step.label}</span>
                </button>
              )
            })}
          </nav>
        ) : null}

        {phase === 'intro' ? (
          <div className="epic-intro" data-testid="epic-intro">
            {isGuess && guess ? (
              <div className="moon-intro">
                <div className="moon-intro-roll">
                  <header className="moon-intro-head">
                    <span className="moon-intro-era">
                      <b>{stage.code}</b>
                      <i>{guess.year || '同一时刻'}</i>
                    </span>
                    <div className="moon-intro-title">
                      <strong>{stage.title}</strong>
                      <em>{stage.summary}</em>
                    </div>
                  </header>
                  <p className="moon-intro-story" data-testid="moon-intro-story">
                    {moonOpeningOf(stage.code)}
                  </p>
                  <ol className="moon-intro-steps">
                    <li>
                      <b>一</b>
                      小年念线索
                    </li>
                    <li>
                      <b>二</b>
                      你挑一张脸
                    </li>
                    <li>
                      <b>三</b>
                      {hasTruth ? '再猜一句真假' : '翻开卡看看'}
                    </li>
                  </ol>
                  <div className="moon-intro-guide">
                    <span className="moon-intro-guide-paw" aria-hidden="true">
                      🐾
                    </span>
                    <p>这一格四个人，我也只认得一半。你先挑一张脸，挑错了不罚，我陪你重来。</p>
                  </div>
                  <p className="moon-intro-prize">
                    <span>🌾 猜对就有时间粮</span>
                    <span>一次都没猜错，才有金粮</span>
                  </p>
                </div>
                <button
                  type="button"
                  className="btn primary large moon-intro-go"
                  onClick={() => setPhase('play')}
                  data-testid="start-stage"
                >
                  开始猜！
                </button>
                <p className="co-play">
                  👨‍👩‍👧 和孩子一起猜，猜错的那个人，往往是聊得最久的。
                </p>
              </div>
            ) : (
              <>
                <div className="guide-bubble">
                  {isInk ? (
                    <img className="guide-avatar-img" src={POETRY_MASCOT.peek} alt="" aria-hidden="true" />
                  ) : (
                    <span className="guide-avatar" aria-hidden="true">
                      {stage.game.skin === 'star' ? '⭐' : '🪶'}
                    </span>
                  )}
                  <p>{isInk ? stage.game.taskCard : <GlossaryText text={stage.game.taskCard} />}</p>
                </div>
                {poem ? (
                  <PoemPanel
                    poem={poem}
                    showPinyin={showPinyin}
                    rate={rate}
                    iconUrl={asset.icon}
                    audioUrl={asset.audio}
                    lineAudioUrls={asset.lineAudio}
                  />
                ) : null}
                <button
                  type="button"
                  className="btn primary large"
                  onClick={() => setPhase(poem && hasScenes ? 'story' : 'play')}
                  data-testid="start-stage"
                >
                  {poem && hasScenes ? '读完了，看诗句故事 ▸' : '开始'}
                </button>
                {stage.coPlay ? (
                  <p className="co-play">👨‍👩‍👧 {isInk ? stage.coPlay : <GlossaryText text={stage.coPlay} />}</p>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {phase === 'story' && poem ? (
          <div className="epic-story-step" data-testid="epic-story">
            <StoryCards
              poem={poem}
              scenes={scenes}
              lineAudio={asset.lineAudio}
              showPinyin={showPinyin}
              rate={rate}
              onDone={() => setPhase('play')}
            />
          </div>
        ) : null}

        {phase === 'play' ? (
          <div className="epic-play">
            <div className="epic-task-bar">
              <p className="epic-task-card">
                {linkMode
                  ? `按住并滑过相邻汉字，把《${poem?.title ?? stage.title}》的诗句连起来。`
                  : isGuess
                    ? '小年念线索，你来点一张脸。点错了不扣粮，小年还会帮你闻一闻。'
                    : isInk
                      ? stage.game.taskCard
                      : <GlossaryText text={stage.game.taskCard} />}
              </p>
              {isInk && poem && poem.lines.length >= 2 && stage.game.template !== 'linkChars' ? (
                <button
                  type="button"
                  className="btn ghost small epic-mode-switch"
                  onClick={() => {
                    setLinkMode((v) => !v)
                    setProgress({ done: 0, total: 0 })
                  }}
                >
                  {linkMode ? '↩ 切回原玩法' : '✨ 换连字玩'}
                </button>
              ) : null}
            </div>
            {linkMode && poem ? (
              <LinkBoardGame
                poem={poem}
                stageId={stage.id}
                showPinyin={showPinyin}
                rate={rate}
                onWin={handleWin}
                onProgress={(done, total) => setProgress({ done, total })}
              />
            ) : (
              <EpicGame
                spec={stage.game}
                stageId={stage.id}
                showPinyin={showPinyin}
                rate={rate}
                onWin={handleWin}
                onProgress={(done, total) => setProgress({ done, total })}
                onWork={handleArtwork}
                onCode={setCode}
                collectibles={ownedCollectibles}
                onWrongKeys={setWrongKeys}
                revisitKeys={revisitKeys}
              />
            )}
            <section className="epic-assistant" aria-label="小芽闯关提示">
              <div className="epic-assistant-bar">
                <button
                  type="button"
                  className="btn ghost small"
                  disabled={!data || assistantBusy}
                  onClick={() => void askAssistant()}
                  data-testid="epic-assistant-help"
                >
                  {assistantBusy
                    ? '小芽正在想提示…'
                    : assistantHints.length > 0
                      ? '🌱 再问问小芽'
                      : '🌱 问问小芽'}
                </button>
                <span className="epic-assistant-note">只给一点提示，不直接说答案</span>
              </div>
              {assistantHints.length > 0 ? (
                <ol className="epic-assistant-hints" data-testid="epic-assistant-hints">
                  {assistantHints.map((item, index) => (
                    <li key={`${item.source}-${index}`}>
                      <span className="epic-assistant-source">
                        {item.source === 'ai' ? '小芽' : '关卡提示'}
                      </span>
                      {isInk ? item.text : <GlossaryText text={item.text} />}
                    </li>
                  ))}
                </ol>
              ) : null}
              {assistantError ? (
                <p className="epic-assistant-error" role="alert" data-testid="epic-assistant-error">
                  {assistantError}
                </p>
              ) : null}
            </section>
            {hints.length > 0 ? (
              <ul className="epic-hints">
                {hints.map((hint) => (
                  <li key={hint}>{isInk ? hint : <GlossaryText text={hint} />}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {phase === 'recall' && poem ? (
          <div className="epic-recall-step" data-testid="epic-recall">
            <RecallBoard
              poem={poem}
              scenes={scenes}
              lineAudio={asset.lineAudio}
              rate={rate}
              passScore={data?.settings.epic.recitePassScore}
              childId={data?.activeChildId ?? null}
              childName={
                data?.children.find((child) => child.id === data.activeChildId)?.name ?? ''
              }
              onScored={setRecite}
              onAttempt={(record, detail) =>
                logReciteAttempt({
                  epicId: pack.id,
                  stageId: stage.id,
                  stageTitle: stage.title,
                  poemTitle: poem.title,
                  record,
                  missCount: detail.missCount,
                  recordingId: detail.recordingId ?? null
                })
              }
              onDone={finishRecall}
            />
          </div>
        ) : null}

        {phase === 'done' ? (
          <div className="epic-done" data-testid="epic-done">
            {isInk ? (
              <>
                <span className="epic-done-stamp">诗境之旅 · {stage.title}</span>
                <div className={`epic-done-fx ${fxKind}`} data-fx={fxName} aria-hidden="true">
                  <div
                    className={`epic-done-medal${asset.icon ? '' : ' epic-done-medal-fallback'}`}
                    data-testid="epic-done-medal"
                  >
                    {asset.icon ? <img src={asset.icon} alt="" /> : '✨'}
                  </div>
                  {fxKind === 'fx-fall'
                    ? Array.from({ length: 14 }, (_, index) => (
                        <i key={index} className="fx-particle" style={particleStyle(index)} />
                      ))
                    : null}
                </div>
              </>
            ) : (
              <div className="epic-done-burst" aria-hidden="true">
                ✨
              </div>
            )}
            <h3>这一关亮了！</h3>
            {stage.game.template === 'typeText' && stage.game.data.typing?.presenter === 'duet' ? (
              <div className="epic-typing-summary" data-testid="duet-summary">
                <span>打对 {stats.words ?? 0} 个词</span>
                <span>错 {stats.mistakes ?? 0} 次</span>
                {stats.combo ? <span>最长连击 {stats.combo}</span> : null}
                {stats.players === 2 ? <span>两个人一起跑的</span> : null}
              </div>
            ) : null}
            {stage.game.template === 'typeText' && stage.game.data.typing?.presenter !== 'duet' ? (
              <div className="epic-typing-summary" data-testid="typing-summary">
                <span>打对 {stats.typed ?? 0} 个字</span>
                <span>打错 {stats.mistakes ?? 0} 次</span>
                {stats.toneStars ? <span>声调星 {stats.toneStars} 颗</span> : null}
              </div>
            ) : null}
            {stage.game.template === 'typeText' &&
            stage.game.data.typing?.presenter !== 'duet' &&
            wrongKeys.length > 0 ? (
              <p className="epic-typing-whofinger" data-testid="typing-wrong-finger">
                最容易错的是 <b>{wrongKeys[0]}</b> —— {fingerLabel(fingerOfChar(wrongKeys[0]))}
                ，下次先在 {wrongKeys[0]} 上停一下
              </p>
            ) : null}
            {stage.game.template === 'letterWrite' ? (
              <div className="epic-typing-summary" data-testid="letter-summary">
                <span>
                  {stage.game.data.letter?.scene === 'copy'
                    ? `一字不差抄完 ${stats.chars ?? 0} 个字`
                    : `写了 ${stats.chars ?? 0} 个字`}
                </span>
                {stage.game.data.letter?.scene === 'envelope' ? <span>这封信收进「我的作品」了</span> : null}
                {stage.game.data.letter?.scene === 'envelope' ? <span>贴了 1 枚邮票</span> : null}
              </div>
            ) : null}
            {stage.game.template === 'charWorkshop' ? (              <div className="epic-typing-summary" data-testid="workshop-summary">
                <span>拼好 {stats.chars ?? 0} 个字</span>
                <span>放错 {stats.mistakes ?? 0} 次</span>
                <span>每个字都念过一遍</span>
              </div>
            ) : null}
            {poem ? (
              <div className="epic-done-poem">
                {poem.lines.map((line) => (
                  <PoetryText
                    key={line}
                    text={line}
                    overrides={poem.pinyin}
                    showPinyin={showPinyin}
                    rate={rate}
                  />
                ))}
              </div>
            ) : null}
            {stage.verify === 'gameWork' ? (
              <div className="epic-work">
                {work.images?.length ? (
                  <div className="epic-work-preview">
                    {work.images.map((image) => (
                      <img key={image.path} src={workImageSrc(image)} alt="我的作品" />
                    ))}
                  </div>
                ) : (
                  <p className="epic-work-empty">
                    {stage.game.template === 'puzzleArt'
                      ? '作品还没有保存，回到画布点「保存作品」。'
                      : '拍一张作品照片贴在这里，就不用打字说明。'}
                  </p>
                )}
                {stage.work?.allowCode && code ? (
                  <div className="epic-code-work">
                    <div className="epic-code-work-head">
                      <span>我的 Python 代码</span>
                      <button
                        type="button"
                        className="btn ghost small"
                        onClick={() => {
                          void navigator.clipboard?.writeText(code)
                        }}
                      >
                        复制
                      </button>
                    </div>
                    <pre data-testid="epic-work-code">{code}</pre>
                  </div>
                ) : null}
                <div className="epic-upload-row">
                  <label className="epic-upload">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploading}
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        if (file) void uploadWork(file)
                        event.target.value = ''
                      }}
                      data-testid="epic-work-upload"
                    />
                    <span>{uploading ? '正在保存照片…' : '＋ 选择一张作品照片'}</span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    disabled={uploading}
                    onClick={() => setCameraOpen(true)}
                  >
                    📷 用电脑摄像头拍照
                  </button>
                </div>
                {uploadError ? <p className="epic-work-empty">{uploadError}</p> : null}
                <label className="epic-note">
                  <span>说一句话（可不填）</span>
                  <input
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="我最喜欢这一句……"
                    data-testid="work-note"
                  />
                </label>
              </div>
            ) : null}
            {recite ? (
              <div className="epic-done-recite" data-testid="epic-done-recite">
                <strong>{formatReciteScore(recite.score)} 分</strong>
                <span>
                  脱稿背诵 · 完整度 {Math.round(recite.completion * 100)}% · 流利度{' '}
                  {Math.round(recite.fluency * 100)}%
                  {recite.attempts > 1 ? ` · 第 ${recite.attempts} 次` : ''}
                </span>
                {recite.missDetails?.length ? (
                  <ul className="epic-done-misses" data-testid="epic-done-misses">
                    {recite.missDetails.slice(0, 8).map((miss) => (
                      <li key={`${miss.index}-${miss.word}`} className={`is-${miss.kind}`}>
                        <b>{miss.word}</b>
                        <span>{reciteMissLabel(miss.kind)}</span>
                        {miss.kind === 'missing' ? null : <em>{miss.accuracy} 分</em>}
                      </li>
                    ))}
                  </ul>
                ) : recite.misses?.length ? (
                  <em>再练练这几个字：{recite.misses.slice(0, 8).join('、')}</em>
                ) : null}
              </div>
            ) : null}
            {titleNames.length > 0 ? <p className="epic-new-title">新称号：{titleNames.join('、')}</p> : null}
            <p
              className={`epic-tell-hint${tellConfirmed ? ' is-confirmed' : ''}`}
              data-testid="epic-tell-hint"
            >
              {tellConfirmed
                ? '❤️ 家人已经为这一关点亮了，勋章已计入余额'
                : recite?.pass
                  ? '✅ 背诵已经过关，收下星星就自动计入完成，不用再等家人点亮'
                  : stage.game.template === 'typeText'
                    ? '✅ 打字关由电脑判分：打完就自动计入完成，不用等家人点亮'
                    : stage.game.template === 'charWorkshop'
                      ? '✅ 字拼齐就由电脑判分：拼完自动计入完成，不用等家人点亮'
                      : '🎤 把这关讲给家人听，家人点亮后才算完成并 +1 枚勋章'}
            </p>
            <div className="epic-done-actions">
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  setPhase('play')
                  setAttempts((current) => current + 1)
                  finished.current = false
                  setProgress({ done: 0, total: 0 })
                }}
              >
                再玩一次
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={finish}
                disabled={needWork}
                title={needWork ? '先贴一张作品照片，才能收下这颗星' : undefined}
                data-testid="finish-stage"
              >
                收下这颗星
              </button>
            </div>
            {needWork ? (
              <p className="epic-work-required">先贴一张作品照片，才能收下这颗星。</p>
            ) : null}
          </div>
        ) : null}
      </div>
      {cameraOpen ? (
        <CameraCapture
          title="拍下作品照片"
          hint="把作品放正、光线亮一点，拍清楚再保存"
          guide="document"
          enhance="artwork"
          onClose={() => setCameraOpen(false)}
          onCapture={async (image) => {
            setCameraOpen(false)
            await uploadWork(image)
          }}
        />
      ) : null}
    </div>,
    document.body
  )
}
