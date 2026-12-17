import { useCallback, useEffect, useState, type JSX } from 'react'
import type { StoredClientLog } from '@shared/clientLogs'

function stampLabel(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value.slice(0, 16)
  return `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

const LEVEL_LABEL: Record<string, string> = {
  info: '提示',
  warn: '注意',
  error: '异常'
}

/**
 * 各端回传的问题清单：电视、投屏、手机连上电脑后出现的异常会自动落到这里，
 * 同时也写进日志目录下的 clients-日期.log，方便复制给开发者。
 */
export default function ClientLogPanel(): JSX.Element {
  const [logs, setLogs] = useState<StoredClientLog[]>([])
  const [hint, setHint] = useState('')
  const [open, setOpen] = useState(true)

  const refresh = useCallback(async () => {
    const api = window.babyAPI
    if (!api?.clientLogs) return
    try {
      setLogs(await api.clientLogs())
    } catch {
      setHint('读取回传记录失败，稍后重试')
    }
  }, [])

  useEffect(() => {
    void refresh()
    const api = window.babyAPI
    const off = api?.onClientLogsChanged?.((list) => setLogs(list))
    return () => {
      off?.()
    }
  }, [refresh])

  const openFolder = async (): Promise<void> => {
    const api = window.babyAPI
    if (!api?.openLogsFolder) return
    const result = await api.openLogsFolder()
    setHint(result.ok ? '已打开日志目录，文件名为 clients-日期.log' : result.error ?? '打开失败')
  }

  const exportBundle = async (): Promise<void> => {
    const api = window.babyAPI
    if (!api?.exportDiagnostics) return
    setHint('正在整理诊断包…')
    const result = await api.exportDiagnostics()
    if (result.cancelled) {
      setHint('已取消导出')
      return
    }
    setHint(
      result.ok
        ? `诊断包已保存：${result.path ?? ''}（仅含技术信息，不含孩子数据）`
        : result.error ?? '导出失败，请稍后重试'
    )
  }

  const recent = logs.slice(0, 12)

  return (
    <section className="panel-section client-log-panel">
      <div className="panel-section-head">
        <div>
          <h3>各端回传的问题</h3>
          <p className="panel-note">
            电视、投屏、手机连得上这台电脑时，出错会自动回传，按天存进日志目录，不看电视也能查。
          </p>
        </div>
        <div className="panel-section-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>
            刷新
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void openFolder()}>
            打开日志目录
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => void exportBundle()}>
            导出诊断包
          </button>
        </div>
      </div>

      <button
        type="button"
        className="client-log-toggle"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        {open ? '▾' : '▸'} 最近回传 {logs.length} 条
      </button>

      {open && recent.length > 0 && (
        <ul className="client-log-list">
          {recent.map((entry) => (
            <li key={entry.id} className={`client-log-item level-${entry.level}`}>
              <div className="client-log-meta">
                <span className="client-log-source">{entry.sourceLabel}</span>
                <span className="client-log-level">{LEVEL_LABEL[entry.level] ?? entry.level}</span>
                <span className="client-log-time">{stampLabel(entry.at || entry.receivedAt)}</span>
                {entry.deviceName && <span className="client-log-device">{entry.deviceName}</span>}
              </div>
              <p className="client-log-text">
                <em>{entry.topic}</em> {entry.message}
              </p>
              {entry.extra && Object.keys(entry.extra).length > 0 && (
                <p className="client-log-extra">
                  {Object.entries(entry.extra)
                    .map(([key, value]) => `${key}=${String(value)}`)
                    .join(' · ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {open && recent.length === 0 && (
        <p className="panel-note">还没有收到回传记录。电视或手机那边出问题时，会自动出现在这里。</p>
      )}

      {hint && <p className="panel-note">{hint}</p>}
    </section>
  )
}