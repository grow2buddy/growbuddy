import type { ChannelState } from '../lib/sync'

interface Props {
  channel: ChannelState
  channelLabel: string
  syncing: boolean
  pending: number
  desktopOnline: boolean
}

export default function ConnectionBadge({
  channel,
  channelLabel,
  syncing,
  pending,
  desktopOnline
}: Props) {
  let tone = 'muted'
  let text = channelLabel || '未连接'
  if (syncing) {
    tone = 'busy'
    text = '同步中…'
  } else if (channel === 'lan') {
    tone = 'ok'
    text = '局域网直连'
  } else if (channel === 'cloud') {
    tone = 'cloud'
    text = '云端同步'
  } else if (channel === 'offline' || !desktopOnline) {
    tone = 'warn'
    text = '电脑未连接'
  }
  return (
    <div className={`conn-badge tone-${tone}`} role="status" aria-live="polite">
      <span className="conn-dot" aria-hidden="true" />
      <span>{text}</span>
      {pending > 0 && <span className="conn-pending">{pending} 条待同步</span>}
    </div>
  )
}
