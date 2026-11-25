import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { TvSetupCandidate, TvSetupState } from '@shared/types'
import Modal from './Modal'
import { useApp } from '../store'

interface ApkInfo {
  available: boolean
  versionName?: string
  path?: string
  error?: string
}

interface DiagnoseItem {
  label: string
  ok: boolean
  detail: string
}

const STEPS = [
  { key: 'connect', label: '连接电视' },
  { key: 'auth', label: '允许调试' },
  { key: 'install', label: '安装电视端' },
  { key: 'launch', label: '启动自检' }
] as const

const PHASE_TEXT: Record<TvSetupState['phase'], string> = {
  idle: '准备连接',
  scanning: '正在扫描电视',
  connecting: '正在连接电视',
  unauthorized: '等待电视允许调试',
  connected: '电视已响应',
  installing: '正在安装电视端',
  launching: '正在启动电视端',
  verifying: '正在确认电视画面',
  done: '连接完成',
  error: '连接遇到问题'
}

const SOURCE_LABEL: Record<TvSetupCandidate['source'], string> = {
  dlna: '局域网发现',
  miotv: '米家绑定',
  adb: '已连接过',
  scan: '端口开启'
}

/**
 * 把候选分成"优先候选"（信号明确是电视）和"其他 IP"（只是 5555 端口开着）。
 * 默认只展示优先候选，避免整个网段的路由器/其他设备淹没真正的电视。
 */
function splitCandidates(list: TvSetupCandidate[]): {
  primary: TvSetupCandidate[]
  other: TvSetupCandidate[]
} {
  const primary: TvSetupCandidate[] = []
  const other: TvSetupCandidate[] = []
  for (const item of list) {
    if (
      item.source === 'dlna' ||
      item.source === 'adb' ||
      item.source === 'miotv' ||
      item.adbState
    ) {
      primary.push(item)
    } else {
      other.push(item)
    }
  }
  // 优先候选里，信号强的排前面：已授权 > 待授权 > 米家 > DLNA > ADB > scan
  primary.sort((a, b) => {
    const sourceRank: Record<TvSetupCandidate['source'], number> = {
      dlna: 3,
      miotv: 3,
      adb: 4,
      scan: 1
    }
    const aState = a.adbState === 'device' ? 4 : a.adbState === 'unauthorized' ? 3 : a.adbState ? 2 : 0
    const bState = b.adbState === 'device' ? 4 : b.adbState === 'unauthorized' ? 3 : b.adbState ? 2 : 0
    if (aState !== bState) return bState - aState
    return (sourceRank[b.source] ?? 0) - (sourceRank[a.source] ?? 0)
  })
  return { primary, other }
}

function activeStep(phase: TvSetupState['phase']): number {
  if (phase === 'connecting' || phase === 'unauthorized' || phase === 'scanning') return 0
  if (phase === 'connected') return 1
  if (phase === 'installing') return 2
  if (phase === 'launching' || phase === 'verifying') return 3
  return -1
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : '操作失败，请重试'
}

type FailKind = 'port-closed' | 'unauthorized' | 'timeout' | 'unknown'

function classifyError(text: string): FailKind {
  const lower = text.toLowerCase()
  if (
    lower.includes('无线调试没开') ||
    lower.includes('端口不对') ||
    lower.includes('connection refused') ||
    lower.includes('10061')
  ) {
    return 'port-closed'
  }
  if (
    lower.includes('一律允许') ||
    lower.includes('unauthorized') ||
    lower.includes('允许 usb 调试')
  ) {
    return 'unauthorized'
  }
  if (lower.includes('超时') || lower.includes('timeout')) return 'timeout'
  return 'unknown'
}

/**
 * 根据失败原因渲染不同的引导面板。
 * port-closed 分品牌给步骤；unauthorized 提醒拿遥控器；timeout 检查 Wi-Fi。
 */
