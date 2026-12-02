import { useEffect, useState } from 'react'
import type { BackupConfig, BackupState } from '@shared/types'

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

function statusLabel(state: BackupState): { text: string; ok: boolean } {
  if (state.running) return { text: '备份中…', ok: true }
  if (state.status.lastResult === 'fail') return { text: '上次备份失败', ok: false }
  if (!state.config.enabled) return { text: '未开启', ok: false }
  if (!state.config.dir) return { text: '待选择目录', ok: false }
  if (state.status.lastResult === 'ok') return { text: '已开启', ok: true }
  return { text: '已开启 · 等待首次备份', ok: true }
}

export default function BackupCard() {
  const api = window.babyAPI
  const [state, setState] = useState<BackupState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [keepDraft, setKeepDraft] = useState('7')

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
      if (alive) setState(next)
    })
    return () => {
      alive = false
      off?.()
    }
  }, [api])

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
        <span className={`settings-badge ${badge.ok ? 'ok' : ''}`}>{badge.text}</span>
      </div>

      <div className="settings-row">
        <div>
          <strong>自动备份</strong>
          <p>每天到点自动把本机数据备份到指定目录，电脑关机或休眠时当天不补跑</p>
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
          <p title={config.dir}>{config.dir || '还没有选择，点右侧按钮挑一个文件夹'}</p>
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
            恢复方法：退出应用后，把备份目录里的 growup.db 与 works / child-photos / recordings
            覆盖回 %APPDATA%\GrowBuddy 即可。
          </p>
        </div>
      </div>
    </div>
  )
}
