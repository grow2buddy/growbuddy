import { useCallback, useEffect, useMemo, useState } from 'react'
import type {
  TxLogEntry,
  TxLogExportFormat,
  TxLogOp,
  TxLogQueryResult,
  TxLogRetentionDays,
  TxLogStats,
  TxLogVerifyResult
} from '@shared/txlog/types'
import { useApp } from '../../store'
import { confirm } from '../../lib/confirm'

const ENTITIES = [
  'children',
  'activities',
  'goals',
  'checkins',
  'ledger',
  'rewards',
  'redemptions',
  'awards',
  'habitRules',
  'habitObservations',
  'pets',
  'settings'
]

const OPS = ['', 'create', 'update', 'delete', 'batch', 'restore', 'import', 'migrate', 'sync', 'intent', 'result']

const OP_LABEL: Record<string, string> = {
  create: '新增',
  update: '更新',
  delete: '删除',
  batch: '批量',
  restore: '恢复',
  import: '导入',
  migrate: '迁移',
  sync: '同步',
  intent: '意图',
  result: '结果'
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

const TXLOG_TZ_OFFSET_MS = 8 * 60 * 60 * 1000

function dateKey(date: Date): string {
  const shanghai = new Date(date.getTime() + TXLOG_TZ_OFFSET_MS)
  return `${shanghai.getUTCFullYear()}-${pad2(shanghai.getUTCMonth() + 1)}-${pad2(
    shanghai.getUTCDate()
  )}`
}

function defaultRange(): { from: string; to: string } {
  const today = new Date()
  const start = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000)
  return { from: dateKey(start), to: dateKey(today) }
}

function formatTime(ts: number): string {
  // 段日界与页面时间统一固定 Asia/Shanghai（UTC+8）
  const date = new Date(ts + TXLOG_TZ_OFFSET_MS)
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(
    date.getUTCDate()
  )} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:${pad2(date.getUTCSeconds())}`
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`
}

interface PinPromptProps {
  title: string
  busy: boolean
  error: string | null
  onCancel: () => void
  onSubmit: (pin: string) => void
}

