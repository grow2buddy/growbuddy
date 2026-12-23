import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  EpicGameData,
  EpicGameSpec,
  EpicHotspot,
  EpicLaunchWindow,
  EpicPiece,
  EpicSlot
} from '@shared/epic'
import type { WorkImage } from '@shared/types'
import { prepareImage, persistWorkImage } from '../../lib/image'
import {
  playEpicPlaceSound,
  playEpicRetrySound,
  playEpicSuccessSound,
  playPoemPlaceSound,
  playPoemRetrySound
} from '../../lib/sound'
import { poemAsset, poemSceneImage } from '../../lib/epics/poetryAssets'
import { PoemPanel } from './PoetryText'
import { CodeBlocksGame } from './CodeBlocksGame'
import { FlowWireGame } from './FlowWireGame'
import { LinkBoardGame } from './LinkBoardGame'
import { StoryGame } from './StoryGame'
import { GuessWhoGame } from './GuessWhoGame'
import { TypingGame } from './TypingGame'
import { DuetGame } from './DuetGame'
import { PassGame } from './PassGame'
import { RevisitGame } from './RevisitGame'
import { LetterGame } from './LetterGame'
import { CharWorkshop } from './CharWorkshop'

export interface EpicGameProps {
  spec: EpicGameSpec
  /** 所在关卡 id：水墨皮肤用它取插画与场景图 */
  stageId?: string
  showPinyin: boolean
  rate: number
  /** 游戏内达成目标，上报统计 */
  onWin: (stats?: Record<string, number>) => void
  /** 已完成数量与总数，用于顶部进度 */
  onProgress?: (done: number, total: number) => void
  /** 需要作品证据的模板，保存成功后回调 */
  onWork?: (image: WorkImage) => void
  /** 代码作品：代码关生成的干净 Python 文本 */
  onCode?: (code: string) => void
  /** 已收集的收集品：装信封时当邮票用 */
  collectibles?: { id: string; name: string; emoji: string }[]
  /** 这一关打错过的键（去重），收星时一起写进关卡记录 */
  onWrongKeys?: (keys: string[]) => void
  /** 支线「错字回访」用：历史打错过的键，越靠前越常错 */
  revisitKeys?: string[]
}

/** 水墨皮肤用素材音效，其余皮肤保持合成音 */
function gameSounds(spec: EpicGameSpec) {
  return spec.skin === 'ink'
    ? { place: playPoemPlaceSound, retry: playPoemRetrySound }
    : { place: playEpicPlaceSound, retry: playEpicRetrySound }
}

function seededShuffle<T>(items: T[], seed = 7): T[] {
  const result = [...items]
  let state = seed
  for (let index = result.length - 1; index > 0; index -= 1) {
    state = (state * 9301 + 49297) % 233280
    const target = Math.floor((state / 233280) * (index + 1))
    ;[result[index], result[target]] = [result[target], result[index]]
  }
  return result
}

function useWinOnce(onWin: (stats?: Record<string, number>) => void, quiet = false) {
  const fired = useRef(false)
  return useCallback(
    (stats?: Record<string, number>) => {
      if (fired.current) return
      fired.current = true
      if (!quiet) playEpicSuccessSound()
      onWin(stats)
    },
    [onWin, quiet]
  )
}

/** 闯关中的原文偷看折叠条：默认收起不剧透，展开可看带拼音原文并播放真人朗读 */
function PoemPeekToggle({
  poem,
  stageId,
  showPinyin,
  rate
}: {
  poem: NonNullable<EpicGameData['poem']>
  stageId?: string
  showPinyin: boolean
  rate: number
}) {
  const [open, setOpen] = useState(false)
  const asset = stageId ? poemAsset(stageId) : undefined
  return (
    <div className="poem-peek-wrap">
      <button
        type="button"
        className="btn ghost small poem-peek-btn"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        {open ? '🙈 收起原文' : '📜 偷看一眼原文'}
      </button>
      {open ? (
        <PoemPanel
          poem={poem}
          showPinyin={showPinyin}
          rate={rate}
          compact
          iconUrl={asset?.icon}
          audioUrl={asset?.audio}
          lineAudioUrls={asset?.lineAudio}
        />
      ) : null}
    </div>
  )
}

/* ------------------------------ 拼合 ------------------------------ */

