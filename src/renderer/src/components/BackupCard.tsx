import { useCallback, useEffect, useState } from 'react'
import { summarizeRecentDays } from '@shared/backup'
import type { BackupConfig, BackupHistoryEntry, BackupState } from '@shared/types'

/** 设置页只看最近 7 天，和「保留 7 份」默认值一致 */
const RECENT_DAYS = 7

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function formatTime(value: string | null): string {
  if (!value) return '还没有备份过'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const text = value >= 10 || unit === 0 ? Math.round(value).toString() : value.toFixed(1)
  return `${text} ${units[unit]}`
}

function statusLabel(state: BackupState): { text: string; tone: 'ok' | 'off' | 'warn' } {
  if (state.running) return { text: '备份中…', tone: 'ok' }
  if (state.status.lastResult === 'fail') return { text: '上次备份失败', tone: 'warn' }
  if (!state.config.enabled) return { text: '未开启', tone: 'off' }
  if (!state.config.dir) return { text: '待选择目录', tone: 'off' }
  if (state.status.lastResult === 'ok') return { text: '已开启', tone: 'ok' }
  return { text: '已开启 · 等待首次备份', tone: 'ok' }
}

export default function BackupCard() {
  const api = window.babyAPI
  const [state, setState] = useState<BackupState | null>(null)
  const [history, setHistory] = useState<BackupHistoryEntry[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [keepDraft, setKeepDraft] = useState('7')
  /** 正在二次确认的备份路径：恢复会覆盖数据，必须再点一次 */
  const [confirming, setConfirming] = useState('')
  const [restoring, setRestoring] = useState(false)
  const [restoreNotice, setRestoreNotice] = useState('')

  const reloadHistory = useCallback(() => {
    const load = window.babyAPI?.backupHistory
    if (!load) return
    void load()
      .then((list) => setHistory(list))
      .catch(() => setHistory([]))
  }, [])

  useEffect(() => {
    if (!api?.backupGetState) return
    let alive = true
    void api
      .backupGetState()
      .then((next) => {
        if (alive) setState(next)
      })
      .catch((err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : '读取备份配置失败')
      })
    const off = api.onBackupState?.((next) => {
      if (!alive) return
      setState(next)
      // 备份跑完（或目录换掉）后刷新历史，让「最近 7 天」立刻反映结果
      if (!next.running) reloadHistory()
    })
    reloadHistory()
    return () => {
      alive = false
      off?.()
    }
  }, [api, reloadHistory])

  useEffect(() => {
    if (!state) return
    setKeepDraft(String(state.config.keep))
  }, [state?.config.keep])

  if (!api?.backupGetState) {
    return (
      <div className="settings-card" id="set-backup">
        <div className="settings-card-head">
          <h4>数据备份</h4>
        </div>
        <p className="hint">自动备份只在电脑桌面端可用，手机和平板上的数据随电脑一起备份。</p>
      </div>
    )
  }

  if (!state) {
    return (
      <div className="settings-card" id="set-backup">
        <div className="settings-card-head">
          <h4>数据备份</h4>
        </div>
        <p className="hint">正在读取备份设置…</p>
      </div>
    )
  }

  const config = state.config
  const badge = statusLabel(state)
  const days = summarizeRecentDays(history, RECENT_DAYS)
  const covered = days.filter((day) => day.count > 0).length
  const todayKey = days.length > 0 ? days[days.length - 1].date : ''
  const recent = history.slice(0, RECENT_DAYS)

  const update = async (patch: Partial<BackupConfig>) => {
    setError('')
    try {
      setState(await api.backupUpdateConfig!(patch))
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存备份设置失败')
    }
  }

  const pickDir = async (enableAfterPick: boolean) => {
    setError('')
    try {
      const dir = await api.backupPickDir!()
      if (!dir) return
      await update(enableAfterPick ? { dir, enabled: true } : { dir })
    } catch (err) {
      setError(err instanceof Error ? err.message : '选择备份目录失败')
    }
  }

  const runNow = async () => {
    setError('')
    setBusy(true)
    try {
      const result = await api.backupRun!()
      if (!result.ok) setError(result.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : '备份失败')
    } finally {
      setBusy(false)
      reloadHistory()
    }
  }

  /**
   * 恢复所选备份。成功后主进程会重启应用，这里的界面马上就会被替换掉，
   * 所以只负责把「正在恢复」的状态亮出来，不再往下做清理。
   */
  const runRestore = async (entry: BackupHistoryEntry) => {
    if (!api.backupRestore) {
      setError('当前版本还不支持在设置页恢复')
      return
    }
    setError('')
    setRestoreNotice('')
    setConfirming('')
    setRestoring(true)
    try {
      const result = await api.backupRestore(entry.path)
      setRestoreNotice(result.message)
      if (!result.ok) {
        setError(result.message)
        // 已经停过库的话应用照样要重启，界面保持禁用
        setRestoring(result.closedDatabase === true)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '恢复失败')
      setRestoring(false)
    }
  }

  const toggleAuto = () => {
    if (!config.dir) {
      void pickDir(true)
      return
    }
    void update({ enabled: !config.enabled })
  }

  const commitKeep = () => {
    const value = Number(keepDraft)
    if (!Number.isFinite(value) || value < 1 || value > 30) {
      setKeepDraft(String(config.keep))
      return
    }
    const next = Math.round(value)
    if (next === config.keep) {
      setKeepDraft(String(next))
      return
    }
    setKeepDraft(String(next))
    void update({ keep: next })
  }

  const running = state.running || busy
  const lastText = state.status.lastAt
    ? `${formatTime(state.status.lastAt)} · ${
        state.status.lastResult === 'ok'
          ? state.status.lastMessage || `已备份 ${formatBytes(state.status.lastBytes)}`
          : state.status.lastMessage || '备份失败'
      }`
    : '还没有备份过'

  return (
    <div className="settings-card" id="set-backup">
      <div className="settings-card-head">
        <h4>数据备份</h4>
        <span className={`settings-badge ${badge.tone}`}>{badge.text}</span>
      </div>

      <div className="settings-row">
        <div>
          <strong>自动备份</strong>
          <p>默认开启：每天到点自动把本机数据备份一份，电脑关机或休眠时当天不补跑</p>
        </div>
        <button
          type="button"
          className={`switch ${config.enabled ? 'on' : ''}`}
          role="switch"
          aria-checked={config.enabled}
          aria-label="自动备份"
          onClick={toggleAuto}
        >
          <span />
        </button>
      </div>

      <div className="settings-row sub">
        <div>
          <strong>备份目录</strong>
          <p title={config.dir}>
            {config.dir || '还没有可用位置，点右侧按钮挑一个文件夹'}
          </p>
          <p className="hint">
            默认自动选非系统盘、且不与应用安装在同一块盘的固定磁盘；剩下的盘都不够用时才退回系统盘或「文档」目录。
          </p>
        </div>
        <div className="settings-inline">
          {config.dir && (
            <button
              type="button"
              className="btn btn-ghost small"
              onClick={() => void api.backupOpenFolder?.(config.dir)}
            >
              打开
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary small"
            onClick={() => void pickDir(false)}
          >
            选择目录
          </button>
        </div>
      </div>

      <div className="settings-row sub">
        <div>
          <strong>每天备份时间</strong>
          <p>电脑在这之后保持开机就会自动备份；当天已经备过一份时不再重复</p>
        </div>
        <input
          type="time"
          className="num-input"
          value={config.time}
          onChange={(event) => {
            if (event.target.value) void update({ time: event.target.value })
          }}
        />
      </div>

      <div className="settings-row sub">
        <div>
          <strong>包含作品照片与录屏</strong>
          <p>
            {config.includeMedia
              ? '数据库、作品照片、孩子照片与录屏全部备份，体积大、耗时长'
              : '只备份数据库（几 MB，很快）；照片和录屏需要时再手动从数据目录取'}
          </p>
        </div>
        <button
          type="button"
          className={`switch ${config.includeMedia ? 'on' : ''}`}
          role="switch"
          aria-checked={config.includeMedia}
          aria-label="包含作品照片与录屏"
          onClick={() => void update({ includeMedia: !config.includeMedia })}
        >
          <span />
        </button>
      </div>

      <div className="settings-row sub">
        <div>
          <strong>保留份数</strong>
          <p>只保留最近几份备份，更早的自动清理；1–30 份</p>
        </div>
        <input
          type="number"
          className="num-input"
          min={1}
          max={30}
          value={keepDraft}
          onChange={(event) => setKeepDraft(event.target.value)}
          onBlur={() => commitKeep()}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commitKeep()
          }}
        />
      </div>

      <div className="backup-history">
        <div className="backup-history-head">
          <strong>最近 {RECENT_DAYS} 天</strong>
          <span className="hint">
            {covered > 0
              ? `${covered} 天有备份${covered === RECENT_DAYS ? '，每天都备到了' : ''}`
              : '还没有备份记录'}
          </span>
        </div>
        <div className="backup-days">
          {days.map((day) => {
            const date = new Date(`${day.date}T00:00:00`)
            const isToday = day.date === todayKey
            const label = isToday ? '今天' : WEEKDAYS[date.getDay()]
            return (
              <div
                key={day.date}
                className={`backup-day ${day.count > 0 ? 'has' : ''}`}
                title={
                  day.count > 0
                    ? `${day.date} 备份 ${day.count} 份，共 ${formatBytes(day.bytes)}`
                    : `${day.date} 没有备份`
                }
              >
                <span className="backup-day-label">{label}</span>
                <span className="backup-day-date">{day.date.slice(5)}</span>
                <span className="backup-day-size">
                  {day.count > 0 ? formatBytes(day.bytes) : '—'}
                </span>
              </div>
            )
          })}
        </div>
        {recent.length > 0 && (
          <ul className="backup-list">
            {recent.map((entry) => (
              <li key={entry.path}>
                <span className="backup-list-time">{formatTime(entry.createdAt)}</span>
                <span className="backup-list-meta">
                  {entry.mode === 'manual' ? '手动' : '自动'} · {formatBytes(entry.bytes)}
                  {entry.includeMedia ? ' · 含照片与录屏' : ' · 仅数据库'}
                </span>
                <span className="backup-list-actions">
                  {confirming === entry.path ? (
                    <>
                      <span className="backup-list-warn">会覆盖当前数据</span>
                      <button
                        type="button"
                        className="btn btn-danger small"
                        disabled={restoring}
                        onClick={() => void runRestore(entry)}
                      >
                        确认恢复
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        disabled={restoring}
                        onClick={() => setConfirming('')}
                      >
                        取消
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        disabled={restoring}
                        onClick={() => void api.backupOpenFolder?.(entry.path)}
                      >
                        打开
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary small"
                        disabled={restoring}
                        onClick={() => {
                          setError('')
                          setConfirming(entry.path)
                        }}
                      >
                        恢复
                      </button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        {recent.length > 0 && (
          <p className="hint">
            恢复会先把当前数据存一份到 restore-points，再替换数据库与照片；恢复完应用会自动重启，重启前别关窗口。
          </p>
        )}
        {restoring && <p className="hint">正在恢复，马上会重启应用…</p>}
        {restoreNotice && <p className="hint">{restoreNotice}</p>}
      </div>

      <div className="settings-row sub">
        <div>
          <strong>立即备份</strong>
          <p>{running ? state.message || '正在备份…' : lastText}</p>
        </div>
        <button
          type="button"
          className="btn btn-primary small"
          disabled={running || !config.dir}
          onClick={() => void runNow()}
        >
          {running ? '备份中…' : '立即备份'}
        </button>
      </div>

      {error && (
        <div className="settings-row sub">
          <div>
            <p className="mi-error">{error}</p>
          </div>
        </div>
      )}

      <div className="settings-row sub">
        <div>
          <p className="hint">
            也可以手动恢复：退出应用后，把备份目录里的 growup.db 与 works / child-photos /
            recordings 覆盖回 %APPDATA%\GrowBuddy 即可。
          </p>
        </div>
      </div>
    </div>
  )
}
