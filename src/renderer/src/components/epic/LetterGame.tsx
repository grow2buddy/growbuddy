import { useEffect, useMemo, useRef, useState } from 'react'
import type { EpicLetterData, EpicLetterPaper } from '@shared/epic'
import type { WorkImage } from '@shared/types'
import { prepareImage, persistWorkImage } from '../../lib/image'
import { playEpicPlaceSound, playEpicSuccessSound } from '../../lib/sound'
import type { EpicGameProps } from './games'

/**
 * 一封信（第 8 章）：整部史诗的收束。
 *
 * 这是全稿唯一接输入法的地方——中文自由输入必须有 textarea，
 * 所以这一章不判击键、不判速度，只判「有没有把话写出来」。
 *
 * - copy 抄短笺：给 30 字范文照着打，可改可删，一字不差才交
 * - free 写心里话：不判分，够 8 个字就能交
 * - envelope 装信封：选信纸 + 贴邮票（与收集册联动），画成一张信保存为作品
 *
 * 作品走向「我的作品」，家长在今日动态能看到——打字最终是为了表达，不是为了打完。
 */

const ART_WIDTH = 640
const ART_HEIGHT = 440

const DEFAULT_PAPERS: EpicLetterPaper[] = [
  { id: 'cloud', label: '云笺', from: '#fbf6ea', to: '#efe3cd', line: 'rgba(61,53,44,0.10)' },
  { id: 'night', label: '夜航', from: '#12203a', to: '#1e3455', line: 'rgba(255,255,255,0.12)' },
  { id: 'mint', label: '薄荷', from: '#eef7f1', to: '#d7ebdf', line: 'rgba(63,111,99,0.16)' }
]

/** 只数字，不算空格和换行：孩子回车换段不该被扣字 */
function charCount(value: string): number {
  return [...value.replace(/\s/g, '')].length
}

/** 抄写关：范文与输入都去掉空白再比，孩子换行断句不算错 */
function normalize(value: string): string {
  return value.replace(/\s/g, '')
}

/** 对上几个字（前缀），用来画进度条 */
function matchedPrefix(target: string, value: string): number {
  const a = normalize(target)
  const b = normalize(value)
  let index = 0
  while (index < a.length && index < b.length && a[index] === b[index]) index += 1
  return index
}

