import { useEffect, useMemo, useState } from 'react'
import type { ChildStage, EpicStage } from '@shared/epic'
import { useApp } from '../store'
import { EPIC_PACKS, getEpicPack } from '../lib/epics'
import {
  availability,
  chapterViews,
  completedStageIds,
  epicDone,
  epicMedalsEarned,
  getEnrollment,
  pendingStageIds,
  recordsOf,
  requiredStageIds,
  STAGE_LABELS,
  STAGE_ORDER,
  stagesForBand,
  titleStates
} from '../lib/epics/progress'
import { poetCards } from '../lib/epics/poets'
import { childActivityRestriction } from '../lib/schedule'
import { dueReciteReviews } from '@shared/recite-review'
import { todayKey } from '../lib/date'
import { EpicStageModal } from './epic/EpicStageModal'
import { PoetryPath } from './epic/PoetryPath'
import { HardwareWorkshop } from './hardware/HardwareWorkshop'
import { MoonAtlas, type MoonAtlasTab } from './moon/MoonAtlas'
import { MoonPortal, MoonPortalShelf } from './moon/MoonPortal'
import { MoonReader } from './moon/MoonReader'
import { MoonRiver } from './moon/MoonRiver'
import { MOON_PACK_ID, revealedCount, revealedPersonIds, xiaonianId } from '../lib/epics/moon'
import { MOON_XIAONIAN } from '@shared/moon'

const TEMPLATE_LABELS: Record<string, string> = {
  story: '动画分镜',
  assemble: '拼装',
  sortLine: '排排队',
  groupBoard: '分组',
  matchScene: '配对',
  findHidden: '找一找',
  simulate: '小实验',
  buildMap: '摆放',
  pathPlan: '走路线',
  rhythmTap: '节奏点击',
  flowWire: '流程连线',
  codeBlocks: '代码积木',
  puzzleArt: '自由创作',
  linkChars: '连字',
  guessWho: '认人'
}

