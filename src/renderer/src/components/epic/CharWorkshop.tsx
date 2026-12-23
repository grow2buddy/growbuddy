import { useEffect, useMemo, useRef, useState } from 'react'
import type { EpicWorkshopData, EpicWorkshopItem } from '@shared/epic'
import { playEpicPlaceSound, playEpicRetrySound, speak } from '../../lib/sound'
import type { EpicGameProps } from './games'

/**
 * 疑难字工坊（charWorkshop）：把部件拼成一个字，拼好朗读一遍。
 *
 * 为什么单独做一套组件，而不是复用打字：
 * 1. 生僻字（巳、肓、亠）孩子根本打不出来，键盘在这里没有意义。
 * 2. 这一章练的是字形——把「氵 + 青」摆成「清」，动作必须是拖/放，不是按键。
 * 3. 拼完必须读一遍：认字和读音绑在一起，才不会「会拼不会念」。
 *
 * 拼放在这里不判错字：放错位置只抖一下、记一次，站位不动也不清零。
 */

interface Piece {
  id: string
  label: string
  /** 属于哪个槽位；-1 是干扰项 */
  slot: number
}

const LAYOUT_LABEL: Record<NonNullable<EpicWorkshopItem['layout']>, string> = {
  lr: '左右结构',
  tb: '上下结构',
  wrap: '包围结构'
}

/** 当前这一题的全部块：部件 + 干扰项，顺序固定，免得每渲染一次就跳一下 */
function piecesOf(item: EpicWorkshopItem): Piece[] {
  const parts = item.parts.map((label, slot) => ({ id: `p${slot}`, label, slot }))
  const decoys = (item.decoys ?? []).map((label, index) => ({
    id: `d${index}`,
    label,
    slot: -1
  }))
  const all = [...parts, ...decoys]
  // 简单的交叉洗牌：按标签长度和 id 混着排，稳定且不会把答案全堆在左边
  return all.sort((a, b) => {
    const keyA = `${a.label.length}${a.id}`
    const keyB = `${b.label.length}${b.id}`
    return keyA < keyB ? -1 : keyA > keyB ? 1 : 0
  })
}