export function LetterGame({ spec, onWin, onProgress, onWork, collectibles }: EpicGameProps) {
  const letter: EpicLetterData | undefined = spec.data.letter
  const scene = letter?.scene ?? 'free'
  const copy = letter?.copy ?? ''
  const minChars = letter?.minChars ?? 8
  const papers = letter?.papers?.length ? letter.papers : DEFAULT_PAPERS

  const [text, setText] = useState(scene === 'envelope' ? letter?.body ?? '' : '')
  const [paper, setPaper] = useState(papers[0]!.id)
  const [stamp, setStamp] = useState<string>('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const finished = useRef(false)
  const areaRef = useRef<HTMLTextAreaElement | null>(null)

  /** 邮票候选：已收集的星球碎片；一件都没有时给一颗默认星 */
  const stamps = useMemo(() => {
    const owned = (collectibles ?? []).map((item) => ({ id: item.id, emoji: item.emoji, name: item.name }))
    return owned.length > 0 ? owned : [{ id: 'star', emoji: '⭐', name: '小星星' }]
  }, [collectibles])

  useEffect(() => {
    if (!stamp && stamps[0]) setStamp(stamps[0].id)
  }, [stamp, stamps])

  const chars = charCount(text)
  const matched = scene === 'copy' ? matchedPrefix(copy, text) : 0
  const target = scene === 'copy' ? normalize(copy).length : minChars
  const done = scene === 'copy' ? normalize(text) === normalize(copy) && copy.length > 0 : chars >= minChars

  useEffect(() => {
    onProgress?.(scene === 'copy' ? Math.min(matched, target) : Math.min(chars, target), target)
  }, [scene, matched, chars, target, onProgress])

  // 抄写关：一字不差就交卷（不要求点按钮，孩子会觉得「终于对上了」）
  useEffect(() => {
    if (scene !== 'copy' || !done || finished.current) return
    finished.current = true
    playEpicSuccessSound()
    onWin({ chars: target, matched: target })
  }, [scene, done, onWin, target])

  const stampEmoji = stamps.find((item) => item.id === stamp)?.emoji ?? '⭐'

  /** 把信画到画布上：信纸 + 横线 + 正文 + 落款 + 邮票。预览和存档共用一份画法 */
  function paint(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d')
    if (!context) return
    const paperStyle = papers.find((item) => item.id === paper) ?? papers[0]!
    const gradient = context.createLinearGradient(0, 0, ART_WIDTH * 0.4, ART_HEIGHT)
    gradient.addColorStop(0, paperStyle.from)
    gradient.addColorStop(1, paperStyle.to)
    context.fillStyle = gradient
    context.fillRect(0, 0, ART_WIDTH, ART_HEIGHT)

    // 横线
    context.strokeStyle = paperStyle.line
    context.lineWidth = 1
    for (let y = 128; y < ART_HEIGHT - 60; y += 38) {
      context.beginPath()
      context.moveTo(48, y + 0.5)
      context.lineTo(ART_WIDTH - 48, y + 0.5)
      context.stroke()
    }

    // 正文
    const dark = paperStyle.id === 'night'
    context.fillStyle = dark ? '#f3efe4' : '#3d352c'
    context.font = '22px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
    context.textBaseline = 'alphabetic'
    const maxWidth = ART_WIDTH - 120
    const lines: string[] = []
    let line = ''
    for (const char of text.slice(0, 220)) {
      if (char === '\n') {
        lines.push(line)
        line = ''
        continue
      }
      const next = line + char
      if (context.measureText(next).width > maxWidth) {
        lines.push(line)
        line = char
      } else {
        line = next
      }
    }
    if (line) lines.push(line)
    lines.slice(0, 7).forEach((content, index) => {
      context.fillText(content, 56, 120 + index * 38)
    })

    // 落款
    if (letter?.signature) {
      context.font = '18px "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
      context.textAlign = 'right'
      context.fillStyle = dark ? 'rgba(243,239,228,0.8)' : 'rgba(61,53,44,0.6)'
      context.fillText(letter.signature, ART_WIDTH - 56, ART_HEIGHT - 40)
      context.textAlign = 'left'
    }

    // 邮票：右上角一枚圆戳
    context.beginPath()
    context.arc(ART_WIDTH - 86, 74, 32, 0, Math.PI * 2)
    context.fillStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.7)'
    context.fill()
    context.setLineDash([4, 4])
    context.strokeStyle = dark ? 'rgba(255,255,255,0.5)' : 'rgba(61,53,44,0.3)'
    context.stroke()
    context.setLineDash([])
    context.font = '30px "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(stampEmoji, ART_WIDTH - 86, 74)
    context.textAlign = 'left'
    context.textBaseline = 'alphabetic'
  }

  // 换纸、换邮票、改字都立刻重画：孩子得先看见信长什么样，再决定要不要存
  useEffect(() => {
    if (scene !== 'envelope') return
    const canvas = canvasRef.current
    if (canvas) paint(canvas)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, paper, stamp, text])

  /** 把信存成作品 */
  async function saveLetter() {
    const canvas = canvasRef.current
    if (!canvas || saving) return
    setSaving(true)
    setError('')
    paint(canvas)

    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('信没有画出来')
      const prepared = await prepareImage(blob)
      const image = await persistWorkImage(prepared)
      onWork?.(image)
      setSaved(true)
      playEpicPlaceSound()
      if (!finished.current) {
        finished.current = true
        onWin({ chars, stamped: 1 })
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '信没有存下来，再试一次')
    } finally {
      setSaving(false)
    }
  }

  if (!letter) {
    return (
      <div className="game game-unsupported">
        <p>这一关还没有准备好信纸。</p>
      </div>
    )
  }

  const isCopy = scene === 'copy'

  return (
    <div className={`game game-letter is-${scene}`} data-testid="letter-game">
      {letter.prompt && scene !== 'envelope' ? (
        <p className="letter-prompt" data-testid="letter-prompt">
          {letter.prompt}
        </p>
      ) : null}

      {isCopy ? (
        <div className="letter-model" data-testid="letter-model">
          <span className="letter-model-tag">范文</span>
          <p className="letter-model-text">
            {[...copy].map((char, index) => (
              <i
                key={`${char}-${index}`}
                className={index < matched ? 'is-lit' : ''}
              >
                {char}
              </i>
            ))}
          </p>
        </div>
      ) : null}

      <div className="letter-sheet">
        <textarea
          ref={areaRef}
          className="letter-input"
          value={text}
          rows={isCopy ? 4 : scene === 'envelope' ? 4 : 6}
          placeholder={letter.placeholder ?? '在这里写信…'}
          onChange={(event) => {
            setText(event.target.value)
            setSaved(false)
          }}
          data-testid="letter-input"
          aria-label="信的内容"
        />
        <div className="letter-meter">
          {isCopy ? (
            <span data-testid="letter-count">
              对上 {matched} / {target} 个字
            </span>
          ) : (
            <span data-testid="letter-count">
              已经写了 {chars} 个字{chars < minChars ? `，还差 ${minChars - chars} 个` : ''}
            </span>
          )}
          {isCopy && done ? <span className="letter-ok">✓ 一字不差</span> : null}
        </div>
      </div>

      {scene === 'envelope' ? (
        <div className="letter-studio">
          <div className="letter-studio-main">
            <div className="letter-papers" data-testid="letter-papers">
              <span className="letter-tag">信纸</span>
              {papers.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`letter-paper${paper === item.id ? ' is-active' : ''}`}
                  style={{ background: `linear-gradient(160deg, ${item.from}, ${item.to})` }}
                  onClick={() => {
                    setPaper(item.id)
                    setSaved(false)
                  }}
                  data-testid={`letter-paper-${item.id}`}
                  aria-label={`信纸 ${item.label}`}
                >
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            <div className="letter-stamps" data-testid="letter-stamps">
              <span className="letter-tag">邮票</span>
              {stamps.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`letter-stamp${stamp === item.id ? ' is-active' : ''}`}
                  onClick={() => {
                    setStamp(item.id)
                    setSaved(false)
                  }}
                  data-testid={`letter-stamp-${item.id}`}
                  aria-label={`邮票 ${item.name}`}
                >
                  {item.emoji}
                </button>
              ))}
              {(collectibles ?? []).length === 0 ? (
                <span className="letter-stamp-note">收集更多星球碎片，邮票会变多。</span>
              ) : null}
            </div>

            <div className="letter-actions">
              <button
                type="button"
                className="btn primary"
                disabled={chars < minChars || saving}
                onClick={() => void saveLetter()}
                data-testid="letter-save"
              >
                {chars < minChars
                  ? `还差 ${minChars - chars} 个字`
                  : saved
                    ? '再存一次'
                    : '装进信封'}
              </button>
              {error ? (
                <p className="letter-error" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
          </div>

          <aside className="letter-studio-side">
            <canvas
              ref={canvasRef}
              width={ART_WIDTH}
              height={ART_HEIGHT}
              className={`letter-preview${paper === 'night' ? ' is-night' : ''}`}
              data-testid="letter-preview"
              aria-label="信的样子"
            />
            <p className="letter-fold-note">存下来就是这个样子</p>
          </aside>
        </div>
      ) : (
        <div className="letter-actions">
          <button
            type="button"
            className="btn primary"
            disabled={!done || finished.current}
            onClick={() => {
              if (finished.current) return
              finished.current = true
              playEpicSuccessSound()
              onWin({ chars, matched })
            }}
            data-testid="letter-submit"
          >
            {done ? '把这封信交上去' : isCopy ? `再对上 ${Math.max(0, target - matched)} 个字` : `再写 ${Math.max(0, minChars - chars)} 个字`}
          </button>
        </div>
      )}

      <p className="game-footnote">
        {isCopy
          ? '照着范文打，打错了直接改；换行和空格不算错。'
          : scene === 'free'
            ? '这一关不判分。写你自己的话，写多少都算数。'
            : '挑一张信纸、盖一枚你收集到的邮票，这封信会进「我的作品」。'}
      </p>
    </div>
  )
}
