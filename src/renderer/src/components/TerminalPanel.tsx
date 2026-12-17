import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from 'react'
import type {
  HardwareBridgeState,
  HardwareDevicePublic,
  TerminalClip,
  TerminalReminder,
  VoiceTurnRecord,
  VoiceprintState
} from '@shared/hardware'
import { TERMINAL_LIMITS, TERMINAL_VOICE_OPTIONS, normalizeTerminalSettings } from '@shared/hardware'
import {
  normalizeVoiceTtsSettings,
  type TtsChainStep,
  type TtsStatus,
  type VoiceTtsSettings
} from '@shared/speech/provider'
import { childrenForChannel } from '@shared/childChannels'
import { useApp } from '../store'

const TTS_STEP_LABELS: Record<TtsChainStep, string> = {
  cache: '缓存',
  cloud: '云端',
  sherpa: '离线语音包',
  'system-sapi': '系统语音'
}

const TTS_PROVIDER_LABELS: Record<string, string> = {
  cloud: '云端语音',
  sherpa: '离线语音包',
  'system-sapi': '系统语音'
}

const CLIP_OPTIONS: Array<{ value: TerminalClip; label: string }> = [
  { value: 'homework', label: '该写作业了' },
  { value: 'read', label: '阅读时间' },
  { value: 'out', label: '该出门了' },
  { value: 'break', label: '休息一下' },
  { value: 'water', label: '喝口水' },
  { value: 'sleep', label: '该睡觉了' },
  { value: 'timeup', label: '时间到了' },
  { value: 'custom', label: '电脑合成（需电脑在线）' },
  { value: 'none', label: '不发声' }
]

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六']

function localDate(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** 对话记录的时间：今天只显示时分，更早补上日期 */
function turnTime(iso: string): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  const clock = `${pad(at.getHours())}:${pad(at.getMinutes())}`
  const today = localDate()
  const day = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
  return day === today ? clock : `${day.slice(5)} ${clock}`
}

