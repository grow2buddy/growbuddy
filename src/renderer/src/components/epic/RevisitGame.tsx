import { useMemo, useRef, useState } from 'react'
import type { EpicTypingData } from '@shared/epic'
import { playEpicPlaceSound, playEpicRetrySound } from '../../lib/sound'
import type { EpicGameProps } from './games'

/**
 * 错字回访（支线）：只练自己真的按错过的键。
 *
 * 别的关都是「出好题让孩子打」，这一关的题来自孩子自己的历史：
 * `revisitKeys` 是前几次闯关里打错的键，按出现次数排好序传进来。
 * 一次都没错过（或记录还没写进库）时，退回本关 items 里的常用键，不给孩子空屏。
 *
 * 这里刻意不做计时、不做连击：回访的目的是把错的手感改过来，越慢越好。
 */

const FINGER: Record<string, string> = {
  q: '左手小指', w: '左手无名指', e: '左手中指', r: '左手食指', t: '左手食指',
  y: '右手食指', u: '右手食指', i: '右手中指', o: '右手无名指', p: '右手小指',
  a: '左手小指', s: '左手无名指', d: '左手中指', f: '左手食指', g: '左手食指',
  h: '右手食指', j: '右手食指', k: '右手中指', l: '右手无名指', ';': '右手小指',
  z: '左手小指', x: '左手无名指', c: '左手中指', v: '左手食指', b: '左手食指',
  n: '右手食指', m: '右手食指', ',': '右手中指', '.': '右手无名指', '/': '右手小指'
}

function typingOf(spec: EpicGameProps['spec']): EpicTypingData | null {
  const typing = spec.data.typing
  if (!typing || !Array.isArray(typing.items) || typing.items.length === 0) return null
  return typing
}

export function RevisitGame({ spec, revisitKeys, onWin, onProgress, onWrongKeys }: EpicGameProps) {
  const typing = typingOf(spec)
  const fallback = (typing?.items ?? []).map((item) => item.text)
  const { drill, fromHistory } = useMemo(() => {
    const history = (revisitKeys ?? []).map((key) => key.toLowerCase()).filter(Boolean)
    const list: string[] = []
    for (const key of history) {
      if (list.length >= 8) break
      if (!list.includes(key)) list.push(key)
    }
    const usedHistory = list.length > 0
    for (const key of fallback) {
      if (list.length >= 8) break
      if (!list.includes(key)) list.push(key)
    }
    // 每个键打两遍：一遍认位置，一遍认手感
    return { drill: [...list, ...list], fromHistory: usedHistory }
  }, [revisitKeys, fallback])

  const [cursor, setCursor] = useState(0)
  const cursorRef = useRef(0)
  const [mistakes, setMistakes] = useState(0)
  const [wrongChar, setWrongChar] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const wrongSet = useRef(new Set<string>())
  const finished = useRef(false)

  const target = drill[cursor] ?? ''

  function handleKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!target || finished.current) return
    if (event.nativeEvent.isComposing) return
    if (event.key.length !== 1) return
    event.preventDefault()
    if (event.key.toLowerCase() === target) {
      playEpicPlaceSound()
      const next = cursorRef.current + 1
      cursorRef.current = next
      setCursor(next)
      onProgress?.(next, drill.length)
      if (next >= drill.length && !finished.current) {
        finished.current = true
        onWrongKeys?.([...wrongSet.current].slice(0, 20))
        onWin({ typed: drill.length, mistakes, rounds: 2 })
      }
      return
    }
    playEpicRetrySound()
    setMistakes((n) => n + 1)
    wrongSet.current.add(target)
    setWrongChar(target)
    window.setTimeout(() => setWrongChar(null), 460)
  }

  if (!typing) {
    return (
      <div className="game game-unsupported">
        <p>这一关还没有装好题目。</p>
      </div>
    )
  }

  return (
    <div className="game game-revisit" data-testid="revisit-game">
      <div className="revisit-head">
        <span className="revisit-count" data-testid="revisit-count">
          第 {Math.min(cursor + 1, drill.length)} / {drill.length} 次
        </span>
        <span className="revisit-miss">按错 {mistakes} 次</span>
      </div>

      <div
        className={`revisit-board${focused ? ' is-focused' : ''}`}
        ref={boxRef}
        tabIndex={0}
        role="application"
        aria-label="回访区：点一下就能开始"
        onKeyDown={handleKey}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onMouseDown={(event) => {
          event.preventDefault()
          boxRef.current?.focus()
        }}
      >
        {!focused && target ? (
          <div className="typing-focus-mask" aria-hidden="true">
            👆 点一下这里，就能开始打
          </div>
        ) : null}

        <span className={`revisit-key${wrongChar ? ' is-wrong' : ''}`} data-testid="revisit-key">
          {target || '✓'}
        </span>
        <span className="revisit-finger">{FINGER[target] ?? '找一下它在哪'}</span>
        <p className="revisit-note" data-testid="revisit-note">
          {fromHistory
            ? '这几个键是你在前面的关卡里真的按错过的，这次把它们按顺。'
            : '还没攒够错字，先用这排最常错的键热身。'}
        </p>
      </div>

      <div className="revisit-track" aria-hidden="true">
        {drill.slice(0, 16).map((key, index) => (
          <i
            key={`${key}-${index}`}
            className={`revisit-dot${index < cursor ? ' is-done' : ''}${index === cursor ? ' is-current' : ''}`}
          >
            {key}
          </i>
        ))}
      </div>

      <p className="game-footnote">
        这一关不比快：按对一次，那个位置就记牢一点。
      </p>
    </div>
  )
}