export function EpicsPage() {
  const { data, actions } = useApp()
  const { startEpic, updateEpicSettings } = actions
  const [playing, setPlaying] = useState<EpicStage | null>(null)
  const [albumOpen, setAlbumOpen] = useState(false)
  const [atlasOpen, setAtlasOpen] = useState(false)
  const [atlasTab, setAtlasTab] = useState<MoonAtlasTab>('people')
  const [readerOpen, setReaderOpen] = useState(false)
  const [packId, setPackId] = useState(EPIC_PACKS[0]?.id ?? '')
  const PACK = getEpicPack(packId) ?? EPIC_PACKS[0]
  const child = data?.children.find((item) => item.id === data.activeChildId) ?? null
  const enrollment = child && data ? getEnrollment(data, child.id, PACK.id) : undefined
  const band: ChildStage = enrollment?.stageBand ?? child?.stage ?? 'lower'
  const [pickedBand, setPickedBand] = useState<ChildStage>(band)
  // 桌面端首次进入史诗页时按需下载古诗词素材包；下载完成后刷新视图，让插画/音频走协议地址
  useEffect(() => {
    const api = window.babyAPI
    if (!api?.artifactsEnsurePoetry) return
    let alive = true
    void api.artifactsEnsurePoetry().then((result) => {
      if (alive && result.ok) setPreviewTick((value) => value + 1)
    })
    return () => {
      alive = false
    }
  }, [])
  const [previewTick, setPreviewTick] = useState(0)
  // 今天该复背的诗：背过不等于记住，按 1/3/7/14/30 天的间隔排队重背
  const reciteReviews = useMemo(
    () => dueReciteReviews(data?.reciteAttempts, todayKey(), data?.activeChildId ?? undefined),
    [data?.reciteAttempts, data?.activeChildId]
  )
  const supportedBands = useMemo(
    () => STAGE_ORDER.filter((item) => stagesForBand(PACK, item).length > 0),
    [PACK]
  )
  useEffect(() => {
    setPickedBand(supportedBands.includes(band) ? band : supportedBands[0] ?? band)
  }, [band, packId, supportedBands])
  // 闯关开始/退出时上报当前关卡，主进程据此自动开关电视投屏
  useEffect(() => {
    const api = window.babyAPI
    if (!api?.pushTvEpicActive) return
    if (playing && child) {
      api.pushTvEpicActive({
        childId: child.id,
        childName: child.name,
        packId: PACK.id,
        packTitle: PACK.title,
        packEmoji: PACK.emoji,
        stageId: playing.id,
        stageTitle: playing.title,
        stageEmoji: playing.emoji,
        startedAt: new Date().toISOString()
      })
    } else {
      api.pushTvEpicActive(null)
    }
    return () => api.pushTvEpicActive?.(null)
    // 闯关期间孩子与史诗包不会切换，仅跟随关卡弹窗开关即可
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])
  const completed = useMemo(
    () => (data && child ? completedStageIds(data, child.id, PACK.id) : new Set<string>()),
    [data, child, PACK]
  )
  const records = useMemo(
    () => (data && child ? recordsOf(data, child.id, PACK.id) : []),
    [data, child, PACK.id]
  )
  const displayBand: ChildStage = supportedBands.includes(band) ? band : supportedBands[0] ?? band
  const views = useMemo(() => chapterViews(PACK, displayBand, completed, records), [PACK, displayBand, completed, records])
  const previewViews = useMemo(
    () => chapterViews(PACK, pickedBand, completed, records),
    // previewTick 用于在素材包下载完成后重算视图
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [PACK, pickedBand, completed, records, previewTick]
  )
  const pending = useMemo(
    () => (data && child ? pendingStageIds(data, child.id, PACK.id) : new Set<string>()),
    [data, child, PACK]
  )
  const open = useMemo(
    () => availability(PACK, displayBand, completed, records),
    [PACK, displayBand, completed, records]
  )
  const required = requiredStageIds(PACK, displayBand)
  const doneCount = required.filter((id) => completed.has(id)).length
  const titles = useMemo(
    () => titleStates(PACK, displayBand, completed, records),
    [PACK, displayBand, completed, records]
  )
  const poets = useMemo(() => poetCards(PACK, displayBand, completed), [PACK, displayBand, completed])
  const setsDone = poets.filter((card) => card.complete).length
  const medals = data && child ? epicMedalsEarned(data, child.id, PACK.id) : 0
  const knownPeople = useMemo(
    () =>
      data && child
        ? revealedCount(revealedPersonIds(data.epicStageRecords ?? [], PACK.id, child.id))
        : { done: 0, total: 96 },
    [data, child, PACK]
  )
  const showPinyin = data?.settings.epic?.showPinyin ?? true
  const hasPoem = PACK.stages.some((stage) => Boolean(stage.game.data.poem))
  const packSwitch = (
    <div className="epic-pack-switch" role="tablist" aria-label="选择史诗">
      {EPIC_PACKS.map((pack) => (
        <button
          key={pack.id}
          type="button"
          role="tab"
          aria-selected={pack.id === PACK.id}
          className={`epic-pack-chip${pack.id === PACK.id ? ' is-active' : ''}`}
          onClick={() => setPackId(pack.id)}
          data-testid={`epic-pack-${pack.id}`}
        >
          <span aria-hidden="true">{pack.emoji}</span>
          {pack.title.split('·')[0].trim()}
        </button>
      ))}
    </div>
  )

  if (!data || !child) {
    return (
      <div className="page">
        <p className="empty-hint">先添加一个孩子档案，再来开启史诗。</p>
      </div>
    )
  }

  if (PACK.track === 'physical') {
    return <HardwareWorkshop pack={PACK} packSwitch={packSwitch} />
  }

  if (!enrollment) {
    // 月亮这套不走通用模板：开始页是一张通栏长卷 + 十二条书脊，进去像走进一本世界史
    if (PACK.skin === 'moon') {
      const previewChapters = previewViews.map((view) => view.chapter)
      return (
        <div className={`page epics-page skin-${PACK.skin}`}>
          {packSwitch}
          <MoonPortal
            childName={child.name}
            bands={supportedBands.map((item) => ({ id: item, label: STAGE_LABELS[item] }))}
            band={pickedBand}
            onBand={setPickedBand}
            onEnter={() => startEpic(PACK.id, pickedBand)}
            chapters={previewChapters}
          />
          <MoonPortalShelf chapters={previewChapters} />
        </div>
      )
    }
    return (
      <div className={`page epics-page skin-${PACK.skin}`}>
        {packSwitch}
        <section className="epic-hero" data-testid="epic-hero">
          <div className="epic-hero-main">
            <span className="epic-hero-kicker">史诗之旅 · {STAGE_LABELS[pickedBand]}适用</span>
            <div className="epic-hero-title">
              <span className="epic-hero-emoji" aria-hidden="true">
                {PACK.emoji}
              </span>
              <div>
                <h2>{PACK.title}</h2>
                <p>{PACK.subtitle}</p>
              </div>
            </div>
            <p className="epic-hero-note">
              一共 {required.length} 关主线，含一个跨学科融合章。每关都是小游戏或创作，没有填空与选择。
            </p>
            <div className="epic-band-picker">
              <span>选择适合 {child.name} 的学段：</span>
              <div className="epic-band-options">
                {supportedBands.map((item) => (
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
              开启{PACK.title.split('·')[0].trim()}之旅
            </button>
          </div>

          <aside className="epic-preview" aria-label="旅程预览">
            <header className="epic-preview-head">
              <strong>旅程预览</strong>
              <span>{required.length} 关主线</span>
            </header>
            <ul className="epic-preview-chapters">
              {previewViews.map((view) => (
                <li key={view.chapter.id} className="epic-preview-chapter">
                  <span className="epic-preview-emoji" aria-hidden="true">
                    {view.chapter.emoji}
                  </span>
                  <div className="epic-preview-body">
                    <strong>{view.chapter.title}</strong>
                    <span>
                      {view.total} 关 · {view.chapter.summary}
                    </span>
                  </div>
                  <div className="epic-preview-nodes" aria-hidden="true">
                    {view.stages.slice(0, 4).map((stage) => (
                      <i key={stage.id} title={stage.title}>
                        {stage.emoji}
                      </i>
                    ))}
                    {view.stages.length > 4 && <b>+{view.stages.length - 4}</b>}
                  </div>
                </li>
              ))}
            </ul>
            <p className="epic-preview-foot">开启后从第一章第一关出发，一关点亮一颗小星星。</p>
          </aside>
        </section>
        <section className="epic-steps">
          <div className="epic-step">
            <span className="epic-step-num">1</span>
            <strong>选个学段</strong>
            <p>按年级挑难度，之后按这个学段闯关</p>
          </div>
          <div className="epic-step">
            <span className="epic-step-num">2</span>
            <strong>每天一关</strong>
            <p>拼图、配音、连线都可以，一关十分钟左右</p>
          </div>
          <div className="epic-step">
            <span className="epic-step-num">3</span>
            <strong>点亮收集册</strong>
            <p>每过一关都有星星，还能拿到称号和勋章</p>
          </div>
        </section>
      </div>
    )
  }

  const finished = epicDone(PACK, displayBand, completed)
  const collectibles = PACK.collectibles ?? []
  const ownedCollectibles = new Set(enrollment.collectibles ?? [])
  const ownedCount = collectibles.filter((item) => ownedCollectibles.has(item.id)).length

  return (
    <div className={`page epics-page skin-${PACK.skin}`}>
      {packSwitch}
      <header className="epic-head">
        <div className="epic-head-main">
          <span className="epic-head-emoji">{PACK.emoji}</span>
          <div>
            <h2>{PACK.title}</h2>
            <p>
              {STAGE_LABELS[displayBand]} · 已点亮 {doneCount} / {required.length} 关
              {finished ? ' · 已完成' : ''} · 已获得 {medals} 枚勋章
            </p>
          </div>
        </div>
        {hasPoem ? (
          <label className="epic-toggle">
            <input
              type="checkbox"
              checked={showPinyin}
              onChange={(event) => updateEpicSettings({ showPinyin: event.target.checked })}
            />
            显示拼音
          </label>
        ) : null}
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

      {PACK.id === MOON_PACK_ID ? (
        <MoonRiver
          chapters={views}
          open={open}
          completed={completed}
          pending={pending}
          doneCount={doneCount}
          totalCount={required.length}
          knownPeopleDone={knownPeople.done}
          knownPeopleTotal={knownPeople.total}
          xiaonianLit={
            MOON_XIAONIAN.filter((item) => ownedCollectibles.has(xiaonianId(item.id))).length
          }
          stageMeta={(stage) =>
            pending.has(stage.id)
              ? '待家人确认'
              : stage.optional
                ? '支线'
                : stage.kind === 'fusion'
                  ? '融合章'
                  : stage.game.data.starMap
                    ? '星座连线'
                    : TEMPLATE_LABELS[stage.game.template] ?? '小关卡'
          }
          onPlay={(stage) => {
            // 测试模式（dev）下不受工作日时段限制
            const restriction = import.meta.env.DEV ? null : childActivityRestriction(data.settings)
            if (restriction) {
              actions.showToast(restriction)
              return
            }
            setPlaying(stage)
          }}
          onOpenAtlas={(tab) => {
            setAtlasTab(tab)
            setAtlasOpen(true)
          }}
          onOpenReader={() => setReaderOpen(true)}
        />
      ) : null}

      {PACK.id === 'poetry' ? (
        <section className={`poet-album${albumOpen ? ' is-open' : ' is-collapsed'}`} data-testid="poet-album">
        <header className="poet-album-head">
          <div>
            <strong>诗人卡册</strong>
            <span>每通关一首诗，点亮一张诗人卡</span>
          </div>
          <div className="poet-album-actions">
            <span className="poet-album-count">
              {setsDone} / {poets.length} 套集齐
            </span>
            <button
              type="button"
              className="btn ghost small"
              onClick={() => setAlbumOpen((v) => !v)}
              aria-expanded={albumOpen}
              data-testid="poet-album-toggle"
            >
              {albumOpen ? '收起卡册 ▴' : `展开全部 (${poets.length} 位) ▾`}
            </button>
          </div>
        </header>
        {albumOpen ? (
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
        ) : (
        <div className="poet-album-strip">
          {poets.slice(0, 8).map((card) => (
            <span
              key={card.poet.id}
              className={`poet-mini-chip${card.unlocked ? ' is-unlocked' : ''}${card.complete ? ' is-complete' : ''}`}
              title={`${card.poet.name}：${card.done} / ${card.total} 张`}
            >
              <span aria-hidden="true">{card.unlocked ? card.poet.emoji : '❔'}</span>
              {card.unlocked ? card.poet.name : '未解锁'}
              <em>{card.done}/{card.total}</em>
            </span>
          ))}
          {poets.length > 8 ? (
            <button
              type="button"
              className="poet-mini-more"
              onClick={() => setAlbumOpen(true)}
            >
              +{poets.length - 8} 位 ›
            </button>
          ) : null}
        </div>
        )}
        </section>
      ) : null}

      {PACK.id === 'poetry' ? (
        <PoetryPath
          pack={PACK}
          completed={completed}
          pending={pending}
          displayBand={displayBand}
          templateLabels={TEMPLATE_LABELS}
          reviews={reciteReviews}
          onPlay={(stage) => {
            // 测试模式（dev）下诗词不受工作日时段限制
            const restriction = import.meta.env.DEV ? null : childActivityRestriction(data?.settings)
            if (restriction) {
              actions.showToast(restriction)
              return
            }
            setPlaying(stage)
          }}
        />
      ) : PACK.id === MOON_PACK_ID ? null : (
      <div className="epic-chapters">
        {views.map((view) => (
          <section key={view.chapter.id} className={`epic-chapter${view.unlocked ? '' : ' is-locked'}`}>
            <header className="epic-chapter-head">
              <span className={`epic-chapter-emoji${view.chapter.cover ? ' has-cover' : ''}`}>
                {view.chapter.cover ? (
                  <img src={view.chapter.cover} alt="" loading="lazy" />
                ) : (
                  view.chapter.emoji
                )}
              </span>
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
                // 有封面的关卡（月亮史诗）把「做完/在等/锁着」压成封面角上的小标记
                const statusEmoji = isDone ? '✅' : isPending ? '⏳' : unlocked ? stage.emoji : '🔒'
                const metaLabel = isPending
                  ? '待家人确认'
                  : stage.optional
                    ? '支线'
                    : stage.kind === 'fusion'
                      ? '融合章'
                      : stage.game.data.starMap
                        ? '星座连线'
                        : TEMPLATE_LABELS[stage.game.template] ?? '小关卡'
                return (
                  <button
                    key={stage.id}
                    type="button"
                    className={`epic-node${unlocked ? '' : ' is-locked'}${isDone ? ' is-done' : ''}${
                      isPending ? ' is-pending' : ''
                    }${stage.kind === 'fusion' ? ' is-fusion' : ''}${stage.cover ? ' has-cover' : ''}`}
                    disabled={!unlocked}
                    onClick={() => {
                      // 测试模式（dev）下诗词不受工作日时段限制
                      const restriction = import.meta.env.DEV ? null : childActivityRestriction(data.settings)
                      if (restriction) {
                        actions.showToast(restriction)
                        return
                      }
                      setPlaying(stage)
                    }}
                    data-testid={`stage-${stage.id}`}
                    title={stage.summary}
                  >
                    {stage.cover ? (
                      <span className="epic-node-cover">
                        <img src={stage.cover} alt="" loading="lazy" />
                        <span className="epic-node-cover-badge" aria-hidden="true">
                          {statusEmoji}
                        </span>
                      </span>
                    ) : (
                      <span className="epic-node-emoji">{statusEmoji}</span>
                    )}
                    <span className="epic-node-title">{stage.title}</span>
                    <span className="epic-node-meta">
                      {stage.code ? `${stage.code} · ${metaLabel}` : metaLabel}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>
      )}

      {collectibles.length > 0 ? (
        <section className="epic-collection" data-testid="epic-collection">
          <header className="epic-collection-head">
            <div>
              <strong>{PACK.skin === 'star' ? '星图收集册' : '收集册'}</strong>
              <span>每完成一关，就会点亮一件收集品</span>
            </div>
            <span className="epic-collection-count">
              {ownedCount} / {collectibles.length}
            </span>
          </header>
          <div className="epic-collection-grid">
            {collectibles.map((item) => {
              const owned = ownedCollectibles.has(item.id)
              return (
                <article
                  key={item.id}
                  className={`epic-collectible${owned ? ' is-owned' : ''}`}
                  title={item.hint}
                  data-testid={`collectible-${item.id}`}
                >
                  <span className="epic-collectible-emoji" aria-hidden="true">
                    {owned ? item.emoji : '❔'}
                  </span>
                  <strong>{owned ? item.name : '未点亮'}</strong>
                  {item.hint ? <span className="epic-collectible-hint">{item.hint}</span> : null}
                </article>
              )
            })}
          </div>
        </section>
      ) : null}

      {playing ? (
        <EpicStageModal pack={PACK} stage={playing} band={displayBand} onClose={() => setPlaying(null)} />
      ) : null}

      {atlasOpen ? (
        <MoonAtlas
          unlocked={revealedPersonIds(data.epicStageRecords ?? [], PACK.id, child.id)}
          owned={new Set(enrollment.collectibles ?? [])}
          initialTab={atlasTab}
          onClose={() => setAtlasOpen(false)}
        />
      ) : null}

      {readerOpen ? <MoonReader onClose={() => setReaderOpen(false)} /> : null}
    </div>
  )
}