function PinPrompt({ title, busy, error, onCancel, onSubmit }: PinPromptProps) {
  const [value, setValue] = useState('')
  return (
    <div className="modal-backdrop" onMouseDown={onCancel}>
      <div className="pin-panel" onMouseDown={(event) => event.stopPropagation()}>
        <div className="pin-head">
          <span className="pin-icon">🔒</span>
          <h3>{title}</h3>
          <p>请输入 4–6 位家长 PIN</p>
        </div>
        <input
          className="txlog-pin-input"
          type="password"
          inputMode="numeric"
          autoFocus
          maxLength={6}
          value={value}
          onChange={(event) => setValue(event.target.value.replace(/\D/g, '').slice(0, 6))}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && /^\d{4,6}$/.test(value)) onSubmit(value)
          }}
          aria-label="家长 PIN"
        />
        {error && <p className="pin-error visible">{error}</p>}
        <div className="txlog-pin-actions">
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !/^\d{4,6}$/.test(value)}
            onClick={() => onSubmit(value)}
          >
            {busy ? '校验中…' : '确认'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** 家长端事务日志：筛选、分页、详情、导出、清空、链校验 */
export default function ParentTxLogTab() {
  const { data, actions } = useApp()
  const initial = defaultRange()
  const [from, setFrom] = useState(initial.from)
  const [to, setTo] = useState(initial.to)
  const [entity, setEntity] = useState('')
  const [op, setOp] = useState<TxLogOp | ''>('')
  const [page, setPage] = useState(1)
  const pageSize = 20
  const [result, setResult] = useState<TxLogQueryResult | null>(null)
  const [count, setCount] = useState(0)
  const [stats, setStats] = useState<TxLogStats | null>(null)
  const [verify, setVerify] = useState<TxLogVerifyResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [selected, setSelected] = useState<TxLogEntry | null>(null)
  const [pinAction, setPinAction] = useState<'export' | 'clear' | null>(null)
  const [pinFormat, setPinFormat] = useState<TxLogExportFormat>('jsonl')
  const [pinBusy, setPinBusy] = useState(false)
  const [pinError, setPinError] = useState<string | null>(null)
  const [setupPin, setSetupPin] = useState('')
  const [setupError, setSetupError] = useState<string | null>(null)

  const api = window.babyAPI

  const refreshStats = useCallback(async () => {
    if (!api?.txlogStats) return
    const next = await api.txlogStats().catch(() => null)
    setStats(next)
  }, [api])

  const load = useCallback(async () => {
    if (!api?.txlogQuery) {
      setMessage('当前环境不支持事务日志（需要桌面端）')
      return
    }
    setLoading(true)
    setMessage(null)
    try {
      const filter = { from, to, entity: entity || undefined, op: op || undefined, page, pageSize }
      const [next, total] = await Promise.all([
        api.txlogQuery(filter),
        api.txlogCount ? api.txlogCount(filter) : Promise.resolve(0)
      ])
      setResult(next)
      setCount(total)
      if (next.error) setMessage(next.error)
    } catch (error) {
      setResult({ entries: [], total: 0, durationMs: 0, nextCursor: null })
      setCount(0)
      setMessage(error instanceof Error ? error.message : String(error))
    } finally {
      setLoading(false)
    }
  }, [api, from, to, entity, op, page])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    void refreshStats()
  }, [refreshStats])

  const totalPages = Math.max(1, Math.ceil(count / pageSize))
  const pageEntries = result?.entries ?? []
  const hasPin = Boolean(stats?.hasPin)
  const lockedUntil = stats?.pinLockedUntil ?? null

  const summary = useMemo(() => {
    const groups = new Map<string, number>()
    for (const entry of pageEntries) groups.set(entry.entity, (groups.get(entry.entity) ?? 0) + 1)
    return [...groups.entries()].slice(0, 6)
  }, [pageEntries])

  const entityOptions = useMemo(() => {
    const keys = data
      ? Object.keys(data).filter((key) =>
          Array.isArray((data as unknown as Record<string, unknown>)[key])
        )
      : []
    return [...new Set([...ENTITIES, ...keys])]
  }, [data])

  const savePin = () => {
    if (!/^\d{4,6}$/.test(setupPin)) {
      setSetupError('请设置 4–6 位数字 PIN')
      return
    }
    setSetupError(null)
    actions.updateSettings({ parentPin: setupPin, pinConfigured: true })
    setSetupPin('')
    actions.showToast('家长 PIN 已设置，可用于导出与清空')
    window.setTimeout(() => void refreshStats(), 600)
  }

  const openPin = (action: 'export' | 'clear', format: TxLogExportFormat = 'jsonl') => {
    if (!hasPin) {
      setMessage('请先设置 4–6 位家长 PIN，未设置时导出/清空不可用')
      return
    }
    if (lockedUntil && lockedUntil > Date.now()) {
      setMessage('PIN 失败次数过多，请 5 分钟后再试')
      return
    }
    setPinFormat(format)
    setPinError(null)
    setPinAction(action)
  }

  const submitPin = async (pin: string) => {
    if (!pinAction || !api) return
    setPinBusy(true)
    setPinError(null)
    try {
      if (pinAction === 'export') {
        const response = await api.txlogExport?.({
          format: pinFormat,
          filter: { from, to, entity: entity || undefined, op: op || undefined },
          pin
        })
        if (response?.ok) {
          const note = response.error ? `；${response.error}` : ''
          setMessage(`已导出 ${response.count ?? 0} 条到 ${response.path ?? ''}${note}`)
          actions.showToast(response.error ? '导出完成，但审计写入失败' : `导出完成：${response.path ?? ''}`)
          setPinAction(null)
        } else {
          setPinError(response?.error ?? '导出失败')
        }
      } else {
        const ok = await confirm({
          title: '清空事务日志？',
          message: '会先写入「已清空」manifest 元记录，再删除全部日志段；不影响业务数据库。',
          detail: '清空后 seq 继续全局递增，chainId 换新。',
          tone: 'danger',
          confirmText: '清空日志'
        })
        if (!ok) {
          setPinAction(null)
          return
        }
        const response = await api.txlogClear?.({ pin })
        if (response?.ok) {
          const summary = `已清空 ${response.removedEntries ?? 0} 条（${response.removedSegments ?? 0} 个段），新 chainId：${
            response.newChainId ?? ''
          }`
          actions.showToast('事务日志已清空')
          setPinAction(null)
          setPage(1)
          await refreshStats()
          // load() 开头会 setMessage(null)，所以这句必须放在重新查询之后，否则用户根本看不到清空结果
          await load()
          setMessage(summary)
        } else {
          setPinError(response?.error ?? '清空失败')
        }
      }
    } catch (error) {
      setPinError(error instanceof Error ? error.message : String(error))
    } finally {
      setPinBusy(false)
      await refreshStats()
    }
  }

  const runVerify = async () => {
    if (!api?.txlogVerify) return
    const next = await api.txlogVerify().catch(() => null)
    setVerify(next)
    if (!next) setMessage('链校验失败：无法读取日志')
    else if (next.ok) actions.showToast('哈希链校验通过')
    else setMessage(`发现 ${next.issues.length} 个链问题，请查看校验详情`)
    await refreshStats()
  }

  const changeRetention = async (days: TxLogRetentionDays) => {
    if (!api?.txlogSetRetention) return
    const next = await api.txlogSetRetention(days)
    if (next) {
      actions.showToast(`日志保留期已设为 ${next} 天`)
      await refreshStats()
    }
  }

  return (
    <section className="panel-section txlog-page" data-testid="txlog-page">
      <div className="panel-section-head">
        <div>
          <h2>事务日志</h2>
          <p className="panel-sub">
            仅保存在本机 userData/txlog，不写业务库、不进同步分区；日期与时间固定按 Asia/Shanghai（UTC+8）显示，导出与清空需要家长 PIN。
          </p>
        </div>
        <div className="panel-head-actions">
          <button type="button" className="btn small" onClick={() => void runVerify()} data-testid="txlog-verify">
            校验哈希链
          </button>
          <button type="button" className="btn small" onClick={() => void load()} disabled={loading}>
            {loading ? '刷新中…' : '刷新'}
          </button>
        </div>
      </div>

      {(stats?.gapCount ?? 0) > 0 && (
        <div className="txlog-gap-banner" role="alert" data-testid="txlog-gap-warning">
          <strong>日志缺口</strong>
          <span>
            有 {stats?.gapCount} 条业务提交未能写入日志（最近：{stats?.lastGapError ?? '未知原因'}）。
            业务数据不受影响，缺口记录在 txlog/gaps.jsonl。
          </span>
        </div>
      )}

      {stats?.manifestWarning && (
        <div className="txlog-gap-banner" role="status">
          manifest.jsonl 已超过 10MB（只告警，不删除；审计记录永久保留）。
        </div>
      )}

      {stats?.gapsWarning && (
        <div className="txlog-gap-banner" role="status">
          gaps.jsonl 已超过 10MB（只告警，不删除；缺口记录永久保留）。
        </div>
      )}

      <div className="txlog-stats">
        <span>chainId：{stats?.chainId ?? '—'}</span>
        <span>全局 seq：{stats?.lastSeq ?? 0}</span>
        <span>段：{stats?.segmentCount ?? 0}</span>
        <span>总大小：{formatBytes(stats?.totalBytes ?? 0)} / 256MB</span>
        <span>保留：{stats?.retentionDays ?? 90} 天</span>
        <span>缺口：{stats?.gapCount ?? 0}</span>
      </div>

      {stats?.lastClearAt && (
        <div className="txlog-clear-meta" data-testid="txlog-last-clear">
          最近清空：{formatTime(stats.lastClearAt)} · 操作者 {stats.lastClearOperator ?? 'parent'} · 范围{' '}
          {stats.lastClearRange ?? '全部'}
        </div>
      )}

      {!hasPin && (
        <div className="txlog-setup-pin">
          <div>
            <strong>尚未设置家长 PIN</strong>
            <p>默认 1234 视为未设置。请先设置 4–6 位数字 PIN，导出/清空才会启用。</p>
          </div>
          <div className="txlog-setup-row">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={setupPin}
              onChange={(event) => setSetupPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="4–6 位数字"
              aria-label="设置家长 PIN"
            />
            <button type="button" className="btn btn-primary small" onClick={savePin}>
              设置 PIN
            </button>
          </div>
          {setupError && <p className="pin-error visible">{setupError}</p>}
        </div>
      )}

      <div className="txlog-filters">
        <label>
          开始
          <input type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1) }} />
        </label>
        <label>
          结束
          <input type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1) }} />
        </label>
        <label>
          实体
          <select value={entity} onChange={(event) => { setEntity(event.target.value); setPage(1) }}>
            <option value="">全部</option>
            {entityOptions.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          操作
          <select value={op} onChange={(event) => { setOp(event.target.value as TxLogOp | ''); setPage(1) }}>
            {OPS.map((item) => (
              <option key={item || 'all'} value={item}>{item ? OP_LABEL[item] ?? item : '全部'}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="txlog-actions">
        <button
          type="button"
          className="btn small"
          onClick={() => openPin('export', 'jsonl')}
          disabled={!hasPin || Boolean(lockedUntil && lockedUntil > Date.now())}
        >
          导出 JSONL
        </button>
        <button
          type="button"
          className="btn small"
          onClick={() => openPin('export', 'csv')}
          disabled={!hasPin || Boolean(lockedUntil && lockedUntil > Date.now())}
        >
          导出 CSV
        </button>
        <button
          type="button"
          className="btn small"
          onClick={() => openPin('export', 'zip')}
          disabled={!hasPin || Boolean(lockedUntil && lockedUntil > Date.now())}
        >
          导出 ZIP
        </button>
        <button
          type="button"
          className="btn small danger"
          onClick={() => openPin('clear')}
          disabled={!hasPin || Boolean(lockedUntil && lockedUntil > Date.now())}
          data-testid="txlog-clear"
        >
          清空日志
        </button>
        <label className="txlog-retention">
          保留
          <select
            value={stats?.retentionDays ?? 90}
            onChange={(event) => void changeRetention(Number(event.target.value) === 180 ? 180 : 90)}
          >
            <option value={90}>90 天</option>
            <option value={180}>180 天</option>
          </select>
        </label>
      </div>

      <p className="txlog-hint">
        导出文件包含本地原始 entityId（业务 UUID），仅供家长留存，请勿上传或外发；导出/清空需要家长 PIN。
      </p>

      {message && <div className="txlog-message">{message}</div>}

      {verify && (
        <div className={`txlog-verify ${verify.ok ? 'ok' : 'bad'}`} data-testid="txlog-verify-result">
          校验：{verify.ok ? '通过' : `${verify.issues.length} 个问题`} · 条目 {verify.checkedEntries} · 段{' '}
          {verify.checkedSegments} · manifest {verify.manifestOk ? 'OK' : '异常'} · gaps{' '}
          {verify.gapsOk ? 'OK' : '异常'} · {verify.durationMs}ms
          {!verify.ok && (
            <ul>
              {verify.issues.slice(0, 8).map((issue, index) => (
                <li key={index}>{issue.detail}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="txlog-summary">
        <span>共 {count} 条</span>
        <span>耗时 {result?.durationMs ?? 0}ms</span>
        {summary.map(([key, value]) => (
          <span key={key}>{key} {value}</span>
        ))}
      </div>

      <div className="txlog-table-wrap">
        <table className="txlog-table">
          <thead>
            <tr>
              <th>seq</th>
              <th>时间</th>
              <th>操作</th>
              <th>实体</th>
              <th>实体 ID</th>
              <th>变更字段</th>
            </tr>
          </thead>
          <tbody>
            {pageEntries.length === 0 && (
              <tr>
                <td colSpan={6} className="txlog-empty">
                  {loading ? '加载中…' : '当前筛选没有日志'}
                </td>
              </tr>
            )}
            {pageEntries.map((entry) => (
              <tr
                key={`${entry.chainId}-${entry.seq}`}
                className={selected?.seq === entry.seq ? 'active' : ''}
                onClick={() => setSelected(entry)}
              >
                <td>{entry.seq}</td>
                <td>{formatTime(entry.ts)}</td>
                <td>{OP_LABEL[entry.op] ?? entry.op}</td>
                <td>{entry.entity}</td>
                <td className="mono">{entry.entityId ?? '—'}</td>
                <td>{entry.changed?.join(', ') ?? (entry.op === 'delete' ? '整条删除' : '—')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="txlog-pager">
        <button type="button" className="btn small" disabled={page <= 1} onClick={() => setPage(page - 1)}>
          上一页
        </button>
        <span>
          第 {page} / {totalPages} 页
        </span>
        <button
          type="button"
          className="btn small"
          disabled={page >= totalPages}
          onClick={() => setPage(page + 1)}
        >
          下一页
        </button>
      </div>

      {selected && (
        <div className="txlog-detail" data-testid="txlog-detail">
          <div className="txlog-detail-head">
            <strong>
              #{selected.seq} · {OP_LABEL[selected.op] ?? selected.op} · {selected.entity}
            </strong>
            <button type="button" className="btn small" onClick={() => setSelected(null)}>
              收起
            </button>
          </div>
          <dl>
            <dt>时间</dt>
            <dd>{formatTime(selected.ts)}（{selected.ts}）</dd>
            <dt>entityId</dt>
            <dd className="mono">{selected.entityId ?? '—'}</dd>
            <dt>changed</dt>
            <dd>{selected.changed?.join(', ') || '—'}</dd>
            <dt>before</dt>
            <dd>
              <pre>{JSON.stringify(selected.before, null, 2)}</pre>
            </dd>
            <dt>after</dt>
            <dd>
              <pre>{JSON.stringify(selected.after, null, 2)}</pre>
            </dd>
            <dt>prevHash / hash</dt>
            <dd className="mono">
              {selected.prevHash ?? 'null'}
              <br />
              {selected.hash}
            </dd>
          </dl>
        </div>
      )}

      {pinAction && (
        <PinPrompt
          title={pinAction === 'export' ? '验证 PIN 后导出' : '验证 PIN 后清空'}
          busy={pinBusy}
          error={pinError}
          onCancel={() => setPinAction(null)}
          onSubmit={(pin) => void submitPin(pin)}
        />
      )}

      {data && !hasPin && (
        <p className="txlog-hint">家长中心仍可用默认 1234 进入；事务日志的导出/清空必须使用自设 PIN。</p>
      )}
    </section>
  )
}
