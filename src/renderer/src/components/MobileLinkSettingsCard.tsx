import { useEffect, useState } from 'react'
import type { BabyAPI, MobileLinkState, TvCastFirewallStatus } from '@shared/types'

function relative(value: string | null): string {
  if (!value) return '还没同步'
  const diff = Date.now() - new Date(value).getTime()
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  return new Date(value).toLocaleDateString('zh-CN')
}

type AdbDevice = NonNullable<
  Awaited<ReturnType<NonNullable<BabyAPI['androidListDevices']>>>
>['devices'][number]

export default function MobileLinkSettingsCard() {
  const api = window.babyAPI
  const [state, setState] = useState<MobileLinkState | null>(null)
  const [firewall, setFirewall] = useState<TvCastFirewallStatus>('missing')
  const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const [adbDevices, setAdbDevices] = useState<AdbDevice[]>([])
  const [adbOk, setAdbOk] = useState(true)
  const [adbBusy, setAdbBusy] = useState<string | null>(null)
  const [adbNote, setAdbNote] = useState<string | null>(null)
  const [adbPercent, setAdbPercent] = useState<number | null>(null)
  const [apkPercent, setApkPercent] = useState<number | null>(null)
  const [manualAddress, setManualAddress] = useState('')
  const [pairOpen, setPairOpen] = useState(false)
  const [pairPort, setPairPort] = useState('')
  const [pairCode, setPairCode] = useState('')

  useEffect(() => {
    if (!api?.mobileLinkGetState) return
    let alive = true
    void api.mobileLinkGetState().then((next) => {
      if (alive) {
        setState(next)
        setFirewall(next.firewall)
      }
    })
    const unsubscribe = api.onMobileLinkState?.((next) => {
      setState(next)
      setFirewall(next.firewall)
    })
    return () => {
      alive = false
      unsubscribe?.()
    }
  }, [api])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!api?.androidListDevices) return
    let alive = true
    const poll = async () => {
      const result = await api.androidListDevices?.()
      if (!alive || !result) return
      setAdbOk(result.adb)
      setAdbDevices(result.devices)
    }
    void poll()
    const timer = window.setInterval(() => {
      void poll()
    }, 5000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void poll()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [api])

  useEffect(() => {
    if (!api?.onArtifactsProgress) return
    return api.onArtifactsProgress((progress) => {
      const percent = progress.total
        ? Math.min(100, Math.round((progress.received / progress.total) * 100))
        : null
      if (progress.kind === 'adb') {
        if (progress.phase === 'downloading') setAdbPercent(percent)
        if (progress.phase === 'done') setAdbPercent(null)
        return
      }
      if (progress.phase === 'downloading') setApkPercent(percent)
      if (progress.phase === 'done') setApkPercent(null)
    })
  }, [api])

  const downloadAdb = async () => {
    if (!api?.artifactsEnsureAdb) return
    setAdbBusy('adb-download')
    setAdbNote(null)
    const result = await api.artifactsEnsureAdb()
    setAdbBusy(null)
    setAdbPercent(null)
    if (result.ok) {
      setAdbNote('✓ adb 已就绪')
      const fresh = await api.androidListDevices?.()
      if (fresh) {
        setAdbOk(fresh.adb)
        setAdbDevices(fresh.devices)
      }
    } else {
      setAdbNote(result.error ?? 'adb 下载失败，请稍后重试')
    }
  }

  const installLabel = (fallback: string): string =>
    apkPercent !== null ? `下载安装包 ${apkPercent}%` : fallback

  const connectWireless = async (usbSerial: string) => {
    setAdbBusy(usbSerial)
    setAdbNote(null)
    const result = await api?.androidConnectWireless?.(usbSerial)
    setAdbBusy(null)
    if (!result) return
    if (result.ok) {
      setAdbNote(`✓ 已开启无线调试：${result.serial ?? ''}`)
    } else {
      setAdbNote(result.error ?? '开启无线调试失败')
    }
    // 刷新列表
    const fresh = await api?.androidListDevices?.()
    if (fresh) {
      setAdbOk(fresh.adb)
      setAdbDevices(fresh.devices)
    }
  }

  const installApk = async (serial: string) => {
    setAdbBusy(serial)
    setAdbNote(null)
    const result = await api?.androidInstallApk?.(serial)
    setAdbBusy(null)
    setApkPercent(null)
    if (!result) return
    if (result.ok) {
      setAdbNote(`✓ 安装成功，当前版本 ${result.installedVersion ?? '?'}`)
    } else {
      setAdbNote(result.error ?? result.hint ?? '安装失败')
    }
    const fresh = await api?.androidListDevices?.()
    if (fresh) {
      setAdbOk(fresh.adb)
      setAdbDevices(fresh.devices)
    }
  }

  const connectAndInstall = async () => {
    const address = manualAddress.trim()
    if (!address) {
      setAdbNote('请先填写手机「无线调试」页面上的 IP 地址和端口')
      return
    }
    setAdbBusy('manual')
    setAdbNote(null)
    const connected = await api?.androidConnectAddress?.(address)
    if (!connected?.ok) {
      setAdbBusy(null)
      setAdbNote(connected?.error ?? '连接失败，请确认手机和电脑在同一 Wi-Fi')
      return
    }
    const serial = connected.serial ?? address
    const result = await api?.androidInstallApk?.(serial)
    setAdbBusy(null)
    setApkPercent(null)
    if (result?.ok) {
      setAdbNote(`✓ 已连接 ${serial} 并安装成功，当前版本 ${result.installedVersion ?? '?'}`)
    } else {
      setAdbNote(result?.error ?? result?.hint ?? '安装失败')
    }
    const fresh = await api?.androidListDevices?.()
    if (fresh) {
      setAdbOk(fresh.adb)
      setAdbDevices(fresh.devices)
    }
  }

  const pairAndInstall = async () => {
    const address = pairPort.trim()
    const code = pairCode.trim()
    if (!address || !/^\d{6}$/.test(code)) {
      setAdbNote('请填写配对弹窗里的「IP:端口」和 6 位配对码')
      return
    }
    setAdbBusy('pair')
    setAdbNote(null)
    const paired = await api?.androidPairAddress?.(address, code)
    if (!paired?.ok) {
      setAdbBusy(null)
      setAdbNote(paired?.error ?? '配对失败，请确认弹窗还开着')
      return
    }
    if (!paired.serial) {
      setAdbBusy(null)
      setPairOpen(false)
      setAdbNote('✓ 配对成功。请把无线调试页面「IP 地址和端口」填到上面，再点「连接并安装」')
      return
    }
    const result = await api?.androidInstallApk?.(paired.serial)
    setAdbBusy(null)
    setApkPercent(null)
    setPairOpen(false)
    setAdbNote(
      result?.ok
        ? `✓ 配对并安装成功（${paired.serial}），当前版本 ${result.installedVersion ?? '?'}`
        : result?.error ?? result?.hint ?? '配对成功，但安装失败'
    )
    const fresh = await api?.androidListDevices?.()
    if (fresh) {
      setAdbOk(fresh.adb)
      setAdbDevices(fresh.devices)
    }
  }

  if (!api?.mobileLinkGetState) {
    return (
      <div className="settings-card mobile-link-card">
        <div className="settings-card-head">
          <h4>📱 手机与平板</h4>
        </div>
        <p className="hint">请在电脑端打开本应用后配置手机同步。</p>
      </div>
    )
  }

  const expires = state?.codeExpiresAt ? new Date(state.codeExpiresAt).getTime() : 0
  const remain = expires > now ? Math.max(0, Math.ceil((expires - now) / 1000)) : 0
  const percent = Math.min(100, Math.round((remain / 300) * 100))

  const newCode = async () => {
    setBusy(true)
    setNote(null)
    const next = await api.mobileLinkNewCode?.()
    if (next) setState(next)
    setBusy(false)
  }

  const revoke = async (deviceId: string) => {
    setBusy(true)
    const next = await api.mobileLinkRevoke?.(deviceId)
    if (next) setState(next)
    setBusy(false)
    setNote('已解绑，手机需要重新配对')
  }

  const authorize = async () => {
    setBusy(true)
    setNote(null)
    const result = await api.mobileLinkAuthorizeFirewall?.()
    setBusy(false)
    if (result?.ok) {
      setFirewall('granted')
      setNote('已放行防火墙，手机现在可以连接了')
    } else if (result?.canceled) {
      setNote('已取消管理员授权')
    } else {
      setNote(result?.error ?? '放行失败，请稍后重试')
    }
  }

  return (
    <div className="settings-card mobile-link-card">
      <div className="settings-card-head">
        <h4>📱 手机与平板</h4>
        <span className={`settings-badge ${state?.running ? 'ok' : ''}`}>
          {state?.running ? `运行中 · ${state.port}` : '未启动'}
        </span>
      </div>
      <p className="hint">
        可以连接多台手机或平板：每成功配对一台，配对码会自动换新，继续给下一台输入即可。作品照片会同步到这里，手机上可以选择同步后自动删除。
      </p>

      {state?.error && <p className="hint mobile-link-error">{state.error}</p>}

      <div className="mobile-link-code">
        <div className="mobile-link-code-value">
          {state?.code ? state.code : <span className="mobile-link-code-empty">还没有配对码</span>}
        </div>
        <div className="mobile-link-code-side">
          {state?.code && (
            <button
              type="button"
              className="btn btn-ghost small"
              onClick={() => {
                void navigator.clipboard?.writeText(state.code ?? '')
                setNote('配对码已复制')
              }}
            >
              复制
            </button>
          )}
          <button type="button" className="btn btn-primary small" onClick={newCode} disabled={busy}>
            {state?.code ? '刷新' : '生成配对码'}
          </button>
        </div>
      </div>
      {state?.code ? (
        <div className="mobile-link-countdown">
          <div className="mobile-link-countdown-bar">
            <span style={{ width: `${percent}%` }} />
          </div>
          <small>{remain > 0 ? `${remain} 秒内有效` : '已过期，点击刷新'}</small>
        </div>
      ) : (
        <p className="hint">点击「生成配对码」后，在手机上输入这 6 位数字。</p>
      )}

      <div className="mobile-link-devices">
        <h5>已连接的设备{state && state.devices.length > 0 ? ` · ${state.devices.length} 台` : ''}</h5>
        {state && state.devices.length > 0 ? (
          state.devices.map((device) => (
            <div key={device.id} className="mobile-link-device">
              <span className="mobile-link-avatar" aria-hidden="true">
                {device.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="mobile-link-device-text">
                <strong>{device.name}</strong>
                <small>最近同步：{relative(device.lastSyncAt)}</small>
              </div>
              <button
                type="button"
                className="link-btn mobile-link-unlink"
                onClick={() => void revoke(device.id)}
                disabled={busy}
              >
                解绑
              </button>
            </div>
          ))
        ) : (
          <p className="hint">还没有手机连接，先在手机上配对试试。</p>
        )}
      </div>

      <div className="mobile-link-firewall">
        <div>
          <strong>局域网访问</strong>
          <p>
            {firewall === 'granted'
              ? '防火墙已放行，手机可以发现这台电脑。'
              : firewall === 'unsupported'
                ? '当前系统无需配置防火墙。'
                : '如果手机找不到电脑，点右侧授权放行局域网端口。'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost small"
          onClick={authorize}
          disabled={busy || firewall === 'granted'}
        >
          {firewall === 'granted' ? '已放行' : '放行防火墙'}
        </button>
      </div>

      {api?.androidListDevices && (
        <div className="mobile-link-adb">
          <div className="mobile-link-adb-head">
            <strong>🛠️ 调试安装</strong>
            {adbBusy && <span className="mobile-link-adb-busy">操作中…</span>}
          </div>
          {!adbOk && (
            <div className="hint">
              <p>
                还没有 adb（Android 调试工具，约 8 MB）。首次连接手机或电视时下载一次，之后离线可用。
              </p>
              <div className="mobile-link-manual">
                <button
                  type="button"
                  className="btn btn-primary small"
                  onClick={() => void downloadAdb()}
                  disabled={Boolean(adbBusy)}
                >
                  {adbBusy === 'adb-download'
                    ? adbPercent !== null
                      ? `下载中 ${adbPercent}%`
                      : '下载中…'
                    : '下载 adb'}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost small"
                  onClick={() => void api?.artifactsOpenReleasePage?.()}
                >
                  打开发行版页
                </button>
              </div>
              <p className="hint">
                开发环境也可运行 <code>npm run fetch:adb</code> 或安装 Android SDK。
              </p>
            </div>
          )}

          <div className="mobile-link-tip" role="note">
            <span className="mobile-link-tip-icon" aria-hidden="true">
              📶
            </span>
            <div>
              <strong>先看手机上的「IP 地址和端口」</strong>
              <p>
                打开手机 <b>开发者选项 → 无线调试</b>，页面顶部会显示类似
                <code>192.168.31.214:42451</code> 的地址（每次开启都可能变），把它填到下面。手机需要和电脑连同一个 Wi-Fi。
              </p>
            </div>
          </div>

          <p className="mobile-link-warn">
            <span className="mobile-link-warn-icon" aria-hidden="true">
              ⚠️
            </span>
            <span>
              先打开 <b>开发者选项 → USB 安装</b>（小米 / 红米还要求登录小米账号、插入 SIM
              卡，并建议同时打开「USB 调试（安全设置）」），否则安装会被系统静默拦截，手机上不会出现任何提示。
            </span>
          </p>

          <div className="mobile-link-manual">
            <input
              type="text"
              value={manualAddress}
              onChange={(event) => setManualAddress(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !adbBusy) void connectAndInstall()
              }}
              placeholder="192.168.31.214:42451"
              spellCheck={false}
              autoComplete="off"
              aria-label="手机的 IP 地址和端口"
            />
            <button
              type="button"
              className="btn btn-primary small"
              onClick={() => void connectAndInstall()}
              disabled={Boolean(adbBusy)}
            >
              {adbBusy === 'manual' ? installLabel('安装中…') : '连接并安装'}
            </button>
          </div>

          <button
            type="button"
            className="mobile-link-pair-toggle"
            onClick={() => setPairOpen((value) => !value)}
            aria-expanded={pairOpen}
          >
            {pairOpen ? '收起配对' : '新手机还没配过？用配对码配对 →'}
          </button>

          {pairOpen && (
            <div className="mobile-link-pair">
              <div className="mobile-link-pair-row">
                <input
                  type="text"
                  value={pairPort}
                  onChange={(event) => setPairPort(event.target.value)}
                  placeholder="配对 IP:端口"
                  spellCheck={false}
                  autoComplete="off"
                  aria-label="配对弹窗里的 IP 地址和端口"
                />
                <input
                  type="text"
                  value={pairCode}
                  onChange={(event) => setPairCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6 位配对码"
                  inputMode="numeric"
                  maxLength={6}
                  spellCheck={false}
                  autoComplete="off"
                  aria-label="六位配对码"
                />
              </div>
              <button
                type="button"
                className="btn btn-secondary small"
                onClick={() => void pairAndInstall()}
                disabled={Boolean(adbBusy)}
              >
                {adbBusy === 'pair' ? installLabel('配对中…') : '配对并安装'}
              </button>
              <p className="hint">
                在手机「无线调试 → 使用配对码配对设备」弹窗里查看，配对期间不要关闭弹窗；配对成功后一般会自动连上。
              </p>
            </div>
          )}

          {adbOk && adbDevices.length === 0 && (
            <p className="hint">
              也可以用 USB 线插一次手机并开启 USB 调试，之后再走上面的无线地址。
            </p>
          )}
          {adbOk &&
            adbDevices.map((device) => (
              <div key={device.serial} className="mobile-link-adb-device">
                <div className="mobile-link-adb-device-info">
                  <strong>
                    {device.model || device.serial}{' '}
                    <em className="mobile-link-adb-type">{device.isUsb ? 'USB' : '无线'}</em>
                  </strong>
                  <small>
                    Android {device.androidVersion || '?'} ·{' '}
                    {device.installedVersion
                      ? `已装 v${device.installedVersion}`
                      : '未装本 App'}
                  </small>
                </div>
                <div className="mobile-link-adb-device-actions">
                  {device.isUsb && !adbBusy && (
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      onClick={() => void connectWireless(device.serial)}
                    >
                      开启无线调试
                    </button>
                  )}
                  {!device.isUsb && (
                    <button
                      type="button"
                      className="btn btn-primary small"
                      onClick={() => void installApk(device.serial)}
                      disabled={Boolean(adbBusy)}
                    >
                      {adbBusy === device.serial ? installLabel('安装中…') : '安装调试版'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          {adbNote && <p className="hint mobile-link-note">{adbNote}</p>}
        </div>
      )}

      {note && <p className="hint mobile-link-note">{note}</p>}
    </div>
  )
}
