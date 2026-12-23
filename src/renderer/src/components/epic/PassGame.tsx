import { useCallback, useRef, useState } from 'react'
import type { EpicTypingData } from '@shared/epic'
import { playEpicPlaceSound, playEpicRetrySound } from '../../lib/sound'
import type { EpicGameProps } from './games'

/**
 * 给爸妈出题（支线）：全稿唯一的「反向」玩法。
 *
 * 顺序反过来：孩子先当出题人，从题池里勾几道，再把屏幕递给家人打。
 * 判分仍然由电脑做（打错就抖一下），孩子负责看、负责催、负责笑——
 * 家长不会觉得自己被排除在外，也不会因为「不会打」而卡住孩子。
 *
 * 两段：
 * 1. pick   勾题：题池 12 个词，勾够 pick 个才能出题
 * 2. run    家长打：屏幕换成大字，一次一个词，打完自动换下一个
 */

const WHO = [
  { id: 'dad', label: '爸爸' },
  { id: 'mom', label: '妈妈' }
] as const

function typingOf(spec: EpicGameProps['spec']): EpicTypingData | null {
  const typing = spec.data.typing
  if (!typing || !Array.isArray(typing.items) || typing.items.length === 0) return null
  return typing
}

export function PassGame({ spec, onWin, onProgress }: EpicGameProps) {
  const typing = typingOf(spec)
  const pool = typing?.items ?? []
  const pick = Math.min(typing?.pass?.pick ?? 6, pool.length)

  const [phase, setPhase] = useState<'pick' | 'run'>('pick')
  const [who, setWho] = useState<'dad' | 'mom'>('dad')
  const [chosen, setChosen] = useState<number[]>([])
  const [cursor, setCursor] = useState({ item: 0, char: 0 })
  const cursorRef = useRef({ item: 0, char: 0 })
  const [mistakes, setMistakes] = useState(0)
  const [wrongChar, setWrongChar] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const finished = useRef(false)

  /** 出题时按勾选顺序排，家长拿到的顺序就是孩子安排的顺序 */
  const quiz = chosen.map((index) => pool[index]!).filter(Boolean)
  const current = quiz[cursor.item]
  const whoLabel = WHO.find((item) => item.id === who)!.label

  const toggle = useCallback((index: number) => {
    setChosen((list) => {
      if (list.includes(index)) return list.filter((one) => one !== index)
      if (list.length >= pick) return list
      return [...list, index]
    })
  }, [pick])

  function start() {
    if (chosen.length < pick) return
    setPhase('run')
    window.setTimeout(() => boxRef.current?.focus(), 60)
  }

  function handleKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (phase !== 'run' || !current) return
    if (event.nativeEvent.isComposing) return
    const key = event.key
    if (key.length !== 1 && key !== 'Backspace') return
    event.preventDefault()
    const live = cursorRef.current
    const text = quiz[live.item]?.text ?? ''
    if (key === 'Backspace') {
      const char = Math.max(0, live.char - 1)
      cursorRef.current = { item: live.item, char }
      setCursor({ ...cursorRef.current })
      return
    }
    const target = text[live.char] ?? ''
    if (!target) return
    if (key === target) {
      playEpicPlaceSound()
      const next =
        live.char + 1 >= text.length
          ? { item: live.item + 1, char: 0 }
          : { item: live.item, char: live.char + 1 }
      cursorRef.current = next
      setCursor({ ...next })
      onProgress?.(next.item, quiz.length)
      if (next.item >= quiz.length && !finished.current) {
        finished.current = true
        const typed = quiz.reduce((sum, item) => sum + item.text.length, 0)
        onWin({
          typed,
          mistakes,
          accuracy: Math.round((100 * typed) / Math.max(1, typed + mistakes)),
          wpm: 0,
          items: quiz.length
        })
      }
      return
    }
    playEpicRetrySound()
    setMistakes((n) => n + 1)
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
    <div className="game game-pass" data-testid="pass-game" data-phase={phase}>
      {phase === 'pick' ? (
        <div className="pass-pick" data-testid="pass-pick">
          <p className="pass-lead">
            你来出题。从下面挑 <b>{pick}</b> 个词，交给{whoLabel}打——他打错一个，你就笑他一下。
          </p>

          <div className="pass-who">
            {WHO.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pass-who-btn${who === item.id ? ' is-active' : ''}`}
                onClick={() => setWho(item.id)}
                data-testid={`pass-who-${item.id}`}
              >
                {item.label}
              </button>
            ))}
            <span className="pass-need" data-testid="pass-need">
              已挑 {chosen.length} / {pick}
            </span>
          </div>

          <div className="pass-pool">
            {pool.map((item, index) => (
              <button
                key={`${item.text}-${index}`}
                type="button"
                className={`pass-chip${chosen.includes(index) ? ' is-picked' : ''}`}
                onClick={() => toggle(index)}
                data-testid={`pass-chip-${index}`}
                aria-pressed={chosen.includes(index)}
              >
                <b>{item.text}</b>
                {item.label ? <em>{item.label}</em> : null}
              </button>
            ))}
          </div>

          <div className="pass-actions">
            <button
              type="button"
              className="btn primary"
              disabled={chosen.length < pick}
              onClick={start}
              data-testid="pass-go"
            >
              {chosen.length < pick ? `还差 ${pick - chosen.length} 个` : `交给${whoLabel}打`}
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`pass-run${focused ? ' is-focused' : ''}`}
          ref={boxRef}
          tabIndex={0}
          role="application"
          aria-label="出题区：点一下把屏幕交给家人"
          onKeyDown={handleKey}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onMouseDown={(event) => {
            event.preventDefault()
            boxRef.current?.focus()
          }}
          data-testid="pass-run"
        >
          <div className="pass-head">
            <span className="pass-who-tag">轮到{whoLabel}了</span>
            <span className="pass-count" data-testid="pass-count">
              第 {Math.min(cursor.item + 1, quiz.length)} / {quiz.length} 个
            </span>
            <span className="pass-miss">打错 {mistakes} 次</span>
          </div>

          {!focused && current ? (
            <div className="typing-focus-mask" aria-hidden="true">
              👆 点一下这里，把键盘交给{whoLabel}
            </div>
          ) : null}

          <div className="pass-word" data-testid="pass-word">
            {[...(current?.text ?? '')].map((char, cell) => (
              <i
                key={`${char}-${cell}`}
                className={
                  cell < cursor.char
                    ? 'is-typed'
                    : cell === cursor.char
                      ? wrongChar === char
                        ? 'is-cursor is-wrong'
                        : 'is-cursor'
                      : ''
                }
              >
                {char}
              </i>
            ))}
          </div>
          {current?.label ? <p className="pass-meaning">{current.label}</p> : null}

          <p className="pass-aside">
            孩子当裁判：打对了喊一声「过」，打错了不许提醒。
          </p>
        </div>
      )}

      <p className="game-footnote">
        {phase === 'pick'
          ? '这一关不考你打字，考你会不会出题：挑难的还是挑简单的，你说了算。'
          : '这一关的成绩记在家人身上，你只管当裁判。'}
      </p>
    </div>
  )
}
