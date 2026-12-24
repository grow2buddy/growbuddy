import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EpicTypingData, EpicTypingItem } from '@shared/epic'
import { playEpicPlaceSound, playEpicRetrySound, speak } from '../../lib/sound'
import { initialOf } from '../../lib/epics/pinyin'
import { FINGER_TONE, KEY_ROWS, fingerLabel, fingerOfChar } from '../../lib/epics/typingKeys'
import type { EpicGameProps } from './games'
import TypingHands from './TypingHands'

/**
 * 打字关：四种呈现器共用一套键盘与判分逻辑。
 *
 * - stack：刻碑。所有词排成一片，打对一个刻出一道亮痕（第 1 章）
 * - stream：词流。词一个一个飘下来，最多 5 个在飞，落到底停在岸边等你（第 2 章、4-6）
 * - call：应答。只给图 / 音 / 中文，卡住按 8s→18s→28s 浮出首字母、长度、释义（第 4 章）
 * - puzzle：四格点亮。打成语首字母，打对一格就亮一个字（第 5 章）
 *
 * 关键约束（设计稿里定的，改之前先想清楚）：
 * 1. 不接输入法——没有 <input>，用一个 tabIndex 的 div 自己维护 buffer，
 *    只认 event.key。这样拼音关不会被候选框接管，也不会出现「打了字没反应」。
 * 2. 用 event.key 而不是 event.code：孩子用青轴、外接键盘、Mac 都可能换布局。
 * 3. 打错不清零、不倒计时：错一次记一次，站位不动，让孩子在原地改。
 */

const INITIALS = [
  'zh', 'ch', 'sh',
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h',
  'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w'
]

const TONE_MARKS: Record<string, number> = {
  'ā': 1, 'á': 2, 'ǎ': 3, 'à': 4,
  'ō': 1, 'ó': 2, 'ǒ': 3, 'ò': 4,
  'ē': 1, 'é': 2, 'ě': 3, 'è': 4,
  'ī': 1, 'í': 2, 'ǐ': 3, 'ì': 4,
  'ū': 1, 'ú': 2, 'ǔ': 3, 'ù': 4,
  'ǖ': 1, 'ǘ': 2, 'ǚ': 3, 'ǜ': 4,
  'ń': 2, 'ň': 3
}

/** 声母段 / 韵母段：内容包可以显式给，没给就按声母表切 */
function splitSyllable(item: EpicTypingItem): { initial: string; final: string } {
  const initial = item.initial ?? INITIALS.find((one) => item.text.startsWith(one)) ?? ''
  const final = item.final ?? item.text.slice(initial.length)
  return { initial, final }
}

/** 从带调拼音里读出第几声，读不出就是 0（轻声或没写） */
function toneOf(pinyin?: string): number {
  if (!pinyin) return 0
  for (const char of pinyin) {
    const tone = TONE_MARKS[char]
    if (tone) return tone
  }
  return 0
}

/**
 * 成语关：把「要打的键」切成一段一段，每段对应一个字，返回每段的字母数。
 * - 带空格的全拼：按空格切，段数必须等于字数
 * - 首字母连打：每段的长度就是那个字声母的长度（zh / ch / sh 是两格）
 */
function segmentLengthsOf(item: EpicTypingItem): number[] {
  const chars = [...(item.solution ?? '')]
  if (chars.length === 0) return []
  if (item.text.includes(' ')) {
    const parts = item.text.split(' ')
    return parts.length === chars.length ? parts.map((part) => part.length) : []
  }
  return chars.map((char) => initialOf(char).length)
}

function typingDataOf(spec: EpicGameProps['spec']): EpicTypingData | null {
  const typing = spec.data.typing
  if (!typing || !Array.isArray(typing.items) || typing.items.length === 0) return null
  return typing
}

