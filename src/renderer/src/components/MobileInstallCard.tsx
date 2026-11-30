import { useEffect, useState } from 'react'
import type { BabyAPI } from '@shared/types'

type AdbDevice = NonNullable<
  Awaited<ReturnType<NonNullable<BabyAPI['androidListDevices']>>>
>['devices'][number]

/** 比较两段点分版本号：a<b 返回 -1，相等 0，a>b 1；无法解析返回 0。 */
function compareVersions(a: string, b: string): number {
  const pa = String(a ?? '')
    .split(/[^\d]+/)
    .filter(Boolean)
    .map(Number)
  const pb = String(b ?? '')
    .split(/[^\d]+/)
    .filter(Boolean)
    .map(Number)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i += 1) {
    const x = pa[i] ?? 0
    const y = pb[i] ?? 0
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 0
    if (x > y) return 1
    if (x < y) return -1
  }
  return 0
}

export default function MobileInstallCard() {
  const api = window.babyAPI

  const [adbOk, setAdbOk] = useState(true)
  const [adbDevices, setAdbDevices] = useState<AdbDevice[]>([])
  const [adbBusy, setAdbBusy] = useState<string | null>(null)
  const [adbNote, setAdbNote] = useState<string | null>(null)
  const [adbPercent, setAdbPercent] = useState<number | null>(null)
  const [apkPercent, setApkPercent] = useState<number | null>(null)
  const [apkVersion, setApkVersion] = useState<string | null>(null)
  const [manualAddress, setManualAddress] = useState('')
  const [pairOpen, setPairOpen] = useState(false)
  const [pairPort, setPairPort] = useState('')
  const [pairCode, setPairCode] = useState('')

  // 轮询设备列表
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

  // 读取可用 APK 版本（用于判断是否有更新）
  useEffect(() => {
    if (!api?.artifactsStatus) return
    let alive = true
    const read = async () => {
      const status = await api.artifactsStatus?.()
      if (!alive || !status) return
      setApkVersion(status.mobileApk.versionName ?? null)
    }
    void read()
    const timer = window.setInterval(() => {
      void read()
    }, 15_000)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [api])

  // 下载进度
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
      if (progress.phase === 'done') {
        setApkPercent(null)
        void api.artifactsStatus?.().then((status) => {
          setApkVersion(status?.mobileApk.versionName ?? null)
        })
      }
    })
  }, [api])

  const refreshDevices = async () => {
    const fresh = await api?.androidListDevices?.()
    if (fresh) {
      setAdbOk(fresh.adb)
      setAdbDevices(fresh.devices)
    }
  }

  const downloadAdb = async () => {
    if (!api?.artifactsEnsureAdb) return
    setAdbBusy('adb-download')
    setAdbNote(null)
    const result = await api.artifactsEnsureAdb()
    setAdbBusy(null)
    setAdbPercent(null)
    if (result.ok) {
      setAdbNote('✓ adb 已就绪')
      void refreshDevices()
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
    setAdbNote(result.ok ? `✓ 已开启无线调试：${result.serial ?? ''}` : result.error ?? '开启无线调试失败')
    void refreshDevices()
  }

  const doInstall = async (serial: string) => {
    setAdbBusy(serial)
    setAdbNote(null)
    const result = await api?.androidInstallApk?.(serial)
    setAdbBusy(null)
    setApkPercent(null)
    if (!result) return
    if (result.ok) {
      setAdbNote(`✓ 安装成功，当前版本 v${result.installedVersion ?? '?'}`)
    } else {
      setAdbNote(result.error ?? result.hint ?? '安装失败')
    }
    void refreshDevices()
    void api?.artifactsStatus?.().then((status) => {
      setApkVersion(status?.mobileApk.versionName ?? null)
    })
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
    void doInstall(connected.serial ?? address)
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
    void doInstall(paired.serial)
    setPairOpen(false)
  }

  // 非桌面端（网页预览）没有 adb 能力
  if (!api?.androidListDevices) {
    return (
      <div className="settings-card mobile-link-card" id="set-mobile-install">
        <div className="settings-card-head">
          <h4>无线安装</h4>
        </div>
        <p className="hint">无线安装需要在电脑安装版里使用：先连上手机，再把最新安装包推送到设备。</p>
      </div>
    )
  }

  const hasNewer = (device: AdbDevice): boolean =>
    Boolean(device.hasApp && device.installedVersion && apkVersion) &&
    compareVersions(device.installedVersion!, apkVersion!) < 0

  /** 优先显示「厂商 + 型号」；读不到型号时退回 serial */
  const deviceName = (device: AdbDevice): string => {
    if (!device.model) return device.serial
    return device.manufacturer ? `${device.manufacturer} ${device.model}` : device.model
  }

  return (
    <div className="settings-card mobile-link-card" id="set-mobile-install">
      <div className="settings-card-head">
        <h4>无线安装</h4>
        <span className={`settings-badge ${apkVersion ? 'ok' : ''}`}>
          {apkVersion ? `安装包 v${apkVersion}` : '安装包未下载'}
        </span>
      </div>
      <p className="hint">
        把最新的手机/平板安装包通过 Wi-Fi 推送到设备，无需插线。已安装的设备会显示「更新」，一键覆盖到最新版。
      </p>

      <div className="mobile-link-adb">
        <div className="mobile-link-adb-head">
          <strong>已连接设备{adbDevices.length > 0 ? ` · ${adbDevices.length} 台` : ''}</strong>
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
              <code> 192.168.31.214:42451 </code>
              的地址（每次开启都可能变），填到下面。手机需要和电脑连同一个 Wi-Fi。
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
            还没发现设备。可以用 USB 线插一次手机并开启 USB 调试，再点「开启无线调试」；或直接在上面填写无线调试页面的地址。
          </p>
        )}

        {adbOk &&
          adbDevices.map((device) => {
            const newer = hasNewer(device)
            return (
              <div key={device.serial} className="mobile-link-adb-device">
                <div className="mobile-link-adb-device-info">
                  <strong>
                    {deviceName(device)}{' '}
                    {device.usbSerial && <em className="mobile-link-adb-type">USB</em>}
                    {device.wirelessSerial && <em className="mobile-link-adb-type">无线</em>}
                    {newer && <em className="mobile-link-adb-type update">可更新</em>}
                  </strong>
                  <small>
                    Android {device.androidVersion || '?'} ·{' '}
                    {device.installedVersion ? (
                      <>
                        已装 v{device.installedVersion}
                        {apkVersion && device.installedVersion !== apkVersion ? ` → 最新 v${apkVersion}` : ''}
                      </>
                    ) : (
                      '未装本 App'
                    )}
                  </small>
                </div>
                <div className="mobile-link-adb-device-actions">
                  {!device.wirelessSerial && device.usbSerial && !adbBusy && (
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      onClick={() => void connectWireless(device.usbSerial!)}
                    >
                      开启无线调试
                    </button>
                  )}
                  {device.wirelessSerial && (
                    <button
                      type="button"
                      className={`btn small ${device.hasApp ? 'btn-secondary' : 'btn-primary'}`}
                      onClick={() => void doInstall(device.serial)}
                      disabled={Boolean(adbBusy)}
                    >
                      {adbBusy === device.serial
                        ? installLabel('安装中…')
                        : device.hasApp
                          ? newer
                            ? `更新到 v${apkVersion}`
                            : '重新安装'
                          : '安装'}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        {adbNote && <p className="hint mobile-link-note">{adbNote}</p>}
      </div>
    </div>
  )
}
