import { useCallback, useEffect, useRef, useState } from 'react'
import type { EpicPoem } from '@shared/epic'
import {
  buildLinkBoard,
  isLinkAdj,
  linkColorOf,
  solutionStartCell,
  usesOnlyLineCells,
  type LinkBoardData
} from '../../lib/epics/linkGrid'
import { poemAsset } from '../../lib/epics/poetryAssets'
import {
  playPoemPlaceSound,
  playPoemRetrySound,
  playPoetryAudio,
  stopPoetryAudio
} from '../../lib/sound'
import { PoemPanel } from './PoetryText'

interface LinkBoardGameProps {
  poem: EpicPoem
  stageId?: string
  showPinyin: boolean
  rate: number
  onWin: (stats?: Record<string, number>) => void
  onProgress?: (done: number, total: number) => void
}

interface CellPos {
  x: number
  y: number
  r: number
}

interface SolvedRecord {
  line: number
  cells: number[]
}

/**
 * 故事猫同款「连字游戏」React + Canvas 2D 实现：
 *   - 鼠标拖拽 / 触控滑动经过相邻汉字（8 方向）即可连线成句
 *   - 往回滑一格自动退步；连出完整诗句立即以国风配色锁定并播放音效
 *   - 内置「💡 提示（首字金圈脉冲）」「↺ 重选」「🔀 换排法」与防剧透原文折叠条
 */
