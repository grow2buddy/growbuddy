import { Fragment, useMemo, useState } from 'react'
import type { FocusEvent, MouseEvent } from 'react'
import { createPortal } from 'react-dom'

interface GlossaryEntry {
  term: string
  hint: string
}

const ENTRIES: GlossaryEntry[] = [
  { term: 'print', hint: '让电脑把文字显示出来，就像开口说话。' },
  { term: 'python', hint: '一种用来指挥电脑的编程语言。' },
  { term: 'input', hint: '问一问，把回答装进盒子。' },
  { term: 'scores', hint: '装好几个分数的列表。' },
  { term: 'score', hint: '装分数的盒子。' },
  { term: 'if', hint: '如果，条件成立才做后面的事。' },
  { term: 'elif', hint: '否则如果，前面的条件不成立时再判断一次。' },
  { term: 'else', hint: '否则，前面的条件都不成立时走这里。' },
  { term: 'while', hint: '当条件成立时，一直重复做。' },
  { term: 'for each', hint: '挨个取出列表里的每一项。' },
  { term: 'for', hint: '循环，把重复的事再做一遍。' },
  { term: 'true', hint: '真的、成立。' },
  { term: 'false', hint: '假的、不成立。' },
  { term: 'len', hint: '数一数一共有几项。' },
  { term: 'list', hint: '列表，一排有编号的格子。' },
  { term: 'index', hint: '编号，从 0 开始数。' },
  { term: 'total', hint: '总数，把所有数加起来的结果。' },
  { term: 'best', hint: '目前最好的那一个。' },
  { term: 'name', hint: '名字。' },
  { term: 'greet', hint: '打招呼的一个小步骤。' },
  { term: 'double', hint: '变成两倍。' },
  { term: 'label', hint: '标签，写上名字和分数的纸条。' },
  { term: 'grade', hint: '等级，比如 A、B、C。' },
  { term: 'price', hint: '单价，一样东西多少钱。' },
  { term: 'count', hint: '数量，一共有几个。' },
  { term: 'day', hint: '第几天。' },
  { term: 'fruits', hint: '水果列表。' },
  { term: 'guesses', hint: '猜过的数，按顺序排成一列。' },
  { term: 'guess', hint: '猜一次的数。' },
  { term: 'target', hint: '要找的答案。' },
  { term: 'rainy', hint: '下雨。' },
  { term: 'sunny', hint: '晴天。' },
  { term: 'weekend', hint: '周末。' },
  { term: 'greeting', hint: '问候的话。' },
  { term: 'bug', hint: '程序里的小错误，修好它程序就能跑。' },
  { term: 'bit', hint: '比特机器人，代码岛的小主角。' },
  { term: 'code', hint: '写给电脑的指令。' },
  { term: 'apple', hint: '苹果。' },
  { term: 'pear', hint: '梨。' },
  { term: 'banana', hint: '香蕉。' },
  { term: 'do', hint: '音符 do，读作「哆」。' },
  { term: 're', hint: '音符 re，读作「来」。' },
  { term: 'mi', hint: '音符 mi，读作「咪」。' },
  { term: 'fa', hint: '音符 fa，读作「发」。' },
  { term: 'sol', hint: '音符 sol，读作「梭」。' },
  { term: 'i', hint: '计数盒子，每转一圈就长大 1。' }
]

const HINTS = new Map(ENTRIES.map((entry) => [entry.term.toLowerCase(), entry.hint]))

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const PATTERN = new RegExp(
  `(?<![A-Za-z])(${[...ENTRIES]
    .sort((a, b) => b.term.length - a.term.length)
    .map((entry) => escapeRegExp(entry.term))
    .join('|')})(?![A-Za-z])`,
  'gi'
)

interface Token {
  text: string
  hint?: string
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  let last = 0
  for (const match of text.matchAll(PATTERN)) {
    const index = match.index ?? 0
    if (index > last) tokens.push({ text: text.slice(last, index) })
    const word = match[0]
    tokens.push({ text: word, hint: HINTS.get(word.toLowerCase()) })
    last = index + word.length
  }
  if (last < text.length) tokens.push({ text: text.slice(last) })
  return tokens
}

interface TipState {
  term: string
  hint: string
  left: number
  top: number
  above: boolean
}

interface GlossaryTextProps {
  text: string
}

/** 把说明里出现的英文单词变成可悬浮/点击查看解释的小标签 */
export function GlossaryText({ text }: GlossaryTextProps) {
  const tokens = useMemo(() => tokenize(text), [text])
  const [tip, setTip] = useState<TipState | null>(null)

  function show(event: MouseEvent | FocusEvent, term: string, hint: string) {
    const rect = event.currentTarget.getBoundingClientRect()
    const above = rect.bottom + 150 > window.innerHeight
    setTip({
      term,
      hint,
      left: Math.min(Math.max(rect.left + rect.width / 2, 150), window.innerWidth - 150),
      top: above ? rect.top - 10 : rect.bottom + 10,
      above
    })
  }

  return (
    <>
      {tokens.map((token, index) =>
        token.hint ? (
          <button
            key={`${token.text}-${index}`}
            type="button"
            className="glossary-term"
            onMouseEnter={(event) => show(event, token.text, token.hint as string)}
            onMouseLeave={() => setTip(null)}
            onFocus={(event) => show(event, token.text, token.hint as string)}
            onBlur={() => setTip(null)}
          >
            {token.text}
          </button>
        ) : (
          <Fragment key={index}>{token.text}</Fragment>
        )
      )}
      {tip
        ? createPortal(
            <span
              className={`glossary-pop${tip.above ? ' is-above' : ''}`}
              style={{ left: tip.left, top: tip.top }}
              role="tooltip"
            >
              <strong>{tip.term}</strong>
              <span>{tip.hint}</span>
            </span>,
            document.body
          )
        : null}
    </>
  )
}
