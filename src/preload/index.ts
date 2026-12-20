import { contextBridge, ipcRenderer } from 'electron'
import type {
  AiChatRequest,
  AiChatResult,
  AiProviderInput,
  AiProviderPublic,
  AppData,
  AppUpdateState,
  ArtifactEnsureResult,
  ArtifactProgress,
  ArtifactStatus,
  AssistantDigestScope,
  AssistantReminderEvent,
  BabyAPI,
  BackupConfig,
  BackupHistoryEntry,
  BackupRestoreResult,
  BackupRunResult,
  BackupState,
  GpuAccelerationMode,
  CameraCaptureResult,
  CameraFirewallAuthorizeResult,
  CameraFirewallStatus,
  CaptureSource,
  CoachNotifyRequest,
  CoachNotifyResult,
  DisplayEntrySource,
  MiCameraListResult,
  MiHome,
  MiState,
  MobileOpsRequest,
  MobileOpResult,
  RendererErrorReport,
  RtspPublic,
  RtspSaveInput,
  SaveRecordingInput,
  SavedRecording,
  SproutListenResult,
  SproutSpeakResult,
  SproutStatusResult,
  SproutTranscribeResult,
  TimerEvent,
  TokenUsageRecord,
  TvCastDevice,
  TvCastFirewallStatus,
  TvCastState,
  TvEpicConfirmRequest,
  TvEpicConfirmResult,
  TvSetupCandidate,
  TvSetupStartInput,
  TvSetupState,
  VoiceBridgeRuntimeState,
  VoicePreviewResult,
  WeatherResult
} from '../shared/types'
import type { CloudAuthResult, CloudSyncDevice, CloudSyncState } from '../shared/sync/types'
import type { StoredClientLog } from '../shared/clientLogs'
import type {
  TxLogClearResult,
  TxLogExportFormat,
  TxLogExportResult,
  TxLogPinStatus,
  TxLogQueryFilter,
  TxLogQueryResult,
  TxLogRetentionDays,
  TxLogStats,
  TxLogVerifyResult
} from '../shared/txlog/types'
import type { HardwareBridgeState, HardwareEvent, VoiceTurnClearResult, VoiceTurnsResult, VoiceprintState } from '../shared/hardware'

