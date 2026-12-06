import type { ChildProfile, ProfileLevel, ProfileTrend, ProfileSeverity } from '@shared/profile'

const LEVEL_META: Record<ProfileLevel, { label: string; tone: string }> = {
  stable: { label: '状态稳定', tone: 'good' },
  okay: { label: '节奏尚可', tone: 'ok' },
  shaky: { label: '需要坚持', tone: 'warn' },
  insufficient: { label: '数据积累中', tone: 'muted' }
}

const TREND_META: Record<ProfileTrend, { label: string; icon: string; tone: string }> = {
  up: { label: '上升', icon: '↑', tone: 'good' },
  down: { label: '回落', icon: '↓', tone: 'warn' },
  flat: { label: '持平', icon: '→', tone: 'muted' }
}

const SEVERITY_META: Record<ProfileSeverity, { label: string; tone: string }> = {
  high: { label: '重点', tone: 'high' },
  medium: { label: '关注', tone: 'medium' },
  low: { label: '提醒', tone: 'low' }
}

function completionText(rate: number | null): string {
  if (rate === null) return '暂无记录'
  return `${Math.round(rate * 100)}%`
}

interface ProfilePanelProps {
  profile: ChildProfile
  /** 紧凑模式：用于投屏看板，减少子指标与留白 */
  compact?: boolean
}

export default function ProfilePanel({ profile, compact = false }: ProfilePanelProps) {
  const { stability, weaknesses, interests, recent, totals } = profile
  const level = LEVEL_META[stability.level]
  const trend = TREND_META[recent.overall]
  const scoreText = stability.score === null ? '—' : `${stability.score}`

  return (
    <section className={`profile-panel${compact ? ' compact' : ''}`} aria-label="成长画像">
      <header className="profile-head">
        <div className="profile-head-copy">
          <h4>成长画像</h4>
          <p>打卡、习惯、学习、闯关与作品的综合归纳</p>
        </div>
        <span className={`profile-level tone-${level.tone}`}>{level.label}</span>
      </header>

      <div className="profile-grid">
        <article className={`profile-card profile-stability tone-card-${level.tone}`}>
          <div className="profile-card-title">
            <span className="profile-title-icon">🧭</span>
            <span>稳定性</span>
          </div>
          <div className="profile-score-row">
            <strong className="profile-score">{scoreText}</strong>
            <div className="profile-score-bar" aria-hidden="true">
              <i
                className={`fill tone-${level.tone}`}
                style={{ width: `${stability.score ?? 0}%` }}
              />
            </div>
          </div>
          <ul className="profile-meta">
            <li>
              <span>连续打卡</span>
              <b>{stability.streak} 天</b>
            </li>
            <li>
              <span>近 {stability.activeDaysWindow} 天活跃</span>
              <b>{stability.activeDays} 天</b>
            </li>
            <li>
              <span>习惯闭环</span>
              <b>
                {stability.habitTotal === 0
                  ? '暂无记录'
                  : `${stability.habitResolved}/${stability.habitTotal}`}
              </b>
            </li>
            <li>
              <span>作业完成</span>
              <b>{completionText(stability.homeworkCompletion)}</b>
            </li>
          </ul>
        </article>

        <article className="profile-card">
          <div className="profile-card-title">
            <span className="profile-title-icon">🎯</span>
            <span>薄弱项</span>
          </div>
          {weaknesses.length === 0 ? (
            <p className="profile-empty">暂未发现明显短板，继续保持。</p>
          ) : (
            <ul className="profile-weak-list">
              {weaknesses.slice(0, compact ? 3 : 5).map((item) => {
                const sev = SEVERITY_META[item.severity]
                return (
                  <li key={`${item.kind}-${item.label}`} className={`profile-weak sev-${sev.tone}`}>
                    <span className="profile-weak-bar" />
                    <div className="profile-weak-main">
                      <b>{item.label}</b>
                      <em>{item.detail}</em>
                    </div>
                    <span className={`profile-weak-tag tone-${sev.tone}`}>{sev.label}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </article>

        <article className="profile-card">
          <div className="profile-card-title">
            <span className="profile-title-icon">⭐</span>
            <span>兴趣偏好</span>
          </div>
          {interests.length === 0 ? (
            <p className="profile-empty">多记录打卡与作品后，这里会呈现兴趣方向。</p>
          ) : (
            <div className="profile-interest-cloud">
              {interests.map((item) => (
                <span key={`${item.source}-${item.label}`} className="profile-interest">
                  <span className="profile-interest-emoji">{item.emoji}</span>
                  <span className="profile-interest-label">{item.label}</span>
                  <em>×{item.count}</em>
                </span>
              ))}
            </div>
          )}
        </article>

        <article className="profile-card profile-recent">
          <div className="profile-card-title">
            <span className="profile-title-icon">📈</span>
            <span>近期变化</span>
            <span className={`profile-trend tone-${trend.tone}`}>
              {trend.icon} {trend.label}
            </span>
          </div>
          <p className="profile-recent-summary">{recent.summary}</p>
          <ul className="profile-delta-row">
            <li>
              <span>打卡</span>
              <b className={deltaTone(recent.checkins.trend)}>
                {recent.checkins.current}
                <em> / {recent.checkins.previous}</em>
              </b>
            </li>
            <li>
              <span>作品</span>
              <b className={deltaTone(recent.works.trend)}>
                {recent.works.current}
                <em> / {recent.works.previous}</em>
              </b>
            </li>
            <li>
              <span>作业</span>
              <b className={deltaTone(recent.homeworkDone.trend)}>
                {recent.homeworkDone.current}
                <em> / {recent.homeworkDone.previous}</em>
              </b>
            </li>
            <li>
              <span>勋章</span>
              <b className={deltaTone(recent.badges.trend)}>
                {recent.badges.current}
                <em> / {recent.badges.previous}</em>
              </b>
            </li>
          </ul>
          {!compact && (
            <p className="profile-totals">
              累计打卡 {totals.checkins} 次 · 作品 {totals.works} 件 · 勋章 {totals.badges} 枚 · 闯关{' '}
              {totals.epicStages} 关
            </p>
          )}
        </article>
      </div>
    </section>
  )
}

function deltaTone(trend: ProfileTrend): string {
  return `profile-delta tone-${TREND_META[trend].tone}`
}