export function AssembleGame({ spec, stageId, showPinyin, rate, onWin, onProgress }: EpicGameProps) {
  const slots = spec.data.slots ?? []
  const pieces = useMemo(() => seededShuffle(spec.data.pieces ?? [], 11), [spec.data.pieces])
  const launch = spec.data.launchWindow
  const [placed, setPlaced] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [shake, setShake] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [windowValue, setWindowValue] = useState(() => launch?.value ?? 0)
  const sounds = gameSounds(spec)
  const isPoem = Boolean(spec.data.poem)
  const win = useWinOnce(onWin, spec.skin === 'ink')

  const pieceMap = useMemo(() => new Map(pieces.map((piece) => [piece.id, piece])), [pieces])
  const allPlaced = slots.length > 0 && Object.keys(placed).length === slots.length
  const windowReady =
    !launch || (windowValue >= launch.target[0] && windowValue <= launch.target[1])
  const currentSlotId = slots.find((slot) => !placed[slot.id])?.id ?? null

  useEffect(() => {
    const total = slots.length + (launch ? 1 : 0)
    const done = Object.keys(placed).length + (launch && windowReady ? 1 : 0)
    onProgress?.(done, total)
    if (allPlaced && windowReady) win({ placed: slots.length, window: windowValue })
  }, [placed, slots.length, launch, allPlaced, windowReady, windowValue, onProgress, win])

  function remove(slotId: string) {
    setPlaced((current) => {
      const { [slotId]: _removed, ...rest } = current
      return rest
    })
  }

  function place(slot: EpicSlot, pieceId?: string | null) {
    const id = pieceId ?? selected
    if (!id) return
    if (placed[slot.id]) return
    if (slot.accept && slot.accept !== id) {
      sounds.retry()
      setShake(slot.id)
      window.setTimeout(() => setShake(null), 420)
      return
    }
    setPlaced((current) => ({ ...current, [slot.id]: id }))
    setSelected(null)
    sounds.place()
  }

  const remaining = pieces.filter((piece) => !Object.values(placed).includes(piece.id))

  return (
    <div className="game game-assemble">
      <div className="assemble-slots">
        {slots.map((slot, index) => {
          const pieceId = placed[slot.id]
          const piece = pieceId ? pieceMap.get(pieceId) : undefined
          return (
            <button
              key={slot.id}
              type="button"
              className={`assemble-slot${piece ? ' is-filled' : ''}${shake === slot.id ? ' is-shake' : ''}${
                over === slot.id ? ' is-over' : ''
              }${!piece && currentSlotId === slot.id ? ' is-current' : ''}`}
              onClick={() => (piece ? remove(slot.id) : place(slot))}
              onDragOver={(event) => {
                event.preventDefault()
                if (!piece) setOver(slot.id)
              }}
              onDragLeave={() => setOver((current) => (current === slot.id ? null : current))}
              onDrop={(event) => {
                event.preventDefault()
                place(slot, event.dataTransfer.getData('text/plain') || null)
                setOver(null)
              }}
              data-testid={`slot-${slot.id}`}
              aria-label={piece ? `${piece.label}，点一下取下` : slot.label ?? `第 ${index + 1} 个空位`}
            >
              {isPoem ? <span className="assemble-slot-no">{index + 1}</span> : null}
              {piece ? (
                <span className="assemble-piece-text">{piece.label}</span>
              ) : (
                <span className="assemble-slot-empty">
                  {isPoem ? `第 ${index + 1} 句` : slot.label ?? `第 ${index + 1} 格`}
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="piece-tray">
        {remaining.map((piece) => (
          <button
            key={piece.id}
            type="button"
            className={`piece-chip${selected === piece.id ? ' is-selected' : ''}`}
            onClick={() => setSelected((current) => (current === piece.id ? null : piece.id))}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData('text/plain', piece.id)
              event.dataTransfer.effectAllowed = 'move'
              setSelected(piece.id)
            }}
            data-testid={`piece-${piece.id}`}
          >
            {piece.emoji ? <span className="piece-emoji">{piece.emoji}</span> : null}
            <PieceLabel text={piece.label} />
          </button>
        ))}
      </div>
      <p className="game-footnote">
        {remaining.length > 0
          ? spec.data.poem
            ? '点一句诗再点空位，也可以直接拖进去。'
            : '点一块部件再点空位，也可以直接拖进去。'
          : spec.data.poem
            ? '四句都归位了，读一遍再收星。'
            : '全部归位了，看看它组装好的样子。'}
      </p>
      {launch && allPlaced ? (
        <LaunchWindowPanel
          launch={launch}
          value={windowValue}
          ready={windowReady}
          onChange={setWindowValue}
        />
      ) : null}
      {spec.data.poem ? (
        <PoemPeekToggle poem={spec.data.poem} stageId={stageId} showPinyin={showPinyin} rate={rate} />
      ) : null}
    </div>
  )
}

function LaunchWindowPanel({
  launch,
  value,
  ready,
  onChange
}: {
  launch: EpicLaunchWindow
  value: number
  ready: boolean
  onChange: (value: number) => void
}) {
  const span = Math.max(1, launch.max - launch.min)
  const marsAngle = ((value - launch.min) / span) * Math.PI * 2
  const earth = { x: 178, y: 88 }
  const mars = { x: 130 + Math.cos(marsAngle) * 84, y: 88 + Math.sin(marsAngle) * 50 }

  return (
    <section className={`launch-panel${ready ? ' is-ready' : ''}`} data-testid="launch-panel">
      <svg viewBox="0 0 260 176" className="launch-orbit" role="img" aria-label="发射窗口轨道">
        <defs>
          <radialGradient id="launch-sun" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff3c4" />
            <stop offset="100%" stopColor="#ffb347" />
          </radialGradient>
        </defs>
        <circle cx="130" cy="88" r="46" fill="none" stroke="rgba(159,196,255,0.28)" strokeDasharray="4 5" />
        <circle cx="130" cy="88" r="76" fill="none" stroke="rgba(255,179,71,0.28)" strokeDasharray="4 5" />
        <circle cx="130" cy="88" r="12" fill="url(#launch-sun)" />
        <circle cx={earth.x} cy={earth.y} r="7" fill="#7fc4ff" />
        <circle cx={mars.x} cy={mars.y} r="6" fill="#ff8f6b" />
        {ready ? (
          <path
            d={`M ${earth.x} ${earth.y} Q 150 26 ${mars.x} ${mars.y}`}
            fill="none"
            stroke="#ffd27a"
            strokeWidth="2"
            strokeDasharray="6 5"
          />
        ) : null}
        <text x={earth.x} y={earth.y + 18} className="launch-orbit-label">
          地球
        </text>
        <text x={mars.x} y={mars.y - 12} className="launch-orbit-label">
          火星
        </text>
      </svg>
      <label className="sim-control">
        <span>
          {launch.label}
          <em>
            {value}
            {launch.unit ?? ''}
          </em>
        </span>
        <input
          type="range"
          min={launch.min}
          max={launch.max}
          step={launch.step}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          data-testid="launch-window"
        />
        <small className="sim-target">
          目标 {launch.target[0]}–{launch.target[1]}
          {launch.unit ?? ''}
        </small>
      </label>
      <p className="launch-note">
        {ready ? '转移轨道对齐啦，探测器可以出发了！' : launch.hint ?? '再调一调发射窗口。'}
      </p>
    </section>
  )
}

function PieceLabel({ text }: { text: string }) {
  return <span>{text}</span>
}

/* ------------------------------ 配对 ------------------------------ */

export function MatchSceneGame({ spec, stageId, onWin, onProgress }: EpicGameProps) {
  const left = spec.data.left ?? []
  const right = useMemo(() => seededShuffle(spec.data.right ?? [], 23), [spec.data.right])
  const pairs = spec.data.pairs ?? []
  const [selected, setSelected] = useState<string | null>(null)
  const [matched, setMatched] = useState<string[]>([])
  const [shake, setShake] = useState<string | null>(null)
  const sounds = gameSounds(spec)
  const win = useWinOnce(onWin, spec.skin === 'ink')

  /* 右侧画面卡 → 对应诗句下标，用于取水彩场景图 */
  const lineOfRight = useMemo(() => {
    const map = new Map<string, number>()
    for (const pair of pairs) {
      const index = left.findIndex((card) => card.id === pair.left)
      if (index >= 0) map.set(pair.right, index)
    }
    return map
  }, [pairs, left])

  useEffect(() => {
    onProgress?.(matched.length, pairs.length)
    if (pairs.length > 0 && matched.length === pairs.length) win({ matched: matched.length })
  }, [matched, pairs.length, onProgress, win])

  function pickRight(rightId: string) {
    if (matched.includes(rightId) || !selected) return
    const hit = pairs.some((pair) => pair.left === selected && pair.right === rightId)
    if (!hit) {
      sounds.retry()
      setShake(rightId)
      window.setTimeout(() => setShake(null), 420)
      return
    }
    setMatched((current) => [...current, rightId])
    setSelected(null)
    sounds.place()
  }

  return (
    <div className="game game-match">
      <div className="match-column">
        {left.map((card) => {
          const done = pairs.some((pair) => pair.left === card.id && matched.includes(pair.right))
          return (
            <button
              key={card.id}
              type="button"
              className={`match-card${selected === card.id ? ' is-selected' : ''}${done ? ' is-done' : ''}`}
              onClick={() => {
                if (done) return
                setSelected((current) => (current === card.id ? null : card.id))
              }}
              aria-pressed={selected === card.id}
              data-testid={`left-${card.id}`}
            >
              {card.label}
            </button>
          )
        })}
      </div>
      <div className="match-column">
        {right.map((card) => {
          const sceneImage = stageId ? poemSceneImage(stageId, lineOfRight.get(card.id) ?? -1) : undefined
          return (
            <button
              key={card.id}
              type="button"
              className={`match-card${sceneImage ? ' has-image' : ''}${
                matched.includes(card.id) ? ' is-done' : ''
              }${shake === card.id ? ' is-shake' : ''}`}
              onClick={() => pickRight(card.id)}
              aria-disabled={matched.includes(card.id)}
              data-testid={`right-${card.id}`}
            >
              {sceneImage ? (
                <img
                  className="match-image"
                  src={sceneImage}
                  alt=""
                  loading="lazy"
                  onError={(event) => {
                    event.currentTarget.style.display = 'none'
                  }}
                />
              ) : null}
              {card.emoji && !sceneImage ? <span className="piece-emoji">{card.emoji}</span> : null}
              {card.label}
            </button>
          )
        })}
      </div>
      <p className="game-footnote">
        {matched.length > 0 ? `已经连对 ${matched.length} / ${pairs.length} 组` : '先点左边的诗句，再点右边对应的画面。'}
      </p>
    </div>
  )
}

/* ------------------------------ 排序 ------------------------------ */

export function SortLineGame({ spec, stageId, showPinyin, rate, onWin, onProgress }: EpicGameProps) {
  const ordered = spec.data.cards ?? []
  const shuffled = useMemo(() => seededShuffle(ordered, 31), [ordered])
  const [slots, setSlots] = useState<(string | null)[]>(() => ordered.map(() => null))
  const [selected, setSelected] = useState<string | null>(null)
  const [shake, setShake] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const sounds = gameSounds(spec)
  const isPoem = Boolean(spec.data.poem)
  const win = useWinOnce(onWin, spec.skin === 'ink')
  const currentSlotIndex = slots.findIndex((value) => !value)

  useEffect(() => {
    const done = slots.filter(Boolean).length
    onProgress?.(done, slots.length)
    if (slots.length > 0 && slots.every(Boolean)) {
      const correct = slots.every((id, index) => id === ordered[index].id)
      if (correct) win({ sorted: slots.length })
    }
  }, [slots, ordered, onProgress, win])

  function drop(index: number, cardId?: string | null) {
    const id = cardId ?? selected
    if (!id) return
    if (ordered[index].id !== id) {
      sounds.retry()
      setShake(index)
      window.setTimeout(() => setShake(null), 420)
      return
    }
    setSlots((current) => current.map((value, i) => (i === index ? id : value)))
    setSelected(null)
    sounds.place()
  }

  const remaining = shuffled.filter((card) => !slots.includes(card.id))

  return (
    <div className="game game-sort">
      <div className="sort-track">
        {slots.map((id, index) => {
          const card = ordered.find((item) => item.id === id)
          return (
            <button
              key={index}
              type="button"
              className={`sort-slot${card ? ' is-filled' : ''}${shake === index ? ' is-shake' : ''}${
                over === index ? ' is-over' : ''
              }${!card && currentSlotIndex === index ? ' is-current' : ''}`}
              onClick={() => {
                if (selected) drop(index)
                else if (card) {
                  setSlots((current) => current.map((value, i) => (i === index ? null : value)))
                }
              }}
              onDragOver={(event) => {
                event.preventDefault()
                setOver(index)
              }}
              onDragLeave={() => setOver((current) => (current === index ? null : current))}
              onDrop={(event) => {
                event.preventDefault()
                drop(index, event.dataTransfer.getData('text/plain') || null)
                setOver(null)
              }}
              data-testid={`sort-slot-${index}`}
            >
              <span className="sort-index">{index + 1}</span>
              <span>{card ? card.label : isPoem ? `第 ${index + 1} 句` : '放到这里'}</span>
            </button>
          )
        })}
      </div>
      <div className="piece-tray">
        {remaining.map((card) => (
          <button
            key={card.id}
            type="button"
            className={`piece-chip${selected === card.id ? ' is-selected' : ''}`}
            onClick={() => setSelected((current) => (current === card.id ? null : card.id))}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData('text/plain', card.id)
              event.dataTransfer.effectAllowed = 'move'
              setSelected(card.id)
            }}
            data-testid={`sort-card-${card.id}`}
          >
            {card.emoji ? <span className="piece-emoji">{card.emoji}</span> : null}
            {card.label}
          </button>
        ))}
      </div>
      <p className="game-footnote">
        {remaining.length > 0
          ? isPoem
            ? '点一句诗再点对应序号空位，也可以直接拖进去。'
            : '按正确的先后顺序，把卡片拖到对应的位置。'
          : isPoem
            ? '顺序排好了，从头读一遍。'
            : '顺序排好了，检查一遍再收星。'}
      </p>
      {spec.data.poem ? (
        <PoemPeekToggle poem={spec.data.poem} stageId={stageId} showPinyin={showPinyin} rate={rate} />
      ) : null}
    </div>
  )
}

/* ------------------------------ 分组 ------------------------------ */

export function GroupBoardGame({ spec, onWin, onProgress }: EpicGameProps) {
  const groups = spec.data.groups ?? []
  const allCards = useMemo(() => seededShuffle(spec.data.cards ?? [], 57), [spec.data.cards])
  const [placed, setPlaced] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [shake, setShake] = useState<string | null>(null)
  const win = useWinOnce(onWin)
  const total = allCards.length

  useEffect(() => {
    const done = Object.keys(placed).length
    onProgress?.(done, total)
    if (total > 0 && done === total) win({ placed: done })
  }, [placed, total, onProgress, win])

  const pickCard = (cardId: string) => {
    if (placed[cardId]) {
      setPlaced((prev) => {
        const { [cardId]: _remove, ...rest } = prev
        return rest
      })
      setSelected(null)
      return
    }
    setSelected(cardId)
  }

  const dropOnGroup = (groupId: string) => {
    if (!selected) return
    const card = allCards.find((c) => c.id === selected)
    if (!card) return
    if (card.group === groupId) {
      setPlaced((prev) => ({ ...prev, [selected]: groupId }))
      setSelected(null)
      playEpicPlaceSound()
    } else {
      setShake(groupId)
      setTimeout(() => setShake(null), 420)
      playEpicRetrySound()
    }
  }

  const groupLabel = (groupId: string) => groups.find((g) => g.id === groupId)?.label ?? '正确的组'

  return (
    <div className="game group-board">
      <div className="group-board-groups">
        {groups.map((group) => {
          const cardsHere = allCards.filter((card) => placed[card.id] === group.id)
          return (
            <div
              key={group.id}
              className={`group-board-group${shake === group.id ? ' is-shaking' : ''}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => dropOnGroup(group.id)}
              data-testid={`group-${group.id}`}
            >
              <header className="group-board-group-head">
                <span className="group-board-group-emoji" aria-hidden="true">
                  {group.emoji}
                </span>
                <strong>{group.label}</strong>
              </header>
              <div className="group-board-cards">
                {cardsHere.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    className="group-board-card is-placed"
                    onClick={() => pickCard(card.id)}
                    data-testid={`group-card-${card.id}`}
                  >
                    {card.label}
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="group-board-tray">
        <div className="group-board-tray-label">
          待放置（{allCards.length - Object.keys(placed).length} / {total}）
        </div>
        <div className="group-board-tray-list">
          {allCards
            .filter((card) => !placed[card.id])
            .map((card) => (
              <button
                key={card.id}
                type="button"
                className={`group-board-card${selected === card.id ? ' is-selected' : ''}`}
                onClick={() => pickCard(card.id)}
                draggable
                onDragStart={() => setSelected(card.id)}
                data-testid={`group-card-${card.id}`}
                title={`应放入「${groupLabel(card.group ?? '')}」`}
              >
                {card.label}
              </button>
            ))}
        </div>
        {selected && (
          <p className="group-board-hint">点一下作者的框，把这句诗放进去。</p>
        )}
      </div>
    </div>
  )
}

/* ------------------------------ 布局摆放 ------------------------------ */

export function BuildMapGame({ spec, onWin, onProgress }: EpicGameProps) {
  const slots = spec.data.slots ?? []
  const total = typeof spec.data.cells === 'number' ? spec.data.cells : slots.length
  const noun = String(spec.data.buildNoun ?? '地标')
  const pieces = useMemo(() => seededShuffle(spec.data.pieces ?? [], 41), [spec.data.pieces])
  const [placed, setPlaced] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [shake, setShake] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const win = useWinOnce(onWin)
  const pieceMap = useMemo(() => new Map(pieces.map((piece) => [piece.id, piece])), [pieces])
  const slotMap = useMemo(() => new Map(slots.map((slot) => [slot.id, slot])), [slots])

  useEffect(() => {
    const done = Object.keys(placed).length
    onProgress?.(done, slots.length)
    if (slots.length > 0 && done === slots.length) win({ placed: done })
  }, [placed, slots.length, onProgress, win])

  const cells = Array.from({ length: total }, (_, index) => `c${index + 1}`)

  function remove(cellId: string) {
    setPlaced((current) => {
      const { [cellId]: _removed, ...rest } = current
      return rest
    })
  }

  function put(cellId: string, pieceId?: string | null) {
    const slot = slotMap.get(cellId)
    const id = pieceId ?? selected
    if (!slot || !id) return
    if (placed[cellId]) return
    if (slot.accept && slot.accept !== id) {
      playEpicRetrySound()
      setShake(cellId)
      window.setTimeout(() => setShake(null), 420)
      return
    }
    setPlaced((current) => ({ ...current, [cellId]: id }))
    setSelected(null)
    playEpicPlaceSound()
  }

  const remaining = pieces.filter((piece) => !Object.values(placed).includes(piece.id))

  return (
    <div className="game game-build">
      <div className="build-map" style={{ gridTemplateColumns: `repeat(3, minmax(0, 1fr))` }}>
        {cells.map((cellId) => {
          const slot = slotMap.get(cellId)
          const pieceId = placed[cellId]
          const piece = pieceId ? pieceMap.get(pieceId) : undefined
          return (
            <button
              key={cellId}
              type="button"
              className={`build-cell${slot ? ' is-target' : ''}${piece ? ' is-filled' : ''}${shake === cellId ? ' is-shake' : ''}${
                over === cellId ? ' is-over' : ''
              }`}
              onClick={() => (piece ? remove(cellId) : put(cellId))}
              onDragOver={(event) => {
                if (!slot || piece) return
                event.preventDefault()
                setOver(cellId)
              }}
              onDragLeave={() => setOver((current) => (current === cellId ? null : current))}
              onDrop={(event) => {
                event.preventDefault()
                put(cellId, event.dataTransfer.getData('text/plain') || null)
                setOver(null)
              }}
              data-testid={`build-cell-${cellId}`}
              aria-label={piece ? `${piece.label}，点一下取下` : slot?.label ?? '空地'}
            >
              {piece ? (
                <>
                  <span className="build-emoji">{piece.emoji ?? '📍'}</span>
                  <span className="build-label">{piece.label}</span>
                </>
              ) : slot ? (
                <span className="build-target">{slot.label}</span>
              ) : (
                <span className="build-empty">·</span>
              )}
            </button>
          )
        })}
      </div>
      <div className="piece-tray">
        {remaining.map((piece) => (
          <button
            key={piece.id}
            type="button"
            className={`piece-chip${selected === piece.id ? ' is-selected' : ''}`}
            onClick={() => setSelected((current) => (current === piece.id ? null : piece.id))}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData('text/plain', piece.id)
              event.dataTransfer.effectAllowed = 'move'
              setSelected(piece.id)
            }}
            data-testid={`build-piece-${piece.id}`}
          >
            {piece.emoji ? <span className="piece-emoji">{piece.emoji}</span> : null}
            {piece.label}
          </button>
        ))}
      </div>
      <p className="game-footnote">
        {remaining.length > 0
          ? `把${noun}拖进虚线框，也可以先点${noun}再点框。`
          : `${noun}都就位了。`}
      </p>
    </div>
  )
}

/* ------------------------------ 寻找 ------------------------------ */

const FIND_CODE_DEFAULT = [
  'print("你好，代码岛")',
  'score = 10',
  'for i in range(5):',
  '    bit.paint()',
  'if score >= 60:',
  '    bit.openGate()'
]

export function FindHiddenGame({ spec, stageId, onWin, onProgress }: EpicGameProps) {
  const hotspots: EpicHotspot[] = spec.data.hotspots ?? []
  const [found, setFound] = useState<string[]>([])
  const sounds = gameSounds(spec)
  const win = useWinOnce(onWin, spec.skin === 'ink')
  const codeLines = spec.data.scene === 'code' ? spec.data.codeLines : undefined
  const isCodeHunt = Boolean(codeLines && codeLines.length > 0)
  const looseSpots = isCodeHunt ? hotspots.filter((item) => item.line == null) : hotspots
  /* 水墨皮肤：用整幅水彩场景图做底，替代 CSS 月夜画布 */
  const photo = stageId && spec.data.scene !== 'code' && spec.data.scene !== 'space' ? poemSceneImage(stageId, 0) : undefined

  useEffect(() => {
    onProgress?.(found.length, hotspots.length)
    if (hotspots.length > 0 && found.length === hotspots.length) win({ found: found.length })
  }, [found, hotspots.length, onProgress, win])

  function renderSpot(spot: EpicHotspot) {
    const isFound = found.includes(spot.id)
    return (
      <button
        key={spot.id}
        type="button"
        className={`find-spot${isFound ? ' is-found' : ''}${isCodeHunt ? ' is-inline' : ''}`}
        style={
          isCodeHunt ? undefined : { left: `${spot.x ?? 50}%`, top: `${spot.y ?? 50}%` }
        }
        onClick={() => {
          if (isFound) return
          setFound((current) => [...current, spot.id])
          sounds.place()
        }}
        data-testid={`hotspot-${spot.id}`}
        aria-label={isFound ? spot.label : '找一找'}
      >
        <span className="find-ripple" aria-hidden="true" />
        {isFound ? <span className="find-label">{spot.label}</span> : <span className="find-dot">✦</span>}
      </button>
    )
  }

  const isSpace = spec.data.scene === 'space'
  const footnote =
    found.length < hotspots.length
      ? `${
          isCodeHunt
            ? '点出代码里写错的 3 处'
            : isSpace
              ? '在深空里找出藏着的天体'
              : spec.data.scene === 'code'
                ? '找出藏在代码里的宝箱'
                : '点亮画面里藏着的诗眼'
        } · 已找到 ${found.length} / ${hotspots.length} 处`
      : `已经找到 ${found.length} / ${hotspots.length} 处`

  return (
    <div className="game game-find">
      <div
        className={`find-scene${spec.data.scene === 'code' ? ' is-code' : ''}${
          isSpace ? ' is-space' : ''
        }${photo ? ' has-photo' : ''}`}
      >
        {spec.data.scene === 'code' ? (
          <div className="find-code-lines">
            {(codeLines ?? FIND_CODE_DEFAULT).map((line, index) => {
              const lineSpots = isCodeHunt ? hotspots.filter((item) => item.line === index) : []
              return (
                <span
                  key={index}
                  className={`find-code-line${
                    lineSpots.some((item) => found.includes(item.id)) ? ' is-bug' : ''
                  }`}
                >
                  {line}
                  {lineSpots.map(renderSpot)}
                </span>
              )
            })}
          </div>
        ) : isSpace ? (
          <>
            <span className="find-stars" aria-hidden="true" />
            <span className="find-milky" aria-hidden="true" />
            <span className="find-nebula" aria-hidden="true" />
            <span className="find-galaxy" aria-hidden="true" />
          </>
        ) : photo ? (
          <>
            <img
              className="find-photo"
              src={photo}
              alt=""
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
            />
            <span className="find-shade" aria-hidden="true" />
          </>
        ) : (
          <>
            <span className="find-moon" aria-hidden="true" />
            <span className="find-hill" aria-hidden="true" />
            <span className="find-river" aria-hidden="true" />
            <span className="find-boat" aria-hidden="true" />
          </>
        )}
        {looseSpots.map(renderSpot)}
      </div>
      <p className="game-footnote">{footnote}</p>
    </div>
  )
}

/* ------------------------------ 铺路 ------------------------------ */

export function PathPlanGame({ spec, onWin, onProgress }: EpicGameProps) {
  const grid = spec.data.grid ?? { cols: 5, rows: 5, start: 0, end: 24 }
  const blocked = useMemo(() => new Set(grid.blocked ?? []), [grid.blocked])
  const danger = useMemo(() => new Set(grid.danger ?? []), [grid.danger])
  const [path, setPath] = useState<number[]>([grid.start ?? 0])
  const [shake, setShake] = useState<number | null>(null)
  const win = useWinOnce(onWin)
  const end = grid.end ?? grid.cols * grid.rows - 1

  useEffect(() => {
    const total = grid.cols * grid.rows
    onProgress?.(path.length, total)
    if (path[path.length - 1] === end) win({ steps: path.length })
  }, [path, end, grid.cols, grid.rows, onProgress, win])

  function tap(index: number) {
    if (blocked.has(index)) return
    if (index === path[0]) return
    if (path.includes(index)) {
      setPath(path.slice(0, path.indexOf(index) + 1))
      return
    }
    const last = path[path.length - 1]
    const col = index % grid.cols
    const row = Math.floor(index / grid.cols)
    const lastCol = last % grid.cols
    const lastRow = Math.floor(last / grid.cols)
    const adjacent = Math.abs(col - lastCol) + Math.abs(row - lastRow) === 1
    if (!adjacent) {
      setShake(index)
      window.setTimeout(() => setShake(null), 320)
      return
    }
    if (danger.has(index)) {
      playEpicRetrySound()
      setShake(index)
      window.setTimeout(() => setShake(null), 320)
      return
    }
    setPath([...path, index])
    playEpicPlaceSound()
  }

  return (
    <div className="game game-path">
      <div
        className="path-grid"
        style={{ gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))` }}
        data-testid="path-grid"
      >
        {Array.from({ length: grid.cols * grid.rows }, (_, index) => {
          const inPath = path.includes(index)
          const isStart = index === (grid.start ?? 0)
          const isEnd = index === end
          return (
            <button
              key={index}
              type="button"
              className={`path-cell${inPath ? ' is-path' : ''}${blocked.has(index) ? ' is-blocked' : ''}${
                danger.has(index) ? ' is-danger' : ''
              }${isStart ? ' is-start' : ''}${isEnd ? ' is-end' : ''}${shake === index ? ' is-shake' : ''}`}
              onClick={() => tap(index)}
              disabled={blocked.has(index)}
              data-testid={`path-cell-${index}`}
              aria-label={isStart ? '起点' : isEnd ? '终点' : blocked.has(index) ? '石头' : danger.has(index) ? '浪花，不能走' : '山路'}
            >
              {isStart ? '🏁' : isEnd ? '💦' : blocked.has(index) ? '🪨' : inPath ? '·' : ''}
            </button>
          )
        })}
      </div>
      <p className="game-footnote">只能走上下左右相邻的格子，绕开石头和浪花；点走过的格子可以退回去。</p>
      <div className="path-actions">
        <button
          type="button"
          className="btn ghost small"
          onClick={() => setPath((current) => current.slice(0, -1))}
          disabled={path.length <= 1}
        >
          退一步
        </button>
        <button type="button" className="btn ghost small" onClick={() => setPath([grid.start ?? 0])}>
          重来
        </button>
      </div>
    </div>
  )
}

/* ------------------------------ 节奏 ------------------------------ */

export function RhythmTapGame({ spec, stageId, showPinyin, rate, onWin, onProgress }: EpicGameProps) {
  const sequence = spec.data.sequence ?? []
  const indexedItems = useMemo(
    () => sequence.map((text, idx) => ({ idx, text })),
    [sequence]
  )
  const bubbles = useMemo(() => seededShuffle(indexedItems, 53), [indexedItems])
  const [step, setStep] = useState(0)
  const [wrong, setWrong] = useState<number | null>(null)
  const sounds = gameSounds(spec)
  const win = useWinOnce(onWin, spec.skin === 'ink')

  useEffect(() => {
    onProgress?.(step, sequence.length)
    if (sequence.length > 0 && step === sequence.length) win({ combo: step })
  }, [step, sequence.length, onProgress, win])

  function tap(item: { idx: number; text: string }) {
    if (item.idx < step) return
    if (item.text === sequence[step]) {
      setStep((current) => current + 1)
      sounds.place()
      return
    }
    sounds.retry()
    setWrong(item.idx)
    window.setTimeout(() => setWrong(null), 420)
  }

  return (
    <div className="game game-rhythm" style={{ ['--beat' as string]: `${Math.round(60000 / (spec.data.bpm ?? 90))}ms` }}>
      <div className="rhythm-scroll" aria-live="polite">
        {sequence.map((line, index) => (
          <div
            key={`${line}-${index}`}
            className={`rhythm-scroll-line${index < step ? ' is-lit' : ''}${index === step ? ' is-current' : ''}`}
          >
            <span className="rhythm-scroll-no">{index + 1}</span>
            <span>{index < step ? line : `第 ${index + 1} 句待接…`}</span>
          </div>
        ))}
      </div>
      <div className="rhythm-bubbles">
        {bubbles.map((item) => {
          const isDone = item.idx < step
          return (
            <button
              key={`${item.idx}-${item.text}`}
              type="button"
              className={`rhythm-bubble${wrong === item.idx ? ' is-shake' : ''}${isDone ? ' is-done' : ''}`}
              disabled={isDone}
              onClick={() => tap(item)}
              data-testid={`rhythm-${item.text}`}
            >
              {isDone ? `✓ ${item.text}` : item.text}
            </button>
          )
        })}
      </div>
      <p className="game-footnote">
        {wrong !== null
          ? '这句还没轮到哦，再想想下一句是什么！'
          : `按顺序点出下一句 · 已点亮 ${step} / ${sequence.length} 句`}
      </p>
      <div className="rhythm-actions">
        <button
          type="button"
          className="btn ghost small"
          onClick={() => setStep(0)}
          disabled={step === 0}
        >
          从头来
        </button>
      </div>
      {spec.data.poem ? (
        <PoemPeekToggle poem={spec.data.poem} stageId={stageId} showPinyin={showPinyin} rate={rate} />
      ) : null}
    </div>
  )
}

/* ------------------------------ 模拟 ------------------------------ */

export function SimulateGame({ spec, stageId, showPinyin, rate, onWin, onProgress }: EpicGameProps) {
  const controls = spec.data.controls ?? []
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(controls.map((control) => [control.id, control.value]))
  )
  const win = useWinOnce(onWin)

  const inTarget = useMemo(() => {
    const target = spec.data.target ?? {}
    const keys = Object.keys(target)
    return keys.every((key) => {
      const [min, max] = target[key]
      const value = values[key] ?? 0
      return value >= min && value <= max
    })
  }, [spec.data.target, values])

  useEffect(() => {
    onProgress?.(inTarget ? 1 : 0, 1)
    if (inTarget) win({ ...values })
  }, [inTarget, values, onProgress, win])

  const day = values.day ?? 0
  const mass = values.mass ?? 1
  const sim = spec.data.sim ?? 'moonPhase'

  return (
    <div className={`game game-sim${sim === 'moonPhase' ? '' : ' game-sim-space'}`}>
      {sim === 'planetMoons' ? (
        <PlanetMoonsStage day={day} aligned={inTarget} />
      ) : sim === 'blackHole' ? (
        <BlackHoleStage mass={mass} aligned={inTarget} />
      ) : (
        <MoonStage day={day} aligned={inTarget} />
      )}
      {controls.map((control) => {
        const target = spec.data.target?.[control.id]
        return (
          <label key={control.id} className="sim-control">
            <span>
              {control.label}
              <em>
                {values[control.id]}
                {control.unit ?? ''}
              </em>
            </span>
            <input
              type="range"
              min={control.min}
              max={control.max}
              step={control.step}
              value={values[control.id]}
              onChange={(event) =>
                setValues((current) => ({ ...current, [control.id]: Number(event.target.value) }))
              }
              data-testid={`sim-${control.id}`}
            />
            {target ? (
              <small className="sim-target">
                目标 {target[0]}–{target[1]}
                {control.unit ?? ''}
              </small>
            ) : null}
          </label>
        )
      })}
      {spec.data.poem ? (
        <PoemPeekToggle poem={spec.data.poem} stageId={stageId} showPinyin={showPinyin} rate={rate} />
      ) : null}
    </div>
  )
}

/* ------------------------------ 模拟舞台 ------------------------------ */

function MoonStage({ day, aligned }: { day: number; aligned: boolean }) {
  const phase = (1 - Math.cos((day / 29.5) * Math.PI * 2)) / 2
  return (
    <div className={`moon-stage${aligned ? ' is-aligned' : ''}`} data-testid="sim-moon">
      <svg viewBox="0 0 120 120" className="moon-svg" role="img" aria-label="月相">
        <defs>
          <clipPath id="moon-dark-clip">
            <rect x="0" y="0" width={112 * (1 - phase)} height="120" />
          </clipPath>
        </defs>
        <circle cx="60" cy="60" r="52" fill="#f6f1e4" />
        <circle cx="60" cy="60" r="52" fill="#1c2430" clipPath="url(#moon-dark-clip)" />
        <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(246,241,228,0.35)" strokeWidth="2" />
      </svg>
      <p className="moon-caption">农历第 {day} 天</p>
    </div>
  )
}

const JUPITER_MOONS = [
  { id: 'io', label: '木卫一', color: '#f0c46a', size: 7, radius: 112, phase: 0.15 },
  { id: 'europa', label: '木卫二', color: '#dce8f5', size: 6, radius: 130, phase: 0.35 },
  { id: 'ganymede', label: '木卫三', color: '#cbb38d', size: 10, radius: 148, phase: 0 },
  { id: 'callisto', label: '木卫四', color: '#91857a', size: 8, radius: 166, phase: 0.55 }
]

function PlanetMoonsStage({ day, aligned }: { day: number; aligned: boolean }) {
  const cx = 210
  const cy = 92
  return (
    <div className={`moons-stage${aligned ? ' is-aligned' : ''}`} data-testid="sim-planet-moons">
      <svg viewBox="0 0 420 190" className="moons-svg" role="img" aria-label="木星与伽利略卫星">
        <defs>
          <radialGradient id="jupiter-body" cx="38%" cy="32%" r="72%">
            <stop offset="0%" stopColor="#f3d6a5" />
            <stop offset="55%" stopColor="#d9a86f" />
            <stop offset="100%" stopColor="#9c6b44" />
          </radialGradient>
        </defs>
        <circle cx={cx} cy={cy} r="54" fill="url(#jupiter-body)" />
        <ellipse
          cx={cx}
          cy={cy}
          rx="46"
          ry="9"
          fill="rgba(168, 92, 58, 0.6)"
          transform={`rotate(-8 ${cx} ${cy})`}
        />
        {JUPITER_MOONS.map((moon) => {
          const angle = Math.PI * 2 * (day / 16 + moon.phase)
          const x = cx + Math.cos(angle) * moon.radius
          const y = cy + Math.sin(angle) * moon.radius * 0.26
          return (
            <circle key={moon.id} cx={x} cy={y} r={moon.size} fill={moon.color}>
              <title>{moon.label}</title>
            </circle>
          )
        })}
      </svg>
      <div className="moons-legend">
        {JUPITER_MOONS.map((moon) => (
          <span key={moon.id} className={moon.id === 'ganymede' ? 'is-target' : ''}>
            <i style={{ background: moon.color }} aria-hidden="true" />
            {moon.label}
          </span>
        ))}
      </div>
      <p className="moon-caption">观测时间：第 {day} 格 · 找木卫三</p>
    </div>
  )
}

const BLACKHOLE_STARS = [
  [18, 34],
  [54, 18],
  [92, 62],
  [186, 30],
  [212, 78],
  [36, 108],
  [204, 128],
  [70, 168],
  [168, 174]
]

function BlackHoleStage({ mass, aligned }: { mass: number; aligned: boolean }) {
  const bend = Math.min(1, mass / 10)
  return (
    <div className={`blackhole-stage${aligned ? ' is-aligned' : ''}`} data-testid="sim-blackhole">
      <svg viewBox="0 0 240 210" className="blackhole-svg" role="img" aria-label="黑洞与弯曲的光">
        <defs>
          <linearGradient id="bh-disk" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffd27a" />
            <stop offset="55%" stopColor="#ff8f6b" />
            <stop offset="100%" stopColor="#9fc4ff" />
          </linearGradient>
        </defs>
        {BLACKHOLE_STARS.map(([x, y], index) => (
          <circle key={index} cx={x} cy={y} r={index % 3 === 0 ? 1.8 : 1.2} fill="rgba(255,255,255,0.7)" />
        ))}
        <ellipse
          cx="120"
          cy="105"
          rx={66 + mass * 3}
          ry={17 + mass * 1.2}
          fill="none"
          stroke="url(#bh-disk)"
          strokeWidth="6"
          transform="rotate(-12 120 105)"
          opacity={0.35 + bend * 0.6}
        />
        {[0, 1, 2].map((ring) => (
          <circle
            key={ring}
            cx="120"
            cy="105"
            r={38 + ring * 9 + bend * 16}
            fill="none"
            stroke={`rgba(159, 196, 255, ${0.12 + bend * 0.22})`}
            strokeWidth="1.4"
            strokeDasharray="10 8"
          />
        ))}
        <circle cx="120" cy="105" r="31" fill="#05060a" />
        <circle
          cx="120"
          cy="105"
          r={33 + bend * 4}
          fill="none"
          stroke={`rgba(255, 210, 122, ${0.2 + bend * 0.55})`}
          strokeWidth="2"
        />
        <path
          d={`M 120 105 C ${120 + 26 + bend * 26} ${105 - 38}, ${120 + 62 + bend * 30} ${105 - 30}, ${120 + 92} ${105 - 6}`}
          fill="none"
          stroke="rgba(255, 240, 210, 0.55)"
          strokeWidth="1.5"
        />
      </svg>
      <p className="moon-caption">黑洞质量：{mass} 格 · 光线弯曲 {Math.round(bend * 100)}%</p>
    </div>
  )
}

/* ------------------------------ 创作画布 ------------------------------ */

const ART_WIDTH = 640
const ART_HEIGHT = 440

const BACKGROUNDS: Record<string, [string, string]> = {
  pond: ['#dfefe4', '#7fb3a6'],
  mountain: ['#f6ead6', '#c9a06a'],
  scroll: ['#f7f0e1', '#d9c8a4'],
  paper: ['#fbf6ea', '#e6dcc6'],
  night: ['#0b1026', '#1b2b4a'],
  space: ['#070b1a', '#211a3e']
}

function paintStars(context: CanvasRenderingContext2D) {
  let state = 17
  context.fillStyle = '#ffffff'
  for (let index = 0; index < 80; index += 1) {
    state = (state * 9301 + 49297) % 233280
    const x = (state / 233280) * ART_WIDTH
    state = (state * 9301 + 49297) % 233280
    const y = (state / 233280) * ART_HEIGHT
    state = (state * 9301 + 49297) % 233280
    const radius = 0.5 + (state / 233280) * 1.8
    context.globalAlpha = 0.35 + (state / 233280) * 0.6
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.fill()
  }
  context.globalAlpha = 1
}

export function PuzzleArtGame({ spec, onWin, onWork }: EpicGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const drawing = useRef(false)
  const lastPoint = useRef<{ x: number; y: number } | null>(null)
  const snapshots = useRef<ImageData[]>([])
  const [color, setColor] = useState(spec.data.palette?.[0] ?? '#3f6f63')
  const [sticker, setSticker] = useState<string | null>(null)
  const [strokes, setStrokes] = useState(0)
  const [undoCount, setUndoCount] = useState(0)
  const [saving, setSaving] = useState(false)
  const minStrokes = Number(spec.data.minStrokes ?? 8)
  const ready = strokes >= minStrokes

  const paintBackground = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    const name = String(spec.data.background ?? 'scroll')
    const [from, to] = BACKGROUNDS[name] ?? BACKGROUNDS.scroll
    const gradient = context.createLinearGradient(0, 0, 0, ART_HEIGHT)
    gradient.addColorStop(0, from)
    gradient.addColorStop(1, to)
    context.fillStyle = gradient
    context.fillRect(0, 0, ART_WIDTH, ART_HEIGHT)
    if (name === 'night' || name === 'space') {
      paintStars(context)
      context.fillStyle =
        name === 'space' ? 'rgba(159, 196, 255, 0.16)' : 'rgba(255, 246, 222, 0.2)'
      context.beginPath()
      context.arc(520, 90, 48, 0, Math.PI * 2)
      context.fill()
      return
    }
    context.fillStyle = 'rgba(255,255,255,0.18)'
    context.beginPath()
    context.arc(520, 90, 46, 0, Math.PI * 2)
    context.fill()
  }, [spec.data.background])

  useEffect(() => {
    paintBackground()
  }, [paintBackground])

  function pointOf(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((event.clientX - rect.left) / rect.width) * ART_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * ART_HEIGHT
    }
  }

  function remember() {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    snapshots.current.push(context.getImageData(0, 0, ART_WIDTH, ART_HEIGHT))
    if (snapshots.current.length > 12) snapshots.current.shift()
    setUndoCount(snapshots.current.length)
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current
    const point = pointOf(event)
    if (!canvas || !point) return
    event.preventDefault()
    canvas.setPointerCapture(event.pointerId)
    const context = canvas.getContext('2d')
    if (!context) return
    remember()
    setStrokes((current) => current + 1)

    if (sticker) {
      context.font = '42px "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
      context.textAlign = 'center'
      context.textBaseline = 'middle'
      context.fillText(sticker, point.x, point.y)
      drawing.current = false
      return
    }

    drawing.current = true
    lastPoint.current = point
    context.strokeStyle = color
    context.lineWidth = 12
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.globalAlpha = 0.85
    context.beginPath()
    context.moveTo(point.x + 0.1, point.y + 0.1)
    context.lineTo(point.x, point.y)
    context.stroke()
    context.globalAlpha = 1
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    const canvas = canvasRef.current
    const point = pointOf(event)
    if (!canvas || !point) return
    const context = canvas.getContext('2d')
    if (!context) return
    const last = lastPoint.current ?? point
    context.strokeStyle = color
    context.lineWidth = 12
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.globalAlpha = 0.85
    context.beginPath()
    context.moveTo(last.x, last.y)
    context.lineTo(point.x, point.y)
    context.stroke()
    context.globalAlpha = 1
    lastPoint.current = point
  }

  function stop() {
    drawing.current = false
    lastPoint.current = null
  }

  function undo() {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    const image = snapshots.current.pop()
    if (!canvas || !context || !image) return
    context.putImageData(image, 0, 0)
    setUndoCount(snapshots.current.length)
    setStrokes((current) => Math.max(0, current - 1))
  }

  async function save() {
    const canvas = canvasRef.current
    if (!canvas || saving) return
    setSaving(true)
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('作品保存失败')
      const prepared = await prepareImage(blob)
      const image = await persistWorkImage(prepared)
      onWork?.(image)
      onWin({ strokes })
    } catch {
      setSaving(false)
    }
  }

  return (
    <div className="game game-art">
      <div className="art-canvas-wrap">
        <canvas
          ref={canvasRef}
          width={ART_WIDTH}
          height={ART_HEIGHT}
          className="art-canvas"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={stop}
          onPointerCancel={stop}
          onPointerLeave={stop}
          data-testid="art-canvas"
          aria-label="创作画布，按住拖动就能画画"
        />
      </div>
      <div className="art-tools">
        <div className="art-palette">
          {(spec.data.palette ?? []).map((item) => (
            <button
              key={item}
              type="button"
              className={`art-color${!sticker && color === item ? ' is-active' : ''}`}
              style={{ background: item }}
              onClick={() => {
                setColor(item)
                setSticker(null)
              }}
              aria-label={`颜色 ${item}`}
            />
          ))}
        </div>
        <div className="art-stickers">
          {(spec.data.stickers ?? []).map((item) => (
            <button
              key={item}
              type="button"
              className={`art-sticker${sticker === item ? ' is-active' : ''}`}
              onClick={() => setSticker(sticker === item ? null : item)}
              data-testid={`sticker-${item}`}
              aria-label={`贴纸 ${item}`}
            >
              {item}
            </button>
          ))}
        </div>
        <button type="button" className="btn ghost small" onClick={undo} disabled={undoCount === 0}>
          撤销
        </button>
        <button
          type="button"
          className="btn ghost small"
          onClick={() => {
            setStrokes(0)
            snapshots.current = []
            setUndoCount(0)
            paintBackground()
          }}
        >
          重新铺纸
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={!ready || saving}
          onClick={save}
          data-testid="art-save"
        >
          {ready ? '保存作品' : `再画 ${minStrokes - strokes} 笔`}
        </button>
      </div>
      {spec.data.poem ? <PoemCaption lines={spec.data.poem.lines} /> : null}
      <p className="game-footnote">
        {sticker ? '点一下画布就能盖一个贴纸。' : '按住并拖动，就能画出连续的线条。'}
      </p>
    </div>
  )
}