export function LinkBoardGame({
  poem,
  stageId,
  showPinyin,
  rate,
  onWin,
  onProgress
}: LinkBoardGameProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  const [board, setBoard] = useState<LinkBoardData | null>(() => buildLinkBoard(poem.lines))
  const [boardSize, setBoardSize] = useState<{ w: number; h: number }>({ w: 420, h: 240 })
  const [solvedCount, setSolvedCount] = useState(0)
  const [hintText, setHintText] = useState('')
  const [completed, setCompleted] = useState(false)
  const [peekOpen, setPeekOpen] = useState(false)

  // 运行时高频交互状态放 ref，避免拖拽时频繁 React 重渲染
  const layoutRef = useRef<Record<number, CellPos>>({})
  const cellSizeRef = useRef(52)
  const chainRef = useRef<number[]>([])
  const pressingRef = useRef(false)
  const pointerRef = useRef<{ x: number; y: number } | null>(null)
  const solvedLinesRef = useRef<number[]>([])
  const solvedCellsRef = useRef<Record<number, number>>({})
  const solvedOrderRef = useRef<SolvedRecord[]>([])
  const shakeSetRef = useRef<Set<number>>(new Set())
  const hintIdRef = useRef<number | null>(null)
  const animPhaseRef = useRef(0)
  const animRafRef = useRef<number | null>(null)
  const mistakesRef = useRef(0)
  const usedHintsRef = useRef(0)
  const winFiredRef = useRef(false)

  const asset = stageId ? poemAsset(stageId) : undefined

  const stopAnim = useCallback(() => {
    if (animRafRef.current != null) {
      cancelAnimationFrame(animRafRef.current)
      animRafRef.current = null
    }
  }, [])

  const drawBoard = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || !board) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    const w = boardSize.w
    const h = boardSize.h
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    const layout = layoutRef.current

    // 1. 已完成诗句的国风色连线
    for (const { line, cells } of solvedOrderRef.current) {
      const color = linkColorOf(line)
      ctx.strokeStyle = color
      ctx.lineWidth = 7
      ctx.globalAlpha = 0.84
      ctx.beginPath()
      cells.forEach((id, idx) => {
        const p = layout[id]
        if (!p) return
        if (idx === 0) ctx.moveTo(p.x, p.y)
        else ctx.lineTo(p.x, p.y)
      })
      ctx.stroke()
    }

    // 2. 当前正在拖拽的金色连线
    const chain = chainRef.current
    if (chain.length > 0) {
      const pts = chain.map((id) => layout[id]).filter(Boolean)
      if (pressingRef.current && pointerRef.current) {
        pts.push({ x: pointerRef.current.x, y: pointerRef.current.y, r: 0 })
      }
      if (pts.length > 0) {
        ctx.strokeStyle = '#b08a3e'
        ctx.lineWidth = 6
        ctx.globalAlpha = 0.9
        ctx.beginPath()
        pts.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y)
          else ctx.lineTo(p.x, p.y)
        })
        ctx.stroke()
      }
    }

    // 3. 绘制所有圆珠汉字
    ctx.globalAlpha = 1
    for (const cell of board.cells) {
      const pt = layout[cell.id]
      if (!pt) continue
      let x = pt.x
      const y = pt.y
      let radius = pt.r
      const solvedLine = solvedCellsRef.current[cell.id]
      const solved = solvedLine != null
      const inChain = chain.includes(cell.id)

      if (shakeSetRef.current.has(cell.id)) {
        x += Math.sin(animPhaseRef.current * 1.4) * 5
      }
      if (inChain) radius *= 1.07

      // 圆珠底色 + 柔和阴影
      ctx.save()
      ctx.shadowColor = 'rgba(122, 95, 63, 0.16)'
      ctx.shadowBlur = 6
      ctx.shadowOffsetY = 2
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fillStyle = solved ? '#fffaf2' : inChain ? '#ffffff' : '#fffdf6'
      ctx.fill()
      ctx.restore()

      if (solved) {
        const color = linkColorOf(solvedLine)
        ctx.globalAlpha = 0.16
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(x, y, radius + 3, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = 1
        ctx.strokeStyle = color
        ctx.lineWidth = 2.6
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.stroke()
      } else if (inChain) {
        ctx.strokeStyle = '#b08a3e'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.stroke()
      } else {
        ctx.strokeStyle = 'rgba(166, 58, 43, 0.18)'
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.stroke()
      }

      // 提示首字的脉冲金环
      if (hintIdRef.current === cell.id) {
        ctx.strokeStyle = `rgba(176, 138, 62, ${0.32 + 0.35 * Math.abs(Math.sin(animPhaseRef.current * 0.4))})`
        ctx.lineWidth = 5
        ctx.beginPath()
        ctx.arc(x, y, radius + 4, 0, Math.PI * 2)
        ctx.stroke()
      }

      // 汉字本体
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = solved ? linkColorOf(solvedLine) : '#2b2620'
      ctx.font = `${solved || inChain ? '700 ' : '600 '}${Math.round(radius * 0.96)}px "Songti SC", "STSong", "Noto Serif SC", serif`
      ctx.fillText(cell.char, x, y + radius * 0.04)
    }
  }, [board, boardSize])

  const startAnimLoop = useCallback(() => {
    if (animRafRef.current != null) return
    const tick = () => {
      animPhaseRef.current += 0.28
      drawBoard()
      if (shakeSetRef.current.size > 0 || hintIdRef.current != null) {
        animRafRef.current = requestAnimationFrame(tick)
      } else {
        animRafRef.current = null
      }
    }
    animRafRef.current = requestAnimationFrame(tick)
  }, [drawBoard])

  // 计算响应式网格坐标
  const computeLayout = useCallback(() => {
    if (!board || !wrapRef.current) return
    const width = Math.max(260, Math.min(540, wrapRef.current.clientWidth - 16))
    const gap = board.C >= 7 ? 7 : 9
    const maxCell = 62
    const cell = Math.min(maxCell, Math.floor((width - (board.C - 1) * gap) / board.C))
    const totalW = board.C * cell + (board.C - 1) * gap
    const totalH = board.R * cell + (board.R - 1) * gap
    const insetX = Math.max(8, (width - totalW) / 2)
    const padY = 10

    const nextLayout: Record<number, CellPos> = {}
    for (const c of board.cells) {
      nextLayout[c.id] = {
        x: insetX + c.c * (cell + gap) + cell / 2,
        y: padY + c.r * (cell + gap) + cell / 2,
        r: cell / 2
      }
    }
    cellSizeRef.current = cell
    layoutRef.current = nextLayout
    setBoardSize({ w: Math.round(width), h: Math.round(totalH + padY * 2) })
  }, [board])

  useEffect(() => {
    computeLayout()
    const onResize = () => computeLayout()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [computeLayout])

  useEffect(() => {
    drawBoard()
  }, [drawBoard])

  useEffect(() => {
    return () => {
      stopAnim()
      stopPoetryAudio()
    }
  }, [stopAnim])

  useEffect(() => {
    onProgress?.(solvedCount, board?.L ?? 0)
  }, [solvedCount, board, onProgress])

  const resetBoard = useCallback(
    (reshuffle: boolean, msg = '') => {
      stopAnim()
      chainRef.current = []
      pressingRef.current = false
      pointerRef.current = null
      solvedLinesRef.current = []
      solvedCellsRef.current = {}
      solvedOrderRef.current = []
      shakeSetRef.current = new Set()
      hintIdRef.current = null
      mistakesRef.current = 0
      usedHintsRef.current = 0
      winFiredRef.current = false
      setSolvedCount(0)
      setCompleted(false)
      setHintText(msg)
      if (reshuffle) {
        setBoard(buildLinkBoard(poem.lines))
      } else {
        drawBoard()
      }
    },
    [poem.lines, stopAnim, drawBoard]
  )

  const triggerShake = useCallback(
    (ids: number[]) => {
      ids.forEach((id) => shakeSetRef.current.add(id))
      startAnimLoop()
      window.setTimeout(() => {
        ids.forEach((id) => shakeSetRef.current.delete(id))
        drawBoard()
      }, 420)
    },
    [startAnimLoop, drawBoard]
  )

  const tryValidate = useCallback(() => {
    if (!board || chainRef.current.length === 0) return
    const sequence = chainRef.current.map((id) => board.byId[id].char).join('')

    for (let lineIdx = 0; lineIdx < board.L; lineIdx += 1) {
      if (solvedLinesRef.current.includes(lineIdx)) continue
      if (board.lines[lineIdx] !== sequence) continue

      const ids = chainRef.current.slice()
      if (!usesOnlyLineCells(board, lineIdx, ids)) {
        chainRef.current = []
        triggerShake(ids)
        playPoemRetrySound()
        setHintText('诗句对啦，但借用了其他句的字，换一条相邻路线试试～')
        drawBoard()
        return
      }

      chainRef.current = []
      pressingRef.current = false
      pointerRef.current = null
      hintIdRef.current = null
      solvedLinesRef.current.push(lineIdx)
      ids.forEach((id) => {
        solvedCellsRef.current[id] = lineIdx
      })
      solvedOrderRef.current.push({ line: lineIdx, cells: ids })

      const count = solvedLinesRef.current.length
      setSolvedCount(count)
      setHintText(`✨ 连对了「${poem.lines[lineIdx] ?? board.lines[lineIdx]}」`)
      drawBoard()
      playPoemPlaceSound()

      // 连对一句时轻读该句（若有逐句真人音频）
      const lineAudioUrl = asset?.lineAudio?.[lineIdx]
      if (lineAudioUrl) {
        void playPoetryAudio(lineAudioUrl, { rate })
      }

      if (count === board.L && !winFiredRef.current) {
        winFiredRef.current = true
        setCompleted(true)
        window.setTimeout(() => {
          onWin({
            linked: count,
            mistakes: mistakesRef.current,
            usedHints: usedHintsRef.current
          })
        }, 420)
      }
      return
    }
  }, [board, poem.lines, asset, rate, triggerShake, drawBoard, onWin])

  const hitTest = useCallback((px: number, py: number): number | null => {
    const r = cellSizeRef.current * 0.48
    for (const [idStr, pos] of Object.entries(layoutRef.current)) {
      if (Math.hypot(px - pos.x, py - pos.y) <= r) {
        return Number(idStr)
      }
    }
    return null
  }, [])

  const getRelativePoint = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    return { x: clientX - rect.left, y: clientY - rect.top }
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (completed || !board) return
    const pt = getRelativePoint(event.clientX, event.clientY)
    if (!pt) return
    const id = hitTest(pt.x, pt.y)
    if (id == null || solvedCellsRef.current[id] != null) return

    event.currentTarget.setPointerCapture(event.pointerId)
    pressingRef.current = true
    pointerRef.current = pt
    chainRef.current = [id]
    drawBoard()
    tryValidate()
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!pressingRef.current || !board) return
    const pt = getRelativePoint(event.clientX, event.clientY)
    if (!pt) return
    pointerRef.current = pt
    const id = hitTest(pt.x, pt.y)
    if (id != null) {
      const chain = chainRef.current
      if (chain.length > 0 && chain[chain.length - 1] !== id) {
        // 滑回上一格时自动退一步
        if (chain.length >= 2 && chain[chain.length - 2] === id) {
          chain.pop()
        } else if (!chain.includes(id) && solvedCellsRef.current[id] == null) {
          const last = board.byId[chain[chain.length - 1]]
          const next = board.byId[id]
          if (last && next && (!board.isAdj || isLinkAdj(last, next))) {
            chain.push(id)
            tryValidate()
          }
        }
      }
    }
    drawBoard()
  }

  function handlePointerUp() {
    if (!pressingRef.current || !board) return
    pressingRef.current = false
    pointerRef.current = null

    if (chainRef.current.length > 0) {
      const ids = chainRef.current.slice()
      const remainingLens = new Set(
        board.lines.map((line, idx) => (solvedLinesRef.current.includes(idx) ? -1 : line.length))
      )
      chainRef.current = []
      if (remainingLens.has(ids.length)) {
        mistakesRef.current += 1
        triggerShake(ids)
        playPoemRetrySound()
        setHintText('不是这一句哦，再想想～')
      }
    }
    drawBoard()
  }

  function handleHint() {
    if (!board || completed) return
    const nextIdx = Array.from({ length: board.L }, (_, i) => i).find(
      (i) => !solvedLinesRef.current.includes(i)
    )
    if (nextIdx == null) return
    const startCell = solutionStartCell(board, nextIdx)
    if (!startCell) return
    usedHintsRef.current += 1
    hintIdRef.current = startCell.id
    setHintText(`💡 试试从「${startCell.char}」字开始往旁边滑`)
    startAnimLoop()
    window.setTimeout(() => {
      if (hintIdRef.current === startCell.id) {
        hintIdRef.current = null
        drawBoard()
      }
    }, 3200)
  }

  if (!board) {
    return <p className="game-footnote">这首诗暂时无法生成连字棋盘。</p>
  }

  const pct = Math.round((solvedCount / board.L) * 100)

  return (
    <div className="game game-link-board" data-testid="game-link-board">
      <div className="lb-head">
        <span className="lb-label">按住并滑过相邻汉字，把完整诗句连起来</span>
        <span className="lb-count">
          {solvedCount} / {board.L} 句
        </span>
      </div>

      <div className="lb-progress" aria-hidden="true">
        <div className="lb-progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="lb-board-wrap" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          className={`lb-canvas${completed ? ' is-completed' : ''}`}
          style={{ width: `${boardSize.w}px`, height: `${boardSize.h}px` }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
      </div>

      <p className="lb-hint" aria-live="polite">
        {hintText || '鼠标按住第一个字拖动到相邻的字（上下左右或斜角均可），往回拖可退步'}
      </p>

      {!completed ? (
        <div className="lb-controls">
          <button type="button" className="btn ghost small" onClick={handleHint}>
            💡 提示首字
          </button>
          <button type="button" className="btn ghost small" onClick={() => resetBoard(false, '已清空，重新来过～')}>
            ↺ 重选
          </button>
          <button type="button" className="btn ghost small" onClick={() => resetBoard(true, '已重新排布棋盘～')}>
            🔀 换排法
          </button>
        </div>
      ) : (
        <div className="lb-complete">
          <span className="lb-complete-mark">✓</span>
          <span>诗句都连起来啦！</span>
        </div>
      )}

      <div className="poem-peek-wrap">
        <button
          type="button"
          className="btn ghost small poem-peek-btn"
          onClick={() => setPeekOpen((v) => !v)}
          aria-expanded={peekOpen}
        >
          {peekOpen ? '🙈 收起原文' : '📜 偷看一眼原文'}
        </button>
        {peekOpen ? (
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
    </div>
  )
}
