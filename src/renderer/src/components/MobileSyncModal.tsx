import { useEffect, useRef, useState } from 'react'
import Modal from './Modal'
import { parseHostInput } from '../lib/mobilelink/client'
import type { DiscoveredHost } from '../lib/mobilelink/discovery'
import { formatBytes, useMobileLink } from '../lib/mobilelink/useMobileLink'

interface Props {
  onClose: () => void
}

const CODE_LENGTH = 6

function formatTime(value: string | null): string {
  if (!value) return '还没有同步过'
  const time = new Date(value)
  const diff = Date.now() - time.getTime()
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  return time.toLocaleDateString('zh-CN')
}

export default function MobileSyncModal({ onClose }: Props) {
  const link = useMobileLink()
  const [selected, setSelected] = useState<DiscoveredHost | null>(null)
  const [manual, setManual] = useState('')
  const [code, setCode] = useState<string[]>(Array(CODE_LENGTH).fill(''))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [confirmUnlink, setConfirmUnlink] = useState(false)
  const boxes = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    void link.refreshStats()
    if (!link.paired) void link.scan()
    // 只在打开时初始化一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const target = selected
    ? { host: selected.ip, port: selected.port }
    : parseHostInput(manual)

  const setCodeAt = (index: number, value: string) => {
    const digits = value.replace(/\D/g, '')
    if (!digits) {
      setCode((prev) => prev.map((item, i) => (i === index ? '' : item)))
      return
    }
    setError(null)
    setCode((prev) => {
      const next = [...prev]
      for (let offset = 0; index + offset < CODE_LENGTH && offset < digits.length; offset += 1) {
        next[index + offset] = digits[offset]
      }
      return next
    })
    const focusIndex = Math.min(CODE_LENGTH - 1, index + digits.length)
    boxes.current[focusIndex]?.focus()
  }

  const handlePair = async () => {
    if (!target) {
      setError('先选中这台电脑，或输入电脑 IP')
      return
    }
    const pin = code.join('')
    if (pin.length !== CODE_LENGTH) {
      setError('请输入 6 位配对码')
      return
    }
    setBusy(true)
    setError(null)
    const result = await link.pair({ host: target.host, port: target.port, code: pin })
    setBusy(false)
    if (!result.ok) {
      setError(result.error ?? '配对失败，请重试')
      setCode(Array(CODE_LENGTH).fill(''))
      boxes.current[0]?.focus()
      return
    }
    setCode(Array(CODE_LENGTH).fill(''))
    setNote('配对成功，正在同步数据…')
  }

  const handleSync = async () => {
    setBusy(true)
    setNote(null)
    await link.sync()
    setBusy(false)
  }

  const handleClean = async () => {
    setBusy(true)
    const freed = await link.cleanPhotos()
    setBusy(false)
    setNote(freed.count > 0 ? `已清理 ${freed.count} 张照片，释放 ${formatBytes(freed.bytes)}` : '没有可清理的照片')
  }

  const pinReady = code.every((item) => item)

  return (
    <Modal
      title="手机与电脑同步"
      wide
      onClose={onClose}
      footer={
        link.paired ? (
          <div className="mobile-sync-foot">
            <button type="button" className="btn btn-primary" onClick={handleSync} disabled={busy || link.status === 'syncing'}>
              {link.status === 'syncing' ? '同步中…' : '立即同步'}
            </button>
            {confirmUnlink ? (
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  await link.unlink()
                  setConfirmUnlink(false)
                  setNote('已断开，电脑上的数据不会删除')
                }}
              >
                确认断开？
              </button>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmUnlink(true)}>
                断开连接
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      <div className="mobile-sync">
        {!link.paired ? (
          <>
            <section className="mobile-sync-hero">
              <div className="mobile-sync-emoji" aria-hidden="true">
                💻
              </div>
              <div>
                <h4>连上家里的电脑</h4>
                <p>确认手机和电脑在同一个 Wi-Fi，电脑上打开「家长模式 → 设置 → 手机与平板」查看配对码。</p>
              </div>
            </section>

            <section className="mobile-sync-block">
              <div className="mobile-sync-block-head">
                <h5>附近的电脑</h5>
                <button
                  type="button"
                  className="btn btn-ghost small"
                  onClick={() => void link.scan()}
                  disabled={link.scanning}
                >
                  {link.scanning ? '扫描中…' : '重新扫描'}
                </button>
              </div>
              {link.scanning && (
                <div className="mobile-sync-scanning" aria-label="正在扫描">
                  <span />
                  <span />
                  <span />
                </div>
              )}
              {!link.scanning && link.hosts.length === 0 && (
                <p className="mobile-sync-empty">没找到电脑？确认电脑端已启动并放行防火墙，或在下面手动输入 IP。</p>
              )}
              <div className="mobile-sync-hosts">
                {link.hosts.map((host) => (
                  <button
                    key={`${host.ip}:${host.port}`}
                    type="button"
                    className={`mobile-sync-host ${selected?.ip === host.ip ? 'active' : ''}`}
                    onClick={() => {
                      setSelected(host)
                      setError(null)
                      boxes.current[0]?.focus()
                    }}
                  >
                    <span className="mobile-sync-host-icon" aria-hidden="true">
                      🖥️
                    </span>
                    <span className="mobile-sync-host-text">
                      <strong>{host.name || '家里的电脑'}</strong>
                      <small>
                        {host.ip}:{host.port}
                      </small>
                    </span>
                    <span className="mobile-sync-host-pick">{selected?.ip === host.ip ? '已选择' : '选择'}</span>
                  </button>
                ))}
              </div>
              <label className="mobile-sync-manual">
                <span>手动输入电脑地址</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="例如 192.168.1.8"
                  value={manual}
                  onChange={(event) => {
                    setManual(event.target.value)
                    setSelected(null)
                    setError(null)
                  }}
                />
              </label>
            </section>

            <section className="mobile-sync-block">
              <h5>输入 6 位配对码</h5>
              <div className={`mobile-pin-row ${error ? 'error' : ''}`}>
                {code.map((digit, index) => (
                  <input
                    key={index}
                    ref={(element) => {
                      boxes.current[index] = element
                    }}
                    className="mobile-pin-box"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={CODE_LENGTH}
                    value={digit}
                    aria-label={`配对码第 ${index + 1} 位`}
                    onChange={(event) => setCodeAt(index, event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Backspace' && !code[index] && index > 0) {
                        boxes.current[index - 1]?.focus()
                      }
                    }}
                  />
                ))}
              </div>
              {error && <p className="mobile-sync-error">{error}</p>}
              <button
                type="button"
                className="btn btn-primary mobile-sync-pair-btn"
                onClick={handlePair}
                disabled={!pinReady || busy || !target}
              >
                {busy ? '连接中…' : '连接这台电脑'}
              </button>
            </section>
          </>
        ) : (
          <>
            <section className={`mobile-sync-status ${link.status}`}>
              <div className="mobile-sync-status-dot" aria-hidden="true" />
              <div className="mobile-sync-status-text">
                <strong>{link.status === 'syncing' ? link.phase || '同步中' : link.status === 'offline' ? '暂时连不上电脑' : '已连接'}</strong>
                <small>
                  {link.host}:{link.port} · {formatTime(link.lastSyncAt)}
                </small>
              </div>
              <span className="mobile-sync-pending">
                {link.pending > 0 ? `待同步 ${link.pending}` : '全部已同步'}
              </span>
            </section>

            {link.lastError && <p className="mobile-sync-error">{link.lastError}</p>}
            {note && <p className="mobile-sync-note">{note}</p>}
            {link.status === 'syncing' && (
              <div className="mobile-sync-progress" aria-hidden="true">
                <span />
              </div>
            )}

            <section className="mobile-sync-block">
              <h5>同步设置</h5>
              <div className="settings-row">
                <div>
                  <strong>自动同步</strong>
                  <p>手机在同一个 Wi-Fi 下，自动把打卡、账目和作品传到电脑。</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={link.autoSync}
                  className={`switch ${link.autoSync ? 'on' : ''}`}
                  onClick={() => void link.setAutoSync(!link.autoSync)}
                >
                  <span />
                </button>
              </div>
              <div className="settings-row">
                <div>
                  <strong>同步后自动删除本地照片</strong>
                  <p>作品已经保存在电脑上，删除后手机只保留打卡记录，可以省出空间。</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={link.autoCleanPhotos}
                  className={`switch ${link.autoCleanPhotos ? 'on' : ''}`}
                  onClick={() => void link.setAutoCleanPhotos(!link.autoCleanPhotos)}
                >
                  <span />
                </button>
              </div>
              {!link.autoCleanPhotos && (
                <div className="mobile-sync-clean">
                  <div>
                    <strong>已同步的照片</strong>
                    <p>
                      {link.stats.count > 0
                        ? `${link.stats.count} 张，约 ${formatBytes(link.stats.bytes)}`
                        : '暂无可清理的照片'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    onClick={handleClean}
                    disabled={busy || link.stats.count === 0}
                  >
                    清理照片
                  </button>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </Modal>
  )
}
