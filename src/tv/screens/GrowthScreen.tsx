import { useState } from 'react'
import type { TvGrowthMetric, TvGrowthPayload } from '@shared/tv'
import { fetchGrowth } from '../api'
import { LineChart } from '../components/LineChart'
import { usePolling } from '../usePolling'

const KIND_EMOJI: Record<string, string> = {
  first: '🌟',
  funny: '😄',
  growth: '🌱',
  school: '🎒',
  travel: '🚗',
  family: '🏡'
}

const PROFILE_LEVEL_LABEL: Record<string, string> = {
  stable: '状态稳定',
  okay: '节奏尚可',
  shaky: '需要坚持',
  insufficient: '数据积累中'
}

const PROFILE_TREND_ICON: Record<string, string> = {
  up: '↑',
  down: '↓',
  flat: '→'
}

function displayValue(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

function trendOf(metric: TvGrowthMetric | undefined): string {
  if (!metric || metric.points.length < 2) return ''
  const last = metric.points[metric.points.length - 1]
  const previous = metric.points[metric.points.length - 2]
  const diff = last.value - previous.value
  if (!Number.isFinite(diff) || Math.abs(diff) < 0.01) return '与上次持平'
  const direction = diff > 0 ? '↑' : '↓'
  return `较上次 ${direction}${displayValue(Math.abs(diff))}${metric.unit}`
}

function StatCard({
  emoji,
  label,
  value,
  unit,
  tone = 'sun',
  hint
}: {
  emoji: string
  label: string
  value: string | number
  unit?: string
  tone?: 'sun' | 'mint' | 'sky' | 'rose' | 'gold'
  hint?: string
}) {
  return (
    <div className={`stat-card tone-${tone}`}>
      <div className="stat-card-head">
        <span className="stat-emoji">{emoji}</span>
        {label}
      </div>
      <div className="stat-value">
        {value}
        {unit ? <span className="stat-unit">{unit}</span> : null}
      </div>
      {hint ? <div className="stat-hint">{hint}</div> : null}
    </div>
  )
}

export function GrowthScreen() {
  const [childId, setChildId] = useState<string | null>(null)
  const [metricId, setMetricId] = useState('height')
  const { data, error } = usePolling(fetchGrowth.bind(null, childId), 30_000, [childId])

  if (!data) {
    return (
      <div className="screen">
        <div className={error ? 'error-hint' : 'loading-hint'}>
          {error || '正在整理成长记录…'}
        </div>
      </div>
    )
  }

  const activeId = childId ?? data.child.id
  const metrics = data.metrics
  const chartMetrics = metrics.filter(
    (metric) => metric.id === 'height' || metric.id === 'weight'
  )
  const chosenMetric =
    metrics.find((metric) => metric.id === metricId) ??
    chartMetrics[0] ??
    metrics.find((metric) => metric.points.length > 0) ??
    metrics[0]
  const visionLeft = metrics.find((metric) => metric.id === 'vision_left')
  const visionRight = metrics.find((metric) => metric.id === 'vision_right')
  // 同一枚勋章会重复获得多次，墙上去重只留最高等级，避免整墙都是同一个"史诗勋章"
  const wallAwards = (() => {
    const best = new Map<string, (typeof data.awards)[number]>()
    for (const award of data.awards) {
      const prev = best.get(award.name)
      if (!prev || award.level > prev.level) best.set(award.name, award)
    }
    return [...best.values()].slice(0, 8)
  })()
  const awardMedals = data.awards.reduce((sum, award) => sum + (award.medals ?? 1), 0)

  return (
    <div className="screen growth-screen">
      <div className="screen-head">
        <div className="screen-head-copy">
          <span className="screen-kicker">成长频道 · 一点一点变厉害</span>
          <div className="screen-title">{data.child.name}的成长看板</div>
          <div className="screen-sub">
            {data.child.stageLabel} · 当前持有 {data.stats.badgeBalance} 枚勋章
          </div>
        </div>
        <div className="child-tabs">
          {data.children.map((child) => (
            <button
              key={child.id}
              type="button"
              data-focusable
              className={`child-tab${child.id === activeId ? ' is-active' : ''}`}
              onClick={() => setChildId(child.id)}
            >
              <span className="child-tab-emoji">{child.avatar}</span>
              {child.name}
            </button>
          ))}
        </div>
      </div>

      <div className="stats-row">
        <StatCard
          emoji="📏"
          label="身高"
          value={data.stats.height ? displayValue(data.stats.height.value) : '--'}
          unit="cm"
          tone="sun"
          hint={data.stats.height?.date ? `最近测量 ${data.stats.height.date}` : '还没有测量记录'}
        />
        <StatCard
          emoji="⚖️"
          label="体重"
          value={data.stats.weight ? displayValue(data.stats.weight.value) : '--'}
          unit="kg"
          tone="mint"
          hint={data.stats.weight?.date ? `最近测量 ${data.stats.weight.date}` : '还没有测量记录'}
        />
        <StatCard emoji="🏅" label="勋章" value={data.stats.badgeBalance} unit="枚" tone="gold" hint="当前可兑换的勋章" />
        <StatCard emoji="🎨" label="作品" value={data.stats.workCount} unit="件" tone="rose" hint="都收在作品展厅" />
        <StatCard
          emoji="🌱"
          label="成长瞬间"
          value={data.moments.length}
          unit="条"
          tone="mint"
          hint="第一次、奖状和小故事"
        />
        <StatCard
          emoji="🎬"
          label="录屏"
          value={data.stats.recordingCount}
          unit="段"
          tone="sun"
          hint="可以随时在大屏回看"
        />
        <StatCard emoji="🔥" label="连续打卡" value={data.stats.streak} unit="天" tone="sky" hint="保持住自己的节奏" />
      </div>

      <div className="growth-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <div className="panel-title">成长曲线</div>
              <div className="panel-sub">
                {data.stats.height?.date
                  ? `最近测量 ${data.stats.height.date}`
                  : '还没有测量记录'}
              </div>
            </div>
            <div className="metric-tabs">
              {chartMetrics.map((metric) => (
                <button
                  key={metric.id}
                  type="button"
                  data-focusable
                  className={`metric-tab${metric.id === chosenMetric?.id ? ' is-active' : ''}`}
                  onClick={() => setMetricId(metric.id)}
                >
                  {metric.emoji} {metric.label}
                </button>
              ))}
            </div>
          </div>
          <div className="chart-wrap">
            <LineChart
              points={chosenMetric?.points ?? []}
              unit={chosenMetric?.unit ?? ''}
              lowerIsBetter={chosenMetric?.lowerIsBetter}
            />
          </div>
          <div className="vision-row">
            <div className="vision-card">
              <span className="vision-emoji">👁️</span>
              <span className="vision-body">
                <span className="vision-label">左眼视力</span>
                <span className="vision-value">
                  {data.stats.visionLeft ? `${displayValue(data.stats.visionLeft.value)}度` : '--'}
                </span>
                <span className="vision-trend">{trendOf(visionLeft) || '最近一次检查'}</span>
              </span>
            </div>
            <div className="vision-card">
              <span className="vision-emoji">👀</span>
              <span className="vision-body">
                <span className="vision-label">右眼视力</span>
                <span className="vision-value">
                  {data.stats.visionRight
                    ? `${displayValue(data.stats.visionRight.value)}度`
                    : '--'}
                </span>
                <span className="vision-trend">{trendOf(visionRight) || '最近一次检查'}</span>
              </span>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <div>
              <div className="panel-title">勋章墙</div>
              <div className="panel-sub">每一次坚持都值得被看见</div>
            </div>
            <div className="panel-sub">
              共 {awardMedals} 枚 · {data.awards.length} 次获得
            </div>
          </div>
          {data.awards.length === 0 ? (
            <div className="empty-state">
              <div className="empty-emoji">🏅</div>
              <div className="empty-text">完成打卡和史诗关卡，勋章会挂到这里。</div>
            </div>
          ) : (
            <div className="award-wall">
              {wallAwards.map((award) => (
                <div className={`award-tile tier-${award.tier}`} key={award.id}>
                  <span className="award-emoji">{award.emoji}</span>
                  <span className="award-name">{award.name}</span>
                  {award.level > 0 ? <span className="award-level">Lv.{award.level}</span> : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="growth-bottom">
      {data.profile ? (
        <section className="panel tv-profile">
          <div className="panel-head">
            <div>
              <div className="panel-title">🧭 成长画像</div>
              <div className="panel-sub">
                {PROFILE_LEVEL_LABEL[data.profile.stability.level] ?? '数据积累中'}
                {data.profile.stability.score !== null
                  ? ` · 稳定性 ${data.profile.stability.score} 分`
                  : ''}
                {` · 连续打卡 ${data.profile.stability.streak} 天`}
              </div>
            </div>
          </div>
          <div className="tv-profile-grid">
            <div className="tv-profile-col">
              <div className="tv-profile-col-title">🎯 薄弱项</div>
              {data.profile.weaknesses.length === 0 ? (
                <div className="empty-text">暂未发现明显短板，继续保持。</div>
              ) : (
                <ul className="tv-profile-weak">
                  {data.profile.weaknesses.slice(0, 3).map((item) => (
                    <li key={item.label}>
                      <b>{item.label}</b>
                      <span>{item.detail}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="tv-profile-col">
              <div className="tv-profile-col-title">⭐ 兴趣偏好</div>
              {data.profile.interests.length === 0 ? (
                <div className="empty-text">记录打卡与作品后呈现兴趣方向。</div>
              ) : (
                <div className="tv-profile-tags">
                  {data.profile.interests.slice(0, 6).map((item) => (
                    <span className="tv-profile-tag" key={`${item.label}-${item.emoji}`}>
                      <span>{item.emoji}</span>
                      {item.label}
                      <em>×{item.count}</em>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="tv-profile-col">
              <div className="tv-profile-col-title">📈 近期变化</div>
              <div className="tv-profile-trend">
                <span className="tv-profile-trend-icon">
                  {PROFILE_TREND_ICON[data.profile.recent.overall] ?? '→'}
                </span>
                <span>{data.profile.recent.summary}</span>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="panel moments-panel">
        <div className="panel-head">
          <div className="panel-title">成长瞬间</div>
          <div className="panel-sub">在电脑上记录的小事，也会出现在电视上</div>
        </div>
        {data.moments.length === 0 ? (
          <div className="empty-state">
            <div className="empty-text">还没有成长瞬间，去电脑上记一条吧。</div>
          </div>
        ) : (
          <div className="moment-strip">
            {data.moments.slice(0, 6).map((moment) => (
              <div className="moment-card" key={moment.id}>
                {moment.images[0] ? (
                  <img className="moment-image" src={moment.images[0]} alt={moment.title} />
                ) : (
                  <div className="moment-emoji">{moment.emoji || KIND_EMOJI[moment.kind] || '🌱'}</div>
                )}
                <div className="moment-body">
                  <span className="moment-title">{moment.title}</span>
                  {moment.note ? <span className="moment-note">{moment.note}</span> : null}
                  <span className="moment-date">{moment.date}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      </div>
    </div>
  )
}
