import type { Dispatch, SetStateAction } from 'react'
import type {
  AppUpdateState,
  CheckinSettings,
  DisplaySettings,
  GpuPreferenceState,
  MiDevice,
  MiScene,
  MiSettings,
  MiState,
  RedeemSettings,
  SproutSettings,
  StreakRepairSettings,
  TimerSettings,
  TvCastDevice,
  TvCastFirewallStatus,
  TvCastPowerAction,
  TvCastSettings,
  TvCastState,
  TvPushSlot,
  TvPushSlotKind,
  TvWeekendPushSettings
} from '@shared/types'
import type { EpicSettings } from '@shared/epic'
import { useApp } from '../../store'
import { confirm } from '../../lib/confirm'
import { EPIC_PACKS } from '../../lib/epics'
import { epicMedalsEarned, getEnrollment, recordsOf } from '../../lib/epics/progress'
import { isAndroid } from '../../lib/native'
import { isDesktop } from '../../lib/storage'
import { previewLine } from '../../lib/voice'
import { SPECIES_VOICE_LINES } from '@shared/voice'
import { RECITE_PASS_MAX, RECITE_PASS_MIN, resolveRecitePassScore } from '@shared/speech'
import packageInfo from '../../../../../package.json'
import BackupCard from '../BackupCard'
import CloudSyncCard from '../CloudSyncCard'
import { Icon, type IconName } from '../Icon'
import MobileDevicePreview from '../MobileDevicePreview'
import MobileInstallCard from '../MobileInstallCard'
import type { PanelTab, SettingsGroup } from './types'

/** 家长端试听用的两句：都已随包烘好，点了立刻出声，不联网也不计额度 */
const VOICE_PREVIEWS = {
  sprout: ['我在呢。', '这一下，长高了一点点。'],
  pet: [SPECIES_VOICE_LINES.cat.adopt[0], SPECIES_VOICE_LINES.cat.care.feed[0]],
  plant: [SPECIES_VOICE_LINES.cabbage.adopt[0], SPECIES_VOICE_LINES.cabbage.care.water[0]]
}

export const SETTINGS_GROUPS: { key: SettingsGroup; label: string; icon: IconName; desc: string }[] = [
  { key: 'basic', label: '常用与安全', icon: 'lock', desc: '家长 PIN、开机自启与图形加速' },
  { key: 'sprout', label: '全局小芽', icon: 'sprout', desc: '声音包、说话频率与免打扰时段' },
  { key: 'checkin', label: '打卡与兑换', icon: 'checkCircle', desc: '孩子端可用时段' },
  { key: 'display', label: '成长看板', icon: 'monitor', desc: '自动展示与节假日' },
  { key: 'tvcast', label: '电视投屏', icon: 'tv', desc: 'DLNA 投屏与家庭电视大屏' },
  { key: 'smart', label: '智能家居', icon: 'home', desc: '米家小爱音箱与计时播报' },
  { key: 'mobile', label: '手机与平板', icon: 'phone', desc: '无线安装与界面预览' },
  { key: 'epic', label: '史诗探险', icon: 'compass', desc: '单独重置史诗进度' },
  { key: 'about', label: '数据与关于', icon: 'database', desc: '本地数据与版本信息' }
]

// 视频推送时段的展示文案
const PUSH_SLOT_META: Record<TvPushSlotKind, { emoji: string; title: string; hint: string }> = {
  morning: { emoji: '☀️', title: '晨间引导', hint: '先完成必达任务，安排阅读与户外运动' },
  afternoon: { emoji: '📚', title: '闯关与学习', hint: '查看史诗关卡进度与待完成作业' },
  evening: { emoji: '🌙', title: '习惯与奖励', hint: '留意刷牙就寝，盘点勋章与可兑换奖励' }
}

function appUpdateStatusText(state: AppUpdateState | null): string {
  if (!state) return '正在读取更新状态'
  if (!state.supported) return '当前环境不支持自动更新，请使用正式安装版'
  if (state.status === 'checking') return '正在检查 Gitee 最新发行版…'
  if (state.status === 'available') return `发现新版本 v${state.latestVersion}，即将下载`
  if (state.status === 'downloading') return `正在下载新版本 v${state.latestVersion}`
  if (state.status === 'ready') return `新版本 v${state.latestVersion} 已下载并通过校验`
  if (state.status === 'installing') return '正在启动安装流程，请稍候'
  if (state.status === 'error') return state.error ?? '更新操作失败，请重试'
  return state.lastCheckedAt ? '当前已是最新版本' : '启动后自动检查，每 6 小时再次检查'
}

interface ParentSettingsTabProps {
  activeSettingsGroup: { key: SettingsGroup; label: string; icon: IconName; desc: string; }
  addHoliday: () => void
  addReminderTime: () => void
  addTvTime: () => void
  appUpdate: AppUpdateState | null
  appUpdateActionError: string
  appUpdateBusy: boolean
  appUpdatePercent: number
  authorizeTvCast: () => Promise<void>
  changeMiDevice: (nextId: string) => void
  checkin: CheckinSettings
  display: DisplaySettings
  epicSettings: EpicSettings
  filterMiScenes: (list: MiScene[], query: string) => MiScene[]
  gpuPreference: GpuPreferenceState | null
  holidayDraft: string
  jumpToSetting: (group: SettingsGroup, key: string) => void
  loginMi: () => Promise<void>
  logoutMi: () => Promise<void>
  mi: MiSettings
  miAllDevices: MiDevice[]
  miBusy: boolean
  miDevices: MiDevice[]
  miScenes: MiScene[]
  miScenesBusy: boolean
  miState: MiState | null
  miStatusClass: "pending" | "ok" | "off"
  miStatusText: "登录中…" | "未连接" | "连接异常" | "已连接"
  onPreviewDisplay: () => void
  openTvCastPreview: () => Promise<void>
  pinDraft: string
  powerOffSceneQuery: string
  powerOnSceneQuery: string
  redeem: RedeemSettings
  refreshAllDevices: () => Promise<void>
  refreshMiDevices: () => Promise<void>
  refreshMiScenes: () => Promise<void>
  reminderDraft: string
  removeHoliday: (day: string) => void
  removeReminderTime: (time: string) => void
  removeTvTime: (time: string) => void
  repairSettings: StreakRepairSettings
  runAppUpdate: (action: "check" | "download" | "install") => void
  savePin: () => void
  saveSprout: (patch: Partial<SproutSettings>) => void
  scanTvCast: () => Promise<void>
  selectTvCastDevice: (id: string) => void
  setAppUpdateNotesOpen: Dispatch<SetStateAction<boolean>>
  setChangelogOpen: Dispatch<SetStateAction<boolean>>
  setHolidayDraft: Dispatch<SetStateAction<string>>
  setPinDraft: Dispatch<SetStateAction<string>>
  setPowerOffSceneQuery: Dispatch<SetStateAction<string>>
  setPowerOnSceneQuery: Dispatch<SetStateAction<string>>
  setReminderDraft: Dispatch<SetStateAction<string>>
  setSettingHighlight: Dispatch<SetStateAction<{ key: string; at: number; } | null>>
  setSettingsGroup: Dispatch<SetStateAction<SettingsGroup>>
  setSettingsQuery: Dispatch<SetStateAction<string>>
  setTab: Dispatch<SetStateAction<PanelTab>>
  settingsGroup: SettingsGroup
  settingsGroupActive: (key: SettingsGroup) => boolean | null
  settingsMatches: { group: SettingsGroup; key: string; label: string; keywords: string; }[]
  settingsQuery: string
  setTvSetupOpen: Dispatch<SetStateAction<boolean>>
  setTvTimeDraft: Dispatch<SetStateAction<string>>
  sprout: SproutSettings
  startTvCast: () => Promise<void>
  stopTvCast: () => Promise<void>
  testMiScene: (sceneId: string) => Promise<void>
  testMiSpeak: () => Promise<void>
  testTvCast: () => Promise<void>
  timerSettings: TimerSettings
  toggleAutoLaunch: () => Promise<void>
  toggleGpuAcceleration: () => Promise<void>
  tvCandidates: MiDevice[]
  tvCast: TvCastSettings
  tvCastBusy: boolean
  tvCastDevices: TvCastDevice[]
  tvCastFirewall: TvCastFirewallStatus | null
  tvCastPreviewBusy: boolean
  tvCastScanning: boolean
  tvCastState: TvCastState | null
  tvTimeDraft: string
  updatePushSlot: (kind: TvPushSlotKind, patch: Partial<TvPushSlot>) => void
  updateWeekendPush: (patch: Partial<TvWeekendPushSettings>) => void
  weekendPush: TvWeekendPushSettings
}

