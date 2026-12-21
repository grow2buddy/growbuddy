import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EpicGuessPerson } from '@shared/epic'
import { candidateOrder, grainsFor, isGoldRun, TRUTH_OPTIONS } from '../../lib/epics/moon'
import { xiaonianOfIndex, xiaonianOfStage } from '../../lib/epics/moonArt'
import { momentOfCode } from '../../lib/epics/moonMoments'
import { personPin } from '../../lib/epics/moonMap'
import { playEpicPlaceSound, playEpicRetrySound, playEpicSuccessSound } from '../../lib/sound'
import { MoonArt } from '../moon/MoonArt'
import { MoonPinView } from '../moon/MoonPin'
import { MoonSameMoment } from '../moon/MoonSameMoment'
import type { EpicGameProps } from './games'

type Phase = 'guess' | 'card' | 'truth' | 'verdict' | 'all'

interface SolvedEntry {
  id: string
  grains: number
  hints: number
  wrongs: number
  truthRight: boolean
}

/** 小年跟着认人的进度换一身：每格一个形态，格内四个人一点点长大 */
const COMPANION_STAGES = ['🦝', '🦊', '🐕', '🐺', '🐉']
const COMPANION_LINES = [
  '小年跟在你脚边，先看你猜。',
  '小年凑近了一点，尾巴扫到了你的鞋。',
  '小年把这一身皮毛抖开，等你认第三个。',
  '这一格四个人，小年都记住了。'
]

function riddleStepLabel(index: number): string {
  return ['场景', '一件东西或一个动作', '代价或矛盾'][index] ?? ''
}

/**
 * 认人关：四行谜面猜人。
 * 前三行是谜面，第四个位置留给「反转行」——猜完人还要判一次真假。
 */
