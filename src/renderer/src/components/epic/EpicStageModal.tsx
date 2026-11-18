import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ChildStage, EpicPack, EpicStage, EpicWork } from '@shared/epic'
import type { WorkImage } from '@shared/types'
import { useApp } from '../../store'
import { workImageSrc } from '../../lib/image'
import { EpicGame } from './games'
import { PoemPanel, PoetryText } from './PoetryText'

interface EpicStageModalProps {
  pack: EpicPack
  stage: EpicStage
  band: ChildStage
  onClose: () => void
}

type Phase = 'intro' | 'play' | 'done'

export function EpicStageModal({ pack, stage, onClose }: EpicStageModalProps) {
  const { data, actions } = useApp()
  const { completeEpicStage } = actions
  const [phase, setPhase] = useState<Phase>('intro')
  const [attempts, setAttempts] = useState(0)
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 })
  const [stats, setStats] = useState<Record<string, number>>({})
  const [work, setWork] = useState<EpicWork>({})
  const [note, setNote] = useState('')
  const [titleNames, setTitleNames] = useState<string[]>([])
  const startedAt = useRef(Date.now())
  const finished = useRef(false)

  const showPinyin = data?.settings.epic?.showPinyin ?? true
  const rate = data?.settings.epic?.speakRate ?? 0.9
  const poem = stage.game.data.poem
  const tellRecord = data?.epicStageRecords?.find(
    (record) =>
      record.childId === data.activeChildId &&
      record.epicId === pack.id &&
      record.stageId === stage.id
  )
  const tellConfirmed = Boolean(tellRecord?.tell?.confirmedAt)

  const hints = useMemo(() => {
    if (attempts <= 0) return []
    return stage.game.hints.slice(0, Math.min(stage.game.hints.length, attempts))
  }, [attempts, stage.game.hints])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function handleWin(nextStats: Record<string, number> = {}) {
    if (finished.current) return
    finished.current = true
    setStats(nextStats)
    setPhase('done')
  }

  function handleArtwork(image: WorkImage) {
    setWork((current) => ({ ...current, images: [...(current.images ?? []), image] }))
  }

  function finish() {
    const play = {
      template: stage.game.template,
      attempts: attempts + 1,
      durationMs: Date.now() - startedAt.current,
      stats
    }
    const mergedWork: EpicWork | undefined =
      stage.verify === 'gameWork'
        ? { ...work, note: note.trim() || undefined }
        : undefined
    const result = completeEpicStage({ pack, stage, play, work: mergedWork })
    if (result.blocked) return
    setTitleNames(result.newTitles.map((title) => title.name))
    onClose()
  }

  return createPortal(
    <div className="epic-stage-modal" role="dialog" aria-modal="true" data-testid="epic-stage-modal">
      <div className="epic-stage-panel">
        <header className="epic-stage-head">
          <div className="epic-stage-title">
            <span className="epic-stage-emoji">{stage.emoji}</span>
            <div>
              <strong>{stage.title}</strong>
              <span className="epic-stage-chapter">{stage.summary}</span>
            </div>
          </div>
          <div className="epic-stage-actions">
            <span className="epic-stage-progress" data-testid="stage-progress">
              {progress.total > 0 ? `${progress.done} / ${progress.total}` : '准备中'}
            </span>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="退出关卡">
              ✕
            </button>
          </div>
        </header>

        {phase === 'intro' ? (
          <div className="epic-intro" data-testid="epic-intro">
            <div className="guide-bubble">
              <span className="guide-avatar" aria-hidden="true">
                🪶
              </span>
              <p>{stage.game.taskCard}</p>
            </div>
            {poem ? <PoemPanel poem={poem} showPinyin={showPinyin} rate={rate} /> : null}
            <button
              type="button"
              className="btn primary large"
              onClick={() => setPhase('play')}
              data-testid="start-stage"
            >
              开始
            </button>
            {stage.coPlay ? <p className="co-play">👨‍👩‍👧 {stage.coPlay}</p> : null}
          </div>
        ) : null}

        {phase === 'play' ? (
          <div className="epic-play">
            <p className="epic-task-card">{stage.game.taskCard}</p>
            <EpicGame
              spec={stage.game}
              showPinyin={showPinyin}
              rate={rate}
              onWin={handleWin}
              onProgress={(done, total) => setProgress({ done, total })}
              onWork={handleArtwork}
            />
            {hints.length > 0 ? (
              <ul className="epic-hints">
                {hints.map((hint) => (
                  <li key={hint}>{hint}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {phase === 'done' ? (
          <div className="epic-done" data-testid="epic-done">
            <div className="epic-done-burst" aria-hidden="true">
              ✨
            </div>
            <h3>这一关亮了！</h3>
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
                  <p className="epic-work-empty">作品还没有保存，回到画布点「保存作品」。</p>
                )}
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
            {titleNames.length > 0 ? <p className="epic-new-title">新称号：{titleNames.join('、')}</p> : null}
            <p
              className={`epic-tell-hint${tellConfirmed ? ' is-confirmed' : ''}`}
              data-testid="epic-tell-hint"
            >
              {tellConfirmed
                ? '❤️ 家人已经为这一关点亮了，勋章已计入余额'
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
              <button type="button" className="btn primary" onClick={finish} data-testid="finish-stage">
                收下这颗星
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  )
}