function ErrorPanel({
  message,
  logs,
  onDiagnose
}: {
  message: string
  logs: string[]
  onDiagnose?: () => void
}) {
  const kind = classifyError(message)
  const [showLogs, setShowLogs] = useState(false)
  const [copied, setCopied] = useState(false)

  const copyLogs = async (): Promise<void> => {
    if (!logs.length) return
    try {
      await navigator.clipboard.writeText(logs.join('\n'))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // ignore
    }
  }

  return (
    <div className="tv-error-box">
      <div className="tv-error-title">⚠️ {message}</div>

      {kind === 'port-closed' ? (
        <div className="tv-brand-guide">
          <p className="tv-brand-intro">
            电视的无线调试端口 5555 没有响应。请按电视品牌找到「开发者选项」并打开调试：
          </p>
          <div className="tv-brand-tabs">
            <details open className="tv-brand-block">
              <summary>🔴 小米 / 红米（最常见）</summary>
              <ol>
                <li>遥控器按 <b>设置</b> → 找到 <b>关于</b>（或「系统」→「关于手机」）</li>
                <li>连按 <b>Android TV 版本号</b> 5 次，屏幕会提示「您已处于开发者模式」</li>
                <li>返回设置主菜单，进入 <b>开发者选项</b>（一般在「通用」或「系统」里）</li>
                <li>打开 <b>USB 调试</b>（灰色变蓝即开启）</li>
                <li>再打开 <b>网络调试 / 无线调试</b>（Android 11+ 才有；没有也没关系）</li>
                <li>第一次连接会弹 RSA 指纹确认框，点 <b>确定</b></li>
              </ol>
            </details>
            <details className="tv-brand-block">
              <summary>🟢 荣耀 / 华为</summary>
              <ol>
                <li>设置 → 关于 → 连按 <b>版本号</b> 7 次</li>
                <li>返回设置 → 找到 <b>系统设置</b> → <b>开发者选项</b></li>
                <li>打开 <b>USB 调试</b> 和 <b>网络 ADB</b></li>
              </ol>
            </details>
            <details className="tv-brand-block">
              <summary>🟡 其他 Android TV（TCL / 海信 / 索尼 / 坚果…）</summary>
              <ol>
                <li>设置 → 关于 → 连按任意版本号（Android 版本 / 内核版本）开启开发者模式</li>
                <li>设置 → 开发者选项 → 打开 <b>USB 调试</b></li>
                <li>部分品牌还需要在「安全」菜单里打开 <b>允许安装未知来源应用</b></li>
              </ol>
            </details>
            <details className="tv-brand-block">
              <summary>🔵 如果实在找不到</summary>
              <p>在电视 Wi-Fi 设置里看到 IP 后，先在电脑上用命令行试试：</p>
              <pre>adb connect 电视IP:5555</pre>
              <p>如果连不通，换个方向找：电视设置里搜「ADB」或「调试」，部分老电视把入口藏在「工厂模式」里。</p>
            </details>
          </div>
        </div>
      ) : null}

      {kind === 'unauthorized' ? (
        <div className="tv-brand-guide">
          <p>
            电脑已经连上电视了，但电视上还没允许这台电脑调试。
            <br />请拿起电视遥控器，找到屏幕上弹出的「允许 USB 调试吗？」对话框：
          </p>
          <ol>
            <li>勾选「<b>一律允许使用这台计算机进行调试</b>」</li>
            <li>点「<b>确定</b>」</li>
          </ol>
        </div>
      ) : null}

      {kind === 'timeout' ? (
        <div className="tv-brand-guide">
          <p>电脑在规定时间内没能连上电视的调试端口。请检查：</p>
          <ul>
            <li>电脑和电视在<b>同一个 Wi-Fi 网段</b>（不能一个连 2.4G、一个连 5G，路由器如果开了「AP 隔离」也会连不上）</li>
            <li>电视调试端口是否真的开了（按上面品牌指引再确认一次）</li>
            <li>防火墙：如果之前的诊断项里「电脑端服务」是红 ✗，请在设置里点「放行电视访问」</li>
          </ul>
        </div>
      ) : null}

      <div className="settings-inline" style={{ marginTop: '10px' }}>
        <button
          type="button"
          className="btn btn-ghost small"
          onClick={() => void onDiagnose?.()}
        >
          运行诊断
        </button>
        {logs.length > 0 ? (
          <button
            type="button"
            className="btn btn-secondary small"
            onClick={() => void copyLogs()}
          >
            {copied ? '已复制' : '复制日志'}
          </button>
        ) : null}
        <button
          type="button"
          className="btn btn-ghost small"
          onClick={() => setShowLogs((prev) => !prev)}
        >
          {showLogs ? '隐藏技术日志' : '查看技术日志（给开发者看）'}
        </button>
      </div>

      {showLogs && logs.length > 0 ? (
        <pre className="tv-error-raw">{logs.join('\n')}</pre>
      ) : null}
    </div>
  )
}