/** 设置页签：分类导航 + 搜索直达，所有状态由 ParentPanel 持有以保持跨页签一致 */
export default function ParentSettingsTab(props: ParentSettingsTabProps) {
  const {
    activeSettingsGroup,
    addHoliday,
    addReminderTime,
    addTvTime,
    appUpdate,
    appUpdateActionError,
    appUpdateBusy,
    appUpdatePercent,
    authorizeTvCast,
    changeMiDevice,
    checkin,
    display,
    epicSettings,
    filterMiScenes,
    gpuPreference,
    holidayDraft,
    jumpToSetting,
    loginMi,
    logoutMi,
    mi,
    miAllDevices,
    miBusy,
    miDevices,
    miScenes,
    miScenesBusy,
    miState,
    miStatusClass,
    miStatusText,
    onPreviewDisplay,
    openTvCastPreview,
    pinDraft,
    powerOffSceneQuery,
    powerOnSceneQuery,
    redeem,
    refreshAllDevices,
    refreshMiDevices,
    refreshMiScenes,
    reminderDraft,
    removeHoliday,
    removeReminderTime,
    removeTvTime,
    repairSettings,
    runAppUpdate,
    savePin,
    saveSprout,
    scanTvCast,
    selectTvCastDevice,
    setAppUpdateNotesOpen,
    setChangelogOpen,
    setHolidayDraft,
    setPinDraft,
    setPowerOffSceneQuery,
    setPowerOnSceneQuery,
    setReminderDraft,
    setSettingHighlight,
    setSettingsGroup,
    setSettingsQuery,
    setTab,
    settingsGroup,
    settingsGroupActive,
    settingsMatches,
    settingsQuery,
    setTvSetupOpen,
    setTvTimeDraft,
    sprout,
    startTvCast,
    stopTvCast,
    testMiScene,
    testMiSpeak,
    testTvCast,
    timerSettings,
    toggleAutoLaunch,
    toggleGpuAcceleration,
    tvCandidates,
    tvCast,
    tvCastBusy,
    tvCastDevices,
    tvCastFirewall,
    tvCastPreviewBusy,
    tvCastScanning,
    tvCastState,
    tvTimeDraft,
    updatePushSlot,
    updateWeekendPush,
    weekendPush
  } = props
  const { data, activeChild, actions } = useApp()
  if (!data || !activeChild) return null

  return (
<section className="panel-section settings-section">
            <div className="panel-section-head">
              <div>
                <h3>设置</h3>
                <p>按分类浏览，或直接搜索设置项；修改会立即保存在本机</p>
              </div>
            </div>

            <div className="settings-layout">
              <aside className="settings-nav">
                <div className="settings-nav-head">
                  <strong>设置分类</strong>
                  <span>{SETTINGS_GROUPS.length} 类</span>
                </div>
                <label className="settings-search">
                  <span aria-hidden="true">🔍</span>
                  <input
                    type="search"
                    value={settingsQuery}
                    placeholder="搜索设置，如 投屏 / PIN"
                    aria-label="搜索设置项"
                    onChange={(e) => setSettingsQuery(e.target.value)}
                  />
                  {settingsQuery && (
                    <button type="button" aria-label="清空搜索" onClick={() => setSettingsQuery('')}>
                      ×
                    </button>
                  )}
                </label>

                {settingsQuery.trim() && (
                  <div className="settings-search-results">
                    {settingsMatches.length === 0 ? (
                      <p className="settings-search-empty">没有找到相关设置，换个关键词试试</p>
                    ) : (
                      settingsMatches.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => jumpToSetting(item.group, item.key)}
                        >
                          <span>{item.label}</span>
                          <small>
                            {SETTINGS_GROUPS.find((group) => group.key === item.group)?.label}
                          </small>
                        </button>
                      ))
                    )}
                  </div>
                )}

                <nav className="settings-nav-list" aria-label="设置分类">
                  {SETTINGS_GROUPS.map((group) => {
                    const active = settingsGroupActive(group.key)
                    return (
                      <button
                        key={group.key}
                        type="button"
                        className={`settings-nav-item ${settingsGroup === group.key ? 'active' : ''}`}
                        onClick={() => {
                          setSettingsGroup(group.key)
                          setSettingHighlight(null)
                        }}
                      >
                        <span className="settings-nav-icon" aria-hidden="true">
                          <Icon name={group.icon} size={18} />
                        </span>
                        <span className="settings-nav-text">
                          <strong>{group.label}</strong>
                          <small>{group.desc}</small>
                        </span>
                        {active !== null && (
                          <span
                            className={`settings-nav-dot ${active ? 'on' : ''}`}
                            title={active ? `${group.label}已开启` : `${group.label}未开启`}
                          >
                            {active ? '开' : '关'}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </nav>
              </aside>

              <div className="settings-content">
                <div className="settings-group-head">
                  <span className="settings-group-icon" aria-hidden="true">
                    <Icon name={activeSettingsGroup.icon} size={22} />
                  </span>
                  <div>
                    <h4>{activeSettingsGroup.label}</h4>
                    <p>{activeSettingsGroup.desc}</p>
                  </div>
                </div>

                {settingsGroup === 'basic' && (
                  <div className="settings-card">
              <div className="settings-row" id="set-pin">
                <div>
                  <strong>家长 PIN</strong>
                  <p>用于进入家长中心、登记兑换、核销额度与勋章调整，默认 1234</p>
                </div>
                <div className="settings-inline">
                  <input
                    className="pin-input"
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="新的 4 位 PIN"
                    value={pinDraft}
                    onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  />
                  <button type="button" className="btn btn-secondary small" onClick={savePin}>
                    保存
                  </button>
                </div>
              </div>

              <div className="settings-row" id="set-parent-idle">
                <div>
                  <strong>家长端自动退出</strong>
                  <p>家长中心这么多分钟没人操作就自动回到孩子端，防止孩子单独留在家长面板；0 表示关闭</p>
                </div>
                <input
                  type="number"
                  className="num-input"
                  min={0}
                  max={120}
                  value={data.settings.parent?.idleMinutes ?? 0}
                  onChange={(e) =>
                    actions.updateParentSettings({
                      idleMinutes: Math.min(120, Math.max(0, Number(e.target.value) || 0))
                    })
                  }
                />
              </div>

              {isDesktop() && (
                <div className="settings-row" id="set-auto-launch">
                  <div>
                    <strong>开机自启</strong>
                    <p>开机后静默进入托盘，不弹窗口；安装版生效</p>
                  </div>
                  <button
                    type="button"
                    className={`switch ${data.settings.autoLaunch ? 'on' : ''}`}
                    role="switch"
                    aria-checked={data.settings.autoLaunch}
                    onClick={() => void toggleAutoLaunch()}
                  >
                    <span />
                  </button>
                </div>
              )}

              {isDesktop() && (
                <div className="settings-row" id="set-gpu-acceleration">
                  <div>
                    <strong>图形加速</strong>
                    <p>
                      用显卡渲染动画更顺；虚拟显卡、老驱动上会拖慢启动，改用软件渲染后首屏能快好几秒。切换后重启生效
                    </p>
                    <p className={`settings-hint ${gpuPreference?.effective === 'off' ? 'warn' : ''}`}>
                      {gpuPreference ? gpuPreference.reason : '正在读取…'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`switch ${gpuPreference?.effective === 'on' ? 'on' : ''}`}
                    role="switch"
                    aria-checked={gpuPreference?.effective === 'on'}
                    onClick={() => void toggleGpuAcceleration()}
                  >
                    <span />
                  </button>
                </div>
              )}

                <div className="settings-overview">
                  <div
                    className={`settings-overview-tile ${String(data.settings.parentPin ?? '').length === 4 ? 'on' : 'off'}`}
                  >
                    <span className="settings-overview-label">家长 PIN</span>
                    <strong>{String(data.settings.parentPin ?? '').length === 4 ? '已设置' : '未设置'}</strong>
                    <small>4 位数字，进家长中心时输入</small>
                  </div>
                  <div
                    className={`settings-overview-tile ${(data.settings.parent?.idleMinutes ?? 0) > 0 ? 'on' : 'off'}`}
                  >
                    <span className="settings-overview-label">无人自动退出</span>
                    <strong>
                      {(data.settings.parent?.idleMinutes ?? 0) > 0
                        ? `${data.settings.parent?.idleMinutes ?? 0} 分钟`
                        : '已关闭'}
                    </strong>
                    <small>超时自动回到孩子端</small>
                  </div>
                  {isDesktop() && (
                    <div
                      className={`settings-overview-tile ${data.settings.autoLaunch ? 'on' : 'off'}`}
                    >
                      <span className="settings-overview-label">开机自启</span>
                      <strong>{data.settings.autoLaunch ? '已开启' : '已关闭'}</strong>
                      <small>{data.settings.autoLaunch ? '开机静默进托盘' : '手动打开 GrowBuddy'}</small>
                    </div>
                  )}
                </div>
                <p className="settings-overview-tip">
                  家长离开电脑前，点右上角「返回孩子界面」，孩子端会重新锁上家长中心。
                </p>
                  </div>
                )}

                {/* 全局小芽单独一类：形象开关、声音包、说话频率与免打扰都在这里 */}
                {settingsGroup === 'sprout' && (
                  <div className="settings-card">
                <div className="settings-sub-title">孩子端小芽</div>
                <div className="settings-row" id="set-sprout-enabled">
                  <div>
                    <strong>全局小芽</strong>
                    <p>孩子端每个页面右下角都有一只小芽，会跳、会说话，也能听懂话帮你打卡</p>
                  </div>
                  <button
                    type="button"
                    className={`switch ${sprout.enabled ? 'on' : ''}`}
                    role="switch"
                    aria-checked={sprout.enabled}
                    onClick={() => saveSprout({ enabled: !sprout.enabled })}
                  >
                    <span />
                  </button>
                </div>
                <div className="settings-row sub" id="set-sprout-muted">
                  <div>
                    <strong>说话与声音</strong>
                    <p>关掉声音后小芽只留文字气泡，不再出声</p>
                  </div>
                  <div className="settings-inline">
                    <button
                      type="button"
                      className={`chip ${!sprout.muted ? 'chip-active' : ''}`}
                      onClick={() => saveSprout({ muted: false })}
                    >
                      出声
                    </button>
                    <button
                      type="button"
                      className={`chip ${sprout.muted ? 'chip-active' : ''}`}
                      onClick={() => saveSprout({ muted: true })}
                    >
                      静音
                    </button>
                  </div>
                </div>
                <div className="settings-row sub" id="set-sprout-voice">
                  <div>
                    <strong>语音对话</strong>
                    <p>长按小芽就能说话；关掉后只保留点按互动</p>
                  </div>
                  <button
                    type="button"
                    className={`switch ${sprout.voiceEnabled ? 'on' : ''}`}
                    role="switch"
                    aria-checked={sprout.voiceEnabled}
                    onClick={() => saveSprout({ voiceEnabled: !sprout.voiceEnabled })}
                  >
                    <span />
                  </button>
                </div>
                {/* 角色声音：预合成语音包的三类开关，试听读本机音频、不联网 */}
                {(
                  [
                    {
                      key: 'sprout' as const,
                      label: '小芽的声音',
                      desc: '点它、打卡成功、提醒时开口的那几句',
                      role: 'sprout' as const,
                      texts: VOICE_PREVIEWS.sprout
                    },
                    {
                      key: 'pet' as const,
                      label: '宠物的声音',
                      desc: '领养、照顾、进化时的那几句（拟声 + 短句）',
                      role: 'cat' as const,
                      texts: VOICE_PREVIEWS.pet
                    },
                    {
                      key: 'plant' as const,
                      label: '植物的声音',
                      desc: '浇水施肥、长大时的"心声"，语气更轻',
                      role: 'cabbage' as const,
                      texts: VOICE_PREVIEWS.plant
                    }
                  ] as const
                ).map((item) => (
                  <div className="settings-row sub" id={`set-sprout-voice-${item.key}`} key={item.key}>
                    <div>
                      <strong>{item.label}</strong>
                      <p>{item.desc}</p>
                    </div>
                    <div className="settings-inline">
                      <button
                        type="button"
                        className="chip"
                        onClick={() => {
                          const list = item.texts
                          const text = list[Math.floor(Math.random() * list.length)] ?? list[0]
                          if (text) void previewLine(text, item.role, sprout.voiceVolume)
                        }}
                      >
                        试听
                      </button>
                      <button
                        type="button"
                        className={`switch ${sprout.voiceRoles[item.key] ? 'on' : ''}`}
                        role="switch"
                        aria-checked={sprout.voiceRoles[item.key]}
                        onClick={() =>
                          saveSprout({
                            voiceRoles: {
                              ...sprout.voiceRoles,
                              [item.key]: !sprout.voiceRoles[item.key]
                            }
                          })
                        }
                      >
                        <span />
                      </button>
                    </div>
                  </div>
                ))}

                <div className="settings-row sub" id="set-sprout-size">
                  <div>
                    <strong>位置与大小</strong>
                    <p>拖着小芽就能换边；这里调大小，孩子端也可以直接拖</p>
                  </div>
                  <div className="settings-inline">
                    {(['s', 'm', 'l'] as const).map((size) => (
                      <button
                        key={size}
                        type="button"
                        className={`chip ${sprout.size === size ? 'chip-active' : ''}`}
                        onClick={() => saveSprout({ size })}
                      >
                        {size === 's' ? '小' : size === 'm' ? '中' : '大'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="settings-row sub" id="set-sprout-sleep">
                  <div>
                    <strong>免打扰时段</strong>
                    <p>这个时段里小芽不主动说话；孩子自己点它、点小剧场照样出声，想彻底安静用上面的静音</p>
                  </div>
                  <div className="settings-inline">
                    <input
                      type="time"
                      className="num-input"
                      value={sprout.sleepFrom}
                      onChange={(event) => saveSprout({ sleepFrom: event.target.value })}
                    />
                    <span>—</span>
                    <input
                      type="time"
                      className="num-input"
                      value={sprout.sleepTo}
                      onChange={(event) => saveSprout({ sleepTo: event.target.value })}
                    />
                  </div>
                </div>
                <div className="settings-row sub" id="set-sprout-bubbles">
                  <div>
                    <strong>每天主动说话</strong>
                    <p>一天最多主动开口几次；孩子自己点它、跟它说话不占次数</p>
                  </div>
                  <input
                    type="number"
                    className="num-input"
                    min={0}
                    max={20}
                    value={sprout.dailyBubbles}
                    onChange={(event) =>
                      saveSprout({ dailyBubbles: Number(event.target.value) || 0 })
                    }
                  />
                </div>
                  </div>
                )}

                {settingsGroup === 'checkin' && (
                  <div className="settings-card">
              <div className="settings-row" id="set-checkin-enabled">
                <div>
                  <strong>孩子端打卡时段</strong>
                  <p>限制打卡、提交作品、记账、目标进度和史诗闯关；家长代打卡与补记不受限</p>
                </div>
                <button
                  type="button"
                  className={`switch ${checkin.enabled ? 'on' : ''}`}
                  role="switch"
                  aria-checked={checkin.enabled}
                  onClick={() => actions.updateCheckin({ enabled: !checkin.enabled })}
                >
                  <span />
                </button>
              </div>

              {checkin.enabled && (
                <div className="settings-row sub" id="set-checkin-start">
                  <div>
                    <strong>工作日开放时间</strong>
                    <p>默认晚上 18:00；周末和法定节假日全天开放，调休上班日按工作日处理</p>
                  </div>
                  <input
                    type="time"
                    className="num-input"
                    value={checkin.weekdayStart}
                    onChange={(e) => actions.updateCheckin({ weekdayStart: e.target.value || '18:00' })}
                  />
                </div>
              )}

              <div className="settings-row" id="set-checkin-repair">
                <div>
                  <strong>连续打卡补签</strong>
                  <p>断了以后孩子可以花勋章补上；补签只修连续天数，不算真实打卡，也不影响周目标</p>
                </div>
                <button
                  type="button"
                  className={`switch ${repairSettings.enabled ? 'on' : ''}`}
                  role="switch"
                  aria-checked={repairSettings.enabled}
                  onClick={() =>
                    actions.updateCheckin({
                      repair: { ...repairSettings, enabled: !repairSettings.enabled }
                    })
                  }
                >
                  <span />
                </button>
              </div>

              {repairSettings.enabled && (
                <>
                  <div className="settings-row sub" id="set-checkin-repair-medals">
                    <div>
                      <strong>每天消耗勋章</strong>
                      <p>补一天扣几枚勋章，1–20</p>
                    </div>
                    <input
                      type="number"
                      className="num-input"
                      min={1}
                      max={20}
                      value={repairSettings.medals}
                      onChange={(e) => {
                        const value = Number(e.target.value)
                        if (!Number.isFinite(value)) return
                        actions.updateCheckin({
                          repair: {
                            ...repairSettings,
                            medals: Math.min(20, Math.max(1, Math.round(value)))
                          }
                        })
                      }}
                    />
                  </div>
                  <div className="settings-row sub" id="set-checkin-repair-days">
                    <div>
                      <strong>一次最多补几天</strong>
                      <p>缺口超过这个天数就不让补了，1–7</p>
                    </div>
                    <input
                      type="number"
                      className="num-input"
                      min={1}
                      max={7}
                      value={repairSettings.maxDays}
                      onChange={(e) => {
                        const value = Number(e.target.value)
                        if (!Number.isFinite(value)) return
                        actions.updateCheckin({
                          repair: {
                            ...repairSettings,
                            maxDays: Math.min(7, Math.max(1, Math.round(value)))
                          }
                        })
                      }}
                    />
                  </div>
                </>
              )}

              <div className="settings-row" id="set-redeem-enabled">
                <div>
                  <strong>孩子端兑换时段</strong>
                  <p>限制孩子在合理时间兑换奖励；家长手动登记不受限</p>
                </div>
                <button
                  type="button"
                  className={`switch ${redeem.enabled ? 'on' : ''}`}
                  role="switch"
                  aria-checked={redeem.enabled}
                  onClick={() => actions.updateRedeemSettings({ enabled: !redeem.enabled })}
                >
                  <span />
                </button>
              </div>

              {redeem.enabled && (
                <div className="settings-row sub" id="set-redeem-window">
                  <div>
                    <strong>工作日兑换时间窗</strong>
                    <p>周末和法定节假日全天允许兑换，调休上班日按工作日处理</p>
                  </div>
                  <div className="num-input-group">
                    <input
                      type="time"
                      className="num-input"
                      value={redeem.weekdayStart}
                      onChange={(e) => actions.updateRedeemSettings({ weekdayStart: e.target.value || '16:30' })}
                    />
                    <span className="num-input-sep">～</span>
                    <input
                      type="time"
                      className="num-input"
                      value={redeem.weekdayEnd}
                      onChange={(e) => actions.updateRedeemSettings({ weekdayEnd: e.target.value || '21:30' })}
                    />
                  </div>
                </div>
              )}
                  </div>
                )}

                {settingsGroup === 'display' && (
                  <div className="settings-card">
              <div className="settings-row" id="set-display-enabled">
                <div>
                  <strong>展示模式 / 成长看板</strong>
                  <p>到点后自动全屏展示今日打卡与勋章进度，可长按退出</p>
                </div>
                <button
                  type="button"
                  className={`switch ${display.enabled ? 'on' : ''}`}
                  role="switch"
                  aria-checked={display.enabled}
                  onClick={() => actions.updateDisplay({ enabled: !display.enabled })}
                >
                  <span />
                </button>
              </div>

              {display.enabled && (
                <>
                  <div className="settings-row sub" id="set-display-start">
                    <div>
                      <strong>工作日显示时间</strong>
                      <p>周一至周五从起始时间进看板，到结束时间就不再自动进入</p>
                    </div>
                    <div className="settings-inline">
                      <input
                        type="time"
                        className="num-input"
                        value={display.weekdayStart}
                        onChange={(e) => actions.updateDisplay({ weekdayStart: e.target.value || '16:30' })}
                      />
                      <span className="settings-inline-sep">至</span>
                      <input
                        type="time"
                        className="num-input"
                        value={display.weekdayEnd ?? '21:30'}
                        onChange={(e) => actions.updateDisplay({ weekdayEnd: e.target.value || '21:30' })}
                      />
                    </div>
                  </div>

                  <div className="settings-row sub" id="set-display-holiday">
                    <div>
                      <strong>周末与假期全天显示</strong>
                      <p>周末和法定假日从 0 点起就进入看板，仍到结束时间为止</p>
                    </div>
                    <button
                      type="button"
                      className={`switch ${display.holidayAllDay ? 'on' : ''}`}
                      role="switch"
                      aria-checked={display.holidayAllDay}
                      onClick={() => actions.updateDisplay({ holidayAllDay: !display.holidayAllDay })}
                    >
                      <span />
                    </button>
                  </div>

                  <div className="settings-row sub" id="set-display-idle">
                    <div>
                      <strong>无操作自动进入</strong>
                      <p>电脑闲置这么多分钟后自动展示看板，0 表示关闭</p>
                    </div>
                    <input
                      type="number"
                      className="num-input"
                      min={0}
                      max={120}
                      value={display.idleMinutes}
                      onChange={(e) => actions.updateDisplay({ idleMinutes: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>

                  <div className="settings-row sub" id="set-display-carousel">
                    <div>
                      <strong>多孩子轮播</strong>
                      <p>看板轮流展示每个孩子的数据，只有一个孩子时不轮播</p>
                    </div>
                    <select
                      className="num-input"
                      value={String(display.carouselSeconds ?? 20)}
                      onChange={(e) => actions.updateDisplay({ carouselSeconds: Number(e.target.value) })}
                    >
                      <option value="10">10 秒</option>
                      <option value="20">20 秒</option>
                      <option value="30">30 秒</option>
                      <option value="60">60 秒</option>
                      <option value="0">关闭轮播</option>
                    </select>
                  </div>

                  <div className="settings-row sub" id="set-display-exit">
                    <div>
                      <strong>退出长按时间</strong>
                      <p>看板上按住退出按钮多少秒可以退出，防止误触</p>
                    </div>
                    <div className="settings-inline">
                      <input
                        type="number"
                        className="num-input"
                        min={1}
                        max={10}
                        value={display.exitHoldSeconds}
                        onChange={(e) =>
                          actions.updateDisplay({
                            exitHoldSeconds: Math.min(10, Math.max(1, Number(e.target.value) || 3))
                          })
                        }
                      />
                      <button type="button" className="btn btn-secondary small" onClick={onPreviewDisplay}>
                        预览看板
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div className="settings-row" id="set-holidays">
                <div>
                  <strong>额外假期日期</strong>
                  <p>已内置 2026 年 33 天法定节假日和 6 个调休上班日；可添加寒假等日期，打卡与看板共用</p>
                </div>
                <div className="settings-inline">
                  <input
                    type="date"
                    className="num-input"
                    value={holidayDraft}
                    onChange={(e) => setHolidayDraft(e.target.value)}
                  />
                  <button type="button" className="btn btn-secondary small" onClick={addHoliday}>
                    添加
                  </button>
                </div>
              </div>

              {display.holidays.length > 0 && (
                <div className="holiday-list">
                  {display.holidays.map((day) => (
                    <button key={day} type="button" className="holiday-chip" onClick={() => removeHoliday(day)}>
                      {day}
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>
              )}
                  </div>
                )}

                {settingsGroup === 'smart' && (
                  <div className="settings-card">
              {isDesktop() && (
                <div className="settings-row" id="set-mi-speaker">
                  <div>
                    <strong>米家小爱音箱</strong>
                    <p>登录小米账号后，让家里的小爱音箱播报打卡提醒和打卡成功</p>
                  </div>
                  <span className={`mi-status ${miStatusClass}`}>
                    <i />
                    {miStatusText}
                  </span>
                </div>
              )}

              {!isDesktop() ? (
                <div className="settings-row sub">
                  <div>
                    <strong>{isAndroid() ? 'Android 平板端' : '桌面版专属'}</strong>
                    <p>
                      {isAndroid()
                        ? 'Android 平板端暂不支持米家小爱播报'
                        : '浏览器预览无法连接米家，请在桌面应用里配置'}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="settings-row sub">
                    <div>
                      <strong>小米账号</strong>
                      <p>登录凭证只保存在本机，不保存账号密码</p>
                    </div>
                    <div className="settings-inline">
                      <button
                        type="button"
                        className="btn btn-secondary small"
                        disabled={miBusy || miState?.loginPending}
                        onClick={() => void loginMi()}
                      >
                        {miState?.loggedIn ? '重新登录' : '登录小米账号'}
                      </button>
                      {miState?.loggedIn && (
                        <button
                          type="button"
                          className="btn btn-ghost small"
                          disabled={miBusy}
                          onClick={() => void logoutMi()}
                        >
                          退出登录
                        </button>
                      )}
                    </div>
                  </div>

                  {miState?.lastError && (
                    <div className="settings-row sub">
                      <div>
                        <p className="mi-error">{miState.lastError}</p>
                      </div>
                    </div>
                  )}

                  {miState?.loggedIn && (
                    <>
                      <div className="settings-row sub">
                        <div>
                          <strong>播报音箱</strong>
                          <p>选择用来播报的小爱音箱</p>
                        </div>
                        <div className="settings-inline">
                          <select
                            className="num-input"
                            value={mi.deviceId}
                            onChange={(e) => changeMiDevice(e.target.value)}
                          >
                            <option value="">请选择音箱</option>
                            {miDevices.map((device) => (
                              <option key={device.id} value={device.id}>
                                {device.name}
                              </option>
                            ))}
                            {mi.deviceId && !miDevices.some((device) => device.id === mi.deviceId) && (
                              <option value={mi.deviceId}>{mi.deviceName || '已选音箱'}</option>
                            )}
                          </select>
                          <button
                            type="button"
                            className="btn btn-ghost small"
                            disabled={miBusy}
                            onClick={() => void refreshMiDevices()}
                          >
                            刷新
                          </button>
                        </div>
                      </div>

                      <div className="settings-row sub">
                        <div>
                          <strong>启用米家播报</strong>
                          <p>关闭后不会向音箱发送任何请求</p>
                        </div>
                        <button
                          type="button"
                          className={`switch ${mi.enabled ? 'on' : ''}`}
                          role="switch"
                          aria-checked={mi.enabled}
                          disabled={!mi.deviceId}
                          onClick={() => actions.updateMi({ enabled: !mi.enabled })}
                        >
                          <span />
                        </button>
                      </div>

                      {mi.enabled && (
                        <>
                          <div className="settings-row sub">
                            <div>
                              <strong>打卡提醒</strong>
                              <p>到点后如果还有孩子没打卡，就让音箱提醒一次</p>
                            </div>
                            <button
                              type="button"
                              className={`switch ${mi.reminderEnabled ? 'on' : ''}`}
                              role="switch"
                              aria-checked={mi.reminderEnabled}
                              onClick={() => actions.updateMi({ reminderEnabled: !mi.reminderEnabled })}
                            >
                              <span />
                            </button>
                          </div>

                          {mi.reminderEnabled && (
                            <>
                              <div className="settings-row sub">
                                <div>
                                  <strong>提醒时间</strong>
                                  <p>可以添加多个时间点，全部打卡完成后不会打扰</p>
                                </div>
                                <div className="settings-inline">
                                  <input
                                    type="time"
                                    className="num-input"
                                    value={reminderDraft}
                                    onChange={(e) => setReminderDraft(e.target.value)}
                                  />
                                  <button
                                    type="button"
                                    className="btn btn-secondary small"
                                    onClick={addReminderTime}
                                  >
                                    添加
                                  </button>
                                </div>
                              </div>

                              {mi.reminderTimes.length > 0 && (
                                <div className="mi-time-list">
                                  {mi.reminderTimes.map((time) => (
                                    <button
                                      key={time}
                                      type="button"
                                      className="holiday-chip"
                                      onClick={() => removeReminderTime(time)}
                                    >
                                      {time}
                                      <span aria-hidden="true">×</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </>
                          )}

                          <div className="settings-row sub">
                            <div>
                              <strong>打卡成功播报</strong>
                              <p>孩子在电脑或手机上打卡、提交作品时立即播报</p>
                            </div>
                            <button
                              type="button"
                              className={`switch ${mi.announceCheckin ? 'on' : ''}`}
                              role="switch"
                              aria-checked={mi.announceCheckin}
                              onClick={() => actions.updateMi({ announceCheckin: !mi.announceCheckin })}
                            >
                              <span />
                            </button>
                          </div>

                          <div className="settings-row sub">
                            <div>
                              <strong>勋章加播</strong>
                              <p>触发新勋章时，在打卡播报后补一句祝贺</p>
                            </div>
                            <button
                              type="button"
                              className={`switch ${mi.announceBadge ? 'on' : ''}`}
                              role="switch"
                              aria-checked={mi.announceBadge}
                              onClick={() => actions.updateMi({ announceBadge: !mi.announceBadge })}
                            >
                              <span />
                            </button>
                          </div>

                          <div className="settings-row sub">
                            <div>
                              <strong>目标达成播报</strong>
                              <p>孩子完成目标时让音箱祝贺一下</p>
                            </div>
                            <button
                              type="button"
                              className={`switch ${mi.announceGoal ? 'on' : ''}`}
                              role="switch"
                              aria-checked={mi.announceGoal}
                              onClick={() => actions.updateMi({ announceGoal: !mi.announceGoal })}
                            >
                              <span />
                            </button>
                          </div>

                          <div className="settings-row sub">
                            <div>
                              <strong>勋章兑换播报</strong>
                              <p>孩子兑换奖励成功后，让音箱播报兑换内容</p>
                            </div>
                            <button
                              type="button"
                              className={`switch ${mi.announceRedeem ? 'on' : ''}`}
                              role="switch"
                              aria-checked={mi.announceRedeem}
                              onClick={() =>
                                actions.updateMi({ announceRedeem: !mi.announceRedeem })
                              }
                            >
                              <span />
                            </button>
                          </div>

                          <div className="settings-row sub">
                            <div>
                              <strong>测试播报</strong>
                              <p>让音箱说一句“连接成功”，确认能听到</p>
                            </div>
                            <button
                              type="button"
                              className="btn btn-secondary small"
                              disabled={miBusy || !mi.deviceId}
                              onClick={() => void testMiSpeak()}
                            >
                              测试播报
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </>
              )}

              <div className="settings-row" id="set-timer-reminder">
                <div>
                  <strong>计时器提醒</strong>
                  <p>所有计时的提前提醒与播报设置；兑换屏幕时间会自动创建计时</p>
                </div>
              </div>

              <div className="settings-row sub">
                <div>
                  <strong>提前提醒</strong>
                  <p>剩余多少分钟时提醒；0 表示不提前提醒</p>
                </div>
                <input
                  type="number"
                  className="num-input"
                  min={0}
                  max={15}
                  value={timerSettings.warnMinutes}
                  onChange={(e) =>
                    actions.updateTimerSettings({
                      warnMinutes: Math.min(15, Math.max(0, Math.round(Number(e.target.value) || 0)))
                    })
                  }
                />
              </div>

              <div className="settings-row sub">
                <div>
                  <strong>音箱播报提醒</strong>
                  <p>需要先在米家登录并启用播报；关闭后只在本机提示</p>
                </div>
                <button
                  type="button"
                  className={`switch ${timerSettings.announce ? 'on' : ''}`}
                  role="switch"
                  aria-checked={timerSettings.announce}
                  disabled={!mi.enabled}
                  onClick={() => actions.updateTimerSettings({ announce: !timerSettings.announce })}
                >
                  <span />
                </button>
              </div>

              <div className="settings-row sub">
                <div>
                  <strong>计时开始时自动投屏</strong>
                  <p>
                    开始任意计时后自动打开电视并推送含剩余时间的看板；所有计时结束后自动停止，并按投屏设置关闭电视
                  </p>
                </div>
                <button
                  type="button"
                  className={`switch ${timerSettings.autoCast ? 'on' : ''}`}
                  role="switch"
                  aria-checked={timerSettings.autoCast}
                  disabled={!tvCast.rendererControlUrl}
                  onClick={() => actions.updateTimerSettings({ autoCast: !timerSettings.autoCast })}
                >
                  <span />
                </button>
              </div>

              <div className="settings-row sub">
                <div>
                  <strong>闯关开始时自动投屏</strong>
                  <p>孩子打开史诗关卡后自动推送含当前关卡的看板；关闭关卡后自动停止，并按投屏设置关闭电视</p>
                </div>
                <button
                  type="button"
                  className={`switch ${epicSettings.autoCast !== false ? 'on' : ''}`}
                  role="switch"
                  aria-checked={epicSettings.autoCast !== false}
                  disabled={!tvCast.rendererControlUrl}
                  onClick={() =>
                    actions.updateEpicSettings({ autoCast: !(epicSettings.autoCast !== false) })
                  }
                >
                  <span />
                </button>
              </div>

              {!tvCast.rendererControlUrl && (
                <div className="settings-row sub">
                  <div>
                    <p>先在「设置 → 电视投屏」里扫描并选择电视，才能启用计时自动投屏。</p>
                  </div>
                </div>
              )}

              <div className="settings-row sub">
                <div>
                  <strong>兑换屏幕时间时默认关电视</strong>
                  <p>开启后，兑换屏幕时间自动创建的计时默认到点关电视；手动计时可在「计时器」页单独勾选</p>
                </div>
                <button
                  type="button"
                  className={`switch ${timerSettings.autoOffTv ? 'on' : ''}`}
                  role="switch"
                  aria-checked={timerSettings.autoOffTv}
                  disabled={!timerSettings.tvDeviceId}
                  onClick={() => actions.updateTimerSettings({ autoOffTv: !timerSettings.autoOffTv })}
                >
                  <span />
                </button>
              </div>

              {isDesktop() ? (
                miState?.loggedIn ? (
                  <div className="settings-row sub">
                    <div>
                      <strong>电视设备</strong>
                      <p>
                        {tvCandidates.some((device) => device.isTv)
                          ? '选择时间到后要关闭的电视'
                          : '没有检测到电视，下面列出账号下的全部米家设备'}
                      </p>
                    </div>
                    <div className="settings-inline">
                      <select
                        className="num-input"
                        value={timerSettings.tvDeviceId}
                        onChange={(e) => {
                          const did = e.target.value
                          const device = miAllDevices.find(
                            (item) => (item.miotDid ?? item.id) === did
                          )
                          actions.updateTimerSettings({
                            tvDeviceId: did,
                            tvDeviceName: device?.name ?? '',
                            autoOffTv: Boolean(did)
                          })
                        }}
                      >
                        <option value="">不自动关电视</option>
                        {tvCandidates.map((device) => (
                          <option
                            key={device.id}
                            value={device.miotDid ?? device.id}
                          >
                            {device.name}
                            {device.isTv ? '（电视）' : `（${device.model || '米家设备'}）`}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        disabled={miBusy}
                        onClick={() => void refreshAllDevices()}
                      >
                        刷新
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="settings-row sub">
                    <div>
                      <p>登录小米账号后可设置音箱播报与自动关电视</p>
                    </div>
                  </div>
                )
              ) : (
                <div className="settings-row sub">
                  <div>
                    <p>米家播报与自动关电视仅在桌面版生效</p>
                  </div>
                </div>
              )}
                  </div>
                )}

                {settingsGroup === 'about' && (
                  <div className="settings-card">
              <div className="settings-row" id="set-demo">
                <div>
                  <strong>示例数据</strong>
                  <p>恢复示例孩子与打卡记录，或清空全部数据重新开始</p>
                </div>
                <div className="settings-inline">
                  <button
                    type="button"
                    className="btn btn-secondary small"
                    onClick={async () => {
                      const ok = await confirm({
                        title: '恢复示例数据？',
                        message: '当前的宝贝档案与打卡记录会被示例数据覆盖。',
                        detail: '原有数据不会自动备份，请先导出备份。',
                        confirmText: '恢复示例',
                        tone: 'warn',
                        icon: '🌱'
                      })
                      if (ok) actions.resetDemo()
                    }}
                  >
                    恢复示例
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger small"
                    onClick={async () => {
                      const ok = await confirm({
                        title: '清空所有孩子和打卡记录？',
                        message: '所有宝贝档案、打卡、勋章、账目和作品都会被删除。',
                        detail: '此操作不可撤销。',
                        confirmText: '全部清空',
                        tone: 'danger',
                        icon: '🧨'
                      })
                      if (ok) actions.clearAll()
                    }}
                  >
                    一键清空
                  </button>
                </div>
              </div>

              <div className="settings-row" id="set-storage">
                <div>
                  <strong>数据存储</strong>
                  <p>所有数据保存在本机，不依赖网络；可在下面开启自动备份</p>
                </div>
                <span className="settings-badge">本地存储</span>
              </div>

              {isDesktop() && (
                <div className="settings-row" id="set-quit">
                  <div>
                    <strong>退出程序</strong>
                    <p>关闭宝贝快长大（数据会自动保存）</p>
                  </div>
                  <button type="button" className="btn btn-ghost small" onClick={() => window.babyAPI?.quit()}>
                    退出
                  </button>
                </div>
              )}
                  </div>
                )}

                {settingsGroup === 'about' && <BackupCard />}

                {settingsGroup === 'tvcast' && (
                  <>
                  <div className="settings-card tvcast-studio" data-testid="tvcast-card" id="set-tvcast">
              <div className="tvcast-hero">
                <div className="tvcast-hero-copy">
                  <span className="tvcast-eyebrow">LIVING ROOM · 4K FAMILY BOARD</span>
                  <div className="tvcast-hero-title">
                    <h3>电视投屏</h3>
                    <span
                      className={`mi-status ${
                        tvCastState?.phase === 'casting'
                          ? 'ok'
                          : tvCastState?.lastError
                            ? 'off'
                            : 'off'
                      }`}
                    >
                      <i />
                      {tvCastState?.phase === 'casting'
                        ? tvCastState.mode === 'video'
                          ? '投屏中 · 4K'
                          : '投屏中'
                        : tvCastState?.lastError
                          ? '投屏异常'
                          : '未投屏'}
                    </span>
                  </div>
                  <p>
                    到点把今日打卡、成长看板以 4K 画面推到小米电视；孩子打个卡，电视上的进度也会跟着亮起来。
                  </p>
                  <div className="tvcast-hero-meta">
                    <span>电视与电脑需在同一 Wi-Fi</span>
                    <span>投屏期间电脑保持开机</span>
                  </div>
                </div>
                <div className={`tvcast-tv${tvCastState?.phase === 'casting' ? ' is-live' : ''}`}>
                  <div className="tvcast-screen">
                    <div className="tvcast-screen-bar">
                      <i />
                      <span>GrowBuddy TV</span>
                      <em>4K</em>
                    </div>
                    <div className="tvcast-screen-content">
                      <span className="tvcast-screen-kicker">
                        {tvCastState?.phase === 'casting' ? '正在投屏' : '等待投屏'}
                      </span>
                      <strong>
                        {tvCastState?.phase === 'casting'
                          ? tvCastState.deviceName || '客厅电视'
                          : '今日成长看板'}
                      </strong>
                      <span>
                        {tvCastState?.phase === 'casting'
                          ? `已刷新 ${tvCastState.frameCount} 次`
                          : '选好电视后可以预览画面'}
                      </span>
                    </div>
                    <div className="tvcast-screen-foot">
                      <span>今日打卡 · 成长看板</span>
                      <em>{new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</em>
                    </div>
                  </div>
                  <span className="tvcast-tv-stand" />
                </div>
              </div>

              <div className="tvcast-status-strip">
                <div>
                  <span>投屏状态</span>
                  <strong>
                    {tvCastState?.phase === 'casting'
                      ? '正在投屏'
                      : tvCastState?.lastError
                        ? '需要检查'
                        : '待机中'}
                  </strong>
                </div>
                <div>
                  <span>投屏电视</span>
                  <strong>{tvCast.rendererName || tvCastState?.deviceName || '还没有选择'}</strong>
                </div>
                <div>
                  <span>最近刷新</span>
                  <strong>
                    {tvCastState?.lastPushAt
                      ? new Date(tvCastState.lastPushAt).toLocaleTimeString('zh-CN', {
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : '还没有投过'}
                  </strong>
                </div>
              </div>

              {!isDesktop() ? (
                <div className="tvcast-empty">
                  <span className="tvcast-empty-icon">📺</span>
                  <div>
                    <strong>请在桌面应用里配置投屏</strong>
                    <p>
                      {isAndroid()
                        ? 'Android 平板端暂不支持电视投屏。'
                        : '浏览器预览无法连接电视，安装桌面端后即可扫描和投屏。'}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="tvcast-section-head">
                    <div>
                      <span>01 · 投屏对象</span>
                      <strong>找到客厅里的那块屏</strong>
                    </div>
                    <em>扫描同一 Wi-Fi 下支持 DLNA 的小米 / 红米电视</em>
                  </div>

                  <div className="settings-row tvcast-device-row" id="set-tvcast-screen">
                    <div>
                      <strong>投屏电视</strong>
                      <p>扫描后选择电视；换电视或网络变化时重新扫描一次</p>
                    </div>
                    <div className="settings-inline">
                      <select
                        className="num-input"
                        value={tvCast.rendererId}
                        onChange={(e) => selectTvCastDevice(e.target.value)}
                      >
                        <option value="">请选择电视</option>
                        {tvCastDevices.map((device) => (
                          <option key={device.id} value={device.id}>
                            {device.name}
                            {device.model ? `（${device.model}）` : ''}
                          </option>
                        ))}
                        {tvCast.rendererId &&
                          !tvCastDevices.some((device) => device.id === tvCast.rendererId) && (
                            <option value={tvCast.rendererId}>
                              {tvCast.rendererName || '已选电视'}
                            </option>
                          )}
                      </select>
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        disabled={tvCastScanning}
                        onClick={() => void scanTvCast()}
                      >
                        {tvCastScanning ? '扫描中…' : '扫描电视'}
                      </button>
                    </div>
                  </div>

                  <div className="tvcast-actions">
                    <div className="tvcast-actions-copy">
                      <strong>投屏操作</strong>
                      <p>
                        {tvCastState?.phase === 'casting'
                          ? `正在投给 ${tvCastState.deviceName}，已刷新 ${tvCastState.frameCount} 次`
                          : tvCastState?.lastPushAt
                            ? `最近一次刷新：${new Date(tvCastState.lastPushAt).toLocaleTimeString()}`
                            : '先预览一张画面，确认电视能收到'}
                      </p>
                    </div>
                    <div className="tvcast-action-buttons">
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        disabled={tvCastPreviewBusy}
                        onClick={() => void openTvCastPreview()}
                      >
                        {tvCastPreviewBusy ? '生成中…' : '预览画面'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary small"
                        disabled={tvCastBusy || !tvCast.rendererControlUrl}
                        onClick={() => void testTvCast()}
                      >
                        测试投屏
                      </button>
                      {tvCastState?.phase === 'casting' ? (
                        <button
                          type="button"
                          className="btn btn-danger small"
                          disabled={tvCastBusy}
                          onClick={() => void stopTvCast()}
                        >
                          停止投屏
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary small"
                          disabled={tvCastBusy || !tvCast.rendererControlUrl}
                          onClick={() => void startTvCast()}
                        >
                          立即投屏
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="tvcast-section-head auto">
                    <div>
                      <span>02 · 自动化</span>
                      <strong>让它每天自己亮起来</strong>
                    </div>
                    <span className="tvcast-auto-state">
                      {tvCast.enabled ? '到点自动投屏已开启' : '当前不会自动投屏'}
                    </span>
                  </div>

                  <div className="tvcast-config">
                  <div className="settings-row sub tvcast-enable-row">
                    <div>
                      <strong>启用到点投屏</strong>
                      <p>电脑和电视都开机时生效；周末与假期也会按时间投屏</p>
                    </div>
                    <button
                      type="button"
                      className={`switch ${tvCast.enabled ? 'on' : ''}`}
                      role="switch"
                      aria-checked={tvCast.enabled}
                      disabled={!tvCast.rendererControlUrl}
                      onClick={() => actions.updateTvCast({ enabled: !tvCast.enabled })}
                    >
                      <span />
                    </button>
                  </div>

                  {!tvCast.rendererControlUrl && (
                    <div className="settings-row sub">
                      <div>
                        <p className="mi-error">先扫描并选择电视，才能启用到点投屏。</p>
                      </div>
                    </div>
                  )}

                  {tvCast.enabled && (
                    <>
                      <div className="settings-row sub">
                        <div>
                          <strong>投屏时间</strong>
                          <p>可以添加多个时间点；电视未开机时会稍后自动重试</p>
                        </div>
                        <div className="settings-inline">
                          <input
                            type="time"
                            className="num-input"
                            value={tvTimeDraft}
                            onChange={(e) => setTvTimeDraft(e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-secondary small"
                            onClick={addTvTime}
                          >
                            添加
                          </button>
                        </div>
                        {tvCast.times.length > 0 && (
                          <div className="mi-time-list">
                            {tvCast.times.map((time) => (
                              <button
                                key={time}
                                type="button"
                                className="holiday-chip"
                                onClick={() => removeTvTime(time)}
                              >
                                {time}
                                <span aria-hidden="true">×</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="settings-row sub">
                        <div>
                          <strong>每次投屏时长</strong>
                          <p>到时间后自动停止；0 表示一直投到手动停止</p>
                        </div>
                        <div className="tvcast-duration-control">
                          <div className="settings-inline">
                            <input
                              type="number"
                              className="num-input"
                              min={0}
                              max={240}
                              value={tvCast.durationMinutes}
                              onChange={(e) =>
                                actions.updateTvCast({
                                  durationMinutes: Math.min(
                                    240,
                                    Math.max(0, Math.round(Number(e.target.value) || 0))
                                  )
                                })
                              }
                            />
                            <span>分钟</span>
                          </div>
                          <div className="tvcast-presets" role="group" aria-label="快捷设置投屏时长">
                            {[15, 30, 60].map((minutes) => (
                              <button
                                key={minutes}
                                type="button"
                                className={tvCast.durationMinutes === minutes ? 'active' : ''}
                                onClick={() => actions.updateTvCast({ durationMinutes: minutes })}
                              >
                                {minutes} 分钟
                              </button>
                            ))}
                            <button
                              type="button"
                              className={tvCast.durationMinutes === 0 ? 'active' : ''}
                              onClick={() => actions.updateTvCast({ durationMinutes: 0 })}
                            >
                              一直投
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="settings-row sub">
                        <div>
                          <strong>画面刷新间隔</strong>
                          <p>打卡后画面会自动更新；视频通道最短 30 秒，间隔越短切换越频繁</p>
                        </div>
                        <select
                          className="num-input"
                          value={String(tvCast.refreshSeconds)}
                          onChange={(e) =>
                            actions.updateTvCast({ refreshSeconds: Number(e.target.value) })
                          }
                        >
                          <option value="30">30 秒</option>
                          <option value="60">60 秒</option>
                          <option value="120">2 分钟</option>
                          <option value="180">3 分钟</option>
                        </select>
                      </div>

                      <div className="settings-row sub">
                        <div>
                          <strong>分时段成长引导</strong>
                          <p>晨间、下午、傍晚分别推送打卡、闯关学习与习惯奖励引导；不打断正在进行的计时和闯关</p>
                        </div>
                        <button
                          type="button"
                          className={`switch ${weekendPush.enabled ? 'on' : ''}`}
                          role="switch"
                          aria-checked={weekendPush.enabled}
                          onClick={() => updateWeekendPush({ enabled: !weekendPush.enabled })}
                        >
                          <span />
                        </button>
                      </div>

                      {weekendPush.enabled && (
                        <>
                          <div className="settings-row sub">
                            <div>
                              <strong>只在周末推送</strong>
                              <p>关闭后周一到周五也会按时段推送</p>
                            </div>
                            <button
                              type="button"
                              className={`switch ${weekendPush.weekendsOnly ? 'on' : ''}`}
                              role="switch"
                              aria-checked={weekendPush.weekendsOnly}
                              onClick={() => updateWeekendPush({ weekendsOnly: !weekendPush.weekendsOnly })}
                            >
                              <span />
                            </button>
                          </div>

                          <div className="settings-row sub">
                            <div>
                              <strong>仅检测到有人在家时推送</strong>
                              <p>接入人体传感器后按在场状态拦截；当前未接入，开启也不会挡住推送</p>
                            </div>
                            <button
                              type="button"
                              className={`switch ${weekendPush.requirePresent ? 'on' : ''}`}
                              role="switch"
                              aria-checked={weekendPush.requirePresent}
                              onClick={() => updateWeekendPush({ requirePresent: !weekendPush.requirePresent })}
                            >
                              <span />
                            </button>
                          </div>

                          {weekendPush.slots.map((slot) => {
                            const meta = PUSH_SLOT_META[slot.kind]
                            return (
                              <div className="settings-row sub push-slot-row" key={slot.kind}>
                                <div className="settings-inline push-slot-copy">
                                  <span className="push-slot-emoji">{meta.emoji}</span>
                                  <div>
                                    <strong>{meta.title}</strong>
                                    <p>{meta.hint}</p>
                                  </div>
                                </div>
                                <div className="settings-inline">
                                  <input
                                    type="time"
                                    className="num-input"
                                    value={slot.time}
                                    onChange={(e) => updatePushSlot(slot.kind, { time: e.target.value })}
                                  />
                                  <button
                                    type="button"
                                    className={`switch ${slot.enabled ? 'on' : ''}`}
                                    role="switch"
                                    aria-checked={slot.enabled}
                                    onClick={() => updatePushSlot(slot.kind, { enabled: !slot.enabled })}
                                  >
                                    <span />
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </>
                      )}

                      <div className="settings-row sub">
                        <div>
                          <strong>到点自动打开电视</strong>
                          <p>
                            自动方式使用「计时器」里选中的米家电视；电视不支持远程开机时，会改用下面的米家场景
                          </p>
                        </div>
                        <select
                          className="num-input"
                          value={tvCast.powerOn}
                          onChange={(e) =>
                            actions.updateTvCast({ powerOn: e.target.value as TvCastPowerAction })
                          }
                        >
                          <option value="auto">自动（米家电视）</option>
                          <option value="scene">米家场景</option>
                          <option value="none">不自动开机</option>
                        </select>
                      </div>

                      {tvCast.powerOn !== 'none' && (
                        <div className="settings-row sub">
                          <div>
                            <strong>
                              {tvCast.powerOn === 'auto'
                                ? '开机失败时执行场景（可选）'
                                : '打开电视的米家场景'}
                            </strong>
                            <p>在米家 App 里通过「添加 → 手动控制」创建「打开电视」场景</p>
                          </div>
                          <div className="settings-inline">
                            <input
                              type="search"
                              className="scene-search"
                              placeholder="搜索场景或家庭…"
                              value={powerOnSceneQuery}
                              disabled={!miState?.loggedIn}
                              onChange={(e) => setPowerOnSceneQuery(e.target.value)}
                            />
                            <select
                              className="num-input"
                              value={tvCast.powerOnSceneId}
                              disabled={!miState?.loggedIn}
                              onChange={(e) => {
                                const scene = miScenes.find((item) => item.id === e.target.value)
                                actions.updateTvCast({
                                  powerOnSceneId: e.target.value,
                                  powerOnSceneName: scene?.name ?? ''
                                })
                              }}
                            >
                              <option value="">
                                {!miState?.loggedIn
                                  ? '请先登录小米账号'
                                  : tvCast.powerOn === 'auto'
                                    ? '不使用场景'
                                    : '请选择场景'}
                              </option>
                              {filterMiScenes(miScenes, powerOnSceneQuery).map((scene) => (
                                <option key={scene.id} value={scene.id}>
                                  {scene.homeName ? `${scene.homeName} · ${scene.name}` : scene.name}
                                </option>
                              ))}
                              {tvCast.powerOnSceneId &&
                                !miScenes.some((scene) => scene.id === tvCast.powerOnSceneId) && (
                                  <option value={tvCast.powerOnSceneId}>
                                    {tvCast.powerOnSceneName || '已选场景'}
                                  </option>
                                )}
                            </select>
                            <button
                              type="button"
                              className="btn btn-ghost small"
                              disabled={miScenesBusy || !miState?.loggedIn}
                              onClick={() => void refreshMiScenes()}
                            >
                              {miScenesBusy ? '读取中…' : '刷新'}
                            </button>
                            {tvCast.powerOnSceneId && (
                              <button
                                type="button"
                                className="btn btn-secondary small"
                                disabled={!miState?.loggedIn}
                                onClick={() => void testMiScene(tvCast.powerOnSceneId)}
                              >
                                测试
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="settings-row sub">
                        <div>
                          <strong>投屏结束自动关电视</strong>
                          <p>到点或手动停止投屏后执行；自动方式同样使用「计时器」里选中的米家电视</p>
                        </div>
                        <select
                          className="num-input"
                          value={tvCast.powerOff}
                          onChange={(e) =>
                            actions.updateTvCast({ powerOff: e.target.value as TvCastPowerAction })
                          }
                        >
                          <option value="auto">自动（米家电视）</option>
                          <option value="scene">米家场景</option>
                          <option value="none">不自动关机</option>
                        </select>
                      </div>

                      {tvCast.powerOff !== 'none' && (
                        <div className="settings-row sub">
                          <div>
                            <strong>
                              {tvCast.powerOff === 'auto'
                                ? '关机失败时执行场景（可选）'
                                : '关闭电视的米家场景'}
                            </strong>
                            <p>在米家 App 里创建「关闭电视」场景后，在这里选择</p>
                          </div>
                          <div className="settings-inline">
                            <input
                              type="search"
                              className="scene-search"
                              placeholder="搜索场景或家庭…"
                              value={powerOffSceneQuery}
                              disabled={!miState?.loggedIn}
                              onChange={(e) => setPowerOffSceneQuery(e.target.value)}
                            />
                            <select
                              className="num-input"
                              value={tvCast.powerOffSceneId}
                              disabled={!miState?.loggedIn}
                              onChange={(e) => {
                                const scene = miScenes.find((item) => item.id === e.target.value)
                                actions.updateTvCast({
                                  powerOffSceneId: e.target.value,
                                  powerOffSceneName: scene?.name ?? ''
                                })
                              }}
                            >
                              <option value="">
                                {!miState?.loggedIn
                                  ? '请先登录小米账号'
                                  : tvCast.powerOff === 'auto'
                                    ? '不使用场景'
                                    : '请选择场景'}
                              </option>
                              {filterMiScenes(miScenes, powerOffSceneQuery).map((scene) => (
                                <option key={scene.id} value={scene.id}>
                                  {scene.homeName ? `${scene.homeName} · ${scene.name}` : scene.name}
                                </option>
                              ))}
                              {tvCast.powerOffSceneId &&
                                !miScenes.some((scene) => scene.id === tvCast.powerOffSceneId) && (
                                  <option value={tvCast.powerOffSceneId}>
                                    {tvCast.powerOffSceneName || '已选场景'}
                                  </option>
                                )}
                            </select>
                            <button
                              type="button"
                              className="btn btn-ghost small"
                              disabled={miScenesBusy || !miState?.loggedIn}
                              onClick={() => void refreshMiScenes()}
                            >
                              {miScenesBusy ? '读取中…' : '刷新'}
                            </button>
                            {tvCast.powerOffSceneId && (
                              <button
                                type="button"
                                className="btn btn-secondary small"
                                disabled={!miState?.loggedIn}
                                onClick={() => void testMiScene(tvCast.powerOffSceneId)}
                              >
                                测试
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {(tvCast.powerOn === 'auto' || tvCast.powerOff === 'auto') &&
                        !timerSettings.tvDeviceId && (
                          <div className="settings-row sub">
                            <div>
                              <p className="mi-error">
                                还没有在「计时器 → 电视设备」里选择米家电视，自动开关电视不会生效，也可以改用米家场景。
                              </p>
                            </div>
                          </div>
                        )}

                      {(tvCast.powerOn !== 'none' || tvCast.powerOff !== 'none') &&
                        !miState?.loggedIn && (
                          <div className="settings-row sub">
                            <div>
                              <p className="mi-error">
                                自动开关电视需要先在「米家音箱」卡片登录小米账号。
                              </p>
                            </div>
                          </div>
                        )}
                    </>
                  )}
                  </div>

                  <div className="tvcast-section-head">
                    <div>
                      <span>03 · 状态与提示</span>
                      <strong>让投屏更稳定</strong>
                    </div>
                    <em>遇到问题先看这里的提醒</em>
                  </div>

                  <div className="tvcast-notes">
                    {tvCastState?.lastError && (
                    <div className="settings-row sub">
                      <div>
                        <p className="mi-error">{tvCastState.lastError}</p>
                      </div>
                    </div>
                  )}

                  {tvCastFirewall === 'missing' && (
                    <div className="settings-row sub">
                      <div>
                        <strong>允许电视访问</strong>
                        <p>Windows 防火墙可能拦截电视取图，首次使用请点一次授权</p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary small"
                        disabled={tvCastBusy}
                        onClick={() => void authorizeTvCast()}
                      >
                        允许访问
                      </button>
                    </div>
                  )}

                  <div className="settings-row sub">
                    <div>
                      <p>
                        提示：电视需与电脑连接同一 Wi-Fi；投屏期间电脑需保持开机且不睡眠。部分电视收到画面后会自动切到「无线投屏」。
                      </p>
                    </div>
                  </div>
                  </div>
                </>
              )}
                  </div>

                  <div className="settings-card tvclient-card" data-testid="tvclient-card" id="set-tvclient">
                    <div className="tvclient-head">
                      <span className="tvclient-icon">📺</span>
                      <div className="tvclient-copy">
                        <span className="tvclient-kicker">TV CLIENT · 家庭大屏</span>
                        <h3>家庭电视大屏</h3>
                        <p>
                          连接小米 / 红米电视并安装电视端，孩子可以在电视上看打卡、成长看板、点亮史诗和作品展厅
                        </p>
                      </div>
                      <span
                        className={`mi-status ${data.settings.tvClient.host ? 'ok' : 'off'}`}
                      >
                        <i />
                        {data.settings.tvClient.host
                          ? `已连接 · ${data.settings.tvClient.deviceName || data.settings.tvClient.host}`
                          : '未连接'}
                      </span>
                    </div>

                    {!isDesktop() ? (
                      <div className="settings-row sub">
                        <div>
                          <p>
                            {isAndroid()
                              ? 'Android 平板端暂不支持电视安装向导，请在电脑上操作'
                              : '浏览器预览无法安装电视端，请在桌面应用里操作'}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="settings-row sub">
                          <div>
                            <strong>{data.settings.tvClient.host ? '电视端已就绪' : '一键连接电视'}</strong>
                            <p>
                              {data.settings.tvClient.host
                                ? data.settings.tvClient.lastSeenAt
                                  ? `最近连接：${new Date(data.settings.tvClient.lastSeenAt).toLocaleString()}`
                                  : '打开电视端后会自动连接电脑'
                                : '自动扫描电视、开启无线调试、安装电视端并完成画面自检'}
                            </p>
                          </div>
                          <div className="settings-inline">
                            {data.settings.tvClient.host && (
                              <button
                                type="button"
                                className="btn btn-ghost small"
                                onClick={async () => {
                                  const ok = await confirm({
                                    title: '断开电视端连接？',
                                    message: '断开后电视端需要重新连接才能继续使用。',
                                    confirmText: '断开连接',
                                    tone: 'warn',
                                    icon: '📺'
                                  })
                                  if (!ok) return
                                  actions.updateTvClient({
                                    deviceId: '',
                                    deviceName: '',
                                    host: '',
                                    token: '',
                                    appVersion: '',
                                    installedAt: null,
                                    lastSeenAt: null
                                  })
                                }}
                              >
                                断开
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-primary small"
                              onClick={() => setTvSetupOpen(true)}
                            >
                              连接电视
                            </button>
                          </div>
                        </div>

                        <div className="settings-row sub">
                          <div>
                            <strong>点亮需要家长密码</strong>
                            <p>孩子在电视上点亮史诗前，需要输入电脑设置里的 4 位家长密码</p>
                          </div>
                          <button
                            type="button"
                            className={`switch ${data.settings.tvClient.epicRequirePin ? 'on' : ''}`}
                            role="switch"
                            aria-checked={data.settings.tvClient.epicRequirePin}
                            onClick={() =>
                              actions.updateTvClient({
                                epicRequirePin: !data.settings.tvClient.epicRequirePin
                              })
                            }
                          >
                            <span />
                          </button>
                        </div>

                        {data.settings.tvClient.epicRequirePin && !data.settings.parentPin && (
                          <div className="settings-row sub">
                            <div>
                              <p className="mi-error">
                                还没有设置家长密码，电视上点亮史诗会无法确认；请先在「家长密码」里设置。
                              </p>
                            </div>
                          </div>
                        )}

                        <div className="settings-row sub">
                          <div>
                            <p>
                              提示：电视需与电脑连接同一 Wi-Fi；首次连接时电视会弹出调试授权，请用遥控器选择「一律允许」。
                            </p>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                  </>
                )}

                {settingsGroup === 'mobile' && (
                  <>
                    <CloudSyncCard onOpenRelay={() => setTab('relay')} />
                    <MobileInstallCard />
                    <MobileDevicePreview />
                  </>
                )}

                {settingsGroup === 'epic' && (
                  <div className="settings-card epic-pass-card" id="set-epic-recite">
                    <div className="settings-row">
                      <div>
                        <strong>背诵过关分数</strong>
                        <p>
                          孩子脱稿背古诗时，自动评分到这条线、并且没有背错的字才算过关；过关当场点亮关卡，不用家长再确认
                        </p>
                      </div>
                      <span className="settings-badge">
                        {resolveRecitePassScore(epicSettings.recitePassScore)} 分
                      </span>
                    </div>
                    <div className="settings-row sub">
                      <div>
                        <strong>过关线</strong>
                        <p>
                          {RECITE_PASS_MIN}–{RECITE_PASS_MAX} 分，默认 90。低年级想先攒信心可以 80，高年级建议 90；
                          调低只放宽分数，读错字、大段漏背仍然直接不过
                        </p>
                      </div>
                      <input
                        type="number"
                        className="num-input"
                        min={RECITE_PASS_MIN}
                        max={RECITE_PASS_MAX}
                        step={1}
                        value={resolveRecitePassScore(epicSettings.recitePassScore)}
                        data-testid="recite-pass-score"
                        onChange={(event) => {
                          // 清空输入框时先别落值，等家长把数字打完
                          const raw = event.target.value.trim()
                          if (!raw) return
                          actions.updateEpicSettings({
                            recitePassScore: resolveRecitePassScore(Number(raw))
                          })
                        }}
                      />
                    </div>
                    <div className="settings-row sub">
                      <div>
                        <strong>常用档位</strong>
                        <p>点一下直接套用；电脑端和手机 / 平板按同一份设置判分</p>
                      </div>
                      <div className="epic-pass-chips">
                        {[70, 80, 85, 90, 95].map((score) => {
                          const active = resolveRecitePassScore(epicSettings.recitePassScore) === score
                          return (
                            <button
                              key={score}
                              type="button"
                              className={`epic-pass-chip${active ? ' is-active' : ''}`}
                              onClick={() => actions.updateEpicSettings({ recitePassScore: score })}
                              data-testid={`recite-pass-${score}`}
                            >
                              {score}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {settingsGroup === 'epic' && (
                  <div className="settings-card" data-testid="epic-reset-card" id="set-epic-reset">
              <div className="settings-row">
                <div>
                  <strong>史诗探险</strong>
                  <p>重置某部史诗后，{activeChild.name}可以从第一关重新开始</p>
                </div>
              </div>
              {EPIC_PACKS.map((pack) => {
                const enrollment = getEnrollment(data, activeChild.id, pack.id)
                const records = recordsOf(data, activeChild.id, pack.id)
                const medals = epicMedalsEarned(data, activeChild.id, pack.id)
                return (
                  <div
                    key={pack.id}
                    className="settings-row sub"
                    data-testid={`epic-reset-${pack.id}`}
                  >
                    <div>
                      <strong>
                        {pack.emoji} {pack.title}
                      </strong>
                      <p>
                        {enrollment
                          ? `已通关 ${records.length} 关 · 已获得 ${medals} 枚勋章`
                          : records.length > 0 || medals > 0
                            ? `未开营 · 留有 ${records.length} 关记录`
                            : '还没有开营'}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger small"
                      data-testid={`reset-epic-${pack.id}`}
                      disabled={!enrollment && records.length === 0 && medals === 0}
                      onClick={async () => {
                        const ok = await confirm({
                          title: `重置《${pack.title}》？`,
                          message: `会清空 ${activeChild.name} 在这部史诗里的关卡进度、称号、诗人卡和亲子任务，并收回本史诗产出的 ${medals} 枚勋章。`,
                          detail: '已经兑换的奖励不受影响，重置后不可恢复。',
                          confirmText: '重置进度',
                          tone: 'danger',
                          icon: '🧭'
                        })
                        if (ok) actions.resetEpic(pack.id, activeChild.id)
                      }}
                    >
                      重置
                    </button>
                  </div>
                )
              })}
                  </div>
                )}

                {settingsGroup === 'about' && (
                  <div className="settings-card">
              <div className="settings-row" id="set-version">
                <div>
                  <strong>版本号</strong>
                  <p>宝贝快长大 v{packageInfo.version}</p>
                </div>
                <span className="settings-badge">v{packageInfo.version}</span>
              </div>

              <div className="settings-row app-update-row" id="set-app-update">
                <div>
                  <strong>应用更新</strong>
                  <p>{appUpdateStatusText(appUpdate)}</p>
                  {appUpdate?.lastCheckedAt && (
                    <small>最近检查：{new Date(appUpdate.lastCheckedAt).toLocaleString()}</small>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-secondary small"
                  disabled={appUpdateBusy || appUpdate?.status === 'checking' || appUpdate?.status === 'downloading' || appUpdate?.status === 'installing'}
                  onClick={() => runAppUpdate('check')}
                >
                  {appUpdate?.status === 'checking' ? '检查中…' : '检查更新'}
                </button>
              </div>
              <div className="app-update-details">
                  {appUpdate?.status === 'downloading' && (
                    <>
                      <div className="app-update-progress" aria-label={`下载进度 ${appUpdatePercent}%`}>
                        <span style={{ width: `${appUpdatePercent}%` }} />
                      </div>
                      <small>
                        {appUpdatePercent}% · {(appUpdate.downloadedBytes / 1024 / 1024).toFixed(1)} MB
                        {appUpdate.totalBytes ? ` / ${(appUpdate.totalBytes / 1024 / 1024).toFixed(1)} MB` : ''}
                      </small>
                    </>
                  )}
                  {appUpdateActionError && <p className="app-update-error">{appUpdateActionError}</p>}
                  <div className="app-update-actions">
                    {(appUpdate?.status === 'available' || (appUpdate?.status === 'error' && appUpdate.latestVersion)) && (
                      <button type="button" className="btn btn-secondary small" disabled={appUpdateBusy} onClick={() => runAppUpdate('download')}>
                        {appUpdate.status === 'error' ? '重试下载' : '立即下载'}
                      </button>
                    )}
                    {appUpdate?.status === 'ready' && (
                      <button type="button" className="btn btn-primary small" disabled={appUpdateBusy} onClick={() => runAppUpdate('install')}>
                        安装更新
                      </button>
                    )}
                    {appUpdate?.notes && (
                      <button type="button" className="btn btn-ghost small" onClick={() => setAppUpdateNotesOpen(true)}>
                        查看发行说明
                      </button>
                    )}
                    <button type="button" className="btn btn-ghost small" onClick={() => void window.babyAPI?.appUpdateOpenReleasePage?.()}>
                      打开发行页
                    </button>
                  </div>
              </div>

              <div className="settings-row">
                <div>
                  <strong>更新日志</strong>
                  <p>看看每个版本都带来了什么新变化</p>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary small"
                  onClick={() => setChangelogOpen(true)}
                >
                  查看
                </button>
              </div>

              <div className="settings-row">
                <div>
                  <strong>开源组件</strong>
                  <p>内置游戏由 Phaser 游戏引擎驱动（MIT 协议），全部离线运行，不含第三方美术与音频素材</p>
                </div>
              </div>
                  </div>
                )}
              </div>
            </div>
          </section>
  )
}