export function GuessWhoGame({ spec, stageId, onWin, onProgress }: EpicGameProps) {
  const guess = spec.data.guess
  const people = useMemo(() => guess?.people ?? [], [guess])
  /** 这一格的名字（卷一·A → 四个人同时抬头）；没有名字时回退到编号 */
  const moment = momentOfCode(guess?.slot)
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(1)
  const [hints, setHints] = useState(0)
  const [wrongs, setWrongs] = useState<string[]>([])
  const [phase, setPhase] = useState<Phase>('guess')
  const [solved, setSolved] = useState<SolvedEntry[]>([])
  const [grains, setGrains] = useState(0)
  const [spent, setSpent] = useState(0)
  const [verdictPick, setVerdictPick] = useState('')
  const [lastGrains, setLastGrains] = useState(0)
  const [gainTick, setGainTick] = useState(0)
  const won = useRef(false)

  const person: EpicGuessPerson | undefined = people[index]
  const pin = useMemo(() => (person ? personPin(person.id) : null), [person])
  const companions = COMPANION_STAGES[Math.min(solved.length, COMPANION_STAGES.length - 1)]
  const companionForm = xiaonianOfIndex(Number(xiaonianOfStage(stageId).slice(2)) + solved.length)
  const companionLine = COMPANION_LINES[Math.min(solved.length, COMPANION_LINES.length - 1)]
  /** 连着几个人一次猜对、也没要提示 —— 小年会自己数给你听 */
  const streak = useMemo(() => {
    let count = 0
    for (let i = solved.length - 1; i >= 0; i -= 1) {
      if (solved[i].wrongs === 0 && solved[i].hints === 0) count += 1
      else break
    }
    return count
  }, [solved])
  const candidates = useMemo(() => {
    const seed = [...(stageId ?? 'moon')].reduce((sum, char) => sum + char.charCodeAt(0), 17)
    const order = candidateOrder(
      people.map((item) => item.name),
      seed
    )
    // 候选就是这一格的四个人：按名字顺序取回整条数据，才带得出头像
    return order
      .map((name) => people.find((item) => item.name === name))
      .filter((item): item is EpicGuessPerson => Boolean(item))
  }, [people, stageId])

  // 只在总数变化时上报一次初始进度，避免父组件内联回调导致重复渲染
  const progressRef = useRef({ done: -1, total: -1 })
  useEffect(() => {
    if (progressRef.current.total === people.length) return
    progressRef.current = { done: 0, total: people.length }
    onProgress?.(0, people.length)
  }, [people.length, onProgress])

  const answer = useCallback(
    (name: string) => {
      if (!person || phase !== 'guess') return
      if (name !== person.name) {
        setWrongs((current) => (current.includes(name) ? current : [...current, name]))
        playEpicRetrySound()
        // 第一次猜错，小年主动闻一闻（第一档提示免费）
        setHints((current) => (current === 0 ? 1 : current))
        return
      }
      const earned = grainsFor({ revealed, hints, wrongs: wrongs.length })
      setLastGrains(earned)
      setGainTick((current) => current + 1)
      setGrains((current) => current + earned)
      setSolved((current) => [
        ...current,
        { id: person.id, grains: earned, hints, wrongs: wrongs.length, truthRight: false }
      ])
      progressRef.current = { done: solved.length + 1, total: people.length }
      onProgress?.(solved.length + 1, people.length)
      playEpicPlaceSound()
      setPhase('card')
    },
    [person, phase, revealed, hints, wrongs.length, solved.length, people.length, onProgress]
  )

  function askHint() {
    if (!person || hints >= person.hints.length) return
    if (hints === 0) {
      setHints(1)
      playEpicPlaceSound()
      return
    }
    if (grains - spent < 1) return
    setSpent((current) => current + 1)
    setHints((current) => current + 1)
    playEpicPlaceSound()
  }

  function pickVerdict(option: string) {
    setVerdictPick(option)
    const right = !person?.truth || option === person.truth.verdict
    setSolved((current) =>
      current.map((item, itemIndex) => (itemIndex === current.length - 1 ? { ...item, truthRight: right } : item))
    )
    setPhase('verdict')
  }

  function nextPerson() {
    const nextIndex = index + 1
    setRevealed(1)
    setHints(0)
    setWrongs([])
    setVerdictPick('')
    if (nextIndex >= people.length) {
      setPhase('all')
      return
    }
    setIndex(nextIndex)
    setPhase('guess')
  }

  function handOver() {
    if (won.current) return
    won.current = true
    playEpicSuccessSound()
    const earned = solved.map((item) => item.grains)
    onWin({
      people: people.length,
      grains: grains - spent,
      hints: solved.reduce((sum, item) => sum + item.hints, 0),
      wrongs: solved.reduce((sum, item) => sum + item.wrongs, 0),
      truthRight: solved.filter((item) => item.truthRight).length,
      gold: isGoldRun(earned) ? 1 : 0
    })
  }

  if (!guess || people.length === 0) {
    return (
      <div className="game game-unsupported">
        <p>这一格暂时没有可认的人。</p>
      </div>
    )
  }

  if (phase === 'all') {
    const earned = solved.map((item) => item.grains)
    const gold = isGoldRun(earned)
    const truthRight = solved.filter((item) => item.truthRight).length
    const grainsById = Object.fromEntries(solved.map((item) => [item.id, item.grains]))
    return (
      <div className="game moon-game moon-game-all" data-testid="moon-all">
        <div className="moon-all-head">
          <span className="moon-all-emoji" aria-hidden="true">
            🌕
          </span>
          <div>
            <strong>{moment ? `${moment.name} · 四个人，全认出来了` : `${guess.slot} 的四个人，全认出来了`}</strong>
            <span>{`${guess.slot}${guess.year ? ` · ${guess.year}` : ''} · ${guess.intro ?? ''}`}</span>
          </div>
        </div>
        <MoonSameMoment people={people} grains={grainsById} year={guess.year} />
        <div className="moon-all-stats">
          <span>时间粮 {grains - spent} 颗</span>
          <span>真假判对 {truthRight} / {people.length}</span>
          <span className={gold ? 'is-gold' : ''}>{gold ? '金粮 ×1（一次没猜错也没要提示）' : '再快一点就能拿金粮'}</span>
        </div>
        <p className="moon-all-companion">
          <MoonArt kind="xiaonian" id={companionForm} alt="小年" className="moon-all-companion-art" fallback={companions} />{' '}
          {companionLine}
        </p>
        <button type="button" className="btn primary large" onClick={handOver} data-testid="moon-hand-over">
          交给小年
        </button>
      </div>
    )
  }

  return (
    <div className="game moon-game" data-testid="moon-game">
      <header className="moon-game-head">
        <div className="moon-slot">
          <strong>{moment?.name ?? guess.slot}</strong>
          <span>{moment ? `${guess.slot} · ${guess.year}` : guess.year}</span>
        </div>
        <p className="moon-slot-about">{guess.intro}</p>
        <div className="moon-dots" aria-hidden="true">
          {people.map((item, itemIndex) => (
            <i
              key={item.id}
              data-n={itemIndex + 1}
              className={itemIndex < solved.length ? 'is-done' : itemIndex === index ? 'is-current' : ''}
            />
          ))}
        </div>
      </header>

      <div className="moon-companion">
        <MoonArt
          kind="xiaonian"
          id={companionForm}
          alt={`小年：${companionForm}`}
          className={`moon-companion-art${solved.length > 0 ? ' is-grown' : ''}`}
          fallback={companions}
        />
        <p>{companionLine}</p>
        {streak >= 2 ? (
          <span className="moon-streak" data-testid="moon-streak">
            连中 {streak}
          </span>
        ) : null}
        <span className="moon-grains" title="时间粮：猜对得粮，问提示要花粮">
          <span className="moon-grains-num">🌾 {grains - spent}</span>
          {gainTick > 0 && lastGrains > 0 ? (
            <span key={gainTick} className="moon-grains-gain" aria-hidden="true">
              +{lastGrains}
            </span>
          ) : null}
        </span>
      </div>

      {phase === 'guess' ? (
        <>
          <ol className="moon-riddle" data-testid="moon-riddle">
            {person?.riddles.slice(0, revealed).map((line, lineIndex) => (
              <li key={line} className="moon-riddle-line">
                <span className="moon-riddle-tag">{riddleStepLabel(lineIndex)}</span>
                <p>{line}</p>
              </li>
            ))}
          </ol>

          {revealed < (person?.riddles.length ?? 0) ? (
            <button
              type="button"
              className="btn ghost small moon-reveal"
              onClick={() => setRevealed((current) => Math.min(current + 1, person?.riddles.length ?? 1))}
              data-testid="moon-reveal-more"
            >
              再听一行 ▾（还能再听 {(person?.riddles.length ?? 1) - revealed} 行）
            </button>
          ) : (
            <p className="moon-riddle-end">谜面听完了，只能靠你自己认了。</p>
          )}

          <div className="moon-hints">
            {Array.from({ length: hints }, (_, hintIndex) => (
              <p key={hintIndex} className="moon-hint" data-testid={`moon-hint-${hintIndex + 1}`}>
                <span>小年闻了闻</span>
                {person?.hints[hintIndex]}
              </p>
            ))}
            {person && hints < person.hints.length ? (
              <button
                type="button"
                className="btn ghost small moon-hint-btn"
                onClick={askHint}
                disabled={hints > 0 && grains - spent < 1}
                data-testid="moon-ask-hint"
              >
                {hints === 0
                  ? '🐾 让小年闻一闻（免费）'
                  : grains - spent < 1
                    ? '🌾 再要一档提示（时间粮不够，先猜对攒粮）'
                    : '🌾 再要一档提示（花 1 颗时间粮）'}
              </button>
            ) : null}
          </div>

          <div className="moon-choices" data-testid="moon-choices">
            {candidates.map((candidate, choiceIndex) => (
              <button
                key={candidate.id}
                type="button"
                className={`moon-choice${wrongs.includes(candidate.name) ? ' is-wrong' : ''}`}
                onClick={() => answer(candidate.name)}
                disabled={wrongs.includes(candidate.name)}
                data-testid={`moon-choice-${candidate.name}`}
                aria-label={`第 ${choiceIndex + 1} 位：${candidate.name}${candidate.civ ? `，${candidate.civ}` : ''}`}
              >
                <span className="moon-choice-face">
                  <MoonArt
                    kind="people"
                    id={candidate.id}
                    alt={`${candidate.name}的画像`}
                    fallback={candidate.emoji ?? '🌙'}
                  />
                  <span className="moon-choice-no" aria-hidden="true">
                    {choiceIndex + 1}
                  </span>
                </span>
                <span className="moon-choice-body">
                  <strong>{candidate.name}</strong>
                  {candidate.civ ? <em>{candidate.civ}</em> : null}
                </span>
                <span className="moon-choice-stamp" aria-hidden="true">
                  不是他
                </span>
              </button>
            ))}
          </div>
          <p className="moon-choices-hint">四张脸都是真的，只有一张是他。</p>
          {wrongs.length > 0 ? (
            <p className="moon-wrong-note" data-testid="moon-wrong-note">
              <span aria-hidden="true">🐾</span> 小年摇摇头：不是{name2(wrongs)}。再想想。
            </p>
          ) : null}
        </>
      ) : null}

      {phase === 'card' && person ? (
        <article className="moon-card" data-testid="moon-card">
          <div className="moon-card-frame">
            <figure className="moon-card-plate">
              <MoonArt
                kind="people"
                id={person.id}
                alt={`${person.name}的画像`}
                className="moon-card-portrait"
                fallback={person.emoji ?? '🌙'}
              />
              <span className="moon-card-plate-edge" aria-hidden="true" />
            </figure>

            <div className="moon-card-body">
              <p className="moon-card-index">
                <b>{person.id}</b>
                <span>{guess.slot}</span>
              </p>

              <header className="moon-card-head">
                <strong>{person.name}</strong>
                <span>{person.life}</span>
                {person.blurb ? <em>{person.blurb}</em> : null}
              </header>

              <ol className="moon-card-riddle">
                {person.riddles.map((line, lineIndex) => (
                  <li key={lineIndex}>{line}</li>
                ))}
                {person.twist ? (
                  <li className="is-twist">
                    <span>反转行</span>
                    {person.twist}
                  </li>
                ) : null}
              </ol>

              {person.hints?.length ? (
                <ul className="moon-card-hints">
                  {person.hints.map((hint, hintIndex) => (
                    <li key={hint}>
                      <b>{['物件', '动作', '一句话'][hintIndex] ?? `提示${hintIndex + 1}`}</b>
                      <span>{hint}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="moon-card-together">
                <div className="moon-card-meta">
                  {person.peers?.length ? (
                    <p className="moon-card-peers">同期同框：{person.peers.join('、')}</p>
                  ) : null}
                  {person.source ? (
                    <p className="moon-card-provenance">
                      <b>来路</b>
                      {person.source.title}
                      {person.source.nature ? `（${person.source.nature}）` : ''}
                    </p>
                  ) : null}
                </div>
                {pin ? <MoonPinView pin={pin} /> : null}
              </div>

              <p className="moon-card-earned">这一张得时间粮 {lastGrains} 颗。</p>
              <button
                type="button"
                className="btn primary moon-card-next"
                onClick={() => setPhase(person.truth ? 'truth' : 'verdict')}
                data-testid="moon-card-next"
              >
                {person.truth ? '这句话是真是假？' : '记住了，下一位'}
              </button>
            </div>
          </div>
        </article>
      ) : null}

      {phase === 'truth' && person?.truth ? (
        <section className="moon-truth" data-testid="moon-truth">
          <div className="moon-truth-who">
            <MoonArt
              kind="people"
              id={person.id}
              alt={`${person.name}的画像`}
              className="moon-truth-portrait"
              fallback={person.emoji ?? '🌙'}
            />
            <span>
              <strong>{person.name}</strong>
              <em>{person.life}</em>
            </span>
          </div>
          <p className="moon-truth-claim">{person.twist || person.truth.claim}</p>
          <p className="moon-truth-ask">这句话，你觉得是？</p>
          <div className="moon-truth-options">
            {TRUTH_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className="moon-truth-option"
                onClick={() => pickVerdict(option)}
                data-testid={`moon-truth-${option}`}
              >
                {option}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {phase === 'verdict' && person ? (
        <section className="moon-verdict" data-testid="moon-verdict">
          <div className="moon-verdict-who">
            <MoonArt
              kind="people"
              id={person.id}
              alt={`${person.name}的画像`}
              className="moon-verdict-portrait"
              fallback={person.emoji ?? '🌙'}
            />
            <span>
              <strong>{person.name}</strong>
              <em>{person.blurb}</em>
            </span>
          </div>
          {person.truth ? (
            <>
              <p className={`moon-verdict-result${verdictPick === person.truth.verdict ? ' is-right' : ' is-wrong'}`}>
                {verdictPick === person.truth.verdict ? '判对了' : `正解是「${person.truth.verdict}」`}
                {person.truth.kind ? ` · ${person.truth.kind}` : ''}
              </p>
              <p className="moon-verdict-truth">{person.truth.truth}</p>
            </>
          ) : (
            <p className="moon-verdict-result is-right">这一位没有留下真假之争。</p>
          )}
          <button type="button" className="btn primary" onClick={nextPerson} data-testid="moon-next-person">
            {index + 1 >= people.length ? '四个都认完了 ▸' : '下一位 ▸'}
          </button>
        </section>
      ) : null}

      <p className="game-footnote">
        {stageId ? '谜面里不出现名字、朝代和都城。' : ''} 猜错不扣分，只是拿不到金粮。
      </p>
    </div>
  )
}

/** 「不是张三、李四」这种并列，最多列三个 */
function name2(list: string[]): string {
  return list.slice(0, 3).join('、')
}
