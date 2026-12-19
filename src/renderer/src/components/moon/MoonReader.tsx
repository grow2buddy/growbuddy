import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { loadMoonVolumes, type MoonBlock, type MoonVolume } from '@shared/moon'
import { MoonVolumeAudio } from './MoonVolumeAudio'

interface MoonReaderProps {
  onClose: () => void
}

interface TocItem {
  id: string
  text: string
  level: 'h1' | 'h2' | 'title'
}

function renderBlock(block: MoonBlock, index: number) {
  if (block.t === 'title') {
    return (
      <h2 key={index} className="moon-reader-title">
        {block.text}
      </h2>
    )
  }
  if (block.t === 'h1') {
    return (
      <h3 key={index} className="moon-reader-h1" id={`blk-${index}`}>
        {block.text}
      </h3>
    )
  }
  if (block.t === 'h2' || block.t === 'h3') {
    return (
      <h4 key={index} className="moon-reader-h2" id={`blk-${index}`}>
        {block.text}
      </h4>
    )
  }
  if (block.t === 'p') {
    return (
      <p key={index} className="moon-reader-p">
        {block.text}
      </p>
    )
  }
  if (block.t === 'quote') {
    return (
      <blockquote key={index} className="moon-reader-quote">
        {block.text}
      </blockquote>
    )
  }
  if (block.t === 'list') {
    return (
      <ol key={index} className="moon-reader-list">
        {block.items.map((item, itemIndex) => (
          <li key={itemIndex}>{item}</li>
        ))}
      </ol>
    )
  }
  if (block.t === 'table') {
    return (
      <table key={index} className="moon-reader-table">
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className={cellIndex === 0 && row.length > 1 ? 'is-key' : ''}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    )
  }
  return null
}

function tocOf(volume: MoonVolume | undefined): TocItem[] {
  if (!volume) return []
  const items: TocItem[] = []
  volume.blocks.forEach((block, index) => {
    if (block.t === 'h1' || block.t === 'h2') {
      items.push({ id: `blk-${index}`, text: block.text, level: block.t })
    }
  })
  return items
}

/** 十二册读本：把飞书成书 Doc 的 XML 逐块还原成可读页面 */
export function MoonReader({ onClose }: MoonReaderProps) {
  const [volumes, setVolumes] = useState<MoonVolume[] | null>(null)
  const [selected, setSelected] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    loadMoonVolumes()
      .then((list) => {
        if (alive) setVolumes(list)
      })
      .catch((reason: unknown) => {
        if (alive) setError(reason instanceof Error ? reason.message : '读本加载失败')
      })
    return () => {
      alive = false
    }
  }, [])

  const volume = volumes?.[selected]
  const toc = useMemo(() => tocOf(volume), [volume])
  const chars = useMemo(() => {
    if (!volume) return 0
    return volume.blocks.reduce((sum, block) => {
      if ('text' in block) return sum + block.text.length
      if (block.t === 'list') return sum + block.items.join('').length
      return sum + block.rows.flat().join('').length
    }, 0)
  }, [volume])

  return createPortal(
    <div className="moon-reader" role="dialog" aria-modal="true" data-testid="moon-reader">
      <div className="moon-reader-panel">
        <header className="moon-reader-head">
          <div>
            <strong>同一轮月亮下 · 十二册读本</strong>
            <span>
              {volumes ? `${volumes.length} 册` : '加载中…'}
              {volume ? ` · 本册 ${chars.toLocaleString()} 字` : ''}
            </span>
            {volume ? <MoonVolumeAudio volumeId={volume.id} /> : null}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="关闭读本">
            ✕
          </button>
        </header>

        <nav className="moon-reader-books" aria-label="选择册">
          {(volumes ?? []).map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={`moon-book-chip${index === selected ? ' is-active' : ''}`}
              onClick={() => setSelected(index)}
              data-testid={`moon-book-${index + 1}`}
            >
              {item.title.split('·')[0].trim()}
            </button>
          ))}
        </nav>

        {error ? <p className="empty-hint">{error}</p> : null}
        {!volumes && !error ? <p className="empty-hint">正在摊开这一册…</p> : null}

        {volume ? (
          <div className="moon-reader-body">
            <aside className="moon-reader-toc" aria-label="本册目录">
              <p>本册目录</p>
              <ul>
                {toc.map((item) => (
                  <li key={item.id} className={item.level === 'h1' ? 'is-h1' : ''}>
                    <a href={`#${item.id}`}>{item.text}</a>
                  </li>
                ))}
              </ul>
            </aside>
            <article className="moon-reader-article">{volume.blocks.map(renderBlock)}</article>
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  )
}
