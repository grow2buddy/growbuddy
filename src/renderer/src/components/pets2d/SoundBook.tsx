import { useMemo } from 'react'
import {
  THEATER_EPISODES,
  episodeOfWeek,
  voiceGallery,
  type TheaterEpisode,
  type VoiceCard,
  type VoiceRole
} from '@shared/voice'

/**
 * 声音图鉴 + 本周小剧场。
 *
 * 图鉴只展示"听过没听过"，没听过的显示成 🔒 ？？？——孩子会为了点亮它去点各种按钮；
 * 小剧场是固定剧本，用小芽 + 当前选中的那只伙伴的音色演。
 */

export interface SoundBookPanelProps {
  /** 已听台词的 `role|hash` 集合 */
  heard: string[]
  /** 当前选中的伙伴音色；没有伙伴时小剧场不可播 */
  speciesRole?: Exclude<VoiceRole, 'sprout'>
  /** 正在播的剧集 id */
  playingId: string | null
  /** 被拦时的可读提示（静音 / 声音没准备好），没有就什么都不显示 */
  hint?: string | null
  onPlayCard: (card: VoiceCard) => void
  onPlayEpisode: (episode: TheaterEpisode) => void
  now?: number
}

export function SoundBookPanel({
  heard,
  speciesRole,
  playingId,
  hint,
  onPlayCard,
  onPlayEpisode,
  now = Date.now()
}: SoundBookPanelProps) {
  const groups = useMemo(() => voiceGallery(), [])
  const heardSet = useMemo(() => new Set(heard), [heard])
  const total = groups.reduce((sum, group) => sum + group.cards.length, 0)
  const collected = groups.reduce(
    (sum, group) => sum + group.cards.filter((card) => heardSet.has(card.key)).length,
    0
  )
  const week = episodeOfWeek(now)
  const percent = total === 0 ? 0 : Math.round((collected / total) * 100)

  return (
    <section className="pd-panel pd-soundbook">
      <header className="pd-panel-head">
        <h3>声音图鉴</h3>
        <span className="pd-panel-count">
          {collected}/{total} 句
        </span>
      </header>

      <div className="vs-theater">
        <div className="vs-theater-head">
          <strong>🎭 小剧场</strong>
          <span>小芽和你的伙伴演一小段，每句都能听懂</span>
        </div>
        <div className="vs-episodes">
          {THEATER_EPISODES.map((episode) => {
            const isWeek = episode.id === week.id
            const playing = playingId === episode.id
            return (
              <button
                key={episode.id}
                type="button"
                className={`vs-episode${isWeek ? ' is-week' : ''}${playing ? ' is-playing' : ''}`}
                disabled={!speciesRole}
                onClick={() => onPlayEpisode(episode)}
                title={speciesRole ? `播放《${episode.title}》` : '先领养一只伙伴才能演出'}
              >
                <span className="vs-episode-emoji" aria-hidden="true">
                  {episode.emoji}
                </span>
                <span className="vs-episode-title">{episode.title}</span>
                {isWeek && <span className="vs-episode-tag">本周</span>}
                <span className="vs-episode-play" aria-hidden="true">
                  {playing ? '♪' : '▶'}
                </span>
                <span className="vs-episode-turns">{episode.turns.length} 句 · 约 15 秒</span>
              </button>
            )
          })}
        </div>
        {!speciesRole && <p className="vs-hint">先领养一只伙伴，小剧场就能开演啦</p>}
        {hint && (
          <p className="vs-hint vs-hint-alert" role="status">
            {hint}
          </p>
        )}
      </div>

      <div className="vs-progress" aria-hidden="true">
        <i style={{ width: `${percent}%` }} />
      </div>
      <p className="vs-progress-text">
        已经听过 {collected} 句，还有 {Math.max(0, total - collected)} 句藏在日常里
      </p>

      {groups.map((group) => {
        const groupHeard = group.cards.filter((card) => heardSet.has(card.key)).length
        return (
          <div key={group.role} className="vs-group">
            <div className="vs-group-head">
              <span className="vs-group-name">
                <em aria-hidden="true">{group.emoji}</em>
                {group.name}
              </span>
              <span className="vs-group-count">
                {groupHeard}/{group.cards.length}
              </span>
            </div>
            <div className="vs-cards">
              {group.cards.map((card) =>
                heardSet.has(card.key) ? (
                  <button
                    key={card.key}
                    type="button"
                    className="vs-card is-on"
                    onClick={() => onPlayCard(card)}
                    title="再听一次"
                  >
                    <span className="vs-card-text">{card.text}</span>
                    <span className="vs-card-play" aria-hidden="true">
                      🔊
                    </span>
                  </button>
                ) : (
                  <span key={card.key} className="vs-card is-locked" aria-label="还没听过">
                    <span className="vs-card-lock" aria-hidden="true">
                      🔒
                    </span>
                    <span className="vs-card-text">？？？</span>
                  </span>
                )
              )}
            </div>
          </div>
        )
      })}
    </section>
  )
}
