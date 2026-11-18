import { useMemo, useState } from 'react'
import type { ChildStage, EpicStage } from '@shared/epic'
import { useApp } from '../store'
import { poetryPack } from '../lib/epics/packs/poetry'
import {
  availability,
  chapterViews,
  completedStageIds,
  epicDone,
  epicMedalsEarned,
  getEnrollment,
  pendingStageIds,
  requiredStageIds,
  STAGE_LABELS,
  STAGE_ORDER,
  titleStates
} from '../lib/epics/progress'
import { poetCards } from '../lib/epics/poets'
import { childActivityRestriction } from '../lib/schedule'
import { EpicStageModal } from './epic/EpicStageModal'

const PACK = poetryPack

export function EpicsPage() {
  const { data, actions } = useApp()
  const { startEpic, updateEpicSettings } = actions
  const [playing, setPlaying] = useState<EpicStage | null>(null)
  const child = data?.children.find((item) => item.id === data.activeChildId) ?? null
  const enrollment = child && data ? getEnrollment(data, child.id, PACK.id) : undefined
  const band: ChildStage = enrollment?.stageBand ?? child?.stage ?? 'lower'
  const [pickedBand, setPickedBand] = useState<ChildStage>(band)
  const completed = useMemo(
    () => (data && child ? completedStageIds(data, child.id, PACK.id) : new Set<string>()),
    [data, child]
  )
  const views = useMemo(() => chapterViews(PACK, band, completed), [band, completed])
  const pending = useMemo(
    () => (data && child ? pendingStageIds(data, child.id, PACK.id) : new Set<string>()),
    [data, child]
  )
  const open = useMemo(() => availability(PACK, band, completed), [band, completed])
  const required = requiredStageIds(PACK, band)
  const doneCount = required.filter((id) => completed.has(id)).length
  const titles = useMemo(() => titleStates(PACK, band, completed), [band, completed])
  const poets = useMemo(() => poetCards(PACK, band, completed), [band, completed])
  const setsDone = poets.filter((card) => card.complete).length
  const medals = data && child ? epicMedalsEarned(data, child.id, PACK.id) : 0
  const showPinyin = data?.settings.epic?.showPinyin ?? true

  if (!data || !child) {
    return (
      <div className="page">
        <p className="empty-hint">先添加一个孩子档案，再来开启史诗。</p>
      </div>
    )
  }

  if (!enrollment) {
    return (
      <div className="page epics-page">
        <section className="epic-hero" data-testid="epic-hero">
          <div className="epic-hero-emoji">{PACK.emoji}</div>
          <h2>{PACK.title}</h2>
          <p>{PACK.subtitle}</p>
          <p className="epic-hero-note">
            一共 {required.length} 关主线，含一个跨学科融合章。每关都是小游戏或创作，没有填空与选择。
          </p>
          <div className="epic-band-picker">
            <span>选择适合 {child.name} 的学段：</span>
            <div className="epic-band-options">
              {STAGE_ORDER.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`epic-band${item === pickedBand ? ' is-active' : ''}`}
                  onClick={() => setPickedBand(item)}
                  data-testid={`band-${item}`}
                >
                  {STAGE_LABELS[item]}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn primary large"
            onClick={() => startEpic(PACK.id, pickedBand)}
            data-testid="start-epic"
          >
            开启诗境之旅
          </button>
        </section>
      </div>
    )
  }

  const finished = epicDone(PACK, band, completed)

  return (
    <div className="page epics-page">
      <header className="epic-head">
        <div className="epic-head-main">
          <span className="epic-head-emoji">{PACK.emoji}</span>
          <div>
            <h2>{PACK.title}</h2>
            <p>
              {STAGE_LABELS[band]} · 已点亮 {doneCount} / {required.length} 关
              {finished ? ' · 已完成' : ''} · 已获得 {medals} 枚勋章
            </p>
          </div>
        </div>
        <label className="epic-toggle">
          <input
            type="checkbox"
            checked={showPinyin}
            onChange={(event) => updateEpicSettings({ showPinyin: event.target.checked })}
          />
          显示拼音
        </label>
      </header>

      <div className="epic-title-row">
        {titles.map((item) => (
          <span
            key={item.title.id}
            className={`epic-title-chip${item.unlocked ? ' is-unlocked' : ''}`}
            title={item.title.description}
            data-testid={`title-${item.title.id}`}
          >
            <span aria-hidden="true">{item.unlocked ? item.title.emoji : '🔒'}</span>
            {item.title.name}
          </span>
        ))}
      </div>

      <section className="poet-album" data-testid="poet-album">
        <header className="poet-album-head">
          <div>
            <strong>诗人卡册</strong>
            <span>每通关一首诗，点亮一张诗人卡</span>
          </div>
          <span className="poet-album-count">
            {setsDone} / {poets.length} 套集齐
          </span>
        </header>
        <div className="poet-cards">
          {poets.map((card) => (
            <article
              key={card.poet.id}
              className={`poet-card${card.unlocked ? ' is-unlocked' : ''}${
                card.complete ? ' is-complete' : ''
              }`}
              data-testid={`poet-card-${card.poet.id}`}
            >
              <div className="poet-card-avatar" aria-hidden="true">
                {card.unlocked ? card.poet.emoji : '❔'}
              </div>
              <div className="poet-card-body">
                <strong>{card.unlocked ? card.poet.name : '未解锁'}</strong>
                <span>
                  {card.unlocked
                    ? `${card.poet.dynasty} · ${card.poet.blurb}`
                    : '通关对应诗篇后解锁'}
                </span>
                <div className="poet-card-bar">
                  <i style={{ width: `${Math.round((card.done / card.total) * 100)}%` }} />
                </div>
                <em>
                  {card.done} / {card.total} 张
                </em>
              </div>
              {card.poet.featured ? (
                <span
                  className={`poet-set-badge${card.complete ? ' is-complete' : ''}`}
                  data-testid={`poet-set-${card.poet.id}`}
                >
                  {card.complete ? '套牌集齐' : '重点套牌'}
                </span>
              ) : null}
            </article>
          ))}
        </div>
      </section>

      <div className="epic-chapters">
        {views.map((view) => (
          <section key={view.chapter.id} className={`epic-chapter${view.unlocked ? '' : ' is-locked'}`}>
            <header className="epic-chapter-head">
              <span className="epic-chapter-emoji">{view.chapter.emoji}</span>
              <div>
                <strong>{view.chapter.title}</strong>
                <span className="epic-chapter-summary">{view.chapter.summary}</span>
              </div>
              <span className="epic-chapter-count">
                {view.done} / {view.total}
              </span>
            </header>
            <div className="epic-stage-nodes">
              {view.stages.map((stage) => {
                const unlocked = open.get(stage.id) ?? false
                const isDone = completed.has(stage.id)
                const isPending = !isDone && pending.has(stage.id)
                return (
                  <button
                    key={stage.id}
                    type="button"
                    className={`epic-node${unlocked ? '' : ' is-locked'}${isDone ? ' is-done' : ''}${
                      isPending ? ' is-pending' : ''
                    }${stage.kind === 'fusion' ? ' is-fusion' : ''}`}
                    disabled={!unlocked}
                    onClick={() => {
                      const restriction = childActivityRestriction(data.settings)
                      if (restriction) {
                        actions.showToast(restriction)
                        return
                      }
                      setPlaying(stage)
                    }}
                    data-testid={`stage-${stage.id}`}
                    title={stage.summary}
                  >
                    <span className="epic-node-emoji">
                      {isDone ? '✅' : isPending ? '⏳' : unlocked ? stage.emoji : '🔒'}
                    </span>
                    <span className="epic-node-title">{stage.title}</span>
                    <span className="epic-node-meta">
                      {isPending
                        ? '待家人确认'
                        : stage.optional
                          ? '支线'
                          : stage.kind === 'fusion'
                            ? '融合章'
                            : `${stage.game.template}`}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>

      {playing ? (
        <EpicStageModal pack={PACK} stage={playing} band={band} onClose={() => setPlaying(null)} />
      ) : null}
    </div>
  )
}
