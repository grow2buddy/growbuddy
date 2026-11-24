import { useEffect, useMemo, useState } from 'react'
import type { EpicStarMap } from '@shared/epic'
import { playEpicPlaceSound, playEpicRetrySound, playEpicSuccessSound } from '../../lib/sound'
import type { EpicGameProps } from './games'

interface WireNode {
  id: string
  label: string
  emoji?: string
}

interface WirePort {
  id: string
  node: string
  label: string
}

/** 流程连线：把「是 / 不是」接到正确的出口，全部接通即通过 */
function WireFlowGame({ spec, onWin, onProgress }: EpicGameProps) {
  const nodes = useMemo(() => (spec.data.nodes ?? []) as WireNode[], [spec.data.nodes])
  const ports = useMemo(() => (spec.data.ports ?? []) as WirePort[], [spec.data.ports])
  const wires = useMemo(() => (spec.data.wires ?? []) as [string, string][], [spec.data.wires])
  const snippet = useMemo(
    () => (Array.isArray(spec.data.codeSnippet) ? (spec.data.codeSnippet as string[]) : []),
    [spec.data.codeSnippet]
  )
  const [links, setLinks] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [shake, setShake] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [won, setWon] = useState(false)

  const start = nodes.find((node) => !ports.some((port) => port.node === node.id) && /出发/.test(node.label))
  const targets = nodes.filter(
    (node) => !ports.some((port) => port.node === node.id) && node.id !== start?.id
  )
  const sourceIds = new Set(ports.map((port) => port.node))

  const correctCount = wires.filter(([portId, nodeId]) => links[portId] === nodeId).length

  useEffect(() => {
    onProgress?.(correctCount, wires.length)
    if (wires.length > 0 && correctCount === wires.length && !won) {
      setWon(true)
      playEpicSuccessSound()
      onWin({ wires: wires.length })
    }
  }, [correctCount, wires.length, onProgress, onWin, won])

  function connect(node: WireNode) {
    if (!selected) {
      setMessage('先点一下「是」或「不是」的线头。')
      return
    }
    const expected = wires.find(([portId]) => portId === selected)
    if (expected && expected[1] === node.id) {
      setLinks((current) => ({ ...current, [selected]: node.id }))
      setSelected(null)
      setMessage('')
      playEpicPlaceSound()
      return
    }
    playEpicRetrySound()
    setShake(node.id)
    window.setTimeout(() => setShake(null), 420)
    setMessage('这条路接不上，先看看条件问的是什么。')
  }

  return (
    <div className="game game-flow">
      <div className="flow-board">
        <div className="flow-row">
          {nodes
            .filter((node) => sourceIds.has(node.id))
            .map((node) => (
              <div key={node.id} className="flow-node is-condition" data-testid={`flow-node-${node.id}`}>
                <span className="flow-node-label">{node.label}</span>
                <div className="flow-ports">
                  {ports
                    .filter((port) => port.node === node.id)
                    .map((port) => {
                      const connected = links[port.id]
                      return (
                        <button
                          key={port.id}
                          type="button"
                          className={`flow-port${selected === port.id ? ' is-selected' : ''}${
                            connected ? ' is-linked' : ''
                          }`}
                          onClick={() => {
                            setSelected(selected === port.id ? null : port.id)
                            setMessage('')
                          }}
                          data-testid={`flow-port-${port.id}`}
                        >
                          {port.label}
                          {connected ? ` → ${nodes.find((item) => item.id === connected)?.label ?? ''}` : ' · 还没接'}
                        </button>
                      )
                    })}
                </div>
              </div>
            ))}
          {start ? (
            <div className="flow-node is-start">
              <span className="flow-node-label">{start.label}</span>
            </div>
          ) : null}
        </div>
        <div className="flow-arrow" aria-hidden="true">
          ↓
        </div>
        <div className="flow-row flow-targets">
          {targets.map((node) => {
            const incoming = ports.filter((port) => links[port.id] === node.id)
            return (
              <button
                key={node.id}
                type="button"
                className={`flow-node is-target${incoming.length > 0 ? ' is-linked' : ''}${
                  shake === node.id ? ' is-shake' : ''
                }`}
                onClick={() => connect(node)}
                data-testid={`flow-target-${node.id}`}
              >
                <span className="flow-target-emoji" aria-hidden="true">
                  {node.emoji ?? '🚪'}
                </span>
                <span className="flow-node-label">{node.label}</span>
                {incoming.length > 0 ? (
                  <span className="flow-linked-tag">
                    {incoming.map((port) => port.label).join('、')} 接上了
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>
      {snippet.length > 0 ? (
        <pre className="flow-code" data-testid="flow-code">
          {snippet.join('\n')}
        </pre>
      ) : null}
      <p className="game-footnote">
        {message || (selected ? '现在点一下要接过去的那扇门。' : '点线头，再点门，就能把路接通。')}
      </p>
    </div>
  )
}

/** 星座连线：按顺序点亮星点，把散星连成星座 */
function StarLineGame({
  onWin,
  onProgress,
  starMap
}: EpicGameProps & { starMap: EpicStarMap }) {
  const [connected, setConnected] = useState<string[]>([])
  const [shake, setShake] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [won, setWon] = useState(false)
  const pointMap = useMemo(
    () => new Map(starMap.points.map((point) => [point.id, point])),
    [starMap.points]
  )

  useEffect(() => {
    onProgress?.(connected.length, starMap.order.length)
    if (connected.length === starMap.order.length && starMap.order.length > 0 && !won) {
      setWon(true)
      playEpicSuccessSound()
      onWin({ stars: connected.length })
    }
  }, [connected.length, starMap.order.length, onProgress, onWin, won])

  function tap(id: string) {
    if (connected.includes(id)) return
    const expected = starMap.order[connected.length]
    if (id === expected) {
      setConnected((current) => [...current, id])
      setMessage('')
      playEpicPlaceSound()
      return
    }
    playEpicRetrySound()
    setShake(id)
    window.setTimeout(() => setShake(null), 420)
    setMessage(
      connected.length === 0
        ? '先找到最左边勺口的那颗天枢星。'
        : '这颗还接不上，找一找下一颗该连的星。'
    )
  }

  const linked = connected.map((id) => pointMap.get(id)).filter(Boolean)
  const polyline = linked.map((point) => `${point!.x},${point!.y}`).join(' ')
  const startId = starMap.order[0]

  return (
    <div className="game game-flow is-star" data-testid="star-map">
      <div className="star-map-board">
        <svg viewBox="0 0 100 50" className="star-map-svg" role="img" aria-label="星座星图">
          {polyline ? (
            <polyline
              points={polyline}
              fill="none"
              stroke="rgba(159, 196, 255, 0.9)"
              strokeWidth="0.7"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}
          {starMap.points.map((point) => {
            const isLinked = connected.includes(point.id)
            return (
              <g
                key={point.id}
                className={`star-point${isLinked ? ' is-linked' : ''}${
                  shake === point.id ? ' is-shake' : ''
                }`}
                onClick={() => tap(point.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    tap(point.id)
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={
                  isLinked ? `${point.label ?? '星星'}，已连上` : `点亮${point.label ?? '这颗星'}`
                }
                data-testid={`star-point-${point.id}`}
              >
                <circle className="star-hit" cx={point.x} cy={point.y} r={3.6} />
                <circle className="star-glow" cx={point.x} cy={point.y} r={isLinked ? 4 : 3} />
                <circle className="star-core" cx={point.x} cy={point.y} r={isLinked ? 2 : 1.5} />
                {(isLinked || point.id === startId) && point.label ? (
                  <text
                    x={point.x}
                    y={point.y - 3.4}
                    className={`star-point-label${isLinked ? '' : ' is-hint'}`}
                  >
                    {point.label}
                  </text>
                ) : null}
              </g>
            )
          })}
        </svg>
      </div>
      <p className="game-footnote">
        {message || (connected.length === 0 ? '从勺口的天枢星开始，一颗一颗点下去。' : `已经连上 ${connected.length} / ${starMap.order.length} 颗星`)}
      </p>
      <div className="star-map-actions">
        <button
          type="button"
          className="btn ghost small"
          onClick={() => {
            setConnected([])
            setMessage('')
          }}
          disabled={connected.length === 0}
        >
          重新连线
        </button>
      </div>
      {starMap.fact ? <p className="star-map-fact">{starMap.fact}</p> : null}
    </div>
  )
}

export function FlowWireGame(props: EpicGameProps) {
  const starMap = props.spec.data.starMap
  if (starMap) return <StarLineGame {...props} starMap={starMap} />
  return <WireFlowGame {...props} />
}