export function TypingGame({ spec, rate, onWin, onProgress, onWrongKeys }: EpicGameProps) {
  const typing = typingDataOf(spec)
  const items = typing?.items ?? []
  const mode = typing?.mode ?? 'letters'
  const presenter = typing?.presenter ?? 'stack'
  const isPinyin = mode === 'pinyin'

  const [cursor, setCursor] = useState({ item: 0, char: 0 })
  /**
   * 光标真值放 ref 里：连打十几个键时 React 可能还没重渲染，
   * 用 state 里的旧目标字符去比较会把第二个键误判成打错。
   */
  const cursorRef = useRef({ item: 0, char: 0 })
  const itemIndex = cursor.item
  const charIndex = cursor.char
  const [mistakes, setMistakes] = useState(0)
  /** 零错模式被退回开头的次数 */
  const [restarts, setRestarts] = useState(0)
  const [toneStars, setToneStars] = useState(0)
  const [wrongChar, setWrongChar] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const [stuck, setStuck] = useState(false)
  const [done, setDone] = useState(false)
  /** 提示阶梯走到第几级：0 都没有，1 首字母，2 长度，3 中文释义 */
  const [reveal, setReveal] = useState(0)
  /** 开打前的「听口令找手指」打到第几个；不计错、不写进错键名单 */
  const [warmupDone, setWarmupDone] = useState(0)
  /** 口令按错时按下的那个键，只用来给一句「这个键是哪根手指管的」 */
  const [warmupWrong, setWarmupWrong] = useState<string | null>(null)
  /** 口令阶段是否已经把指法手请出来「看一眼」 */
  const [peek, setPeek] = useState(false)

  const boxRef = useRef<HTMLDivElement | null>(null)
  const startedAt = useRef<number | null>(null)
  const finished = useRef(false)
  /** 打错过的键，连带次数：收星页拿第一个说「今天最容易错的是哪个键」，支线「错字回访」也靠这份名单出题 */
  const wrongSet = useRef(new Map<string, number>())

  const totalChars = items.reduce((sum, item) => sum + item.text.length, 0)
  const typedChars =
    items.slice(0, itemIndex).reduce((sum, item) => sum + item.text.length, 0) + charIndex
  const currentItem: EpicTypingItem | undefined = items[itemIndex]
  /** 听口令找手指：这一关最前面的一段，只考「这根手指管哪个键」 */
  const warmup = typing?.warmup ?? []
  const inWarmup = warmup.length > 0 && warmupDone < warmup.length && !done
  const warmupKey = warmup[warmupDone] ?? ''
  const warmupFinger = fingerOfChar(warmupKey)
  const targetChar = inWarmup ? '' : currentItem?.text[charIndex] ?? ''
  const finger = inWarmup ? warmupFinger : fingerOfChar(targetChar)
  const showFingering =
    typing?.fingering === 'always' || (typing?.fingering === 'lag' && stuck)

  useEffect(() => {
    boxRef.current?.focus()
  }, [])

  // 卡在同一个字符上 5 秒，才把指法手请出来
  useEffect(() => {
    if (typing?.fingering !== 'lag' || done) return
    setStuck(false)
    const timer = window.setTimeout(() => setStuck(true), 5000)
    return () => window.clearTimeout(timer)
  }, [itemIndex, charIndex, mistakes, typing?.fingering, done])

  // 提示阶梯：换一个题就重新计时
  useEffect(() => {
    const ladder = typing?.ladder
    setReveal(0)
    if (!ladder || done) return
    const timers = [
      window.setTimeout(() => setReveal((n) => Math.max(n, 1)), ladder.first),
      window.setTimeout(() => setReveal((n) => Math.max(n, 2)), ladder.length),
      window.setTimeout(() => setReveal((n) => Math.max(n, 3)), ladder.meaning)
    ]
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [itemIndex, typing?.ladder, done])

  useEffect(() => {
    onProgress?.(typedChars, totalChars)
  }, [typedChars, totalChars, onProgress])

  useEffect(() => {
    if (items.length === 0 || itemIndex < items.length) return
    if (finished.current) return
    finished.current = true
    setDone(true)
    playEpicPlaceSound()
    // 错得最多的键排在最前：收星页看第一个，错字回访取前 8 个
    onWrongKeys?.(
      [...wrongSet.current.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(([key]) => key)
    )
    const minutes = startedAt.current ? Math.max(0.05, (Date.now() - startedAt.current) / 60000) : 0
    const accuracy = Math.round((100 * totalChars) / Math.max(1, totalChars + mistakes))
    const wpm = minutes > 0 ? Math.round(totalChars / 5 / minutes) : 0
    onWin({
      typed: totalChars,
      mistakes,
      accuracy,
      wpm,
      toneStars,
      items: items.length
    })
  }, [itemIndex, items.length, mistakes, onWin, toneStars, totalChars])

  // 光标前进：ref 里直接算，再同步一份给渲染
  const advance = useCallback(() => {
    const current = cursorRef.current
    const text = items[current.item]?.text ?? ''
    cursorRef.current =
      current.char + 1 >= text.length
        ? { item: current.item + 1, char: 0 }
        : { item: current.item, char: current.char + 1 }
    setCursor({ ...cursorRef.current })
  }, [items])

  function handleKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (done) return
    if (event.nativeEvent.isComposing) return
    const key = event.key
    if (
      key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta' ||
      key === 'CapsLock' || key === 'Escape' || key === 'Tab' || key === 'Enter'
    ) {
      return
    }
    // 听口令找手指：只认这一个键，按错不算错，也不写进错键名单（那是后面打词的事）
    if (inWarmup) {
      if (key === 'Backspace' || key.length !== 1) return
      event.preventDefault()
      if (key.toLowerCase() === warmupKey.toLowerCase()) {
        playEpicPlaceSound()
        setWarmupWrong(null)
        setPeek(false)
        setWarmupDone((n) => n + 1)
      } else {
        playEpicRetrySound()
        setWarmupWrong(key)
      }
      return
    }
    if (key === 'Backspace') {
      event.preventDefault()
      cursorRef.current = {
        item: cursorRef.current.item,
        char: Math.max(0, cursorRef.current.char - 1)
      }
      setCursor({ ...cursorRef.current })
      return
    }
    // 拼音关：声调是可选的，按 1–4 记一颗星，按错了也不算错
    if (isPinyin && /^[1-5]$/.test(key)) {
      event.preventDefault()
      if (Number(key) === toneOf(currentItem?.pinyin)) setToneStars((n) => n + 1)
      return
    }
    if (key.length !== 1) return
    // 目标字符从 ref 取：连打时不会拿上一次渲染的旧位置
    const liveItem = items[cursorRef.current.item]
    const liveTarget = liveItem?.text[cursorRef.current.char] ?? ''
    if (!liveItem || !liveTarget) return
    event.preventDefault()
    if (startedAt.current === null) startedAt.current = Date.now()
    if (key === liveTarget) {
      playEpicPlaceSound()
      advance()
      return
    }
    playEpicRetrySound()
    setMistakes((n) => n + 1)
    wrongSet.current.set(liveTarget.toLowerCase(), (wrongSet.current.get(liveTarget.toLowerCase()) ?? 0) + 1)
    setWrongChar(liveTarget)
    window.setTimeout(() => setWrongChar(null), 460)
    // 零错模式：按错一个键，整关退回开头（不是罚分，是让「慢」变成策略）
    if (typing?.strict) {
      setRestarts((n) => n + 1)
      cursorRef.current = { item: 0, char: 0 }
      setCursor({ item: 0, char: 0 })
      startedAt.current = null
    }
  }

  function restart() {
    cursorRef.current = { item: 0, char: 0 }
    setCursor({ item: 0, char: 0 })
    setMistakes(0)
    setToneStars(0)
    setWrongChar(null)
    setDone(false)
    setReveal(0)
    setWarmupDone(0)
    setWarmupWrong(null)
    setPeek(false)
    finished.current = false
    startedAt.current = null
    boxRef.current?.focus()
  }

  const visibleQueue = useMemo(() => {
    if (presenter !== 'stream') return []
    const cap = typing?.stream?.cap ?? 5
    return items.slice(itemIndex, itemIndex + cap).map((item, offset) => ({ item, offset }))
  }, [presenter, items, itemIndex, typing?.stream?.cap])

  if (!typing) {
    return (
      <div className="game game-unsupported">
        <p>这一关还没有装好题目。</p>
      </div>
    )
  }

  const { initial, final } = splitSyllable(currentItem ?? { text: '' })
  const inInitial = charIndex < initial.length
  const contrast = currentItem?.contrast
  /**
   * 键位图随进度淡出（第一章）：练的是「不看键盘」，
   * 打完三分之一降到 70%，三分之二降到 45%，口令阶段和打完不淡。
   */
  const keyFade = (() => {
    if (!typing.fadeKeys || inWarmup || done) return 1
    const ratio = items.length > 0 ? itemIndex / items.length : 0
    if (ratio < 1 / 3) return 1
    return ratio < 2 / 3 ? 0.72 : 0.45
  })()
  /** 口令按错时的回话：先说这个键归谁，再说要找的是哪根 */
  const warmupSay = warmupWrong
    ? `${warmupWrong} 是${fingerLabel(fingerOfChar(warmupWrong)) || '别的键'}管的，要找的是${fingerLabel(warmupFinger)}`
    : ''

  return (
    <div
      className={`game game-typing is-${presenter}${isPinyin ? ' is-pinyin' : ''}${focused ? ' is-focused' : ''}`}
      data-testid="typing-game"
      data-presenter={presenter}
    >
      <div className="typing-head">
        <span className="typing-count" data-testid="typing-count">
          已{typing?.verb ?? '打'} {typedChars} / {totalChars} 个
        </span>
        <span className="typing-mistake">打错 {mistakes} 次</span>
        {typing.strict ? (
          <span className="typing-mistake is-strict" data-testid="typing-restarts">
            重来 {restarts} 次
          </span>
        ) : null}
        {done ? <span className="typing-done-tag">✓ 都打完了</span> : null}
      </div>

      <div
        className="typing-board"
        ref={boxRef}
        tabIndex={0}
        role="application"
        aria-label="打字区：点一下就能开始打"
        onKeyDown={handleKey}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onMouseDown={(event) => {
          // 点哪儿都算点自己：不被子元素抢走焦点，也不用等 blur 再找回来
          event.preventDefault()
          boxRef.current?.focus()
        }}
      >
        {!focused && !done ? (
          <div className="typing-focus-mask" aria-hidden="true">
            👆 点一下这里，就能开始打了
          </div>
        ) : null}

        {inWarmup ? (
          <div
            className="typing-warmup"
            data-testid="typing-warmup"
            data-key={warmupKey}
            data-finger={warmupFinger}
          >
            <span className="typing-warmup-tag">听口令 · 找手指</span>
            <p className="typing-warmup-say" data-testid="typing-warmup-say">
              {fingerLabel(warmupFinger)}
            </p>
            <p className="typing-warmup-hint">按一下这根手指管的键，按对就换下一个</p>
            {warmupSay ? (
              <p className="typing-warmup-wrong" data-testid="typing-warmup-wrong">
                {warmupSay}
              </p>
            ) : null}
            <div className="typing-warmup-foot">
              <span className="typing-warmup-count">
                第 {warmupDone + 1} / {warmup.length} 个
              </span>
              <button
                type="button"
                className="btn ghost small"
                data-testid="typing-warmup-peek"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => setPeek(true)}
              >
                看一眼手指
              </button>
            </div>
          </div>
        ) : isPinyin ? (
          <div className="typing-pinyin">
            <div className="typing-face">
              <strong className="typing-face-char">{currentItem?.label ?? currentItem?.text ?? ''}</strong>
              {currentItem?.pinyin ? <span className="typing-face-pinyin">{currentItem.pinyin}</span> : null}
              {currentItem ? (
                <button
                  type="button"
                  className="btn ghost small typing-speak"
                  onClick={() => speak(currentItem.label ?? currentItem.text, { rate })}
                >
                  🔊 读一遍
                </button>
              ) : null}
            </div>

            <div className={`typing-columns${final ? '' : ' is-single'}`}>
              <div
                className={`typing-column is-initial${inInitial && !done ? ' is-active' : ''}${initial && !inInitial ? ' is-done' : ''}`}
              >
                <span className="typing-column-tag">声母</span>
                <span className="typing-column-letters">
                  {[...initial].map((char, index) => (
                    <i
                      key={`i-${index}-${char}`}
                      className={cellClass(index, charIndex, wrongChar, char)}
                    >
                      {char}
                    </i>
                  ))}
                  {initial && !inInitial ? <b className="typing-tick">✓</b> : null}
                  {!initial ? <i className="is-empty">—</i> : null}
                </span>
              </div>
              <div
                className={`typing-column is-final${!inInitial ? ' is-active' : ''}${final && currentItem && charIndex >= currentItem.text.length ? ' is-done' : ''}${!final ? ' is-empty' : ''}`}
              >
                <span className="typing-column-tag">韵母</span>
                <span className="typing-column-letters">
                  {final
                    ? [...final].map((char, index) => (
                        <i
                          key={`f-${index}-${char}`}
                          className={cellClass(index + initial.length, charIndex, wrongChar, char)}
                        >
                          {char}
                        </i>
                      ))
                    : <i className="is-empty">{initial ? '只有声母' : '—'}</i>}
                </span>
              </div>
            </div>

            <div className="typing-hintline">
              {contrast ? (
                <span className="typing-contrast">
                  对照：{contrast.label} <b>{contrast.pinyin}</b>
                </span>
              ) : null}
              {currentItem?.note ? <span className="typing-note">{currentItem.note}</span> : null}
            </div>
          </div>
        ) : presenter === 'stream' ? (
          <div className="typing-stream">
            <div className="typing-sky" aria-hidden="true">
              {visibleQueue.map(({ item, offset }) => (
                <span
                  key={`${item.text}-${offset}`}
                  className={`typing-drop${offset === 0 ? ' is-current' : ''}`}
                  style={{ animationDelay: `${offset * 0.35}s` }}
                >
                  {item.text}
                  {offset > 0 && item.label ? <em>{item.label}</em> : null}
                </span>
              ))}
            </div>
            <div className="typing-shore">
              <span className="typing-shore-tag">岸边</span>
              <span className="typing-shore-word">
                {currentItem
                  ? [...currentItem.text].map((char, cell) => (
                      <i key={`cur-${cell}-${char}`} className={cellClass(cell, charIndex, wrongChar, char)}>
                        {char}
                      </i>
                    ))
                  : '—'}
              </span>
              <span className="typing-shore-count">
                {items.length - itemIndex > (typing.stream?.cap ?? 5)
                  ? `还有 ${items.length - itemIndex - (typing.stream?.cap ?? 5)} 个在路上`
                  : ''}
              </span>
            </div>
            <div className="typing-hintline">
              {currentItem?.label && currentItem.label !== currentItem.text ? (
                <span className="typing-note">{currentItem.label}</span>
              ) : null}
              {currentItem?.note ? <span className="typing-note">{currentItem.note}</span> : null}
            </div>
          </div>
        ) : presenter === 'call' ? (
          <div className="typing-call">
            <div className="typing-call-face">
              {currentItem?.emoji ? <span className="typing-call-emoji">{currentItem.emoji}</span> : null}
              {currentItem ? (
                <button
                  type="button"
                  className="btn ghost small typing-speak"
                  onClick={() => speak(currentItem.text, { rate })}
                  data-testid="typing-speak"
                >
                  🔊 听一遍
                </button>
              ) : null}
            </div>
            {reveal >= 3 && currentItem?.label ? (
              <p className="typing-call-meaning" data-testid="typing-meaning">
                {currentItem.label}
                {currentItem.note ? <em>（{currentItem.note}）</em> : null}
              </p>
            ) : null}
            <div className="typing-slots">
              {[...(currentItem?.text ?? '')].map((char, cell) => {
                const typed = cell < charIndex
                const isCursor = cell === charIndex
                const show = typed || (cell === 0 && reveal >= 1)
                return (
                  <i
                    key={`slot-${cell}-${char}`}
                    className={`typing-slot${typed ? ' is-typed' : ''}${isCursor ? ' is-cursor' : ''}${
                      isCursor && wrongChar === char ? ' is-wrong' : ''
                    }${char === ' ' ? ' is-space' : ''}`}
                  >
                    {typed ? char : show ? char : reveal >= 2 ? '_' : ''}
                  </i>
                )
              })}
            </div>
            {typing.ladder ? (
              <ol className="typing-ladder" aria-label="提示阶梯">
                {['首字母', '全字母', '中文'].map((label, step) => (
                  <li
                    key={label}
                    className={`typing-ladder-step${reveal > step ? ' is-on' : ''}${
                      reveal === step ? ' is-next' : ''
                    }`}
                  >
                    <b>{step + 1}</b>
                    <span>{label}</span>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        ) : presenter === 'puzzle' ? (
          <div className="typing-idiom">
            {currentItem?.label && currentItem.label !== currentItem.solution ? (
              <p className="typing-idiom-meaning">{currentItem.label}</p>
            ) : null}
            {currentItem?.note ? <p className="typing-idiom-note">{currentItem.note}</p> : null}
            <div className="typing-bricks">
              {(() => {
                const chars = [...(currentItem?.solution ?? '')]
                const lens = currentItem ? segmentLengthsOf(currentItem) : []
                let offset = 0
                return chars.map((char, index) => {
                  const seg = lens[index] ?? 0
                  const start = offset
                  offset += seg
                  const lit = seg > 0 && charIndex >= start + seg
                  const active = seg > 0 && charIndex >= start && charIndex < start + seg
                  return (
                    <span
                      key={`brick-${index}-${char}`}
                      className={`typing-brick${lit ? ' is-lit' : ''}${active ? ' is-active' : ''}`}
                    >
                      <b>{lit || lens.length === 0 ? char : '？'}</b>
                      <em>{seg > 0 ? '＿'.repeat(seg) : ''}</em>
                    </span>
                  )
                })
              })()}
            </div>
            {currentItem?.rivals?.length ? (
              <div className="typing-rivals">
                <span className="typing-rivals-tag">不是这个</span>
                {currentItem.rivals.map((rival) => (
                  <span key={rival} className="typing-rival">
                    {rival}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="typing-slots">
              {[...(currentItem?.text ?? '')].map((char, cell) => {
                const typed = cell < charIndex
                const isCursor = cell === charIndex
                return (
                  <i
                    key={`pslot-${cell}-${char}`}
                    className={`typing-slot${typed ? ' is-typed' : ''}${isCursor ? ' is-cursor' : ''}${
                      isCursor && wrongChar === char ? ' is-wrong' : ''
                    }${char === ' ' ? ' is-space' : ''}`}
                  >
                    {typed ? char : isCursor ? '·' : ''}
                  </i>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="typing-sheet">
            {items.map((item, index) => {
              const isCurrentItem = index === itemIndex
              const isPastItem = index < itemIndex
              return (
                <span
                  key={`${item.text}-${index}`}
                  className={`typing-word${isCurrentItem ? ' is-current' : ''}${isPastItem ? ' is-done' : ''}`}
                >
                  {[...item.text].map((char, cell) => (
                    <i
                      key={`${char}-${cell}`}
                      className={
                        isPastItem
                          ? 'is-typed'
                          : !isCurrentItem
                            ? ''
                            : cellClass(cell, charIndex, wrongChar, char)
                      }
                    >
                      {char}
                    </i>
                  ))}
                </span>
              )
            })}
          </div>
        )}

        {presenter === 'stack' ? (
          <div className="typing-caption">
            {currentItem?.label && currentItem.label !== currentItem.text ? (
              <strong>{currentItem.label}</strong>
            ) : null}
            {currentItem?.note ? <span>{currentItem.note}</span> : null}
          </div>
        ) : null}
      </div>

      {typing.keyboard ? (
        <div className="typing-keyboard" aria-hidden="true" style={{ opacity: keyFade }}>
          {KEY_ROWS.map((row) => (
            <div key={row} className="typing-keyrow">
              {[...row].map((char) => {
                const locked = typing.keys ? !typing.keys.includes(char) : false
                const isTarget = char === targetChar.toLowerCase()
                const tone = FINGER_TONE[fingerOfChar(char)] ?? ''
                return (
                  <span
                    key={char}
                    className={`typing-key${isTarget && !done ? ' is-target' : ''}${locked ? ' is-locked' : ''}`}
                    data-tone={tone}
                  >
                    {char}
                    {char === 'f' || char === 'j' ? <i className="typing-key-bump" aria-hidden="true" /> : null}
                  </span>
                )
              })}
            </div>
          ))}
          {/* 空格键：真实键盘上最长的那一条，两根大拇指一起按。
              词与词之间要靠它断句，键位图上不画它，孩子就不知道该按哪个键。 */}
          <div className="typing-keyrow typing-keyrow-space">
            <span
              className={`typing-key typing-key-space${targetChar === ' ' && !done ? ' is-target' : ''}${
                typing.keys && !typing.keys.includes(' ') ? ' is-locked' : ''
              }`}
              data-tone="thumb"
              data-testid="typing-key-space"
            >
              空格
            </span>
          </div>
        </div>
      ) : null}

      {showFingering && finger && !done && (!inWarmup || peek) ? (
        <TypingHands finger={finger} targetChar={targetChar} />
      ) : null}

      <p className="game-footnote">
        {done
          ? '这一关的键都刻完了，可以收下这颗星。'
          : typing.strict
            ? '这一关按错一个键就得从头来——慢一点，反而更快。'
            : isPinyin
            ? '先打声母，再打韵母；声调想打就打，按对了多一颗星。'
            : presenter === 'call'
              ? '想不起来别急，等一等会有提示；提示用得多不加星，但不扣分。'
              : presenter === 'puzzle'
                ? '打对一个字母，对应的字就亮一格；打错不算失败。'
                : '打错不会罚你，站在原地再按一次就好。'}
      </p>

      <div className="typing-actions">
        <button type="button" className="btn ghost small" onClick={restart}>
          从头再打
        </button>
        {typing.tip ? <span className="typing-tip">{typing.tip}</span> : null}
      </div>
    </div>
  )
}

/** 单个字符的亮灭：已打 / 正打着（光标）/ 还没到 / 刚打错 */
function cellClass(cell: number, charIndex: number, wrongChar: string | null, char: string): string {
  if (cell < charIndex) return 'is-typed'
  if (cell === charIndex) {
    return wrongChar === char ? 'is-cursor is-wrong' : 'is-cursor'
  }
  return ''
}
