/**
 * 连字棋盘纯逻辑（参考「故事猫」miniprogram/utils/grid.js 移植）：
 *   - O(N) 随机蛇形哈密顿路径，保证每句诗在 8 方向（王步）内严格相邻连通
 *   - 自动去除标点符号，仅保留汉字参与连字
 *   - 超过 48 字或 8 句的长篇诗词自动截取前 4 句核心诗句，保证桌面/平板格大清晰
 */

export interface LinkCell {
  id: number
  r: number
  c: number
  char: string
  line: number
}

export interface LinkBoardData {
  lines: string[]
  cells: LinkCell[]
  byId: Record<number, LinkCell>
  R: number
  C: number
  isAdj: boolean
  L: number
  N: number
  lineLens: number[]
  solutionByLine: Record<number, number[]>
}

/** 去除标点与空白，仅保留汉字（兼容少量非标点字符） */
export function stripPoemLine(line: string): string {
  return line.replace(/[\s，。、？！；：“”‘’（）()《》·,.;:!?'"\-—…]/g, '')
}

/** 为连字棋盘挑选合适的诗句集合（长诗截取前 4 句避免格子过小） */
export function selectLinkLines(rawLines: string[]): string[] {
  const cleaned = rawLines.map(stripPoemLine).filter((line) => line.length > 0)
  const totalChars = cleaned.reduce((sum, line) => sum + line.length, 0)
  if (cleaned.length > 8 || totalChars > 48) {
    return cleaned.slice(0, 4)
  }
  return cleaned
}

export function planGrid(N: number, lineLens: number[] = []): { R: number; C: number; isAdj: boolean } {
  if (N === 28) {
    return { R: 4, C: 7, isAdj: true }
  }
  if (N === 20) {
    return { R: 4, C: 5, isAdj: true }
  }
  let best: { rows: number; cols: number; score: number } | null = null
  for (let cols = 4; cols <= 10; cols += 1) {
    const rows = Math.ceil(N / cols)
    if (rows < 3) continue
    const wholeLineRows = lineLens.filter((length) => length === cols).length
    const empty = rows * cols - N
    const score =
      wholeLineRows * 100 +
      Math.max(0, rows - 5) * 20 +
      Math.abs(rows - 5) * 2 +
      empty * 0.5 +
      Math.abs(cols - Math.sqrt(N))
    if (!best || score < best.score) best = { rows, cols, score }
  }
  return best
    ? { R: best.rows, C: best.cols, isAdj: true }
    : { R: Math.max(1, Math.ceil(N / 4)), C: Math.min(4, Math.max(1, N)), isAdj: true }
}

function hamiltonian(R: number, C: number, N: number, acrossColumns: boolean): [number, number][] {
  const path: [number, number][] = []
  if (acrossColumns) {
    for (let c = 0; c < C; c += 1) {
      for (let offset = 0; offset < R; offset += 1) {
        path.push([c % 2 ? R - 1 - offset : offset, c])
      }
    }
  } else {
    const startRight = R % 2 === 0 && N % C !== 0
    for (let r = 0; r < R; r += 1) {
      const width = r === R - 1 ? N - r * C : C
      const rightToLeft = (r % 2 === 0) === startRight
      for (let offset = 0; offset < width; offset += 1) {
        const c = rightToLeft ? width - 1 - offset : offset
        path.push([r, c])
      }
    }
  }
  const flipRows = Math.random() < 0.5
  const flipColumns = Math.random() < 0.5
  const transformed: [number, number][] = path.map(([r, c]) => [
    flipRows ? R - 1 - r : r,
    flipColumns ? C - 1 - c : c
  ])
  if (Math.random() < 0.5) transformed.reverse()
  return transformed
}

function shuffleArr<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

/** 生成一首诗的连字棋盘 */
export function buildLinkBoard(rawLines: string[]): LinkBoardData | null {
  const lines = selectLinkLines(rawLines)
  if (lines.length === 0) return null

  const L = lines.length
  const lineLens = lines.map((line) => line.length)
  const N = lineLens.reduce((a, b) => a + b, 0)
  const { R, C, isAdj } = planGrid(N, lineLens)

  const cells: LinkCell[] = []
  const byId: Record<number, LinkCell> = {}
  const solutionByLine: Record<number, number[]> = {}

  const path = hamiltonian(R, C, N, N === R * C && lineLens.every((length) => length === C))
  const assign = shuffleArr(Array.from({ length: L }, (_, i) => i))
  let pos = 0
  for (let s = 0; s < L; s += 1) {
    const li = assign[s]
    const len = lineLens[li]
    const seg = path.slice(pos, pos + len)
    pos += len
    const chars = lines[li].split('')
    solutionByLine[li] = []
    seg.forEach(([r, c], k) => {
      const id = r * C + c
      const cell: LinkCell = { id, r, c, char: chars[k], line: li }
      cells.push(cell)
      byId[id] = cell
      solutionByLine[li].push(id)
    })
  }

  cells.sort((a, b) => (a.r === b.r ? a.c - b.c : a.r - b.r))
  return { lines, cells, byId, R, C, isAdj, L, N, lineLens, solutionByLine }
}

/** 王步相邻（8 方向） */
export function isLinkAdj(a: LinkCell, b: LinkCell): boolean {
  return Math.abs(a.r - b.r) <= 1 && Math.abs(a.c - b.c) <= 1 && !(a.r === b.r && a.c === b.c)
}

/** 校验所连格子仅属于目标句的分段，避免提前借用后句同字格导致后续无解 */
export function usesOnlyLineCells(board: LinkBoardData, lineIndex: number, ids: number[]): boolean {
  if (!board.isAdj) return true
  if (ids.length !== board.lineLens[lineIndex]) return false
  return ids.every((id) => {
    const cell = board.byId[id]
    return Boolean(cell) && cell.line === lineIndex
  })
}

export function solutionStartCell(board: LinkBoardData, lineIndex: number): LinkCell | null {
  const path = board.solutionByLine[lineIndex]
  return path && path.length > 0 ? (board.byId[path[0]] ?? null) : null
}

/** 国风 8 色板：朱砂/黛青/赭黄/松绿/紫/青/橙/靛 */
export const LINK_PALETTE = [
  '#cf4b53',
  '#2f7da6',
  '#cf9436',
  '#4f8a5a',
  '#8e5da7',
  '#3a9b8f',
  '#d4654a',
  '#5c70a0'
] as const

export function linkColorOf(index: number): string {
  return LINK_PALETTE[((index % 8) + 8) % 8]
}