export function TvSetupWizard({ onClose }: { onClose: () => void }) {
  const { data, actions } = useApp()
  const [state, setState] = useState<TvSetupState | null>(null)
  const [candidates, setCandidates] = useState<TvSetupCandidate[]>([])
  const [scanning, setScanning] = useState(false)
  const [starting, setStarting] = useState(false)
  const [apk, setApk] = useState<ApkInfo | null>(null)
  const [host, setHost] = useState(data?.settings.tvClient.host ?? '')
  const [port, setPort] = useState(String(data?.settings.tvClient.port || 5555))
  const [skipInstall, setSkipInstall] = useState(false)
  const [error, setError] = useState('')
  const [diagnose, setDiagnose] = useState<DiagnoseItem[] | null>(null)
  const [diagnosing, setDiagnosing] = useState(false)
  const [copied, setCopied] = useState(false)
  const [showAllCandidates, setShowAllCandidates] = useState(false)
  const savedRef = useRef(false)

  const phase = state?.phase ?? 'idle'
  const { primary: primaryCandidates, other: otherCandidates } = useMemo(
    () => splitCandidates(candidates),
    [candidates]
  )
  const busy =
    starting ||
    phase === 'connecting' ||
    phase === 'unauthorized' ||
    phase === 'installing' ||
    phase === 'launching' ||
    phase === 'verifying'

  useEffect(() => {
    const api = window.babyAPI
    if (!api) return
    let alive = true
    void api.tvSetupGetState().then((next) => {
      if (!alive) return
      setState(next)
      if (next.host) setHost(next.host)
      if (next.port) setPort(String(next.port))
    })
    void api.tvSetupApkInfo().then((info) => {
      if (alive) setApk(info)
    })
    const offState = api.onTvSetupState((next) => {
      setState(next)
      if (next.host) setHost(next.host)
      if (next.port) setPort(String(next.port))
      if (next.phase === 'error' && next.error) setError(next.error)
    })
    const offCandidates = api.onTvSetupCandidates((list) => {
      if (!alive) return
      setCandidates(list)
      setScanning(false)
    })
    return () => {
      alive = false
      offState()
      offCandidates()
    }
  }, [])

  // 连接完成后把电视信息写回设置，下次打开不用重新连接
  useEffect(() => {
    if (phase !== 'done' || !state || savedRef.current) return
    savedRef.current = true
    actions.updateTvClient({
      deviceId: state.deviceId,
      deviceName: state.deviceName,
      host: state.host,
      port: state.port,
      token: state.token,
      appVersion: state.installedVersion || state.apkVersion,
      installedAt: new Date().toISOString(),
      lastSeenAt: new Date().toISOString()
    })
  }, [phase, state, actions])

  const runScan = useCallback(async () => {
    const api = window.babyAPI
    if (!api) return
    setScanning(true)
    setError('')
    try {
      const list = await api.tvSetupScan()
      setCandidates(list)
      if (list.length === 1) {
        setHost(list[0].host)
        setPort(String(list[0].port))
      }
      if (list.length === 0) {
        setError('没有自动找到电视，可在电视「设置 → 关于 → 网络信息」里查看 IP 后手动输入。')
      }
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setScanning(false)
    }
  }, [])

  useEffect(() => {
    void runScan()
  }, [runScan])

  const start = async (): Promise<void> => {
    const api = window.babyAPI
    if (!api) return
    if (!host.trim()) {
      setError('请先选择或输入电视的 IP 地址')
      return
    }
    const parsedPort = Math.trunc(Number(port))
    setStarting(true)
    setError('')
    setDiagnose(null)
    try {
      const result = await api.tvSetupStart({
        host: host.trim(),
        port: Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 5555,
        install: !skipInstall,
        token: data?.settings.tvClient.token || undefined
      })
      setState(result.state)
      if (!result.ok) setError(result.error ?? result.state.error ?? '连接失败')
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setStarting(false)
    }
  }

  const cancel = async (): Promise<void> => {
    await window.babyAPI?.tvSetupCancel()
    setState((current) => (current ? { ...current, phase: 'idle' } : current))
  }

  const close = (): void => {
    if (busy) void window.babyAPI?.tvSetupCancel()
    onClose()
  }

  const runDiagnose = async (): Promise<void> => {
    const api = window.babyAPI
    if (!api) return
    setDiagnosing(true)
    try {
      const result = await api.tvSetupDiagnose({
        host: host.trim(),
        port: Math.trunc(Number(port)) || 5555
      })
      setDiagnose(result.items)
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setDiagnosing(false)
    }
  }

  const copyLogs = async (): Promise<void> => {
    const logs = state?.logs ?? []
    if (!logs.length) return
    try {
      await navigator.clipboard.writeText(logs.join('\n'))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('复制失败，可以展开诊断信息查看原因')
    }
  }

  if (!data) return null

  const stepIndex = activeStep(phase)
  const done = phase === 'done'
  const apkMissing = apk !== null && !apk.available

  return (
    <Modal title="连接电视" onClose={close} wide>
      <div className="tv-wizard">
        {apkMissing ? (
          <div className="tv-warn">
            没有找到内置的电视安装包。如果电视上已经装过「宝贝快长大 TV」，可以勾选下面的
            「电视上已安装」继续连接。
            <br />
            {apk?.error}
          </div>
        ) : null}

        <div className="tv-wizard-steps">
          {STEPS.map((step, index) => {
            const status = done || (stepIndex > index && stepIndex >= 0)
              ? 'done'
              : stepIndex === index
                ? 'active'
                : 'pending'
            return (
              <div className={`tv-step is-${status}`} key={step.key}>
                <span className="tv-step-dot">{status === 'done' ? '✓' : index + 1}</span>
                <span className="tv-step-label">{step.label}</span>
              </div>
            )
          })}
        </div>

        {done ? (
          <div className="tv-done">
            <div className="tv-done-emoji">📺</div>
            <strong>{state?.deviceName || host} 已连接</strong>
            <p>
              {state?.model ? `${state.model} · ` : ''}
              {state?.androidVersion ? `Android ${state.androidVersion}` : '电视端已启动'}
            </p>
            <p>电脑上打卡后，电视会在 10 秒内自动更新；待点亮的史诗也会出现在电视上。</p>
            {data.settings.tvClient.epicRequirePin && !data.settings.parentPin ? (
              <p className="mi-error">还没有设置家长密码，电视上点亮史诗前需要先在「家长密码」里设置。</p>
            ) : null}
          </div>
        ) : (
          <>
            <div className="tv-phase-line">
              <span className="tv-phase">{PHASE_TEXT[phase]}</span>
              {state?.hint ? <span className="tv-hint">{state.hint}</span> : null}
            </div>

            {phase === 'unauthorized' ? (
              <div className="tv-tip">
                <strong>📱 请拿起电视遥控器：</strong>
                <ol>
                  <li>电视屏幕会弹出「允许 USB 调试吗？」</li>
                  <li>勾选「<b>一律允许使用这台计算机进行调试</b>」（很重要，不勾下次还会弹）</li>
                  <li>选择「<b>确定</b>」，向导会自动继续</li>
                </ol>
              </div>
            ) : null}

            {busy || state?.logs.length ? (
              <div className="tv-log">
                {(state?.logs ?? []).slice(-6).map((line, index) => (
                  <div key={`${line}-${index}`}>{line}</div>
                ))}
                {busy ? <div className="tv-log-busy">请保持电视开机，正在处理…</div> : null}
              </div>
            ) : null}

            {!busy ? (
              <>
                <div className="settings-row sub">
                  <div>
                    <strong>电视 IP 地址</strong>
                    <p>与电脑连接同一个 Wi-Fi；小米 / 红米在「设置 → 关于 → 网络信息」里查看</p>
                  </div>
                  <div className="settings-inline">
                    <input
                      className="num-input"
                      style={{ width: '150px' }}
                      placeholder="192.168.31.20"
                      value={host}
                      onChange={(event) => setHost(event.target.value)}
                    />
                    <input
                      className="num-input"
                      style={{ width: '72px' }}
                      value={port}
                      onChange={(event) => setPort(event.target.value)}
                      aria-label="调试端口"
                    />
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      disabled={scanning}
                      onClick={() => void runScan()}
                    >
                      {scanning ? '扫描中…' : '重新扫描'}
                    </button>
                  </div>
                </div>

                {scanning ? (
                  <div className="tv-scanning">
                    <span className="tv-spinner" />
                    正在扫描局域网，找已开启调试的电视…
                  </div>
                ) : null}

                {!scanning && primaryCandidates.length > 0 ? (
                  <>
                    <div className="tv-candidates-label">
                      找到 {primaryCandidates.length} 台可能的电视：
                    </div>
                    <div className="tv-candidates">
                      {primaryCandidates.map((candidate) => (
                        <button
                          key={`${candidate.host}:${candidate.port}`}
                          type="button"
                          className={`tv-candidate${candidate.host === host ? ' is-active' : ''}${
                            candidate.adbState === 'device' ? ' is-device' : ''
                          }${candidate.adbState === 'unauthorized' ? ' is-auth' : ''}`}
                          onClick={() => {
                            setHost(candidate.host)
                            setPort(String(candidate.port))
                          }}
                        >
                          <span className="tv-candidate-name">{candidate.name}</span>
                          <span className="tv-candidate-host">
                            {candidate.host}
                            {candidate.port !== 5555 ? `:${candidate.port}` : ''} · {SOURCE_LABEL[candidate.source]}
                            {candidate.adbState === 'unauthorized'
                              ? ' · 待授权'
                              : candidate.adbState === 'device'
                                ? ' · 已授权'
                                : ''}
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}

                {!scanning && primaryCandidates.length === 0 && candidates.length > 0 ? (
                  <div className="tv-no-identify">
                    扫描到 {candidates.length} 个开放 5555 端口的设备，但没有明确识别出是电视。
                    {otherCandidates.length > 0
                      ? '可以从下方列表里选一个试试，或者手动输入 IP。'
                      : '请手动输入电视 IP。'}
                  </div>
                ) : null}

                {!scanning && otherCandidates.length > 0 ? (
                  <div className="tv-other-wrap">
                    <button
                      type="button"
                      className="tv-expander"
                      onClick={() => setShowAllCandidates((prev) => !prev)}
                    >
                      {showAllCandidates
                        ? `收起（还有 ${otherCandidates.length} 个开放调试端口的 IP）`
                        : `展开全部 ${candidates.length} 个 IP（含 ${otherCandidates.length} 个不确定是否是电视） ▾`}
                    </button>
                    {showAllCandidates ? (
                      <div className="tv-candidates tv-candidates-other">
                        {otherCandidates.map((candidate) => (
                          <button
                            key={`${candidate.host}:${candidate.port}`}
                            type="button"
                            className={`tv-candidate tv-candidate-dim${
                              candidate.host === host ? ' is-active' : ''
                            }`}
                            onClick={() => {
                              setHost(candidate.host)
                              setPort(String(candidate.port))
                            }}
                          >
                            <span className="tv-candidate-name">{candidate.host}</span>
                            <span className="tv-candidate-host">{candidate.host} · {SOURCE_LABEL[candidate.source]}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {!scanning && candidates.length === 0 && error ? (
                  <div className="tv-no-found">
                    <strong>没有自动找到电视</strong>
                    <p>{error}</p>
                  </div>
                ) : null}

                <label className="tv-skip">
                  <input
                    type="checkbox"
                    checked={skipInstall}
                    onChange={(event) => setSkipInstall(event.target.checked)}
                  />
                  电视上已经装过「宝贝快长大 TV」，跳过安装
                </label>
                {apk?.available && apk.versionName ? (
                  <p className="tv-apk">内置电视端版本 {apk.versionName}</p>
                ) : null}

                {error || state?.error ? (
                  <ErrorPanel
                    message={error || state?.error || ''}
                    logs={state?.logs ?? []}
                    onDiagnose={() => void runDiagnose()}
                  />
                ) : null}

                {diagnose ? (
                  <div className="tv-diag">
                    {diagnose.map((item) => (
                      <div className={`tv-diag-item ${item.ok ? 'is-ok' : 'is-bad'}`} key={item.label}>
                        <span className="tv-diag-icon">{item.ok ? '✓' : '✗'}</span>
                        <span className="tv-diag-label">{item.label}</span>
                        <span className="tv-diag-detail">{item.detail}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}
          </>
        )}

        <div className="tv-wizard-actions">
          {done ? (
            <>
              <button
                type="button"
                className="btn btn-ghost small"
                disabled={diagnosing}
                onClick={() => void runDiagnose()}
              >
                {diagnosing ? '检查中…' : '运行诊断'}
              </button>
              <button type="button" className="btn btn-primary small" onClick={close}>
                完成
              </button>
            </>
          ) : busy ? (
            <button type="button" className="btn btn-ghost small" onClick={() => void cancel()}>
              取消连接
            </button>
          ) : (
            <>
              <button type="button" className="btn btn-ghost small" onClick={close}>
                关闭
              </button>
              <button
                type="button"
                className="btn btn-primary small"
                disabled={starting || scanning || (apkMissing && !skipInstall)}
                onClick={() => void start()}
              >
                {starting ? '准备中…' : '开始连接'}
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}