export function CharWorkshop({ spec, onWin, onProgress }: EpicGameProps) {
  const workshop: EpicWorkshopData | null = spec.data.workshop ?? null
  const items = workshop?.items ?? []
  const total = items.length

  const [index, setIndex] = useState(0)
  const [placed, setPlaced] = useState<Record<number, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [shake, setShake] = useState<number | null>(null)
  const [mistakes, setMistakes] = useState(0)
  const [solved, setSolved] = useState(false)
  const won = useRef(false)

  const item = items[index]
  const pieces = useMemo(() => (item ? piecesOf(item) : []), [item])
  const pieceMap = useMemo(() => new Map(pieces.map((piece) => [piece.id, piece])), [pieces])
  const slotCount = item?.parts.length ?? 0
  const filled = Object.keys(placed).length
  const complete = slotCount > 0 && filled === slotCount
  const usedIds = Object.values(placed)
  const tray = pieces.filter((piece) => !usedIds.includes(piece.id))

  // 换题：清空拼面与选中态
  useEffect(() => {
    setPlaced({})
    setSelected(null)
    setSolved(false)
    setShake(null)
  }, [index])

  useEffect(() => {
    onProgress?.(index + (solved ? 1 : 0), total)
  }, [index, solved, total, onProgress])

  // 拼齐了：朗读、记一次完成；最后一题等孩子按「读好了」再收星
  useEffect(() => {
    if (!complete || !item || solved) return
    setSolved(true)
    playEpicPlaceSound()
    if (workshop?.speak !== false) speak(item.char)
  }, [complete, item, solved, workshop?.speak])

  function placePiece(slot: number, pieceId?: string | null) {
    const id = pieceId ?? selected
    if (!id || !item) return
    if (placed[slot]) return
    const piece = pieceMap.get(id)
    if (!piece) return
    if (piece.label !== item.parts[slot]) {
      setMistakes((count) => count + 1)
      setShake(slot)
      playEpicRetrySound()
      window.setTimeout(() => setShake((current) => (current === slot ? null : current)), 420)
      return
    }
    setPlaced((current) => ({ ...current, [slot]: id }))
    setSelected(null)
    playEpicPlaceSound()
  }

  function takeBack(slot: number) {
    setPlaced((current) => {
      const { [slot]: _removed, ...rest } = current
      return rest
    })
    setSolved(false)
  }

  function next() {
    if (index + 1 >= total) {
      if (won.current) return
      won.current = true
      onWin({ items: total, mistakes, chars: total })
      return
    }
    setIndex((current) => current + 1)
  }

  if (!item) {
    return (
      <div className="game game-unsupported">
        <p>这一关还没有要拼的字。</p>
      </div>
    )
  }

  const isLast = index + 1 >= total
  const layout = item.layout ?? 'lr'

  return (
    <div className="game game-workshop" data-testid="char-workshop">
      <div className="workshop-head">
        <span className="workshop-count" data-testid="ws-count">
          第 {index + 1} / {total} 个字
        </span>
        <span className="workshop-mistake">拼错 {mistakes} 次</span>
      </div>

      <div className="workshop-cue" data-testid="ws-cue">
        {item.cue ? <p className="workshop-cue-text">{item.cue}</p> : null}
        {slotCount > 1 ? <span className="workshop-cue-tag">{LAYOUT_LABEL[layout]}</span> : null}
      </div>

      <div className={`workshop-board is-${layout}${complete ? ' is-done' : ''}`}>
        {complete ? (
          <div className="workshop-result" data-testid="ws-result">
            <strong className="workshop-char" data-testid="ws-char">
              {item.char}
            </strong>
            <span className="workshop-pinyin" data-testid="ws-pinyin">
              {item.pinyin}
            </span>
            {slotCount > 1 ? (
              <span className="workshop-formula">{item.parts.join(' + ')}</span>
            ) : null}
          </div>
        ) : (
          Array.from({ length: slotCount }).map((_, slot) => {
            const pieceId = placed[slot]
            const piece = pieceId ? pieceMap.get(pieceId) : undefined
            return (
              <button
                key={slot}
                type="button"
                className={`workshop-slot${piece ? ' is-filled' : ''}${
                  shake === slot ? ' is-shake' : ''
                }${!piece && slot === filled ? ' is-current' : ''}`}
                onClick={() => (piece ? takeBack(slot) : placePiece(slot))}
                onDragOver={(event) => {
                  event.preventDefault()
                }}
                onDrop={(event) => {
                  event.preventDefault()
                  placePiece(slot, event.dataTransfer.getData('text/plain') || null)
                }}
                data-testid={`ws-slot-${slot}`}
                aria-label={piece ? `${piece.label}，点一下取下` : `第 ${slot + 1} 个部件位`}
              >
                {piece ? piece.label : <span className="workshop-slot-dot">·</span>}
              </button>
            )
          })
        )}
      </div>

      {complete ? (
        <>
          {item.note ? <p className="workshop-note">{item.note}</p> : null}
          <div className="workshop-actions">
            <button
              type="button"
              className="btn ghost small"
              onClick={() => speak(item.char)}
              data-testid="ws-speak"
            >
              🔊 再听一遍
            </button>
            <button type="button" className="btn primary small" onClick={next} data-testid="ws-next">
              {isLast ? '读好了，收星' : '下一个字'}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="workshop-tray">
            {tray.map((piece) => (
              <button
                key={piece.id}
                type="button"
                className={`workshop-piece${selected === piece.id ? ' is-selected' : ''}`}
                onClick={() => setSelected((current) => (current === piece.id ? null : piece.id))}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData('text/plain', piece.id)
                  event.dataTransfer.effectAllowed = 'move'
                  setSelected(piece.id)
                }}
                data-testid={`ws-piece-${piece.id}`}
              >
                {piece.label}
              </button>
            ))}
          </div>
          <p className="game-footnote">
            点一块部件再点空位，也可以直接拖进去。放错了只抖一下，不会扣东西。
          </p>
        </>
      )}
    </div>
  )
}