const api: BabyAPI = {
  reportError: (report: RendererErrorReport) => ipcRenderer.send('app:report-error', report),
  logEvent: (level, message) => ipcRenderer.send('app:log-event', level, message),
  /** 启动耗时埋点：把渲染层的时刻交给主进程换算，日志里统一成 [perf] 行 */
  perfMark: (name: string, at: number) => ipcRenderer.send('app:perf-mark', name, at),
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (data: AppData) => ipcRenderer.invoke('data:save', data),
  txlogStats: () => ipcRenderer.invoke('txlog:stats') as Promise<TxLogStats | null>,
  txlogQuery: (filter: TxLogQueryFilter) =>
    ipcRenderer.invoke('txlog:query', filter) as Promise<TxLogQueryResult>,
  txlogCount: (filter: TxLogQueryFilter) =>
    ipcRenderer.invoke('txlog:count', filter) as Promise<number>,
  txlogGetByDate: (date: string) => ipcRenderer.invoke('txlog:get-by-date', date),
  txlogVerify: () => ipcRenderer.invoke('txlog:verify') as Promise<TxLogVerifyResult | null>,
  txlogExport: (input: { format: TxLogExportFormat; filter: TxLogQueryFilter; pin: string }) =>
    ipcRenderer.invoke('txlog:export', input) as Promise<TxLogExportResult>,
  txlogClear: (input: { pin: string }) =>
    ipcRenderer.invoke('txlog:clear', input) as Promise<TxLogClearResult>,
  txlogSetRetention: (days: TxLogRetentionDays) =>
    ipcRenderer.invoke('txlog:set-retention', days) as Promise<TxLogRetentionDays | null>,
  txlogPinStatus: (action: 'enter' | 'export' | 'clear') =>
    ipcRenderer.invoke('txlog:pin-status', action) as Promise<TxLogPinStatus>,
  txlogVerifyParentPin: (pin: string) =>
    ipcRenderer.invoke('txlog:pin-verify', pin) as Promise<{
      ok: boolean
      error?: string
      lockedUntil?: number | null
    }>,
  walletCreate: (input) => ipcRenderer.invoke('wallet:create', input),
  walletUpdate: (input) => ipcRenderer.invoke('wallet:update', input),
  walletArchive: (input) => ipcRenderer.invoke('wallet:archive', input),
  walletRestore: (input) => ipcRenderer.invoke('wallet:restore', input),
  walletTransfer: (input) => ipcRenderer.invoke('wallet:transfer', input),
  walletVoidTransfer: (input) => ipcRenderer.invoke('wallet:void-transfer', input),
  setAutoLaunch: (enabled: boolean) => ipcRenderer.invoke('app:set-auto-launch', enabled),
  getAutoLaunch: () => ipcRenderer.invoke('app:get-auto-launch'),
  getGpuPreference: () => ipcRenderer.invoke('app:get-gpu-preference'),
  setGpuPreference: (mode: GpuAccelerationMode) =>
    ipcRenderer.invoke('app:set-gpu-preference', mode),
  saveWorkImage: (dataUrl: string) => ipcRenderer.invoke('work:save-image', dataUrl),
  saveChildPhoto: (dataUrl: string) =>
    ipcRenderer.invoke('child:save-photo', dataUrl) as Promise<{
      path: string
      size: number
    } | null>,
  deleteWorkImage: (relativePath: string) => ipcRenderer.invoke('work:delete-image', relativePath),
  saveHabitPhoto: (dataUrl: string) =>
    ipcRenderer.invoke('habit:save-photo', dataUrl) as Promise<{
      path: string
      size: number
    } | null>,
  deleteHabitPhoto: (name: string) => ipcRenderer.invoke('habit:delete-photo', name),
  pruneHabitPhotos: (days: number, keep: string[], drop: string[] = []) =>
    ipcRenderer.invoke('habit:prune-photos', days, keep, drop) as Promise<number>,
  clearWorkImages: () => ipcRenderer.invoke('work:clear-images'),
  recorderListSources: () =>
    ipcRenderer.invoke('recorder:list-sources') as Promise<CaptureSource[]>,
  recorderSelectSource: (id: string) =>
    ipcRenderer.invoke('recorder:select-source', id) as Promise<boolean>,
  saveRecording: (input: SaveRecordingInput) =>
    ipcRenderer.invoke('recorder:save', input) as Promise<SavedRecording | null>,
  deleteRecording: (path: string, thumb?: string) =>
    ipcRenderer.invoke('recorder:delete', path, thumb) as Promise<boolean>,
  clearRecordings: () => ipcRenderer.invoke('recorder:clear') as Promise<boolean>,
  isPackaged: () => ipcRenderer.invoke('app:is-packaged'),
  isHiddenLaunch: () => ipcRenderer.invoke('app:is-hidden-launch'),
  getSystemIdleState: (thresholdSeconds: number) =>
    ipcRenderer.invoke('system:idle-state', thresholdSeconds) as Promise<{
      state: 'active' | 'idle' | 'locked' | 'unknown'
      idleSeconds: number
    }>,
  onAutoLaunchChanged: (callback: (enabled: boolean) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, enabled: boolean) => callback(enabled)
    ipcRenderer.on('auto-launch:changed', listener)
    return () => ipcRenderer.removeListener('auto-launch:changed', listener)
  },
  onOpenBoard: (callback: () => void) => {
    const listener = () => callback()
    ipcRenderer.on('tray:open-board', listener)
    return () => ipcRenderer.removeListener('tray:open-board', listener)
  },
  miGetState: () => ipcRenderer.invoke('mi:get-state'),
  miLogin: () => ipcRenderer.invoke('mi:login'),
  miLogout: () => ipcRenderer.invoke('mi:logout'),
  miListDevices: () => ipcRenderer.invoke('mi:list-devices'),
  miListAllDevices: () => ipcRenderer.invoke('mi:list-all-devices'),
  miListHomes: () => ipcRenderer.invoke('mi:list-homes') as Promise<MiHome[]>,
  miListScenes: () => ipcRenderer.invoke('mi:list-scenes'),
  miRunScene: (sceneId: string) =>
    ipcRenderer.invoke('mi:run-scene', sceneId) as Promise<{ ok: boolean; error?: string }>,
  miTestSpeak: () => ipcRenderer.invoke('mi:test-speak'),
  miAnnounce: (input) => ipcRenderer.send('mi:announce', input),
  onMiStateChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: MiState) => callback(state)
    ipcRenderer.on('mi:state', listener)
    return () => ipcRenderer.removeListener('mi:state', listener)
  },
  onMiReminderFallback: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      event: { message: string; reason?: string; at: string }
    ) => callback(event)
    ipcRenderer.on('mi:reminder-fallback', listener)
    return () => ipcRenderer.removeListener('mi:reminder-fallback', listener)
  },
  onTimer: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, event: TimerEvent) => callback(event)
    ipcRenderer.on('timer:event', listener)
    return () => ipcRenderer.removeListener('timer:event', listener)
  },
  tvCastGetState: () => ipcRenderer.invoke('tvcast:get-state') as Promise<TvCastState>,
  tvCastScan: () => ipcRenderer.invoke('tvcast:scan') as Promise<TvCastDevice[]>,
  tvCastStart: (device?: TvCastDevice) =>
    ipcRenderer.invoke('tvcast:start', device) as Promise<{ ok: boolean; error?: string }>,
  tvCastStop: () => ipcRenderer.invoke('tvcast:stop') as Promise<void>,
  tvCastTest: (device?: TvCastDevice) =>
    ipcRenderer.invoke('tvcast:test', device) as Promise<{ ok: boolean; error?: string }>,
  tvCastPreview: () =>
    ipcRenderer.invoke('tvcast:preview') as Promise<{
      ok: boolean
      image?: string
      error?: string
    }>,
  tvCastFirewallStatus: () =>
    ipcRenderer.invoke('tvcast:firewall-status') as Promise<TvCastFirewallStatus>,
  tvCastAuthorizeFirewall: () =>
    ipcRenderer.invoke('tvcast:firewall-authorize') as Promise<{
      ok: boolean
      canceled?: boolean
      error?: string
    }>,
  onTvCastState: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: TvCastState) => callback(state)
    ipcRenderer.on('tvcast:state', listener)
    return () => ipcRenderer.removeListener('tvcast:state', listener)
  },
  tvSetupScan: () => ipcRenderer.invoke('tvsetup:scan') as Promise<TvSetupCandidate[]>,
  tvSetupStart: (input: TvSetupStartInput) =>
    ipcRenderer.invoke('tvsetup:start', input) as Promise<{
      ok: boolean
      error?: string
      state: TvSetupState
    }>,
  tvSetupCancel: () => ipcRenderer.invoke('tvsetup:cancel') as Promise<void>,
  tvSetupGetState: () => ipcRenderer.invoke('tvsetup:get-state') as Promise<TvSetupState>,
  tvSetupApkInfo: () =>
    ipcRenderer.invoke('tvsetup:apk-info') as Promise<{
      available: boolean
      versionName?: string
      path?: string
      error?: string
    }>,
  tvSetupDiagnose: (input) =>
    ipcRenderer.invoke('tvsetup:diagnose', input) as Promise<{
      items: { label: string; ok: boolean; detail: string }[]
    }>,
  clientLogs: () => ipcRenderer.invoke('clientlog:list') as Promise<StoredClientLog[]>,
  openLogsFolder: () =>
    ipcRenderer.invoke('clientlog:open') as Promise<{ ok: boolean; error?: string }>,
  exportDiagnostics: () =>
    ipcRenderer.invoke('diagnostics:export') as Promise<{
      ok: boolean
      path?: string
      bytes?: number
      error?: string
      cancelled?: boolean
    }>,
  onClientLogsChanged: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, list: StoredClientLog[]) => callback(list)
    ipcRenderer.on('clientlog:changed', listener)
    return () => ipcRenderer.removeListener('clientlog:changed', listener)
  },
  androidListDevices: () =>
    ipcRenderer.invoke('android:list-devices') as Promise<{
      adb: boolean
      devices: {
        serial: string
        host: string | null
        state: string
        model: string
        manufacturer: string
        androidVersion: string
        isUsb: boolean
        usbSerial: string | null
        wirelessSerial: string | null
        installedVersion: string | null
        hasApp: boolean
      }[]
    }>,
  androidConnectWireless: (serial: string) =>
    ipcRenderer.invoke('android:connect-wireless', serial) as Promise<{
      ok: boolean
      serial?: string
      error?: string
    }>,
  androidConnectAddress: (address: string) =>
    ipcRenderer.invoke('android:connect-address', address) as Promise<{
      ok: boolean
      serial?: string
      error?: string
    }>,
  androidPairAddress: (address: string, code: string) =>
    ipcRenderer.invoke('android:pair-address', address, code) as Promise<{
      ok: boolean
      serial?: string
      error?: string
    }>,
  androidInstallApk: (serial: string) =>
    ipcRenderer.invoke('android:install-apk', serial) as Promise<{
      ok: boolean
      installedVersion?: string
      error?: string
      hint?: string
    }>,
  appUpdateGetState: () => ipcRenderer.invoke('app-update:get-state') as Promise<AppUpdateState>,
  appUpdateCheck: () => ipcRenderer.invoke('app-update:check') as Promise<AppUpdateState>,
  appUpdateDownload: () => ipcRenderer.invoke('app-update:download') as Promise<AppUpdateState>,
  appUpdateInstall: () => ipcRenderer.invoke('app-update:install') as Promise<AppUpdateState>,
  appUpdateOpenInstaller: () => ipcRenderer.invoke('app-update:open-installer') as Promise<AppUpdateState>,
  appUpdateOpenReleasePage: () => ipcRenderer.invoke('app-update:open-release-page') as Promise<void>,
  onAppUpdateState: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, next: AppUpdateState) => callback(next)
    ipcRenderer.on('app-update:state', listener)
    return () => ipcRenderer.removeListener('app-update:state', listener)
  },
  artifactsStatus: () => ipcRenderer.invoke('artifacts:status') as Promise<ArtifactStatus>,
  artifactsEnsureAdb: () =>
    ipcRenderer.invoke('artifacts:ensure-adb') as Promise<ArtifactEnsureResult>,
  artifactsEnsureMobileApk: () =>
    ipcRenderer.invoke('artifacts:ensure-mobile-apk') as Promise<ArtifactEnsureResult>,
  artifactsEnsurePoetry: () =>
    ipcRenderer.invoke('artifacts:ensure-poetry') as Promise<ArtifactEnsureResult>,
  artifactsOpenReleasePage: () => ipcRenderer.invoke('artifacts:open-release-page') as Promise<void>,
  onArtifactsProgress: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: ArtifactProgress) =>
      callback(progress)
    ipcRenderer.on('artifacts:progress', listener)
    return () => ipcRenderer.removeListener('artifacts:progress', listener)
  },
  onTvSetupState: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: TvSetupState) => callback(state)
    ipcRenderer.on('tvsetup:state', listener)
    return () => ipcRenderer.removeListener('tvsetup:state', listener)
  },
  onTvSetupCandidates: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, list: TvSetupCandidate[]) => callback(list)
    ipcRenderer.on('tvsetup:candidates', listener)
    return () => ipcRenderer.removeListener('tvsetup:candidates', listener)
  },
  onTvEpicConfirm: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, request: TvEpicConfirmRequest) =>
      callback(request)
    ipcRenderer.on('tvlink:epic-confirm', listener)
    return () => ipcRenderer.removeListener('tvlink:epic-confirm', listener)
  },
  replyTvEpicConfirm: (requestId: string, result: TvEpicConfirmResult) =>
    ipcRenderer.send('tvlink:epic-confirm-result', { requestId, result }),
  cloudSyncGetState: () =>
    ipcRenderer.invoke('cloudsync:get-state') as Promise<CloudSyncState>,
  cloudSyncRegister: (input) =>
    ipcRenderer.invoke('cloudsync:register', input) as Promise<CloudAuthResult>,
  cloudSyncLogin: (input) =>
    ipcRenderer.invoke('cloudsync:login', input) as Promise<CloudAuthResult>,
  cloudSyncLogout: () => ipcRenderer.invoke('cloudsync:logout') as Promise<{ ok: boolean }>,
  cloudSyncNewPairCode: () =>
    ipcRenderer.invoke('cloudsync:new-pair-code') as Promise<{
      ok: boolean
      code?: string
      expiresAt?: string
      error?: string
    }>,
  cloudSyncRefreshDevices: () =>
    ipcRenderer.invoke('cloudsync:devices') as Promise<{
      ok: boolean
      devices: CloudSyncDevice[]
    }>,
  cloudSyncRevokeDevice: (deviceId: string) =>
    ipcRenderer.invoke('cloudsync:revoke-device', deviceId) as Promise<{
      ok: boolean
      error?: string
    }>,
  cloudSyncSetLanEnabled: (enabled: boolean) =>
    ipcRenderer.invoke('cloudsync:set-lan-enabled', enabled) as Promise<{ ok: boolean }>,
  cloudSyncAuthorizeFirewall: () =>
    ipcRenderer.invoke('cloudsync:authorize-firewall') as Promise<{
      ok: boolean
      canceled?: boolean
      error?: string
    }>,
  cloudSyncSyncNow: () => ipcRenderer.invoke('cloudsync:sync-now') as Promise<{ ok: boolean }>,
  /** 古诗自动测评：状态查询与录音评测都经主进程转发，密钥只在服务端 */
  speechStatus: () => ipcRenderer.invoke('speech:status'),
  speechEvaluate: (input) => ipcRenderer.invoke('speech:evaluate', input),
  /** 家长重听：录音列表与单条音频（data URL） */
  speechRecordings: (query?: { limit?: number; poemId?: string; childId?: string }) =>
    ipcRenderer.invoke('speech:recordings', query ?? {}),
  speechRecordingAudio: (id: string) => ipcRenderer.invoke('speech:recording-audio', id),
  onCloudSyncState: (callback: (state: CloudSyncState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: CloudSyncState) => callback(state)
    ipcRenderer.on('cloudsync:state', listener)
    return () => ipcRenderer.removeListener('cloudsync:state', listener)
  },
  onCloudSyncOps: (callback: (request: MobileOpsRequest) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, request: MobileOpsRequest) =>
      callback(request)
    ipcRenderer.on('cloudsync:apply-ops', listener)
    return () => ipcRenderer.removeListener('cloudsync:apply-ops', listener)
  },
  replyCloudSyncOps: (requestId: string, results: MobileOpResult[]) =>
    ipcRenderer.send('cloudsync:ops-result', { requestId, results }),
  aiListProviders: () => ipcRenderer.invoke('ai:list-providers') as Promise<AiProviderPublic[]>,
  aiSaveProvider: (input: AiProviderInput) =>
    ipcRenderer.invoke('ai:save-provider', input) as Promise<{
      ok: boolean
      error?: string
      id?: string
    }>,
  aiDeleteProvider: (id: string) => ipcRenderer.invoke('ai:delete-provider', id) as Promise<boolean>,
  aiTestProvider: (id: string) =>
    ipcRenderer.invoke('ai:test-provider', id) as Promise<{
      ok: boolean
      error?: string
      latencyMs?: number
    }>,
  aiChat: (input: AiChatRequest) =>
    ipcRenderer.invoke('ai:chat', input) as Promise<AiChatResult>,
  hardwareAi: (input) => ipcRenderer.invoke('hardware:ai', input),
  hardwareBridgeGetState: () =>
    ipcRenderer.invoke('hardware:bridge-state') as Promise<HardwareBridgeState>,
  hardwareBridgeSetEnabled: (enabled: boolean) =>
    ipcRenderer.invoke('hardware:bridge-set-enabled', enabled) as Promise<HardwareBridgeState>,
  hardwareBridgePair: () =>
    ipcRenderer.invoke('hardware:bridge-pair') as Promise<HardwareBridgeState>,
  hardwareBridgeCancelPair: () =>
    ipcRenderer.invoke('hardware:bridge-cancel-pair') as Promise<HardwareBridgeState>,
  hardwareBridgeSetDeviceEnabled: (id: string, enabled: boolean) =>
    ipcRenderer.invoke('hardware:device-set-enabled', id, enabled) as Promise<HardwareBridgeState>,
  hardwareBridgeDeleteDevice: (id: string) =>
    ipcRenderer.invoke('hardware:device-delete', id) as Promise<HardwareBridgeState>,
  hardwareBridgeDevices: () => ipcRenderer.invoke('hardware:devices'),
  voiceTurns: (limit?: number) => ipcRenderer.invoke('voicebridge:turns', limit) as Promise<VoiceTurnsResult>,
  voiceBridgeState: () =>
    ipcRenderer.invoke('voicebridge:state') as Promise<VoiceBridgeRuntimeState>,
  clearVoiceTurns: () => ipcRenderer.invoke('voicebridge:clear-turns') as Promise<VoiceTurnClearResult>,
  setVoiceLog: (enabled: boolean) =>
    ipcRenderer.invoke('voicebridge:voice-log', enabled) as Promise<{ enabled: boolean }>,
  voiceprintState: () => ipcRenderer.invoke('voiceprint:state') as Promise<VoiceprintState>,
  setVoiceprintEnabled: (enabled: boolean) =>
    ipcRenderer.invoke('voiceprint:set-enabled', enabled) as Promise<{ enabled: boolean }>,
  setVoiceprintThreshold: (threshold: number) =>
    ipcRenderer.invoke('voiceprint:set-threshold', threshold) as Promise<{
      threshold: number
      uncertainFloor: number
    }>,
  startVoiceprintRegister: (childId: string) =>
    ipcRenderer.invoke('voiceprint:start', childId) as Promise<{
      ok: boolean
      error?: string
      registration?: VoiceprintState['registration']
    }>,
  cancelVoiceprintRegister: () =>
    ipcRenderer.invoke('voiceprint:cancel') as Promise<{ ok: boolean }>,
  clearVoiceprint: (childId: string) =>
    ipcRenderer.invoke('voiceprint:clear', childId) as Promise<{
      ok: boolean
      profiles: VoiceprintState['profiles']
    }>,
  hardwareDeviceAction: (input) => ipcRenderer.invoke('hardware:device-action', input),
  onHardwareEvent: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, event: HardwareEvent) => callback(event)
    ipcRenderer.on('hardware:event', listener)
    return () => ipcRenderer.removeListener('hardware:event', listener)
  },
  onHardwareBridgeState: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, state: HardwareBridgeState) => callback(state)
    ipcRenderer.on('hardware:state', listener)
    return () => ipcRenderer.removeListener('hardware:state', listener)
  },
  aiTokenUsage: (since?: string) =>
    ipcRenderer.invoke('ai:token-usage', since) as Promise<TokenUsageRecord[]>,
  assistantNotify: (input) => ipcRenderer.send('assistant:notify', input),
  /** 把渲染层算好的史诗摘要推给主进程，供投屏看板渲染（不落库、不同步） */
  pushTvEpicSummary: (summary) => ipcRenderer.send('tvcast:epic-summary', summary),
  /** 上报当前进行中的史诗闯关（null 表示已退出），供主进程自动开关投屏 */
  pushTvEpicActive: (active) => ipcRenderer.send('tvcast:epic-active', active),
  onAssistantReminder: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, event: AssistantReminderEvent) =>
      callback(event)
    ipcRenderer.on('assistant:reminder', listener)
    return () => ipcRenderer.removeListener('assistant:reminder', listener)
  },
  onAssistantDigest: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      event: { scope: AssistantDigestScope; date: string }
    ) => callback(event)
    ipcRenderer.on('assistant:digest', listener)
    return () => ipcRenderer.removeListener('assistant:digest', listener)
  },
  onAssistantOpen: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { section: 'assistant' }
    ) => callback(payload)
    ipcRenderer.on('assistant:open', listener)
    return () => ipcRenderer.removeListener('assistant:open', listener)
  },
  onAssistantSchool: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { date: string }) =>
      callback(payload)
    ipcRenderer.on('assistant:school', listener)
    return () => ipcRenderer.removeListener('assistant:school', listener)
  },
  onCoachEvaluate: (callback) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      payload: { date: string; slot: string; notify: boolean }
    ) => callback(payload)
    ipcRenderer.on('coach:evaluate', listener)
    return () => ipcRenderer.removeListener('coach:evaluate', listener)
  },
  onCoachOpen: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { insightId: string }) =>
      callback(payload)
    ipcRenderer.on('coach:open', listener)
    return () => ipcRenderer.removeListener('coach:open', listener)
  },
  coachNotify: (input: CoachNotifyRequest) =>
    ipcRenderer.invoke('coach:notify', input) as Promise<CoachNotifyResult>,
  coachLog: (event: string, data?: Record<string, string | number | boolean>) =>
    ipcRenderer.send('coach:log', event, data),
  coachExportLogs: () =>
    ipcRenderer.invoke('coach:export-logs') as Promise<{
      ok: boolean
      path?: string
      error?: string
    }>,
  cameraListDevices: () => ipcRenderer.invoke('camera:list') as Promise<RtspPublic[]>,
  cameraListMiDevices: () =>
    ipcRenderer.invoke('camera:list-mi') as Promise<MiCameraListResult>,
  cameraSaveDevice: (input: RtspSaveInput) =>
    ipcRenderer.invoke('camera:save', input) as Promise<RtspPublic>,
  cameraDeleteDevice: (id: string) => ipcRenderer.invoke('camera:delete', id) as Promise<boolean>,
  cameraCapture: (deviceId: string) =>
    ipcRenderer.invoke('camera:capture', deviceId) as Promise<CameraCaptureResult>,
  cameraHasFfmpeg: () => ipcRenderer.invoke('camera:has-ffmpeg') as Promise<boolean>,
  cameraFirewallStatus: () =>
    ipcRenderer.invoke('camera:firewall-status') as Promise<CameraFirewallStatus>,
  cameraAuthorizeFirewall: () =>
    ipcRenderer.invoke('camera:firewall-authorize') as Promise<CameraFirewallAuthorizeResult>,
  weatherFetch: (city: string) => ipcRenderer.invoke('weather:fetch', city) as Promise<WeatherResult>,
  voicePreview: (text: string) =>
    ipcRenderer.invoke('voice:preview', text) as Promise<VoicePreviewResult>,
  /** 孩子端小芽：录一段 → 主进程识别与判意图（业务动作回渲染层执行） */
  sproutListen: (input: { wavBase64: string; childId?: string | null }) =>
    ipcRenderer.invoke('sprout:listen', input) as Promise<SproutListenResult>,
  /** 孩子端小芽：合成一句播报 */
  sproutSpeak: (input: { text: string; childId?: string | null }) =>
    ipcRenderer.invoke('sprout:speak', input) as Promise<SproutSpeakResult>,
  /** 学习录入：只做语音转写，不判意图、不占轮次 */
  sproutTranscribe: (input: { wavBase64: string }) =>
    ipcRenderer.invoke('sprout:transcribe', input) as Promise<SproutTranscribeResult>,
  sproutStatus: () => ipcRenderer.invoke('sprout:status') as Promise<SproutStatusResult>,
  backupGetState: () => ipcRenderer.invoke('backup:get-state') as Promise<BackupState>,
  backupHistory: () => ipcRenderer.invoke('backup:history') as Promise<BackupHistoryEntry[]>,
  backupUpdateConfig: (patch: Partial<BackupConfig>) =>
    ipcRenderer.invoke('backup:update-config', patch) as Promise<BackupState>,
  backupPickDir: () => ipcRenderer.invoke('backup:pick-dir') as Promise<string | null>,
  backupRun: () => ipcRenderer.invoke('backup:run') as Promise<BackupRunResult>,
  backupRestore: (path: string) =>
    ipcRenderer.invoke('backup:restore', path) as Promise<BackupRestoreResult>,
  backupOpenFolder: (path?: string) =>
    ipcRenderer.invoke('backup:open-folder', path) as Promise<boolean>,
  onBackupState: (callback: (state: BackupState) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: BackupState) => callback(state)
    ipcRenderer.on('backup:state', listener)
    return () => ipcRenderer.removeListener('backup:state', listener)
  },
  enterDisplayMode: (source?: DisplayEntrySource) => {
    ipcRenderer.send('display:enter', source)
    return Promise.resolve()
  },
  exitDisplayMode: () => {
    ipcRenderer.send('display:exit')
    return Promise.resolve()
  },
  quit: () => ipcRenderer.send('app:quit')
}

contextBridge.exposeInMainWorld('babyAPI', api)

// 启动耗时埋点：preload 执行完说明桥接层已就绪，可用于区分「脚本解析」与「主进程初始化」
ipcRenderer.send('app:perf-mark', 'preload-loaded', Date.now())

