import { useEffect, useMemo, useRef, useState } from 'react'
import type { EpicTypingData, EpicTypingItem } from '@shared/epic'
import { playEpicPlaceSound, playEpicRetrySound, playEpicSuccessSound } from '../../lib/sound'
import type { EpicGameProps } from './games'

/**
 * 速度环（第 7 章）：全稿唯一有计时的地方。
 *
 * 四种节奏共用一块环形跑道：
 * - clock：60 秒，打对 15 个词就过（慢了也只是这一轮结束，可以原地再来）
 * - combo：不限时，一口气连对 20 个；打错连击归零，进度留
 * - clean：不限时，30 个词里错不超过 3 次
 * - relay：同一台电脑，前 30 秒一个人、后 30 秒换人，两个人合起来够数就行
 *
 * 关键取舍：计时只决定「这一轮什么时候结束」，不决定关卡是否完成。
 * 所以限时关到点没够数时，给的是「再来一轮」，不是「失败」。
 *
 * 键盘约束与 TypingGame 一致：不用 <input>，用 tabIndex 的 div 自己收 keydown，
 * 光标真值放 ref，连打时不会被上一次渲染的旧位置骗到。
 */
export function DuetGame({ spec, onWin, onProgress }: EpicGameProps) {
  const typing: EpicTypingData | undefined = spec.data.typing
  const items = typing?.items ?? []
  const duet = typing?.duet
  const mode = duet?.mode ?? 'clock'
  const goal = duet?.goal ?? items.length
  const comboGoal = duet?.combo ?? goal
  const totalMs = (duet?.seconds ?? 0) * 1000
  const isRelay = mode === 'relay'
  const swapAt = (duet?.swapAt ?? Math.round((duet?.seconds ?? 60) / 2)) * 1000
  const hasClock = mode === 'clock' || isRelay

  const [phase, setPhase] = useState<'ready' | 'run' | 'break' | 'over'>('ready')
  const [wordIndex, setWordIndex] = useState(0)
  const [charIndex, setCharIndex] = useState(0)
  const cursorRef = useRef({ word: 0, char: 0 })
  const [correct, setCorrect] = useState(0)
  const [miss, setMiss] = useState(0)
  const [combo, setCombo] = useState(0)
  const [bestCombo, setBestCombo] = useState(0)
  const [leftMs, setLeftMs] = useState(totalMs)
  const [player, setPlayer] = useState(0)
  const [wrong, setWrong] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const [outcome, setOutcome] = useState<'win' | 'short' | null>(null)
  const finished = useRef(false)
  const boxRef = useRef<HTMLDivElement | null>(null)

  const current: EpicTypingItem | undefined = items[wordIndex % Math.max(1, items.length)]
  const text = current?.text ?? ''
  const targetChar = text[charIndex] ?? ''
  const nextWords = useMemo(() => {
    if (items.length === 0) return []
    return [1, 2].map((step) => items[(wordIndex + step) % items.length])
  }, [items, wordIndex])

  useEffect(() => {
    onProgress?.(Math.min(correct, goal), goal)
  }, [correct, goal, onProgress])

  function winNow(count = correct, comboValue = bestCombo) {
    if (finished.current) return
    finished.current = true
    setOutcome('win')
    setPhase('over')
    playEpicSuccessSound()
    const seconds = Math.round((totalMs - leftMs) / 1000)
    onWin({
      words: count,
      typed: count,
      mistakes: miss,
      combo: comboValue,
      seconds,
      players: isRelay ? 2 : 1
    })
  }

  function shortNow() {
    setOutcome('short')
    setPhase('over')
    playEpicRetrySound()
  }

  // 倒计时：只有 run 阶段在走，换手中途暂停
  useEffect(() => {
    if (phase !== 'run' || !hasClock) return
    const timer = window.setInterval(() => {
      setLeftMs((prev) => Math.max(0, prev - 200))
    }, 200)
    return () => window.clearInterval(timer)
  }, [phase, hasClock])

  // 接力：跑到一半把键盘交给下一个人
  useEffect(() => {
    if (!isRelay || phase !== 'run') return
    if (player === 0 && totalMs - leftMs >= swapAt) {
      setPhase('break')
      setPlayer(1)
    }
  }, [isRelay, phase, player, totalMs, leftMs, swapAt])

  // 时间到：够数就收星，不够就再来一轮（不是失败）
  useEffect(() => {
    if (!hasClock || phase !== 'run' || leftMs > 0) return
    if (correct >= goal) winNow()
    else shortNow()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasClock, phase, leftMs, correct, goal])

  function reset(keepPlayer = false) {
    cursorRef.current = { word: 0, char: 0 }
    setWordIndex(0)
    setCharIndex(0)
    setCorrect(0)
    setMiss(0)
    setCombo(0)
    setBestCombo(0)
    setLeftMs(totalMs)
    setOutcome(null)
    setPhase('run')
    if (!keepPlayer) setPlayer(0)
    finished.current = false
    window.setTimeout(() => boxRef.current?.focus(), 0)
  }

  function nextWord() {
    const nextCorrect = correct + 1
    const nextCombo = combo + 1
    setCorrect(nextCorrect)
    setCombo(nextCombo)
    setBestCombo((prev) => Math.max(prev, nextCombo))
    cursorRef.current = { word: (cursorRef.current.word + 1) % Math.max(1, items.length), char: 0 }
    setWordIndex(cursorRef.current.word)
    setCharIndex(0)

    // 这里不能用 correct / combo：setState 还没落地，直接传刚算出来的值
    if (mode === 'combo' && nextCombo >= comboGoal) winNow(nextCorrect, nextCombo)
    else if (mode === 'clean' && nextCorrect >= items.length) {
      if (miss <= (duet?.maxMiss ?? 3)) winNow(nextCorrect, nextCombo)
      else shortNow()
    } else if (mode === 'clock' && nextCorrect >= goal) winNow(nextCorrect, nextCombo)
  }

  function handleKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (phase !== 'run' || event.nativeEvent.isComposing) return
    const key = event.key
    if (key.length !== 1) {
      if (key === 'Escape') return
      return
    }
    event.preventDefault()
    if (key === targetChar) {
      playEpicPlaceSound()
      if (charIndex + 1 >= text.length) {
        nextWord()
      } else {
        cursorRef.current = { word: cursorRef.current.word, char: cursorRef.current.char + 1 }
        setCharIndex(cursorRef.current.char)
      }
      return
    }
    playEpicRetrySound()
    setMiss((prev) => prev + 1)
    setCombo(0)
    setWrong(targetChar)
    window.setTimeout(() => setWrong(null), 380)
    if (mode === 'combo') {
      // 连击断了但进度留：这个词还在原地，重新打一遍就好
    }
  }

  if (!typing || !duet || items.length === 0) {
    return (
      <div className="game game-unsupported">
        <p>这一关还没有装好题目。</p>
      </div>
    )
  }

  const ratio = hasClock ? 1 - leftMs / Math.max(1, totalMs) : Math.min(1, combo / comboGoal)
  const secondsLeft = Math.ceil(leftMs / 1000)
  const modeLabel =
    mode === 'clock' ? '限时' : mode === 'combo' ? '连击' : mode === 'clean' ? '零错' : '接力'

  return (
    <div
      className={`game game-duet is-${mode}${focused ? ' is-focused' : ''}${outcome ? ` is-${outcome}` : ''}`}
      data-testid="duet-game"
      data-mode={mode}
    >
      <div className="duet-head">
        <span className="duet-badge">{modeLabel}</span>
        <span className="duet-count" data-testid="duet-count">
          打对 {correct} / {goal} 个词
        </span>
        <span className="duet-miss" data-testid="duet-miss">
          错 {miss} 次
        </span>
        {hasClock ? (
          <span className="duet-clock" data-testid="duet-clock">
            ⏱ {secondsLeft}s
          </span>
        ) : (
          <span className="duet-combo" data-testid="duet-combo">
            连击 {combo} / {comboGoal}
          </span>
        )}
      </div>

      <div className="duet-ring-wrap">
        <div
          className="duet-ring"
          data-testid="duet-ring"
          style={{ ['--ratio' as string]: `${Math.round(ratio * 360)}deg` }}
          aria-hidden="true"
        >
          <span className="duet-ring-inner">
            {hasClock ? (
              <>
                <b>{secondsLeft}</b>
                <em>秒</em>
              </>
            ) : (
              <>
                <b>{combo}</b>
                <em>连击</em>
              </>
            )}
          </span>
        </div>
        {isRelay ? (
          <p className="duet-player">
            现在第 <b>{player + 1}</b> 棒 · {player === 0 ? '哥哥' : '弟弟'}
          </p>
        ) : (
          <p className="duet-player">{hasClock ? '节拍稳一点，比快更管用' : '错了也不清零进度'}</p>
        )}
      </div>

      <div
        className="duet-board"
        ref={boxRef}
        tabIndex={0}
        role="application"
        aria-label="速度环打字区"
        onKeyDown={handleKey}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onMouseDown={(event) => {
          event.preventDefault()
          boxRef.current?.focus()
        }}
      >
        <div className="duet-word" data-testid="duet-word">
          {[...text].map((char, cell) => (
            <i
              key={`${char}-${cell}`}
              className={`duet-cell${cell < charIndex ? ' is-typed' : ''}${
                cell === charIndex ? ' is-cursor' : ''
              }${cell === charIndex && wrong === char ? ' is-wrong' : ''}`}
            >
              {char}
            </i>
          ))}
        </div>
        <div className="duet-queue" aria-hidden="true">
          {nextWords.map((item, index) => (
            <span key={`${item.text}-${index}`} className="duet-next">
              {item.text}
            </span>
          ))}
        </div>

        {phase === 'ready' ? (
          <div className="duet-mask">
            <strong>准备好了就开始</strong>
            <p>
              {mode === 'clock'
                ? `${duet.seconds ?? 60} 秒里打对 ${goal} 个词，慢一点也能过。`
                : mode === 'combo'
                  ? `一口气连对 ${comboGoal} 个词，错一次连击从头数，但进度留着。`
                  : mode === 'clean'
                    ? `打 ${items.length} 个词，错不超过 ${duet.maxMiss ?? 3} 次。`
                    : `两个人各 ${Math.round((duet.seconds ?? 60) / 2)} 秒，合起来打对 ${goal} 个词。`}
            </p>
            <button
              type="button"
              className="btn primary"
              data-testid="duet-start"
              onClick={() => {
                reset()
              }}
            >
              开始跑
            </button>
          </div>
        ) : null}

        {phase === 'break' ? (
          <div className="duet-mask">
            <strong>换手！</strong>
            <p>把键盘交给下一个人，别抢跑。</p>
            <button
              type="button"
              className="btn primary"
              data-testid="duet-swap"
              onClick={() => {
                setPhase('run')
                boxRef.current?.focus()
              }}
            >
              我坐好了
            </button>
          </div>
        ) : null}

        {phase === 'over' && outcome === 'short' ? (
          <div className="duet-mask" data-testid="duet-short">
            <strong>
              这一轮打对 {correct} 个，差 {Math.max(0, goal - correct)} 个
            </strong>
            <p>计时只是 ring 一圈，不算你不及格。歇一口再跑一轮。</p>
            <button type="button" className="btn primary" data-testid="duet-retry" onClick={() => reset()}>
              再来一轮
            </button>
          </div>
        ) : null}
      </div>

      <p className="game-footnote">
        {phase === 'run'
          ? mode === 'combo'
            ? '打错就重新打这个词，连击归零但进度不会掉。'
            : mode === 'clean'
              ? '手稳比手快重要：错了继续，只要不超过限额。'
              : '到点这一轮就结束，够数就亮星。'
          : '先点一下跑道，键盘才会听你的。'}
      </p>
    </div>
  )
}