function timeText(value: string | undefined): string {
  if (!value) return '还没连过'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '还没连过'
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function repeatOf(reminder: TerminalReminder): 'daily' | 'workdays' | 'custom' | 'once' {
  if (reminder.date) return 'once'
  if (reminder.weekdays.length === 0 || reminder.weekdays.length === 7) return 'daily'
  return reminder.weekdays.join(',') === '1,2,3,4,5' ? 'workdays' : 'custom'
}

function repeatText(reminder: TerminalReminder): string {
  if (reminder.date) return `单次 ${reminder.date}`
  const mode = repeatOf(reminder)
  if (mode === 'daily') return '每天'
  if (mode === 'workdays') return '周一至周五'
  return reminder.weekdays.map((day) => `周${WEEKDAY_LABELS[day]}`).join('、')
}

export default function TerminalPanel(): JSX.Element {
  const { data, actions } = useApp()
  const terminal = useMemo(
    () => normalizeTerminalSettings(data?.settings.hardware.terminal),
    [data?.settings.hardware.terminal]
  )
  const [bridge, setBridge] = useState<HardwareBridgeState | null>(null)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [cityDraft, setCityDraft] = useState(terminal.city)
  const [weather, setWeather] = useState('')
  const [editing, setEditing] = useState<TerminalReminder | null>(null)
  const [previewText, setPreviewText] = useState('开始啦')
  const [voiceNote, setVoiceNote] = useState('')
  const [turns, setTurns] = useState<VoiceTurnRecord[]>([])
  const [turnsNote, setTurnsNote] = useState('')
  const [voiceprint, setVoiceprint] = useState<VoiceprintState | null>(null)
  const [voiceprintNote, setVoiceprintNote] = useState('')
  const [ttsState, setTtsState] = useState<TtsStatus | null>(null)
  const voiceTts = useMemo(
    () => normalizeVoiceTtsSettings(data?.settings.voice?.tts),
    [data?.settings.voice?.tts]
  )
  const [manifestDraft, setManifestDraft] = useState(voiceTts.modelManifestUrl)
  const [modelIdDraft, setModelIdDraft] = useState(voiceTts.modelId)
  /** 滑杆拖动时的临时值：松手才写库，免得拖一次发几十个 IPC */
  const [thresholdDraft, setThresholdDraft] = useState(0.65)
  const previewAudio = useRef<HTMLAudioElement | null>(null)

  const fallbackCity = data?.settings.assistant?.schoolReminder?.city?.trim() ?? ''
  const devices = bridge?.devices ?? []
  /** 最近来敲过门、但没接上的终端：令牌对不上或电脑端没配过它 */
  const knocks = bridge?.knocks ?? []

  const loadBridge = useCallback(async () => {
    const api = window.babyAPI
    if (!api?.hardwareBridgeGetState) return
    try {
      setBridge(await api.hardwareBridgeGetState())
    } catch {
      setMessage('读取家庭桥状态失败')
    }
  }, [])

  useEffect(() => {
    void loadBridge()
    return window.babyAPI?.onHardwareBridgeState?.((next) => setBridge(next))
  }, [loadBridge])

  /* 合成链状态：家长端只读展示，不会触发语音包下载 */
  const loadTts = useCallback(async () => {
    const api = window.babyAPI
    if (!api?.voiceBridgeState) return
    try {
      const state = await api.voiceBridgeState()
      setTtsState(state.tts ?? null)
    } catch {
      setTtsState(null)
    }
  }, [])

  useEffect(() => {
    void loadTts()
  }, [loadTts, data?.settings.voice?.tts, terminal.voice.provider])

  useEffect(() => {
    setManifestDraft(voiceTts.modelManifestUrl)
    setModelIdDraft(voiceTts.modelId)
  }, [voiceTts.modelManifestUrl, voiceTts.modelId])

  const saveVoiceTts = (patch: Partial<VoiceTtsSettings>) => {
    if (!data) return
    actions.updateSettings({
      voice: {
        ...(data.settings.voice ?? {}),
        tts: normalizeVoiceTtsSettings({ ...voiceTts, ...patch })
      }
    })
    void loadTts()
  }

  const loadTurns = useCallback(async () => {
    const api = window.babyAPI
    if (!api?.voiceTurns) return
    setBusy('turns')
    try {
      const result = await api.voiceTurns(20)
      setTurns(result.turns ?? [])
      setTurnsNote(
        result.ok
          ? result.turns.length
            ? ''
            : '还没有记录。孩子在终端跟小芽说话后，这里会出现文字。'
          : `读取失败：${result.error ?? '云端未登录'}`
      )
    } catch {
      setTurnsNote('读取对话记录失败')
    } finally {
      setBusy('')
    }
  }, [])

  useEffect(() => {
    void loadTurns()
  }, [loadTurns])

  const toggleVoiceLog = async (enabled: boolean) => {
    const api = window.babyAPI
    if (!data) return
    if (!api?.setVoiceLog) {
      setTurnsNote('当前版本不支持切换记录开关')
      return
    }
    try {
      await api.setVoiceLog(enabled)
      actions.updateSettings({
        hardware: { ...data.settings.hardware, voiceLogEnabled: enabled }
      })
      setTurnsNote(enabled ? '已开启：之后每轮对话都会记文字' : '已关闭：不再记录新的对话')
    } catch {
      setTurnsNote('切换记录开关失败')
    }
  }

  /* 声纹：状态靠轮询（注册期间每 1.5 秒看一眼录到第几句） */
  const loadVoiceprint = useCallback(async () => {
    const api = window.babyAPI
    if (!api?.voiceprintState) return
    try {
      setVoiceprint(await api.voiceprintState())
    } catch {
      setVoiceprintNote('读取声纹状态失败')
    }
  }, [])

  useEffect(() => {
    void loadVoiceprint()
  }, [loadVoiceprint])

  useEffect(() => {
    if (voiceprint) setThresholdDraft(voiceprint.threshold)
  }, [voiceprint?.threshold])

  const registering = Boolean(voiceprint?.registration)
  useEffect(() => {
    if (!registering) return
    const timer = window.setInterval(() => void loadVoiceprint(), 1500)
    return () => window.clearInterval(timer)
  }, [registering, loadVoiceprint])

  const toggleVoiceprint = async (enabled: boolean): Promise<void> => {
    const api = window.babyAPI
    if (!api?.setVoiceprintEnabled) return
    try {
      await api.setVoiceprintEnabled(enabled)
      await loadVoiceprint()
      setVoiceprintNote(
        enabled ? '已打开：认出来就按这个孩子算，认不准会先问一句。' : '已关闭：全部按默认孩子。'
      )
    } catch {
      setVoiceprintNote('切换声纹开关失败')
    }
  }

  const setThreshold = async (value: number): Promise<void> => {
    const api = window.babyAPI
    setThresholdDraft(value)
    if (!api?.setVoiceprintThreshold) return
    try {
      const result = await api.setVoiceprintThreshold(value)
      setVoiceprint((prev) =>
        prev ? { ...prev, threshold: result.threshold, uncertainFloor: result.uncertainFloor } : prev
      )
      setVoiceprintNote(
        `阈值已设为 ${result.threshold.toFixed(2)}：${result.threshold.toFixed(2)} 以上直接认；` +
          `${result.uncertainFloor.toFixed(2)}–${result.threshold.toFixed(2)} 会先问一句；更低就按默认孩子。`
      )
    } catch {
      setVoiceprintNote('调整阈值失败')
    }
  }

  const startVoiceprint = async (childId: string, name: string): Promise<void> => {
    const api = window.babyAPI
    if (!api?.startVoiceprintRegister) return
    try {
      const result = await api.startVoiceprintRegister(childId)
      if (!result.ok) {
        setVoiceprintNote(result.error || '开始录声音失败')
        return
      }
      setVoiceprintNote(
        `准备好了：让${name}按住终端上的按钮说三句话，中间松开再按，比如「我是${name}，我喜欢画画」。`
      )
      await loadVoiceprint()
    } catch {
      setVoiceprintNote('开始录声音失败')
    }
  }

  const cancelVoiceprint = async (): Promise<void> => {
    const api = window.babyAPI
    await api?.cancelVoiceprintRegister?.()
    setVoiceprintNote('已取消录制。')
    await loadVoiceprint()
  }

  const clearVoiceprint = async (childId: string): Promise<void> => {
    const api = window.babyAPI
    if (!api?.clearVoiceprint) return
    try {
      await api.clearVoiceprint(childId)
      setVoiceprintNote('已清除这个孩子的声纹。')
      await loadVoiceprint()
    } catch {
      setVoiceprintNote('清除声纹失败')
    }
  }

  const clearTurns = async () => {    const api = window.babyAPI
    if (!api?.clearVoiceTurns) return
    setBusy('turns')
    try {
      const result = await api.clearVoiceTurns()
      setTurns([])
      setTurnsNote(result.ok ? `已清空 ${result.removed} 条记录` : `清空失败：${result.error ?? '未知原因'}`)
    } catch {
      setTurnsNote('清空对话记录失败')
    } finally {
      setBusy('')
    }
  }

  useEffect(() => {
    setCityDraft(terminal.city)
  }, [terminal.city])

  useEffect(() => {
    return () => {
      previewAudio.current?.pause()
      previewAudio.current = null
    }
  }, [])

  const saveTerminal = useCallback(
    (patch: Partial<typeof terminal>) => {
      if (!data) return
      actions.updateSettings({
        hardware: {
          ...data.settings.hardware,
          terminal: normalizeTerminalSettings({ ...terminal, ...patch })
        }
      })
    },
    [actions, data, terminal]
  )

  const saveReminder = useCallback(
    (reminder: TerminalReminder) => {
      const text = reminder.text.trim().slice(0, TERMINAL_LIMITS.text)
      if (!text) {
        setMessage('提醒文案不能为空')
        return
      }
      if (!/^\d{2}:\d{2}$/.test(reminder.time)) {
        setMessage('提醒时间格式不对')
        return
      }
      const next = terminal.reminders.filter((item) => item.id !== reminder.id)
      next.push({ ...reminder, text })
      next.sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id))
      if (next.length > TERMINAL_LIMITS.reminders) {
        setMessage(`最多 ${TERMINAL_LIMITS.reminders} 条提醒`)
        return
      }
      saveTerminal({ reminders: next })
      setEditing(null)
      setMessage('提醒已保存，设备下一轮同步（≤45 秒）生效')
    },
    [saveTerminal, terminal.reminders]
  )

  const toggleBridge = async (enabled: boolean) => {
    const api = window.babyAPI
    if (!api?.hardwareBridgeSetEnabled) return
    setBusy('bridge')
    try {
      setBridge(await api.hardwareBridgeSetEnabled(enabled))
      setMessage(enabled ? '家庭桥已开启' : '家庭桥已关闭')
    } catch {
      setMessage('切换家庭桥失败')
    } finally {
      setBusy('')
    }
  }

  const pair = async () => {
    const api = window.babyAPI
    if (!api?.hardwareBridgePair) return
    setBusy('pair')
    try {
      setBridge(await api.hardwareBridgePair())
      setMessage('配对窗口已打开，设备会自动出现在下方（2 分钟内有效）')
    } catch {
      setMessage('打开配对窗口失败')
    } finally {
      setBusy('')
    }
  }

  /**
   * 配对窗口一关就告诉家长下一步该干什么：
   * 有设备刚登记上来 → 换令牌成功，终端会自己连回来（不用拔电）；
   * 一台都没来 → 窗口过期，得先排查网络。
   */
  const pairWasOpen = useRef(false)
  const devicesRef = useRef<HardwareDevicePublic[]>([])
  useEffect(() => {
    devicesRef.current = devices
  }, [devices])
  useEffect(() => {
    if (bridge?.pair) {
      pairWasOpen.current = true
      return
    }
    if (!pairWasOpen.current) return
    pairWasOpen.current = false
    const now = Date.now()
    const paired = devicesRef.current.some(
      (device) => device.lastSeen && now - Date.parse(device.lastSeen) < 60_000
    )
    setMessage(
      paired
        ? '已换发新令牌。终端一般几秒内就自己连回来，不用拔电；半分钟还没反应，就按一下终端上的小芽再试。'
        : '配对窗口已过期，没有设备来登记。确认终端和电脑连的是同一个 Wi-Fi，再点一次「添加设备」。'
    )
  }, [bridge?.pair])

  const setDeviceEnabled = async (device: HardwareDevicePublic, enabled: boolean) => {    const api = window.babyAPI
    if (!api?.hardwareBridgeSetDeviceEnabled) return
    setBusy(device.id)
    try {
      setBridge(await api.hardwareBridgeSetDeviceEnabled(device.id, enabled))
    } catch {
      setMessage('更新设备状态失败')
    } finally {
      setBusy('')
    }
  }

  const removeDevice = async (device: HardwareDevicePublic) => {
    const api = window.babyAPI
    if (!api?.hardwareBridgeDeleteDevice) return
    if (!window.confirm(`解除「${device.name}」？设备下次请求会收到 401，需要重新配对。`)) return
    setBusy(device.id)
    try {
      setBridge(await api.hardwareBridgeDeleteDevice(device.id))
      setMessage('已解除配对')
    } catch {
      setMessage('解除配对失败')
    } finally {
      setBusy('')
    }
  }

  const testWeather = async () => {
    const api = window.babyAPI
    if (!api?.weatherFetch) return
    const city = cityDraft.trim() || fallbackCity
    if (!city) {
      setWeather('先填城市，或在「小芽助手 → 上学提醒」里设置城市')
      return
    }
    setBusy('weather')
    setWeather('查询中…')
    try {
      const result = await api.weatherFetch(city)
      setWeather(
        result.ok
          ? `${result.city ?? city} ${result.tempC}° ${result.text ?? result.condition ?? ''}`
          : result.error ?? '天气查询失败'
      )
    } catch {
      setWeather('天气查询失败')
    } finally {
      setBusy('')
    }
  }

  const testVoice = async () => {
    const api = window.babyAPI
    if (!api?.voicePreview) {
      setVoiceNote('当前环境不支持试听（只在桌面应用里可用）')
      return
    }
    const text = previewText.trim()
    if (!text) {
      setVoiceNote('先写一句要试听的话')
      return
    }
    if (text.length > TERMINAL_LIMITS.voiceText) {
      setVoiceNote(`一次最多 ${TERMINAL_LIMITS.voiceText} 字（约 15 秒），请删短一点`)
      return
    }
    setBusy('voice')
    setVoiceNote('合成中…')
    try {
      const result = await api.voicePreview(text)
      if (!result.ok) {
        setVoiceNote(result.error)
        return
      }
      previewAudio.current?.pause()
      const audio = new Audio(result.dataUrl)
      previewAudio.current = audio
      await audio.play().catch(() => undefined)
      const providerNote = TTS_PROVIDER_LABELS[result.provider ?? ''] ?? '本机语音'
      const modelNote = result.model ? `（${result.model}）` : ''
      setVoiceNote(
        `已用${providerNote}${modelNote}播报 ${result.seconds} 秒；试听只在电脑上响，不经过路由、不写设备队列`
      )
      void loadTts()
    } catch {
      setVoiceNote('语音试听失败')
    } finally {
      setBusy('')
    }
  }

  const openNew = () => {
    const now = new Date()
    const minute = now.getMinutes() < 30 ? 30 : 0
    const hour = (now.getHours() + (now.getMinutes() < 30 ? 0 : 1)) % 24
    setEditing({
      id: `r-${Date.now().toString(36)}`,
      time: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      weekdays: [1, 2, 3, 4, 5],
      date: '',
      text: '休息一下',
      clip: 'break',
      voice: true,
      enabled: true
    })
  }

  // 孩子档案里勾掉「书桌端」的不出现在默认孩子里，设备侧也切不到
  const childOptions = childrenForChannel(data?.children ?? [], 'desk')

  return (
    <section className="panel-section">
      <div className="panel-section-head">
        <div>
          <h3>书桌终端</h3>
          <p>ESP32-S3 桌面信息板：展示零钱、勋章、温湿度、天气、格言和到点提醒</p>
        </div>
        <div className="panel-section-actions">
          <button
            type="button"
            className="btn btn-secondary small"
            onClick={() => void pair()}
            disabled={!bridge?.running || busy === 'pair'}
          >
            {bridge?.pair ? `配对码 ${bridge.pair.code}` : '添加设备'}
          </button>
          <button type="button" className="btn btn-ghost small" onClick={() => void loadBridge()}>
            刷新
          </button>
        </div>
      </div>

      {message && <p className="panel-note">{message}</p>}

      <div className="terminal-grid">
        <div className="terminal-card">
          <div className="terminal-card-head">
            <strong>连接</strong>
            <label className="terminal-switch">
              <input
                type="checkbox"
                checked={Boolean(bridge?.enabled)}
                disabled={busy === 'bridge'}
                onChange={(event) => void toggleBridge(event.target.checked)}
              />
              家庭桥
            </label>
          </div>
          <p className="panel-note">
            {bridge?.running
              ? `正在监听 0.0.0.0:${bridge.port}，设备与电脑需在同一局域网`
              : bridge?.enabled
                ? `家庭桥没有启动：${bridge.error ?? '未知原因'}`
                : '家庭桥关闭时，设备仍会用最后一次缓存显示和提醒'}
          </p>
          {knocks.length > 0 && (
            <div className="terminal-knock" role="status">
              {knocks.map((knock) => {
                const device = devices.find((item) => item.id === knock.deviceId)
                if (knock.reason === 'token') {
                  return (
                    <p key={`${knock.deviceId}-${knock.ip}`}>
                      <strong>「{device?.name ?? knock.deviceId}」的令牌对不上</strong>
                      <span>
                        {timeText(knock.at)}它还在敲门（{knock.ip}），所以按了没反应。点右上「添加设备」，
                        它会在两分钟内换一块新令牌连回来，不用拆机也不用重新配网。
                      </span>
                    </p>
                  )
                }
                return (
                  <p key={`${knock.deviceId}-${knock.ip}`}>
                    <strong>有一台没配过的终端在连接：{knock.deviceId}</strong>
                    <span>
                      {knock.ip} · {timeText(knock.at)}。这是你家的设备，就点右上「添加设备」，
                      配对窗口开着时它会自己登记上来。
                    </span>
                  </p>
                )
              })}
            </div>
          )}
          {devices.length === 0 ? (
            <p className="panel-note">还没有设备。点「添加设备」后，在设备设置里完成配网。</p>
          ) : (
            <ul className="terminal-device-list">
              {devices.map((device) => (
                <li key={device.id}>
                  <div>
                    <strong>{device.name}</strong>
                    <p>
                      {device.ip || 'IP 未知'} · 最后在线 {timeText(device.lastSeen)} ·{' '}
                      {device.caps.includes('reminder') ? '支持提醒' : '旧固件'}
                    </p>
                  </div>
                  <div className="terminal-device-actions">
                    <label className="terminal-switch">
                      <input
                        type="checkbox"
                        checked={device.enabled}
                        disabled={busy === device.id}
                        onChange={(event) => void setDeviceEnabled(device, event.target.checked)}
                      />
                      启用
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      disabled={busy === device.id}
                      onClick={() => void removeDevice(device)}
                    >
                      解除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="terminal-card">
          <div className="terminal-card-head">
            <strong>显示</strong>
          </div>
          <label className="terminal-field">
            <span>默认孩子</span>
            <select
              value={terminal.defaultChildId}
              onChange={(event) => saveTerminal({ defaultChildId: event.target.value })}
            >
              <option value="">第一个孩子</option>
              {childOptions.map((child) => (
                <option key={child.id} value={child.id}>
                  {child.name}
                </option>
              ))}
            </select>
          </label>
          <label className="terminal-field">
            <span>天气城市</span>
            <input
              value={cityDraft}
              placeholder={fallbackCity ? `跟随上学提醒：${fallbackCity}` : '例如 长沙'}
              onChange={(event) => setCityDraft(event.target.value)}
              onBlur={() => saveTerminal({ city: cityDraft })}
            />
          </label>
          <div className="terminal-inline">
            <label className="terminal-switch">
              <input
                type="checkbox"
                checked={terminal.weatherEnabled}
                onChange={(event) => saveTerminal({ weatherEnabled: event.target.checked })}
              />
              显示天气
            </label>
            <button
              type="button"
              className="btn btn-ghost small"
              disabled={busy === 'weather'}
              onClick={() => void testWeather()}
            >
              测试天气
            </button>
          </div>
          {weather && <p className="panel-note">{weather}</p>}
        </div>

        <div className="terminal-card">
          <div className="terminal-card-head">
            <strong>语音</strong>
          </div>
          <label className="terminal-switch">
            <input
              type="checkbox"
              checked={terminal.voice.enabled}
              onChange={(event) =>
                saveTerminal({ voice: { ...terminal.voice, enabled: event.target.checked } })
              }
            />
            允许电脑合成自定义提醒
          </label>
          <label className="terminal-field">
            <span>路由</span>
            <select
              value={terminal.voice.route}
              onChange={(event) =>
                saveTerminal({
                  voice: {
                    ...terminal.voice,
                    route: event.target.value as typeof terminal.voice.route
                  }
                })
              }
            >
              <option value="auto">自动：设备优先</option>
              <option value="device">只走设备</option>
              <option value="mi">只走小爱</option>
              <option value="off">都不播（静音）</option>
            </select>
          </label>
          <label className="terminal-field">
            <span>合成引擎</span>
            <select
              value={terminal.voice.provider}
              onChange={(event) =>
                saveTerminal({
                  voice: {
                    ...terminal.voice,
                    provider: event.target.value as typeof terminal.voice.provider
                  }
                })
              }
            >
              <option value="auto">自动（按合成链）</option>
              <option value="sherpa">离线语音包（sherpa）</option>
              <option value="sapi">系统语音（Windows）</option>
            </select>
          </label>
          <p className="panel-note">
            固定短语存在设备里，断网也能播；只有「电脑合成」需要电脑在线。设备音量在设备设置里改，安静时段固定 21:30–07:00。
            一次最多 {TERMINAL_LIMITS.voiceText} 字（约 15 秒音频）。
          </p>
          <div className="terminal-card-head" style={{ marginTop: 12 }}>
            <strong>合成链路与语音包</strong>
          </div>
          <p className="panel-note">
            当前顺序：
            {(ttsState?.chain ?? voiceTts.chain)
              .map((step) => TTS_STEP_LABELS[step] ?? step)
              .join(' → ') || '（空）'}
            。云端未登录或合成失败时自动往后走；声音不出本机，云端引擎只发文字、不上传录音。
          </p>
          {ttsState?.providers.map((provider) => (
            <p className="panel-note" key={provider.id}>
              {provider.label}：{provider.available ? '可用' : `不可用（${provider.reason ?? '未配置'}）`}
            </p>
          ))}
          <p className="panel-note">
            语音包：
            {ttsState?.model
              ? `${ttsState.model.name} · ${
                  ttsState.model.verified
                    ? `已校验${ttsState.model.sizeBytes ? ` · ${(ttsState.model.sizeBytes / 1024 / 1024).toFixed(1)}MB` : ''}`
                    : ttsState.model.installed
                      ? '文件不完整'
                      : '未下载'
                }${ttsState.model.license ? ` · ${ttsState.model.license}` : ''}`
              : '读取中…'}
          </p>
          {ttsState?.model?.error && <p className="panel-note">{ttsState.model.error}</p>}
          <label className="terminal-field">
            <span>语音包编号</span>
            <input
              value={modelIdDraft}
              onChange={(event) => setModelIdDraft(event.target.value)}
              placeholder="例如 zh-huayan-medium"
            />
          </label>
          <label className="terminal-field">
            <span>语音包来源</span>
            <input
              value={manifestDraft}
              onChange={(event) => setManifestDraft(event.target.value)}
              placeholder="https://…/manifest.json"
            />
          </label>
          <button
            type="button"
            className="btn btn-ghost small"
            onClick={() => {
              saveVoiceTts({ modelId: modelIdDraft.trim(), modelManifestUrl: manifestDraft.trim() })
              setVoiceNote('已保存语音包设置；第一次用到离线合成时会按需下载并校验')
            }}
          >
            保存语音包设置
          </button>
          <div className="terminal-card-head" style={{ marginTop: 12 }}>
            <strong>小芽音色</strong>
          </div>
          <p className="panel-note">
            这里是终端语音小芽说话的声音，按孩子分开设；不选就跟着服务端默认音色。改完说一句话就能听出区别。
          </p>
          {childOptions.length === 0 && <p className="panel-note">还没有孩子在电脑端显示。</p>}
          {childOptions.map((child) => (
            <label className="terminal-field" key={child.id}>
              <span>{child.name}</span>
              <select
                value={terminal.voiceTypes?.[child.id] ? String(terminal.voiceTypes[child.id]) : ''}
                onChange={(event) => {
                  const next = { ...(terminal.voiceTypes ?? {}) }
                  const value = Number(event.target.value)
                  if (!value) delete next[child.id]
                  else next[child.id] = value
                  saveTerminal({ voiceTypes: next })
                }}
              >
                <option value="">跟服务端默认</option>
                {TERMINAL_VOICE_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} · {option.note}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <div className="terminal-preview">
            <input
              className="terminal-preview-input"
              value={previewText}
              maxLength={TERMINAL_LIMITS.voiceText}
              onChange={(event) => setPreviewText(event.target.value)}
              placeholder="试听文案，例如 开始啦"
              aria-label="试听文案"
            />
            <button
              type="button"
              className="btn btn-ghost small"
              disabled={busy === 'voice'}
              onClick={() => void testVoice()}
            >
              {busy === 'voice' ? '合成中…' : '试听'}
            </button>
          </div>
          {voiceNote && <p className="panel-note">{voiceNote}</p>}
        </div>

        <div className="terminal-card">
          <div className="terminal-card-head">
            <strong>小芽认人（声纹）</strong>
            <span className="panel-note">
              {voiceprint?.ready === false ? '模型未就绪' : voiceprint?.enabled ? '已开启' : '未开启'}
            </span>
          </div>
          <label className="terminal-switch">
            <input
              type="checkbox"
              checked={Boolean(voiceprint?.enabled)}
              disabled={voiceprint?.ready === false}
              onChange={(event) => void toggleVoiceprint(event.target.checked)}
            />
            按声音认孩子
          </label>
          <p className="panel-note">
            相似度到 {(voiceprint?.threshold ?? 0.65).toFixed(2)} 才算认出来，这一句就按那个孩子的数据、称呼和音色算；
            {(voiceprint?.uncertainFloor ?? 0.45).toFixed(2)}–{(voiceprint?.threshold ?? 0.65).toFixed(2)}{' '}
            会先问一句「你是东东吗」；更低或没录过的孩子，仍按默认孩子处理。声纹只存在这台电脑上。
          </p>
          <div className="terminal-field">
            <span>认人阈值</span>
            <input
              type="range"
              min={0.45}
              max={0.9}
              step={0.05}
              value={thresholdDraft}
              onChange={(event) => setThresholdDraft(Number(event.target.value))}
              onPointerUp={() => void setThreshold(thresholdDraft)}
              onKeyUp={() => void setThreshold(thresholdDraft)}
            />
            <strong>{thresholdDraft.toFixed(2)}</strong>
            <span className="panel-note">越高越严，越不容易认错人，也越容易先问一句</span>
          </div>
          <div className="terminal-field">
            <span>快捷</span>
            <button type="button" className="btn btn-ghost small" onClick={() => void setThreshold(0.55)}>
              宽松 0.55
            </button>
            <button type="button" className="btn btn-ghost small" onClick={() => void setThreshold(0.65)}>
              标准 0.65
            </button>
            <button type="button" className="btn btn-ghost small" onClick={() => void setThreshold(0.8)}>
              严格 0.80
            </button>
          </div>
          {childOptions.length === 0 && <p className="panel-note">还没有孩子在电脑端显示。</p>}
          {childOptions.map((child) => {
            const profile = voiceprint?.profiles.find((item) => item.childId === child.id)
            return (
              <div className="terminal-field" key={child.id}>
                <span>{child.name}</span>
                <span className="panel-note">
                  {profile
                    ? `已录 ${profile.samples} 段${profile.updatedAt ? ` · ${timeText(profile.updatedAt)}` : ''}`
                    : '还没录声音'}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost small"
                  disabled={voiceprint?.ready === false}
                  onClick={() => void startVoiceprint(child.id, child.name)}
                >
                  {profile ? '重录' : '录声音'}
                </button>
                {profile && (
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    onClick={() => void clearVoiceprint(child.id)}
                  >
                    清除
                  </button>
                )}
              </div>
            )
          })}
          {voiceprint?.registration && (
            <p className="panel-note">
              正在给
              {childOptions.find((child) => child.id === voiceprint.registration?.childId)?.name ?? '孩子'}
              录声音：第 {Math.min(voiceprint.registration.collected + 1, voiceprint.registration.total)} /{' '}
              {voiceprint.registration.total} 句（孩子每说完一句，终端会回一句确认）。
              <button type="button" className="btn btn-ghost small" onClick={() => void cancelVoiceprint()}>
                取消
              </button>
            </p>
          )}
          {voiceprintNote && <p className="panel-note">{voiceprintNote}</p>}
        </div>
      </div>

      <div className="terminal-reminders">
        <div className="terminal-card-head">
          <div>
            <strong>提醒排程</strong>
            <p className="panel-note">
              到点设备全屏提醒，支持「知道了」和「10 分钟后」；设备不记录完成情况。最多 {TERMINAL_LIMITS.reminders} 条。
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary small"
            disabled={terminal.reminders.length >= TERMINAL_LIMITS.reminders}
            onClick={openNew}
          >
            新建提醒
          </button>
        </div>

        {terminal.reminders.length === 0 ? (
          <p className="panel-note">还没有提醒。可以先建一条「周一至周五 17:00 休息一下」。</p>
        ) : (
          <ul className="terminal-reminder-list">
            {terminal.reminders.map((reminder) => (
              <li key={reminder.id}>
                <div className="terminal-reminder-time">{reminder.time}</div>
                <div className="terminal-reminder-main">
                  <strong>{reminder.text}</strong>
                  <p>
                    {repeatText(reminder)} ·{' '}
                    {CLIP_OPTIONS.find((clip) => clip.value === reminder.clip)?.label ?? '不发声'}
                    {reminder.voice ? '' : ' · 静音'}
                  </p>
                </div>
                <div className="terminal-device-actions">
                  <label className="terminal-switch">
                    <input
                      type="checkbox"
                      checked={reminder.enabled}
                      onChange={(event) =>
                        saveTerminal({
                          reminders: terminal.reminders.map((item) =>
                            item.id === reminder.id
                              ? { ...item, enabled: event.target.checked }
                              : item
                          )
                        })
                      }
                    />
                    启用
                  </label>
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    onClick={() => setEditing({ ...reminder })}
                  >
                    编辑
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    onClick={() =>
                      saveTerminal({
                        reminders: terminal.reminders.filter((item) => item.id !== reminder.id)
                      })
                    }
                  >
                    删除
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="terminal-reminders">
        <div className="terminal-card-head">
          <div>
            <strong>小芽对话记录</strong>
            <p className="panel-note">
              孩子对着终端说的每句话和小芽的回答，只记文字、不留录音。开关改完对下一轮生效。
            </p>
          </div>
          <div className="terminal-device-actions">
            <label className="terminal-switch">
              <input
                type="checkbox"
                checked={data?.settings.hardware.voiceLogEnabled !== false}
                onChange={(event) => void toggleVoiceLog(event.target.checked)}
              />
              记录对话
            </label>
            <button type="button" className="btn btn-ghost small" disabled={busy === 'turns'} onClick={() => void loadTurns()}>
              {busy === 'turns' ? '读取中…' : '刷新'}
            </button>
            <button
              type="button"
              className="btn btn-ghost small"
              disabled={busy === 'turns' || turns.length === 0}
              onClick={() => void clearTurns()}
            >
              清空
            </button>
          </div>
        </div>

        {turns.length === 0 ? (
          <p className="panel-note">{turnsNote || '还没有记录。'}</p>
        ) : (
          <>
            <ul className="terminal-reminder-list">
              {turns.map((turn) => (
                <li key={turn.id}>
                  <div className="terminal-reminder-time">{turnTime(turn.createdAt)}</div>
                  <div className="terminal-reminder-main">
                    <strong>孩子：{turn.transcript}</strong>
                    <p>小芽：{turn.reply}</p>
                    <p>
                      {turn.childName ? `${turn.childName} · ` : ''}
                      {turn.emotion ? `表情 ${turn.emotion} · ` : ''}
                      {typeof turn.latencyMs === 'number' ? `${(turn.latencyMs / 1000).toFixed(1)} 秒响应` : '—'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            {turnsNote && <p className="panel-note">{turnsNote}</p>}
          </>
        )}
      </div>

      {editing && (
        <div className="terminal-editor">
          <div className="terminal-card-head">
            <strong>{terminal.reminders.some((item) => item.id === editing.id) ? '编辑提醒' : '新建提醒'}</strong>
            <button type="button" className="btn btn-ghost small" onClick={() => setEditing(null)}>
              取消
            </button>
          </div>
          <div className="terminal-editor-grid">
            <label className="terminal-field">
              <span>时间</span>
              <input
                type="time"
                value={editing.time}
                onChange={(event) => setEditing({ ...editing, time: event.target.value })}
              />
            </label>
            <label className="terminal-field">
              <span>重复</span>
              <select
                value={repeatOf(editing)}
                onChange={(event) => {
                  const mode = event.target.value
                  if (mode === 'daily') setEditing({ ...editing, weekdays: [], date: '' })
                  else if (mode === 'workdays') setEditing({ ...editing, weekdays: [1, 2, 3, 4, 5], date: '' })
                  else if (mode === 'once') setEditing({ ...editing, weekdays: [], date: editing.date || localDate() })
                  else setEditing({ ...editing, weekdays: editing.weekdays.length ? editing.weekdays : [1], date: '' })
                }}
              >
                <option value="daily">每天</option>
                <option value="workdays">周一至周五</option>
                <option value="custom">自定义星期</option>
                <option value="once">单次日期</option>
              </select>
            </label>
            {repeatOf(editing) === 'once' && (
              <label className="terminal-field">
                <span>日期</span>
                <input
                  type="date"
                  value={editing.date}
                  onChange={(event) => setEditing({ ...editing, date: event.target.value })}
                />
              </label>
            )}
            <label className="terminal-field terminal-field-wide">
              <span>文案（≤{TERMINAL_LIMITS.text} 字）</span>
              <input
                value={editing.text}
                maxLength={TERMINAL_LIMITS.text}
                onChange={(event) => setEditing({ ...editing, text: event.target.value })}
              />
            </label>
            <label className="terminal-field">
              <span>语音</span>
              <select
                value={editing.clip}
                onChange={(event) =>
                  setEditing({ ...editing, clip: event.target.value as TerminalClip })
                }
              >
                {CLIP_OPTIONS.map((clip) => (
                  <option key={clip.value} value={clip.value}>
                    {clip.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="terminal-switch">
              <input
                type="checkbox"
                checked={editing.voice}
                onChange={(event) => setEditing({ ...editing, voice: event.target.checked })}
              />
              这条提醒播语音
            </label>
          </div>
          {repeatOf(editing) === 'custom' && (
            <div className="terminal-weekdays">
              {WEEKDAY_LABELS.map((label, day) => (
                <label key={label} className="terminal-switch">
                  <input
                    type="checkbox"
                    checked={editing.weekdays.includes(day)}
                    onChange={(event) => {
                      const next = new Set(editing.weekdays)
                      if (event.target.checked) next.add(day)
                      else next.delete(day)
                      setEditing({ ...editing, weekdays: [...next].sort() })
                    }}
                  />
                  {label}
                </label>
              ))}
            </div>
          )}
          <div className="terminal-editor-actions">
            <button type="button" className="btn btn-secondary small" onClick={() => saveReminder(editing)}>
              保存提醒
            </button>
          </div>
        </div>
      )}
    </section>
  )
}