function PoemCaption({ lines }: { lines: string[] }) {
  return <p className="art-caption">{lines.join(' · ')}</p>
}

/* ------------------------------ 分发 ------------------------------ */

export function EpicGame(props: EpicGameProps) {
  switch (props.spec.template) {
    case 'typeText':
      // 第 7 章速度环：同一份 typing 数据，ring 跑道换成 duet 呈现器
      return props.spec.data.typing?.presenter === 'duet' ? (
        <DuetGame {...props} />
      ) : props.spec.data.typing?.presenter === 'pass' ? (
        <PassGame {...props} />
      ) : props.spec.data.typing?.presenter === 'revisit' ? (
        <RevisitGame {...props} />
      ) : (
        <TypingGame {...props} />
      )
    case 'charWorkshop':
      return <CharWorkshop {...props} />
    case 'letterWrite':
      return <LetterGame {...props} />
    case 'guessWho':
      return <GuessWhoGame {...props} />
    case 'story':
      return <StoryGame {...props} />
    case 'flowWire':
      return <FlowWireGame {...props} />
    case 'codeBlocks':
      return <CodeBlocksGame {...props} />
    case 'assemble':
      return <AssembleGame {...props} />
    case 'matchScene':
      return <MatchSceneGame {...props} />
    case 'sortLine':
      return <SortLineGame {...props} />
    case 'groupBoard':
      return <GroupBoardGame {...props} />
    case 'buildMap':
      return <BuildMapGame {...props} />
    case 'findHidden':
      return <FindHiddenGame {...props} />
    case 'pathPlan':
      return <PathPlanGame {...props} />
    case 'rhythmTap':
      return <RhythmTapGame {...props} />
    case 'simulate':
      return <SimulateGame {...props} />
    case 'puzzleArt':
      return <PuzzleArtGame {...props} />
    case 'linkChars':
      return props.spec.data.poem ? (
        <LinkBoardGame
          poem={props.spec.data.poem}
          stageId={props.stageId}
          showPinyin={props.showPinyin}
          rate={props.rate}
          onWin={props.onWin}
          onProgress={props.onProgress}
        />
      ) : (
        <div className="game game-unsupported">
          <p>这一关暂时没有可连字的诗句。</p>
        </div>
      )
    default:
      return (
        <div className="game game-unsupported">
          <p>这一关的玩法还在准备中。</p>
        </div>
      )
  }
}

export type { EpicGameData, EpicGameSpec, EpicPiece }
