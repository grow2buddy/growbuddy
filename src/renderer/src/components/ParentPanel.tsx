import { useEffect, useMemo, useState } from 'react'
import type {
  Activity,
  ActivityType,
  AppUpdateState,
  AllowancePeriod,
  BadgeRule,
  BadgeTier,
  Category,
  Child,
  GamePlayMode,
  Goal,
  GoalMilestone,
  GpuPreferenceState,
  MiDevice,
  MiScene,
  MiState,
  Reward,
  RewardCategory,
  RewardType,
  RuleType,
  StockReset,
  SproutSettings,
  TimerPreset,
  TvCastDevice,
  TvCastFirewallStatus,
  TvCastPowerAction,
  TvCastState,
  TvPushSlot,
  TvPushSlotKind,
  WorkGroup
} from '@shared/types'
import { CHILD_CHANNELS, childShownOn, resolveChannels } from '@shared/childChannels'
import { activityChildScopeText, normalizeActivityChildIds } from '@shared/activityScope'
import { CHILD_GRADE_LABELS, stageFromGrade } from '@shared/study'
import { resolveSproutSettings } from '@shared/sprout'
import { useApp } from '../store'
import { balanceOf, getBadgeProgress } from '../lib/badges'
import { summarizeManualAdjustments, ADJUST_QUICK_AMOUNTS } from '../lib/medalAdjust'
import {
  clampGameMinutes,
  clampGamePlays,
  GAME_CATALOG,
  getGameMeta
} from '../lib/games/catalog'
import { gameRewardLabel } from '../lib/games/labels'
import {
  CATEGORIES,
  ACTIVITY_TYPE_LABEL,
  AVATARS,
  AVATAR_COLORS,
  LEDGER_DIRECTIONS,
  REPEAT_LABEL,
  DAY_PRESETS,
  MONTH_LABELS,
  MONTH_PRESETS,
  REWARD_CATEGORIES,
  REWARD_CATEGORY_ORDER,
  REWARD_EMOJIS,
  STOCK_RESET_LABEL,
  RULE_TYPE_LABEL,
  REQUIRED_DAY_LABEL,
  TIER_MEDALS,
  TIER_ORDER,
  TIMER_EMOJIS,
  WORK_GROUPS,
  WORK_GROUP_ORDER,
  rewardCategoryOf
} from '../lib/constants'
import CloudSyncCard from './CloudSyncCard'
import MobileInstallCard from './MobileInstallCard'
import MobileDevicePreview from './MobileDevicePreview'
import BackupCard from './BackupCard'
import { addDays, dateKey, formatCN, monthKey, pad2, timeLabel, todayKey, uid, weekdayCN } from '../lib/date'
import { normalizePenalty } from '../lib/penalties'
import { formatMoney, formatMoneyCN, ledgerEntriesOf, ledgerSummary } from '../lib/ledger'
import {
  GOAL_STATUS_LABEL,
  goalPercent,
  goalsOf,
  COMMON_GOAL_GROUPS,
  allCommonGoals,
  createGoalsFromCommon,
  isCommonGoalAdded,
  selectableCommonGoals,
  toggleGroupSelection
} from '../lib/goals'
import type { CommonGoalGroup } from '../lib/goals'
import { HABIT_TEMPLATE_GROUPS } from '../lib/habitTemplate'
import { dailySummaryOf } from '../lib/daily'
import { EPIC_PACKS } from '../lib/epics'
import { epicMedalsEarned, getEnrollment, recordsOf } from '../lib/epics/progress'
import { prepareImage, persistChildPhoto, childPhotoSrc } from '../lib/image'
import { enhanceImage, framePortrait } from '../lib/imaging'
import { formatRemaining, isTimerEnded, timerRemainingMs } from '../lib/timer'
import { isDesktop } from '../lib/storage'
import { confirm } from '../lib/confirm'
import { resolveStreakRepairSettings } from '../lib/streakRepair'
import { isAndroid } from '../lib/native'
import { BADGE_TEMPLATES, REWARD_TEMPLATES, type BadgeTemplate } from '../lib/seed'
import { CHANGELOG } from '../lib/changelog'
import packageInfo from '../../../../package.json'
import LedgerEntryModal from './LedgerEntryModal'
import Modal from './Modal'
import { TvSetupWizard } from './TvSetupWizard'
import WorkCheckinModal from './WorkCheckinModal'
import WorksGallery from './WorksGallery'
import AssistantPanel from './AssistantPanel'
import CameraCapture from './CameraCapture'
import ChildAvatar from './ChildAvatar'
import DevicesPage from './DevicesPage'
import GrowthPage from './GrowthPage'
import StudyPage from './StudyPage'
import HabitsPage from './HabitsPage'
import RelayServicePage from './RelayServicePage'
import MedalFinancePanel from './MedalFinancePanel'
import { Icon, type IconName } from './Icon'
import { PixelIcon } from './PixelIcon'
import { ACTIVITY_ICON_OPTIONS } from './ActivityIcon'
import ParentDailyTab from './parent/ParentDailyTab'
import ParentLedgerTab from './parent/ParentLedgerTab'
import ParentSettingsTab, { SETTINGS_GROUPS } from './parent/ParentSettingsTab'
import ParentTxLogTab from './parent/ParentTxLogTab'
import type { PanelTab, SettingsGroup } from './parent/types'
import { TABS } from './parent/tabs'

// 侧栏分组：把 15 个入口按使用场景收拢，避免平铺成一排胶囊
const TAB_GROUPS: {
  key: string
  label: string
  hint: string
  blurb: string
  tabs: PanelTab[]
}[] = [
  {
    key: 'overview',
    label: '概览',
    hint: '今天先看这里',
    blurb: '今天的状态、记录和随手提问，都从这里开始',
    tabs: ['assistant', 'daily']
  },
  {
    key: 'grow',
    label: '孩子与成长',
    hint: '档案 · 项目 · 目标',
    blurb: '把档案、打卡项目、目标和作品放在同一条成长线上',
    tabs: ['children', 'growth', 'study', 'activities', 'goals', 'works']
  },
  {
    key: 'daily',
    label: '日常与设备',
    hint: '打卡 · 计时 · 账本',
    blurb: '打卡、屏幕时间和零花钱，一处管好每天的节奏',
    tabs: ['checkin', 'timers', 'ledger', 'devices']
  },
  {
    key: 'reward',
    label: '激励体系',
    hint: '勋章 · 奖励 · 调整',
    blurb: '让勋章有来源、奖励有库存、每一次调整都有记录',
    tabs: ['badges', 'habits', 'rewards', 'medals']
  },
  {
    key: 'system',
    label: '系统设置',
    hint: '账号 · 安全 · 数据',
    blurb: '中转账号、看板、智能家居与数据，都在这一层设置',
    tabs: ['relay', 'txlog', 'settings']
  }
]

const SETTINGS_SEARCH_INDEX: {
  group: SettingsGroup
  key: string
  label: string
  keywords: string
}[] = [
  { group: 'basic', key: 'pin', label: '家长 PIN', keywords: 'pin 密码 家长中心 进入 1234' },
  { group: 'basic', key: 'parent-idle', label: '家长端自动退出', keywords: '家长 自动 退出 无操作 闲置 孩子端 防误入' },
  { group: 'basic', key: 'auto-launch', label: '开机自启', keywords: '自启 开机 启动 托盘 静默' },
  { group: 'basic', key: 'gpu-acceleration', label: '图形加速', keywords: '显卡 gpu 硬件加速 软件渲染 卡顿 启动慢 首屏' },
  { group: 'sprout', key: 'sprout-enabled', label: '小芽（全局伙伴）', keywords: '小芽 伙伴 全局 开关 孩子端 形象 互动 桌面右下角' },
  { group: 'sprout', key: 'sprout-muted', label: '小芽声音', keywords: '语音 小芽 声音 静音 出声 播报 气泡' },
  { group: 'sprout', key: 'sprout-voice', label: '小芽语音对话', keywords: '语音 小芽 长按 说话 对话 语音交互 语音识别 听懂' },
  { group: 'sprout', key: 'sprout-voice-sprout', label: '声音包角色开关', keywords: '声音包 语音 角色 音色 试听 宠物 植物 小芽 关闭 预合成' },
  { group: 'sprout', key: 'sprout-size', label: '小芽位置与大小', keywords: '小芽 大小 位置 拖动 显示 缩放' },
  { group: 'sprout', key: 'sprout-sleep', label: '小芽免打扰时段', keywords: '小芽 免打扰 安静 时段 夜间 不出声 睡觉' },
  { group: 'sprout', key: 'sprout-bubbles', label: '小芽每天主动说话', keywords: '小芽 主动 说话 次数 气泡 提醒' },
  { group: 'basic', key: 'quit', label: '退出程序', keywords: '退出 关闭 程序 结束' },
  { group: 'checkin', key: 'checkin-enabled', label: '孩子端打卡时段', keywords: '打卡 时段 限制 时间 开放' },
  { group: 'checkin', key: 'checkin-start', label: '工作日开放时间', keywords: '工作日 打卡 开放 时间' },
  { group: 'checkin', key: 'checkin-repair', label: '连续打卡补签', keywords: '连续 打卡 断了 补签 勋章 修复' },
  { group: 'checkin', key: 'checkin-repair-medals', label: '补签每天消耗勋章', keywords: '补签 勋章 消耗 价格' },
  { group: 'checkin', key: 'checkin-repair-days', label: '补签最多天数', keywords: '补签 天数 上限 缺口' },
  { group: 'checkin', key: 'redeem-enabled', label: '孩子端兑换时段', keywords: '兑换 时段 限制 奖励' },
  { group: 'checkin', key: 'redeem-window', label: '工作日兑换时间窗', keywords: '兑换 时间窗 工作日' },
  { group: 'display', key: 'display-enabled', label: '展示模式 / 成长看板', keywords: '看板 展示 大屏 自动' },
  { group: 'display', key: 'display-start', label: '工作日显示时间', keywords: '看板 显示 时间 工作日' },
  { group: 'display', key: 'display-holiday', label: '周末与假期全天显示', keywords: '假期 周末 看板' },
  { group: 'display', key: 'display-idle', label: '无操作自动进入', keywords: '闲置 无操作 自动 进入' },
  { group: 'display', key: 'display-carousel', label: '多孩子轮播', keywords: '轮播 多孩子 看板' },
  { group: 'display', key: 'display-exit', label: '退出长按时间', keywords: '退出 长按 预览 看板' },
  { group: 'display', key: 'holidays', label: '额外假期日期', keywords: '假期 寒假 暑假 法定 节假日' },
  { group: 'smart', key: 'mi-speaker', label: '米家小爱音箱', keywords: '小爱 音箱 播报 米家 小米 登录 提醒' },
  { group: 'smart', key: 'timer-reminder', label: '计时器提醒', keywords: '计时 提醒 提前 播报 自动投屏 关电视' },
  { group: 'tvcast', key: 'tvcast', label: '电视投屏', keywords: '投屏 电视 小米 红米 4k 开关机 场景' },
  { group: 'tvcast', key: 'tvcast-screen', label: '投屏电视与操作', keywords: '扫描 测试 投屏 停止 预览 防火墙' },
  { group: 'tvcast', key: 'tvclient', label: '家庭电视大屏', keywords: '电视 大屏 连接 安装 adb 电视端 打卡 看板 点亮 作品展厅 遥控器' },
  { group: 'mobile', key: 'mobile-link', label: '手机与平板同步', keywords: '手机 平板 配对 配对码 同步 云端 局域网 服务器 登录 注册 解绑 apk 安装' },
  { group: 'mobile', key: 'mobile-install', label: '无线安装与更新', keywords: '手机 平板 无线安装 adb 调试 安装包 apk 配对码 ip 端口 更新 重装 usb 安装' },
  { group: 'mobile', key: 'mobile-preview', label: '手机平板界面预览', keywords: '手机 平板 预览 界面 竖屏 横屏 布局 打卡 小花园' },
  { group: 'epic', key: 'epic-reset', label: '史诗探险重置', keywords: '史诗 重置 进度 关卡 勋章' },
  { group: 'about', key: 'demo', label: '示例数据', keywords: '恢复 示例 清空 重置' },
  { group: 'about', key: 'storage', label: '数据存储', keywords: '本地 存储 数据 备份' },
  { group: 'about', key: 'backup', label: '数据备份', keywords: '备份 自动备份 目录 定时 恢复 快照' },
  { group: 'about', key: 'version', label: '版本号与更新日志', keywords: '版本 更新 日志 关于' },
  { group: 'about', key: 'app-update', label: '应用更新', keywords: '版本 更新 下载 安装 发行版' }
]

// 部分设置项依赖上级开关（或仅桌面端展示），搜索跳转时回退到始终可见的父级
const SETTINGS_ANCHOR_FALLBACK: Record<string, string> = {
  'auto-launch': 'pin',
  'checkin-start': 'checkin-enabled',
  'checkin-repair-medals': 'checkin-repair',
  'checkin-repair-days': 'checkin-repair',
  'redeem-window': 'redeem-enabled',
  'display-start': 'display-enabled',
  'display-holiday': 'display-enabled',
  'display-idle': 'display-enabled',
  'display-carousel': 'display-enabled',
  'display-exit': 'display-enabled',
  'tvcast-screen': 'tvcast',
  'mi-speaker': 'timer-reminder',
  'timer-reminder': 'timer-reminder',
  quit: 'storage'
}

const ACTIVITY_EMOJIS = ['📚', '⚽', '🪥', '🧹', '🎨', '🎹', '🏊', '🚴', '🧩', '🌱', '🍎', '🐶']
const HABIT_TEMPLATE_DEFAULT_KEYS = HABIT_TEMPLATE_GROUPS.filter((group) => group.defaultSelected).flatMap(
  (group) => group.items.map((item) => item.key)
)

const RULE_TYPES: RuleType[] = [
  'total',
  'streak',
  'activity',
  'fullWeek',
  'weeklyGoals',
  'workTotal',
  'workWeeks',
  'workShared',
  'workGroup',
  'goalTotal',
  'ledgerCount',
  'ledgerStreak',
  'habitCivil'
]
const TIERS: { key: BadgeTier; label: string }[] = [
  { key: 'bronze', label: '铜章' },
  { key: 'silver', label: '银章' },
  { key: 'gold', label: '金章' },
  { key: 'rainbow', label: '彩虹章' }
]

/** 频次上限输入规整：空/非法 → null（不限），否则取 1–999 的整数 */
function clampLimitCount(raw: string): number | null {
  const text = raw.trim()
  if (text === '') return null
  const n = Number(text)
  if (Number.isNaN(n)) return null
  return Math.min(999, Math.max(1, Math.round(n)))
}

/** 频次上限快捷档位 */
const LIMIT_PRESETS = [1, 2, 3, 5]

/** 一键快捷方案：点选后一次性回填工作日/节假日每人每日次数 */
const QUICK_DAY_PRESETS: Array<{
  key: string
  label: string
  weekday: number
  rest: number
}> = [{ key: 'tablet', label: '📱 平板档：学习日 1 次 · 节假日 2 次', weekday: 1, rest: 2 }]

export default function ParentPanel({
  onClose,
  onPreviewDisplay,
  initialTab
}: {
  onClose: () => void
  onPreviewDisplay: () => void
  initialTab?: PanelTab
}) {
  const { data, allChildren, activeChild, actions } = useApp()
  const [tab, setTab] = useState<PanelTab>(initialTab ?? 'daily')
  const [settingsGroup, setSettingsGroup] = useState<SettingsGroup>('basic')
  const [settingsQuery, setSettingsQuery] = useState('')
  const [settingHighlight, setSettingHighlight] = useState<{ key: string; at: number } | null>(null)
  const [date, setDate] = useState(todayKey())
  const [dailyDate, setDailyDate] = useState(todayKey())
  const [guideDismissed, setGuideDismissed] = useState(false)
  const [ledgerMonth, setLedgerMonth] = useState(() => monthKey(todayKey()))
  const [ledgerOpen, setLedgerOpen] = useState(false)
  const [allowanceEnabled, setAllowanceEnabled] = useState(false)
  const [allowancePeriod, setAllowancePeriod] = useState<AllowancePeriod>('weekly')
  const [allowanceAmount, setAllowanceAmount] = useState('10')
  const [allowanceStreak, setAllowanceStreak] = useState(true)
  const [allowanceMinRecords, setAllowanceMinRecords] = useState(2)
  const [childDraft, setChildDraft] = useState<Child | null>(null)
  const [photoCameraOpen, setPhotoCameraOpen] = useState(false)
  const [activityDraft, setActivityDraft] = useState<Activity | null>(null)
  const [habitTemplateOpen, setHabitTemplateOpen] = useState(false)
  const [habitTemplatePicked, setHabitTemplatePicked] = useState<string[]>([])
  const [workDraft, setWorkDraft] = useState<Activity | null>(null)
  const [ruleDraft, setRuleDraft] = useState<BadgeRule | null>(null)
  const [ruleLevels, setRuleLevels] = useState('')
  const [templateOpen, setTemplateOpen] = useState(false)
  const [rewardDraft, setRewardDraft] = useState<Reward | null>(null)
  const [rewardSearch, setRewardSearch] = useState('')
  const [rewardFilter, setRewardFilter] = useState<
    'all' | 'item' | 'screen' | 'game' | RewardCategory
  >('all')
  const [rewardTemplateOpen, setRewardTemplateOpen] = useState(false)
  const [rewardTemplatePicked, setRewardTemplatePicked] = useState<string[]>([])
  const [goalDraft, setGoalDraft] = useState<Goal | null>(null)
  const [commonOpen, setCommonOpen] = useState(false)
  const [commonPicked, setCommonPicked] = useState<string[]>([])
  const [goalBadgeOn, setGoalBadgeOn] = useState(false)
  const [goalBadgeName, setGoalBadgeName] = useState('')
  const [goalBadgeEmoji, setGoalBadgeEmoji] = useState('🏆')
  const [adjustMode, setAdjustMode] = useState<'minus' | 'plus'>('minus')
  const [adjustAmount, setAdjustAmount] = useState(1)
  const [adjustReason, setAdjustReason] = useState('')
  const [pinDraft, setPinDraft] = useState('')
  /** 图形加速偏好（桌面端才有）；null 表示还没读到 */
  const [gpuPreference, setGpuPreference] = useState<GpuPreferenceState | null>(null)
  const [changelogOpen, setChangelogOpen] = useState(false)
  const [holidayDraft, setHolidayDraft] = useState('')
  const [miState, setMiState] = useState<MiState | null>(null)
  const [miDevices, setMiDevices] = useState<MiDevice[]>([])
  const [miAllDevices, setMiAllDevices] = useState<MiDevice[]>([])
  const [miScenes, setMiScenes] = useState<MiScene[]>([])
  const [miScenesBusy, setMiScenesBusy] = useState(false)
  const [powerOnSceneQuery, setPowerOnSceneQuery] = useState('')
  const [powerOffSceneQuery, setPowerOffSceneQuery] = useState('')
  const [miBusy, setMiBusy] = useState(false)
  const [tvCastState, setTvCastState] = useState<TvCastState | null>(null)
  const [tvCastDevices, setTvCastDevices] = useState<TvCastDevice[]>([])
  const [tvCastBusy, setTvCastBusy] = useState(false)
  const [tvCastScanning, setTvCastScanning] = useState(false)
  const [tvCastFirewall, setTvCastFirewall] = useState<TvCastFirewallStatus | null>(null)
  const [tvCastPreviewOpen, setTvCastPreviewOpen] = useState(false)
  const [tvCastPreviewImage, setTvCastPreviewImage] = useState('')
  const [tvCastPreviewBusy, setTvCastPreviewBusy] = useState(false)
  const [tvSetupOpen, setTvSetupOpen] = useState(false)
  const [tvTimeDraft, setTvTimeDraft] = useState('19:00')
  const [reminderDraft, setReminderDraft] = useState('19:30')
  const [timerChildId, setTimerChildId] = useState('')
  const [timerTitle, setTimerTitle] = useState('')
  const [timerEmoji, setTimerEmoji] = useState(TIMER_EMOJIS[0])
  const [timerMinutes, setTimerMinutes] = useState('')
  const [timerAutoOff, setTimerAutoOff] = useState(false)
  const [presetEditingId, setPresetEditingId] = useState<string | null>(null)
  const [presetTitle, setPresetTitle] = useState('')
  const [presetEmoji, setPresetEmoji] = useState(TIMER_EMOJIS[0])
  const [presetMinutes, setPresetMinutes] = useState('')
  const [presetAutoOff, setPresetAutoOff] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [appUpdate, setAppUpdate] = useState<AppUpdateState | null>(null)
  const [appUpdateBusy, setAppUpdateBusy] = useState(false)
  const [appUpdateActionError, setAppUpdateActionError] = useState('')
  const [appUpdateNotesOpen, setAppUpdateNotesOpen] = useState(false)

  useEffect(() => {
    const api = window.babyAPI
    if (!api?.appUpdateGetState || !api.onAppUpdateState) return
    let alive = true
    const off = api.onAppUpdateState((next) => setAppUpdate(next))
    void api.appUpdateGetState().then((next) => {
      if (alive) setAppUpdate(next)
    }).catch(() => undefined)
    return () => {
      alive = false
      off()
    }
  }, [])

  const runAppUpdate = (action: 'check' | 'download' | 'install') => {
    const api = window.babyAPI
    const request = action === 'check'
      ? api?.appUpdateCheck
      : action === 'download'
        ? api?.appUpdateDownload
        : api?.appUpdateInstall
    if (!request) return
    setAppUpdateBusy(true)
    setAppUpdateActionError('')
    void request()
      .then((next) => setAppUpdate(next))
      .catch((error) => setAppUpdateActionError(error instanceof Error ? error.message : String(error)))
      .finally(() => setAppUpdateBusy(false))
  }

  const appUpdatePercent = appUpdate?.totalBytes
    ? Math.min(100, Math.round((appUpdate.downloadedBytes / appUpdate.totalBytes) * 100))
    : 0

  useEffect(() => {
    const api = window.babyAPI
    if (!api) return
    let alive = true
    void api
      .miGetState()
      .then((state) => {
        if (alive) setMiState(state)
      })
      .catch(() => undefined)
    const off = api.onMiStateChanged((state) => setMiState(state))
    return () => {
      alive = false
      off()
    }
  }, [])

  useEffect(() => {
    const api = window.babyAPI
    if (!api?.tvCastGetState) return
    let alive = true
    void api
      .tvCastGetState()
      .then((next) => {
        if (alive) setTvCastState(next)
      })
      .catch(() => undefined)
    void api
      .tvCastFirewallStatus?.()
      .then((next) => {
        if (alive) setTvCastFirewall(next)
      })
      .catch(() => undefined)
    const off = api.onTvCastState?.((next) => setTvCastState(next))
    return () => {
      alive = false
      off?.()
    }
  }, [])

  // 进入设置页时自动扫描一次局域网内的投屏设备
  useEffect(() => {
    if (tab !== 'settings' || !isDesktop()) return
    const api = window.babyAPI
    if (!api?.tvCastScan || tvCastDevices.length > 0) return
    let alive = true
    setTvCastScanning(true)
    void api
      .tvCastScan()
      .then((devices) => {
        if (!alive) return
        setTvCastDevices(devices)
        setTvCastScanning(false)
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setTvCastScanning(false)
      })
    return () => {
      alive = false
      setTvCastScanning(false)
    }
  }, [tab, tvCastDevices.length])

  useEffect(() => {
    if (!miState?.loggedIn) {
      setMiDevices([])
      setMiAllDevices([])
      setMiScenes([])
      return
    }
    let alive = true
    void window.babyAPI
      ?.miListDevices()
      .then((devices) => {
        if (alive) setMiDevices(devices)
      })
      .catch(() => undefined)
    void window.babyAPI
      ?.miListAllDevices()
      .then((devices) => {
        if (alive) setMiAllDevices(devices)
      })
      .catch(() => undefined)
    void window.babyAPI
      ?.miListScenes()
      .then((scenes) => {
        if (alive) setMiScenes(scenes)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [miState?.loggedIn])

  useEffect(() => {
    if (tab !== 'timers') return
    setNow(Date.now())
    const handle = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(handle)
  }, [tab])

  const miDeviceId = data?.settings.mi.deviceId ?? ''
  const allowanceRule = data?.ledgerAllowances?.find((rule) => rule.childId === activeChild?.id)

  useEffect(() => {
    if (!allowanceRule) {
      setAllowanceEnabled(false)
      setAllowancePeriod('weekly')
      setAllowanceAmount('10')
      setAllowanceStreak(true)
      setAllowanceMinRecords(2)
      return
    }
    setAllowanceEnabled(allowanceRule.enabled)
    setAllowancePeriod(allowanceRule.period)
    setAllowanceAmount(formatMoney(allowanceRule.amount))
    setAllowanceStreak(allowanceRule.requireStreak)
    setAllowanceMinRecords(allowanceRule.minRecords ?? 2)
  }, [allowanceRule, activeChild?.id])

  useEffect(() => {
    if (miDeviceId || miDevices.length !== 1) return
    actions.updateMi({ deviceId: miDevices[0].id, deviceName: miDevices[0].name })
  }, [miDeviceId, miDevices, actions])

  // 勋章等级页需要按孩子展示轮次进度，集中计算避免每行重复统计
  const badgeProgressByChild = useMemo(() => {
    const map = new Map<string, Map<string, ReturnType<typeof getBadgeProgress>[number]>>()
    if (!data) return map
    for (const child of data.children) {
      map.set(child.id, new Map(getBadgeProgress(data, child.id).map((item) => [item.rule.id, item])))
    }
    return map
  }, [data])

  // 设置页搜索：输入关键词后在分类索引里匹配，点击结果直接跳到对应设置项
  const settingsMatches = useMemo(() => {
    const query = settingsQuery.trim().toLowerCase()
    if (!query) return []
    return SETTINGS_SEARCH_INDEX.filter((item) =>
      `${item.label} ${item.keywords}`.toLowerCase().includes(query)
    )
      .sort(
        (a, b) =>
          Number(b.label.toLowerCase().includes(query)) - Number(a.label.toLowerCase().includes(query))
      )
      .slice(0, 8)
  }, [settingsQuery])

  useEffect(() => {
    if (!settingHighlight) return
    const element =
      document.getElementById(`set-${settingHighlight.key}`) ??
      document.getElementById(`set-${SETTINGS_ANCHOR_FALLBACK[settingHighlight.key] ?? ''}`)
    if (!element) return
    element.classList.add('setting-flash')
    element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const timer = window.setTimeout(() => {
      element.classList.remove('setting-flash')
      setSettingHighlight(null)
    }, 1900)
    return () => {
      window.clearTimeout(timer)
      element.classList.remove('setting-flash')
    }
  }, [settingHighlight])

  // 图形加速偏好只有桌面端有：挂载时读一次，用于设置页那一行的开关状态
  useEffect(() => {
    const api = window.babyAPI
    if (!isDesktop() || !api?.getGpuPreference) return
    let cancelled = false
    void api.getGpuPreference().then((state) => {
      if (!cancelled) setGpuPreference(state)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (!data || !activeChild) return null

  const activities = data.activities.filter((a) => !a.archived)
  const isoToday = todayKey()
  const checkin = data.settings.checkin
  const repairSettings = resolveStreakRepairSettings(checkin)
  const redeem = data.settings.redeem
  const display = data.settings.display
  const parentIdleMinutes = data.settings.parent?.idleMinutes ?? 0
  const tvCast = data.settings.tvCast
  const timerSettings = data.settings.timer
  const epicSettings = data.settings.epic
  // 孩子端小芽：读的时候兜默认，写的时候整块覆盖，避免老数据缺字段
  const sprout = resolveSproutSettings(data.settings.sprout)
  const saveSprout = (patch: Partial<SproutSettings>) => {
    actions.updateSettings({ sprout: { ...sprout, ...patch } })
  }
  const tvCandidates = [...miAllDevices].sort(
    (a, b) => Number(Boolean(b.isTv)) - Number(Boolean(a.isTv))
  )
  const medalStats = balanceOf(data, activeChild.id)
  const childGoals = goalsOf(data, activeChild.id).sort((a, b) => {
    if (a.status !== b.status) {
      const order = { active: 0, done: 1, abandoned: 2 }
      return order[a.status] - order[b.status]
    }
    return a.endDate < b.endDate ? -1 : 1
  })
  const adjustments = data.medalAdjustments
    .filter((item) => item.childId === activeChild.id)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
  const adjustSummary = summarizeManualAdjustments(adjustments)
  const existingGoalNames = new Set(childGoals.map((goal) => goal.name))
  const ruleRepeatSupported = Boolean(
    ruleDraft &&
      ['total', 'activity', 'workTotal', 'workGroup', 'fullWeek', 'weeklyGoals', 'ledgerCount'].includes(
        ruleDraft.type
      )
  )

  const childLedger = ledgerEntriesOf(data.ledger ?? [], activeChild.id)
  const ledgerTotal = ledgerSummary(childLedger)
  const ledgerBalanceText = `${ledgerTotal.balance < 0 ? '-' : ''}${formatMoneyCN(Math.abs(ledgerTotal.balance))}`

  const todayOverview = useMemo(
    () => dailySummaryOf(data, activeChild.id, isoToday),
    [data, activeChild.id, isoToday]
  )
  const activeGoalCount = childGoals.filter((goal) => goal.status === 'active').length
  const currentTab = TABS.find((item) => item.key === tab) ?? TABS[1]
  const currentGroup = TAB_GROUPS.find((group) => group.tabs.includes(tab)) ?? TAB_GROUPS[0]

  const effectiveTimerChildId = timerChildId || activeChild.id
  const allTimers = [...data.timers].sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt))

  const startParentTimer = () => {
    const minutes = Math.round(Number(timerMinutes) || 0)
    const ok = actions.addTimer({
      title: timerTitle || '计时器',
      emoji: timerEmoji,
      minutes,
      childId: effectiveTimerChildId,
      createdBy: 'parent',
      source: 'manual',
      action: timerAutoOff && timerSettings.tvDeviceId ? 'turnOffTv' : 'none'
    })
    if (ok) {
      setTimerTitle('')
      setTimerMinutes('')
      setTimerEmoji(TIMER_EMOJIS[0])
      setTimerAutoOff(false)
    }
  }

  const timerPresets = data.timerPresets ?? []

  const resetPresetForm = () => {
    setPresetEditingId(null)
    setPresetTitle('')
    setPresetEmoji(TIMER_EMOJIS[0])
    setPresetMinutes('')
    setPresetAutoOff(false)
  }

  const editPreset = (preset: TimerPreset) => {
    setPresetEditingId(preset.id)
    setPresetTitle(preset.title)
    setPresetEmoji(preset.emoji)
    setPresetMinutes(String(preset.minutes))
    setPresetAutoOff(preset.action === 'turnOffTv')
  }

  const submitPreset = () => {
    const ok = actions.saveTimerPreset({
      id: presetEditingId ?? undefined,
      title: presetTitle,
      emoji: presetEmoji,
      minutes: Math.round(Number(presetMinutes) || 0),
      action: presetAutoOff ? 'turnOffTv' : 'none'
    })
    if (ok) resetPresetForm()
  }

  const addHoliday = () => {
    if (!holidayDraft) return
    if (display.holidays.includes(holidayDraft)) {
      actions.showToast('这个日期已经在假期列表里啦')
      return
    }
    actions.updateDisplay({ holidays: [...display.holidays, holidayDraft].sort() })
    setHolidayDraft('')
  }

  const removeHoliday = (day: string) => {
    actions.updateDisplay({ holidays: display.holidays.filter((item) => item !== day) })
  }

  const mi = data.settings.mi
  const miStatusClass = miState?.loginPending
    ? 'pending'
    : miState?.loggedIn && !miState.lastError
      ? 'ok'
      : 'off'
  const miStatusText = miState?.loginPending
    ? '登录中…'
    : !miState?.loggedIn
      ? '未连接'
      : miState.lastError
        ? '连接异常'
        : '已连接'

  const loginMi = async () => {
    const api = window.babyAPI
    if (!api) return
    setMiBusy(true)
    try {
      const result = await api.miLogin()
      if (!result.ok) actions.showToast(result.error ?? '登录未完成')
      else actions.showToast('小米账号已连接，请选择播报音箱')
    } finally {
      setMiBusy(false)
    }
  }

  const logoutMi = async () => {
    setMiBusy(true)
    try {
      await window.babyAPI?.miLogout()
      actions.showToast('已退出小米账号。如果再次登录失败，请重启应用后再试')
    } finally {
      setMiBusy(false)
    }
  }

  const refreshMiDevices = async () => {
    const api = window.babyAPI
    if (!api) return
    setMiBusy(true)
    try {
      const devices = await api.miListDevices()
      setMiDevices(devices)
      if (devices.length === 0) actions.showToast('没有找到可播报的小爱音箱')
    } finally {
      setMiBusy(false)
    }
  }

  const refreshAllDevices = async () => {
    const api = window.babyAPI
    if (!api) return
    setMiBusy(true)
    try {
      const devices = await api.miListAllDevices()
      setMiAllDevices(devices)
      if (devices.length === 0) actions.showToast('没有找到米家设备')
    } finally {
      setMiBusy(false)
    }
  }

  const testMiSpeak = async () => {
    const api = window.babyAPI
    if (!api) return
    setMiBusy(true)
    try {
      const result = await api.miTestSpeak()
      actions.showToast(result.ok ? '已发送测试播报，听听音箱有没有说话' : result.error ?? '测试播报失败')
    } finally {
      setMiBusy(false)
    }
  }

  const addReminderTime = () => {
    if (!reminderDraft) return
    if (mi.reminderTimes.includes(reminderDraft)) {
      actions.showToast('这个时间点已经添加过了')
      return
    }
    actions.updateMi({ reminderTimes: [...mi.reminderTimes, reminderDraft].sort() })
  }

  const removeReminderTime = (time: string) => {
    actions.updateMi({ reminderTimes: mi.reminderTimes.filter((item) => item !== time) })
  }

  const changeMiDevice = (nextId: string) => {
    const device = miDevices.find((item) => item.id === nextId)
    actions.updateMi({
      deviceId: nextId,
      deviceName: device?.name ?? '',
      ...(nextId ? {} : { enabled: false })
    })
  }

  const scanTvCast = async () => {
    const api = window.babyAPI
    if (!api?.tvCastScan) return
    setTvCastScanning(true)
    try {
      const devices = await api.tvCastScan()
      setTvCastDevices(devices)
      if (devices.length === 0) {
        actions.showToast('没有发现电视，请确认电视已开机并与电脑在同一 Wi-Fi')
      } else if (devices.length === 1 && !tvCast.rendererId) {
        selectTvCastDevice(devices[0].id)
      }
    } finally {
      setTvCastScanning(false)
    }
  }

  const selectTvCastDevice = (id: string) => {
    const device = tvCastDevices.find((item) => item.id === id)
    if (!device) {
      actions.updateTvCast({
        rendererId: '',
        rendererName: '',
        rendererHost: '',
        rendererLocation: '',
        rendererControlUrl: '',
        enabled: false
      })
      return
    }
    actions.updateTvCast({
      rendererId: device.id,
      rendererName: device.name,
      rendererHost: device.host,
      rendererLocation: device.location,
      rendererControlUrl: device.controlUrl
    })
  }

  const addTvTime = () => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(tvTimeDraft)) {
      actions.showToast('请选择有效的投屏时间')
      return
    }
    if (tvCast.times.includes(tvTimeDraft)) {
      actions.showToast('这个时间点已经添加过了')
      return
    }
    actions.updateTvCast({ times: [...tvCast.times, tvTimeDraft].sort() })
  }

  const removeTvTime = (time: string) => {
    actions.updateTvCast({ times: tvCast.times.filter((item) => item !== time) })
  }

  const weekendPush = tvCast.weekendPush
  const updateWeekendPush = (patch: Partial<typeof weekendPush>) => {
    actions.updateTvCast({ weekendPush: { ...weekendPush, ...patch } })
  }
  const updatePushSlot = (kind: TvPushSlotKind, patch: Partial<TvPushSlot>) => {
    updateWeekendPush({
      slots: weekendPush.slots.map((slot) =>
        slot.kind === kind ? { ...slot, ...patch } : slot
      )
    })
  }
  const startTvCast = async () => {
    const api = window.babyAPI
    if (!api?.tvCastStart) return
    const device = tvCastDevices.find((item) => item.id === tvCast.rendererId)
    setTvCastBusy(true)
    try {
      const result = await api.tvCastStart(device)
      actions.showToast(result.ok ? '已开始投屏到电视' : result.error ?? '投屏失败')
    } finally {
      setTvCastBusy(false)
    }
  }

  const stopTvCast = async () => {
    const api = window.babyAPI
    if (!api?.tvCastStop) return
    setTvCastBusy(true)
    try {
      await api.tvCastStop()
      actions.showToast('已停止电视投屏')
    } finally {
      setTvCastBusy(false)
    }
  }

  const testTvCast = async () => {
    const api = window.babyAPI
    if (!api?.tvCastTest) return
    const device = tvCastDevices.find((item) => item.id === tvCast.rendererId)
    setTvCastBusy(true)
    try {
      const result = await api.tvCastTest(device)
      actions.showToast(result.ok ? '已推送测试画面，看看电视上有没有' : result.error ?? '测试投屏失败')
    } finally {
      setTvCastBusy(false)
    }
  }

  const openTvCastPreview = async () => {
    const api = window.babyAPI
    if (!api?.tvCastPreview) return
    setTvCastPreviewOpen(true)
    setTvCastPreviewBusy(true)
    try {
      const result = await api.tvCastPreview()
      if (result.ok && result.image) setTvCastPreviewImage(result.image)
      else actions.showToast(result.error ?? '生成投屏预览失败')
    } finally {
      setTvCastPreviewBusy(false)
    }
  }

  const authorizeTvCast = async () => {
    const api = window.babyAPI
    if (!api?.tvCastAuthorizeFirewall) return
    setTvCastBusy(true)
    try {
      const result = await api.tvCastAuthorizeFirewall()
      if (result.ok) {
        setTvCastFirewall('granted')
        actions.showToast('已放行投屏服务，电视可以访问画面了')
      } else if (!result.canceled) {
        actions.showToast(result.error ?? '防火墙授权失败')
      }
    } finally {
      setTvCastBusy(false)
    }
  }

  const refreshMiScenes = async () => {
    const api = window.babyAPI
    if (!api?.miListScenes) return
    setMiScenesBusy(true)
    try {
      const scenes = await api.miListScenes()
      setMiScenes(scenes)
      if (scenes.length === 0) {
        actions.showToast('没有找到米家场景，请先在米家 App 的「手动控制」里创建')
      }
    } finally {
      setMiScenesBusy(false)
    }
  }

  const filterMiScenes = (list: MiScene[], query: string) => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return list
    return list.filter((scene) =>
      `${scene.homeName} ${scene.name}`.toLowerCase().includes(keyword)
    )
  }

  const testMiScene = async (sceneId: string) => {
    const api = window.babyAPI
    if (!api?.miRunScene) return
    if (!sceneId) {
      actions.showToast('请先选择米家场景')
      return
    }
    const result = await api.miRunScene(sceneId)
    actions.showToast(result.ok ? '场景已执行，看看电视有没有反应' : result.error ?? '场景执行失败')
  }

  const handleChildPhotoFile = async (file: File) => {
    try {
      const prepared = await prepareImage(file)
      const enhanced = await enhanceImage(prepared, 'photo')
      const framed = await framePortrait(enhanced)
      setChildDraft((draft) => (draft ? { ...draft, photo: framed.dataUrl } : draft))
    } catch (error) {
      actions.showToast(error instanceof Error ? error.message : '图片处理失败，请换一张试试')
    }
  }

  const saveChildDraft = async () => {
    if (!childDraft) return
    if (!childDraft.name.trim()) {
      actions.showToast('宝贝的小名不能为空哦')
      return
    }
    let photo = childDraft.photo
    if (photo?.startsWith('data:')) {
      const saved = await persistChildPhoto(photo)
      if (!saved) {
        actions.showToast('照片保存失败，请换一张再试')
        return
      }
      photo = saved
    }
    if (childDraft.id) {
      actions.updateChild(childDraft.id, {
        name: childDraft.name.trim(),
        avatar: childDraft.avatar,
        color: childDraft.color,
        photo,
        birthday: childDraft.birthday || undefined,
        grade: childDraft.grade,
        stage: stageFromGrade(childDraft.grade) ?? childDraft.stage,
        channels: childDraft.channels
      })
      actions.showToast('孩子档案已更新')
    } else {
      actions.addChild({
        name: childDraft.name.trim(),
        avatar: childDraft.avatar,
        color: childDraft.color,
        photo,
        birthday: childDraft.birthday || undefined,
        grade: childDraft.grade,
        stage: stageFromGrade(childDraft.grade) ?? childDraft.stage,
        channels: childDraft.channels
      })
    }
    setChildDraft(null)
  }

  const tryDeleteChild = async (child: Child) => {
    const checkins = data.checkins.filter((c) => c.childId === child.id).length
    const awards = data.awards.filter((a) => a.childId === child.id).length
    const redemptions = data.redemptions.filter((r) => r.childId === child.id).length
    const adjustmentsCount = data.medalAdjustments.filter((item) => item.childId === child.id).length
    const worksCount = data.checkins.filter(
      (checkin) =>
        checkin.childId === child.id &&
        data.activities.find((activity) => activity.id === checkin.activityId)?.type === 'work'
    ).length
    const confirmed = await confirm({
      title: `删除「${child.name}」的档案？`,
      message: `将同时移除 ${checkins} 条打卡记录（含 ${worksCount} 个作品及截图文件）、${awards} 枚勋章、${redemptions} 条兑换记录、${adjustmentsCount} 条勋章调整记录。`,
      detail: '删除后不可恢复，重要照片请先备份。',
      confirmText: '删除档案',
      tone: 'danger'
    })
    if (confirmed) actions.deleteChild(child.id)
  }

  const saveActivityDraft = () => {
    if (!activityDraft) return
    if (!activityDraft.name.trim()) {
      actions.showToast('项目名称不能为空')
      return
    }
    const requestedGoal = Number(activityDraft.weeklyGoal) || 0
    const weeklyGoal = Math.min(21, Math.max(1, requestedGoal))
    actions.saveActivity({
      ...activityDraft,
      id: activityDraft.id || uid('act'),
      name: activityDraft.name.trim(),
      weeklyGoal,
      childIds: normalizeActivityChildIds(
        activityDraft.childIds,
        data.children.map((child) => child.id)
      ),
      penalty: activityDraft.required ? normalizePenalty(activityDraft.penalty) : undefined
    })
    if (weeklyGoal !== requestedGoal) {
      actions.showToast(`每周目标需在 1～21 次之间，已调整为 ${weeklyGoal} 次`)
    }
    setActivityDraft(null)
  }

  const openHabitTemplate = () => {
    setHabitTemplatePicked([...HABIT_TEMPLATE_DEFAULT_KEYS])
    setHabitTemplateOpen(true)
  }

  const toggleHabitTemplateItem = (key: string) => {
    setHabitTemplatePicked((picked) =>
      picked.includes(key) ? picked.filter((item) => item !== key) : [...picked, key]
    )
  }

  const confirmHabitTemplate = () => {
    actions.applyHabitTemplate(habitTemplatePicked)
    setHabitTemplateOpen(false)
  }

  const openRuleEditor = (rule: BadgeRule) => {
    setRuleDraft(rule)
    setRuleLevels(rule.levels?.join(', ') ?? '')
  }

  const applyTemplate = (template: BadgeTemplate) => {
    const existing = new Set(data.rules.map((rule) => rule.id))
    const additions = template.rules
      .filter((rule) => !existing.has(rule.id))
      .map((rule) => ({ ...rule, levels: rule.levels ? [...rule.levels] : undefined }))
    for (const rule of additions) actions.saveRule(rule)
    actions.showToast(
      additions.length > 0 ? `已添加 ${additions.length} 条勋章规则` : '这些规则已经存在啦'
    )
    setTemplateOpen(false)
  }

  const saveRuleDraft = () => {
    if (!ruleDraft) return
    if (!ruleDraft.name.trim()) {
      actions.showToast('勋章名称不能为空')
      return
    }
    if (ruleDraft.type === 'activity' && !ruleDraft.activityId) {
      actions.showToast('请选择一个打卡项目')
      return
    }

    const isRepeat = Boolean(ruleDraft.repeat)
    const levelText = ruleLevels.trim()
    let levels: number[] | undefined

    if (levelText) {
      if (isRepeat) {
        actions.showToast('周期勋章不能同时设置等级阈值')
        return
      }
      const parsed = levelText
        .split(/[,，\s]+/)
        .map((item) => Number(item))
        .filter((item) => Number.isFinite(item))
      if (parsed.length === 0 || parsed.length > 4) {
        actions.showToast('等级阈值最多填写 4 个')
        return
      }
      if (parsed.some((item) => !Number.isInteger(item) || item < 1 || item > 365)) {
        actions.showToast('等级阈值需要是 1～365 的整数')
        return
      }
      for (let index = 1; index < parsed.length; index += 1) {
        if (parsed[index] <= parsed[index - 1]) {
          actions.showToast('等级阈值需要从小到大填写')
          return
        }
      }
      const maxLevels = TIER_ORDER.length - TIER_ORDER.indexOf(ruleDraft.tier)
      if (parsed.length > maxLevels) {
        actions.showToast(`当前勋章等级最多可以设置 ${maxLevels} 级`)
        return
      }
      levels = parsed
    }

    if (isRepeat && !['total', 'activity', 'workTotal', 'workGroup', 'fullWeek', 'weeklyGoals', 'ledgerCount'].includes(ruleDraft.type)) {
      actions.showToast('这个规则类型暂不支持按周期重复')
      return
    }
    if (
      ruleDraft.repeat === 'monthly' &&
      (ruleDraft.type === 'fullWeek' || ruleDraft.type === 'weeklyGoals')
    ) {
      actions.showToast('每月重复只支持计数类规则')
      return
    }

    const requestedThreshold = levels ? levels[0] : Number(ruleDraft.threshold) || 0
    const threshold = Math.min(365, Math.max(1, requestedThreshold))
    actions.saveRule({
      ...ruleDraft,
      id: ruleDraft.id || uid('rule'),
      name: ruleDraft.name.trim(),
      threshold,
      levels,
      repeat: ruleDraft.repeat || undefined,
      enabled: ruleDraft.enabled
    })
    if (!levels && threshold !== requestedThreshold) {
      actions.showToast(`达成次数需在 1～365 之间，已调整为 ${threshold}`)
    }
    setRuleDraft(null)
  }

  const tryDeleteRule = async (rule: BadgeRule) => {
    const awarded = data.awards.some((a) => a.ruleId === rule.id)
    if (awarded) {
      actions.showToast('已经有宝贝获得这枚勋章了，可以先停用它')
      return
    }
    const ok = await confirm({
      title: `删除勋章「${rule.name}」？`,
      message: '这枚勋章会从勋章墙移除，之后不再自动发放。',
      confirmText: '删除勋章',
      tone: 'danger',
      icon: '🏅'
    })
    if (ok) {
      actions.deleteRule(rule.id)
    }
  }

  const saveRewardDraft = () => {
    if (!rewardDraft) return
    const name = rewardDraft.name.trim()
    if (!name) {
      actions.showToast('奖励名称不能为空')
      return
    }
    const requestedCost = Math.round(Number(rewardDraft.cost) || 0)
    const cost = Math.min(99, Math.max(1, requestedCost))
    let device: string | undefined
    let minutes: number | undefined
    let gameId: string | undefined
    let playMode: GamePlayMode | undefined
    let plays: number | undefined
    if (rewardDraft.type === 'screen') {
      device = rewardDraft.device?.trim()
      if (!device) {
        actions.showToast('请填写屏幕时间对应的设备')
        return
      }
      const requestedMinutes = Math.round(Number(rewardDraft.minutes) || 0)
      minutes = Math.min(240, Math.max(1, requestedMinutes))
      if (minutes !== requestedMinutes) {
        actions.showToast(`屏幕时间需在 1～240 分钟之间，已调整为 ${minutes} 分钟`)
      }
    }
    if (rewardDraft.type === 'game') {
      const meta = getGameMeta(rewardDraft.gameId)
      if (!meta) {
        actions.showToast('请选择一个内置游戏')
        return
      }
      gameId = meta.id
      playMode = rewardDraft.playMode === 'rounds' ? 'rounds' : 'time'
      if (playMode === 'rounds') {
        const requestedPlays = Math.round(Number(rewardDraft.plays) || 0)
        plays = clampGamePlays(requestedPlays)
        minutes = undefined
        if (plays !== requestedPlays) {
          actions.showToast(`游戏局数需在 1～20 局之间，已调整为 ${plays} 局`)
        }
      } else {
        const requestedMinutes = Math.round(Number(rewardDraft.minutes) || 0)
        minutes = clampGameMinutes(requestedMinutes)
        plays = undefined
        if (minutes !== requestedMinutes) {
          actions.showToast(`游戏时长需在 1～60 分钟之间，已调整为 ${minutes} 分钟`)
        }
      }
    }
    // 分类：家长未显式设置时按成本推导
    const category: RewardCategory = rewardDraft.category ?? rewardCategoryOf(cost)
    // 库存限制方式：不限量 / 终身限量 / 每周/每月/每年限量
    const stockReset = rewardDraft.stockReset ?? null
    const rawStock = rewardDraft.stock
    const stock: number | null =
      rawStock === null || rawStock === undefined || Number.isNaN(Number(rawStock))
        ? null
        : Math.max(0, Math.min(999, Math.round(Number(rawStock))))
    // 周期限量时 stockLimit 即配置上限，且 stock 强制对齐到上限（新周期从满额开始）
    const stockLimit: number | null = stockReset ? stock : null
    const stockPeriod: string | null = stockReset ? rewardDraft.stockPeriod ?? null : null
    const allowedMonths = Array.isArray(rewardDraft.allowedMonths)
      ? rewardDraft.allowedMonths
      : null
    const allowedDays =
      rewardDraft.allowedDays === 'rest' || rewardDraft.allowedDays === 'weekday'
        ? rewardDraft.allowedDays
        : null
    const normalizeOptionalCount = (v: unknown): number | null => {
      if (v === null || v === undefined || v === '') return null
      const n = Number(v)
      if (Number.isNaN(n) || n <= 0) return null
      return Math.max(1, Math.min(999, Math.round(n)))
    }
    const weekdayDailyLimit = normalizeOptionalCount(rewardDraft.weekdayDailyLimit)
    const restDailyLimit = normalizeOptionalCount(rewardDraft.restDailyLimit)
    // 一旦设置了分日类型的专属上限，就不再保留通用兜底，避免两套口径互相覆盖
    const dailyLimit =
      weekdayDailyLimit !== null || restDailyLimit !== null
        ? null
        : normalizeOptionalCount(rewardDraft.dailyLimit)
    const perChildLimit = normalizeOptionalCount(rewardDraft.perChildLimit)
    actions.saveReward({
      ...rewardDraft,
      id: rewardDraft.id || uid('reward'),
      name,
      cost,
      device,
      minutes,
      gameId,
      playMode,
      plays,
      category,
      stock: stockReset ? stock : stock,
      stockLimit,
      stockReset,
      stockPeriod,
      allowedMonths,
      allowedDays,
      dailyLimit,
      weekdayDailyLimit,
      restDailyLimit,
      perChildLimit
    })
    if (cost !== requestedCost && rewardDraft.type === 'item') {
      actions.showToast(`所需勋章需在 1～99 枚之间，已调整为 ${cost} 枚`)
    }
    setRewardDraft(null)
  }

  const addRewardsFromTemplates = () => {
    if (rewardTemplatePicked.length === 0) {
      actions.showToast('请先选择要添加的奖励')
      return
    }
    const existingNames = new Set(data?.rewards.map((r) => r.name) ?? [])
    let added = 0
    for (const tpl of REWARD_TEMPLATES) {
      if (!rewardTemplatePicked.includes(tpl.id)) continue
      if (existingNames.has(tpl.name)) continue
      actions.saveReward({
        ...tpl,
        id: uid('reward'),
        category: tpl.category ?? rewardCategoryOf(tpl.cost)
      })
      added += 1
    }
    setRewardTemplateOpen(false)
    setRewardTemplatePicked([])
    actions.showToast(added > 0 ? `已添加 ${added} 个奖励` : '这些奖励已经在库里了')
  }

  const openNewGoal = () => {
    const now = new Date().toISOString()
    setGoalDraft({
      id: '',
      childId: activeChild.id,
      name: '',
      description: '',
      category: 'reading',
      startDate: isoToday,
      endDate: addDays(isoToday, 30),
      target: 3,
      unit: '本',
      progress: 0,
      status: 'active',
      milestones: [],
      stepPerCheckin: 1,
      createdAt: now,
      updatedAt: now,
      history: []
    })
    setGoalBadgeOn(false)
    setGoalBadgeName('')
    setGoalBadgeEmoji('🏆')
  }

  const openEditGoal = (goal: Goal) => {
    const rule = goal.badgeRuleId ? data.rules.find((item) => item.id === goal.badgeRuleId) : undefined
    setGoalDraft({
      ...goal,
      milestones: goal.milestones ?? [],
      history: goal.history ?? []
    })
    setGoalBadgeOn(Boolean(goal.badgeRuleId))
    setGoalBadgeName(rule?.name ?? `${goal.name}达成`)
    setGoalBadgeEmoji(rule?.emoji ?? '🏆')
  }

  const addMilestone = () => {
    setGoalDraft((draft) =>
      draft
        ? {
            ...draft,
            milestones: [
              ...(draft.milestones ?? []),
              {
                id: uid('ms'),
                title: '',
                at: Math.min(Math.max(1, draft.target), (draft.milestones?.length ?? 0) + 1)
              }
            ]
          }
        : draft
    )
  }

  const updateMilestone = (id: string, patch: Partial<GoalMilestone>) => {
    setGoalDraft((draft) =>
      draft
        ? {
            ...draft,
            milestones: (draft.milestones ?? []).map((item) => (item.id === id ? { ...item, ...patch } : item))
          }
        : draft
    )
  }

  const removeMilestone = (id: string) => {
    setGoalDraft((draft) =>
      draft ? { ...draft, milestones: (draft.milestones ?? []).filter((item) => item.id !== id) } : draft
    )
  }

  const saveGoalDraft = () => {
    if (!goalDraft) return
    const name = goalDraft.name.trim()
    if (!name) {
      actions.showToast('目标名称不能为空')
      return
    }
    if (!goalDraft.startDate || !goalDraft.endDate) {
      actions.showToast('请选择目标的起止日期')
      return
    }
    if (goalDraft.endDate < goalDraft.startDate) {
      actions.showToast('结束日期不能早于开始日期')
      return
    }
    const target = Math.min(999, Math.max(1, Math.round(Number(goalDraft.target) || 0)))
    const progress = Math.min(target, Math.max(0, Math.round(Number(goalDraft.progress) || 0)))
    const id = goalDraft.id || uid('goal')
    const milestones = (goalDraft.milestones ?? [])
      .filter((item) => item.title.trim())
      .map((item) => ({
        ...item,
        title: item.title.trim(),
        at: Math.min(target, Math.max(1, Math.round(Number(item.at) || 1)))
      }))
      .sort((a, b) => a.at - b.at)
    const badgeRuleId = goalBadgeOn ? goalDraft.badgeRuleId || `rule_goal_${id}` : undefined

    actions.saveGoal(
      {
        ...goalDraft,
        id,
        name,
        description: goalDraft.description?.trim() || undefined,
        target,
        progress,
        unit: goalDraft.unit.trim() || '次',
        milestones,
        badgeRuleId,
        updatedAt: new Date().toISOString(),
        history: goalDraft.history ?? []
      },
      goalBadgeOn
        ? { name: goalBadgeName.trim() || `${name}达成`, emoji: goalBadgeEmoji.trim() || '🏆' }
        : undefined
    )
    setGoalDraft(null)
  }

  const tryAbandonGoal = async (goal: Goal) => {
    const confirmed = await confirm({
      title: `放弃「${goal.name}」？`,
      message: '放弃后不再出现在孩子的进行中目标里，进度记录会保留。',
      confirmText: '放弃目标',
      tone: 'warn',
      icon: '🚩'
    })
    if (confirmed) actions.abandonGoal(goal.id)
  }

  const tryDeleteGoal = async (goal: Goal) => {
    const confirmed = await confirm({
      title: `删除目标「${goal.name}」？`,
      message: '进度记录和它的专属勋章会一起删除。',
      detail: '删除后不可恢复。',
      confirmText: '删除目标',
      tone: 'danger',
      icon: '🎯'
    })
    if (confirmed) actions.deleteGoal(goal.id)
  }

  const openCommonGoals = () => {
    setCommonPicked([])
    setCommonOpen(true)
  }

  const toggleCommonGoal = (id: string) => {
    setCommonPicked((picked) =>
      picked.includes(id) ? picked.filter((item) => item !== id) : [...picked, id]
    )
  }

  const toggleCommonGroup = (group: CommonGoalGroup) => {
    const selectable = selectableCommonGoals(group, existingGoalNames).map((goal) => goal.id)
    setCommonPicked((picked) => toggleGroupSelection(picked, selectable))
  }

  const confirmCommonGoals = () => {
    const templates = allCommonGoals().filter((goal) => commonPicked.includes(goal.id))
    if (templates.length === 0) {
      actions.showToast('先勾选想要的目标吧')
      return
    }
    const goals = createGoalsFromCommon(templates, {
      childId: activeChild.id,
      startDate: isoToday,
      existingNames: existingGoalNames
    })
    if (goals.length === 0) {
      actions.showToast('这些目标已经添加过啦')
      return
    }
    actions.addGoals(goals)
    setCommonOpen(false)
    setCommonPicked([])
  }

  const pickQuickAmount = (amount: number) => setAdjustAmount(amount)

  const pickAdjustReason = (reason: string) => setAdjustReason(reason)

  const applyLastAdjustment = () => {
    const last = adjustSummary.last
    if (!last) return
    setAdjustMode(last.amount >= 0 ? 'plus' : 'minus')
    setAdjustAmount(Math.abs(last.amount))
    setAdjustReason(last.reason)
  }

  const submitAdjust = () => {
    const amount = Math.abs(Math.round(Number(adjustAmount) || 0))
    if (amount <= 0) {
      actions.showToast('请输入要调整的勋章数量')
      return
    }
    const ok = actions.adjustMedals({
      amount: adjustMode === 'minus' ? -amount : amount,
      reason: adjustReason
    })
    if (ok) {
      setAdjustAmount(1)
      setAdjustReason('')
    }
  }

  const savePin = () => {
    if (!/^\d{4,6}$/.test(pinDraft)) {
      actions.showToast('PIN 需要是 4–6 位数字')
      return
    }
    actions.updateSettings({ parentPin: pinDraft, pinConfigured: true })
    setPinDraft('')
    actions.showToast('家长 PIN 已更新')
  }

  const toggleAutoLaunch = async () => {
    const next = !data.settings.autoLaunch
    if (!isDesktop() || !window.babyAPI) {
      actions.showToast('当前是网页预览，安装版才支持开机自启')
      return
    }
    const packaged = await window.babyAPI.isPackaged()
    if (!packaged) {
      actions.showToast('开发模式不写入真实启动项，安装版才生效')
      return
    }
    const actual = await window.babyAPI.setAutoLaunch(next)
    actions.updateSettings({ autoLaunch: actual })
    if (actual !== next) {
      actions.showToast('系统启动项修改失败，请稍后重试')
    } else {
      actions.showToast(actual ? '已开启开机自启，开机后静默进入托盘' : '已关闭开机自启')
    }
  }

  /** 图形加速开关：只改偏好，下次启动生效 */
  const toggleGpuAcceleration = async () => {    const api = window.babyAPI
    if (!isDesktop() || !api?.setGpuPreference) {
      actions.showToast('当前是网页预览，安装版才支持切换图形加速')
      return
    }
    const next = gpuPreference?.effective === 'on' ? 'off' : 'auto'
    const state = await api.setGpuPreference(next)
    setGpuPreference(state)
    actions.showToast(
      next === 'off'
        ? '已改用软件渲染，重启应用后生效'
        : '已改回显卡渲染，重启应用后生效；如果启动还是慢，会自动切回软件渲染'
    )
  }

  const jumpToSetting = (group: SettingsGroup, key: string) => {
    setSettingsGroup(group)
    setSettingsQuery('')
    setSettingHighlight({ key, at: Date.now() })
  }

  const settingsGroupActive = (key: SettingsGroup): boolean | null => {
    if (key === 'checkin') return checkin.enabled || redeem.enabled
    if (key === 'display') return display.enabled
    if (key === 'tvcast') return Boolean(tvCast.enabled || data.settings.tvClient.host)
    if (key === 'smart') return Boolean(miState?.loggedIn)
    if (key === 'epic') {
      return EPIC_PACKS.some((pack) => Boolean(getEnrollment(data, activeChild.id, pack.id)))
    }
    return null
  }

  const activeSettingsGroup =
    SETTINGS_GROUPS.find((group) => group.key === settingsGroup) ?? SETTINGS_GROUPS[0]

  return (
    <div className="parent-panel parent-workspace" data-testid="parent-panel">
      <aside className="panel-sidebar">
        <div className="sidebar-brand">
          <span className="sidebar-logo" aria-hidden="true">
            🧑‍🚀
          </span>
          <div className="sidebar-brand-text">
            <strong>家长中心</strong>
            <span>GrowBuddy 家长工作台</span>
          </div>
        </div>

        <div className="sidebar-child">
          <span className="sidebar-label">当前孩子</span>
          <label className="sidebar-child-picker">
            <ChildAvatar child={activeChild} className="sidebar-avatar" />
            <span className="sidebar-child-name">
              {activeChild.name}
              <small>切换孩子</small>
            </span>
            <span className="sidebar-child-caret" aria-hidden="true">
              ▾
            </span>
            <select
              value={activeChild.id}
              aria-label="切换当前孩子"
              onChange={(e) => actions.switchChild(e.target.value)}
            >
              {data.children.map((child) => (
                <option key={child.id} value={child.id}>
                  {child.avatar} {child.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <nav className="sidebar-nav" aria-label="家长中心导航">
          {TAB_GROUPS.map((group) => (
            <div className="sidebar-group" key={group.key}>
              <div className="sidebar-group-label">
                <span>{group.label}</span>
                <small>{group.hint}</small>
              </div>
              {group.tabs.map((tabKey) => {
                const item = TABS.find((entry) => entry.key === tabKey)
                if (!item) return null
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`sidebar-tab ${tab === item.key ? 'active' : ''}`}
                    aria-current={tab === item.key ? 'page' : undefined}
                    onClick={() => setTab(item.key)}
                  >
                    <span className="sidebar-tab-icon">
                      <Icon name={item.icon} size={17} />
                    </span>
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          {parentIdleMinutes > 0 && (
            <div className="sidebar-tip">家长端 {parentIdleMinutes} 分钟无操作会自动返回孩子端</div>
          )}
          <div className="sidebar-tip">长按孩子端右上角「家长模式」可再次进入</div>
          <span className="sidebar-version">v{packageInfo.version}</span>
        </div>
      </aside>

      <main className="panel-main">
        <header className="panel-topbar">
          <div className="topbar-heading">
            <span className="topbar-crumb">
              家长中心 <b>/</b> {currentGroup.label}
            </span>
            <h2>{currentTab.label}</h2>
            <p>{currentGroup.blurb}</p>
          </div>
          <div className="topbar-side">
            <div className="topbar-stats">
              <div>
                <span>今日打卡</span>
                <strong>
                  {todayOverview.doneCount}
                  <i>/{todayOverview.totalCount}</i>
                </strong>
              </div>
              <div>
                <span>勋章余额</span>
                <strong>
                  {medalStats.balance}
                  <i>枚</i>
                </strong>
              </div>
              <div>
                <span>进行中目标</span>
                <strong>
                  {activeGoalCount}
                  <i>个</i>
                </strong>
              </div>
            </div>
            <button type="button" className="btn btn-ghost topbar-exit" onClick={onClose}>
              <span className="exit-arrow" aria-hidden="true">←</span>
              返回孩子界面
            </button>
          </div>
        </header>

        <div className="panel-scroll">
          <div className="panel-body">
        {tab === 'daily' && (
          <ParentDailyTab
            isoToday={isoToday}
            dailyDate={dailyDate}
            setDailyDate={setDailyDate}
            guideDismissed={guideDismissed}
            setGuideDismissed={setGuideDismissed}
            setTab={setTab}
            ledgerBalanceText={ledgerBalanceText}
          />
        )}

        {tab === 'checkin' && (
          <section className="panel-section">
            <div className="panel-section-head">
              <div>
                <h3>帮孩子打卡 / 补记</h3>
                <p>可为孩子补记或撤销打卡；撤销会同步收回因此不再满足条件的勋章，作品图片也会一起清理</p>
              </div>
              <div className="date-nav">
                <button type="button" className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="前一天">
                  ‹
                </button>
                <input
                  type="date"
                  data-testid="checkin-date"
                  value={date}
                  max={isoToday}
                  onChange={(e) => setDate(e.target.value || isoToday)}
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setDate(addDays(date, 1))}
                  disabled={date >= isoToday}
                  aria-label="后一天"
                >
                  ›
                </button>
                <button type="button" className="btn btn-ghost small" onClick={() => setDate(isoToday)}>
                  今天
                </button>
              </div>
            </div>
            <p className="panel-note">
              {formatCN(date)} · {weekdayCN(date)}
              {date !== isoToday && ' · 正在补记过去的日子'}
            </p>

            <ul className="manage-list">
              {activities.map((activity) => {
                const record = data.checkins.find(
                  (c) => c.childId === activeChild.id && c.activityId === activity.id && c.date === date
                )
                return (
                  <li key={activity.id} className="manage-row">
                    <span className="manage-emoji">{activity.emoji}</span>
                    <div className="manage-body">
                      <strong>
                        {activity.name}
                        {activity.type === 'work' && <span className="work-type-tag">作品</span>}
                        {activity.ledgerTrigger && (
                          <span className="work-type-tag ledger-type-tag">
                            记账 · {LEDGER_DIRECTIONS[activity.ledgerTrigger].label}
                          </span>
                        )}
                        {activity.required && (
                          <span className="work-type-tag required-type-tag">
                            必打卡 · 漏打扣 {activity.penalty ?? 1} 枚
                          </span>
                        )}
                      </strong>
                      <span>
                        {CATEGORIES[activity.category].label} · {ACTIVITY_TYPE_LABEL[activity.type]}
                        {activity.type === 'work' && `（${WORK_GROUPS[activity.group ?? 'code'].label}）`} ·
                        每周目标 {activity.weeklyGoal} 次
                        {activity.ledgerTrigger && ' · 此处代打卡不会生成账目'}
                      </span>
                    </div>
                    {record ? (
                      <div className="manage-actions">
                        <span className="status-done">已完成</span>
                        <button
                          type="button"
                          className="btn btn-ghost small"
                          data-testid={`checkin-action-${activity.id}`}
                          onClick={async () => {
                            const extra = record.images?.length ? '作品图片会一起清理。' : ''
                            const ok = await confirm({
                              title: `撤销 ${formatCN(date)} 的打卡？`,
                              message: `「${activity.name}」的这次打卡会被撤销。${extra}因此不再满足条件的勋章会同步收回。`,
                              confirmText: '撤销打卡',
                              tone: 'warn',
                              icon: '↩️'
                            })
                            if (ok) {
                              actions.undoCheckin(record.id)
                            }
                          }}
                        >
                          撤销
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary small"
                        data-testid={`checkin-action-${activity.id}`}
                        onClick={() => {
                          if (activity.type === 'work') {
                            setWorkDraft(activity)
                            return
                          }
                          actions.checkin(activity.id, date, 'parent')
                        }}
                      >
                        {date === isoToday ? '代打卡' : '补记'}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {tab === 'ledger' && (
          <ParentLedgerTab
            isoToday={isoToday}
            ledgerMonth={ledgerMonth}
            setLedgerMonth={setLedgerMonth}
            setLedgerOpen={setLedgerOpen}
            allowanceEnabled={allowanceEnabled}
            setAllowanceEnabled={setAllowanceEnabled}
            allowancePeriod={allowancePeriod}
            setAllowancePeriod={setAllowancePeriod}
            allowanceAmount={allowanceAmount}
            setAllowanceAmount={setAllowanceAmount}
            allowanceStreak={allowanceStreak}
            setAllowanceStreak={setAllowanceStreak}
            allowanceMinRecords={allowanceMinRecords}
            setAllowanceMinRecords={setAllowanceMinRecords}
          />
        )}

        {tab === 'works' && (
          <section className="panel-section">
            <WorksGallery mode="parent" embedded />
          </section>
        )}

        {tab === 'devices' && <DevicesPage />}

        {tab === 'children' && (
          <section className="panel-section">
            <div className="panel-section-head">
              <div>
                <h3>孩子档案</h3>
                <p>每个孩子拥有独立的打卡、勋章和兑换记录</p>
              </div>
            </div>
            <div className="child-manage-grid">
              {allChildren.map((child) => {
                const childBalance = balanceOf(data, child.id)
                const childCheckins = data.checkins.filter((c) => c.childId === child.id).length
                const childActiveGoals = goalsOf(data, child.id).filter(
                  (goal) => goal.status === 'active'
                ).length
                const isCurrent = child.id === activeChild.id
                return (
                  <div key={child.id} className={`child-manage-card tone-${child.color}`}>
                    <div className="child-manage-top">
                      <ChildAvatar child={child} className="child-manage-avatar" />
                      <div className="child-manage-id">
                        <div className="child-manage-name">
                          <strong>{child.name}</strong>
                          {isCurrent && <span className="child-manage-current">当前</span>}
                        </div>
                        <span className="child-manage-meta">
                          {child.createdAt
                            ? `加入于 ${String(child.createdAt).slice(0, 4)} 年`
                            : '孩子档案'}
                        </span>
                      </div>
                    </div>
                    <div className="child-manage-channels">
                      {CHILD_CHANNELS.map((item) => {
                        const on = childShownOn(child, item.key)
                        return (
                          <span
                            key={item.key}
                            className={`child-channel-chip ${on ? 'on' : 'off'}`}
                            title={item.hint}
                          >
                            {item.short}
                          </span>
                        )
                      })}
                    </div>
                    <div className="child-manage-stats">
                      <div>
                        <b>{childCheckins}</b>
                        <span>累计打卡</span>
                      </div>
                      <div>
                        <b>{childBalance.balance}</b>
                        <span>勋章余额</span>
                      </div>
                      <div>
                        <b>{childActiveGoals}</b>
                        <span>进行中目标</span>
                      </div>
                    </div>
                    <div className="child-manage-actions">
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => setChildDraft(child)}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost small child-delete"
                        onClick={() => tryDeleteChild(child)}
                      >
                        删除
                      </button>
                    </div>
                  </div>
                )
              })}
              <button
                type="button"
                className="child-manage-add"
                onClick={() =>
                  setChildDraft({ id: '', name: '', avatar: '🐻', color: 'sky', createdAt: '' })
                }
              >
                <span className="child-manage-add-plus" aria-hidden="true">
                  +
                </span>
                <strong>添加孩子</strong>
                <span>为另一个孩子建立独立档案</span>
              </button>
            </div>
          </section>
        )}

        {tab === 'growth' && <GrowthPage />}

        {tab === 'study' && <StudyPage mode="parent" />}

        {tab === 'activities' && (
          <section className="panel-section">
            <div className="panel-section-head">
              <div>
                <h3>课外打卡项目</h3>
                <p>行为型（阅读、运动、习惯、家务、才艺）与作品型（动手创造）共用打卡与勋章</p>
              </div>
              <div className="panel-section-actions">
                <button
                  type="button"
                  className="btn btn-secondary small"
                  data-testid="open-habit-template"
                  onClick={openHabitTemplate}
                >
                  套用模板
                </button>
                <button
                  type="button"
                  className="btn btn-primary small"
                  onClick={() =>
                    setActivityDraft({
                      id: '',
                      name: '',
                      emoji: '🏃',
                      category: 'sport',
                      type: 'behavior',
                      weeklyGoal: 3
                    })
                  }
                >
                  + 添加项目
                </button>
              </div>
            </div>

            <ul className="manage-list">
              {activities.map((activity) => (
                <li key={activity.id} className="manage-row">
                  <span className="manage-emoji">{activity.emoji}</span>
                  <div className="manage-body">
                    <strong>
                      {activity.name}
                      {activity.type === 'work' && <span className="work-type-tag">作品</span>}
                      {activity.ledgerTrigger && (
                        <span className="work-type-tag ledger-type-tag">
                          记账 · {LEDGER_DIRECTIONS[activity.ledgerTrigger].label}
                        </span>
                      )}
                      {activity.required && (
                        <span className="work-type-tag required-type-tag">
                          必打卡 · {REQUIRED_DAY_LABEL[activity.requiredDays ?? 'everyday']} · 漏打扣{' '}
                          {activity.penalty ?? 1} 枚
                        </span>
                      )}
                    </strong>
                    <span>
                      {CATEGORIES[activity.category].label} · {ACTIVITY_TYPE_LABEL[activity.type]} · 每周目标{' '}
                      {activity.weeklyGoal} 次 ·{' '}
                      {activityChildScopeText(activity, (id) =>
                        data.children.find((child) => child.id === id)?.name
                      )}
                      {activity.ledgerTrigger && ' · 由记账自动完成，不可在此调整方向'}
                    </span>
                  </div>
                  <div className="manage-actions">
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      data-testid={`edit-activity-${activity.id}`}
                      onClick={() => setActivityDraft(activity)}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger small"
                      onClick={async () => {
                        const ok = await confirm({
                          title: `删除打卡项目「${activity.name}」？`,
                          message: '项目会从打卡列表里移除，历史打卡记录会保留。',
                          confirmText: '删除项目',
                          tone: 'warn',
                          icon: '🗂️'
                        })
                        if (ok) {
                          actions.archiveActivity(activity.id)
                        }
                      }}
                    >
                      删除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tab === 'goals' && (
          <section className="panel-section">
            <div className="panel-section-head">
              <div>
                <h3>目标管理 · {activeChild.name}</h3>
                <p>长周期、有终点；不参与每周目标统计，也不产生屏幕时间券</p>
              </div>
              <div className="panel-head-actions">
                <button type="button" className="btn btn-secondary small" onClick={openCommonGoals}>
                  + 新建常用目标
                </button>
                <button type="button" className="btn btn-primary small" onClick={openNewGoal}>
                  + 新建目标
                </button>
              </div>
            </div>

            {childGoals.length === 0 ? (
              <div className="empty-card">
                还没有目标。可以给孩子设一个“读完 3 本绘本”这样的小目标，一步一步来。
              </div>
            ) : (
              <ul className="manage-list">
                {childGoals.map((goal) => {
                  const category = CATEGORIES[goal.category]
                  const activity = data.activities.find((item) => item.id === goal.boundActivityId)
                  const rule = goal.badgeRuleId ? data.rules.find((item) => item.id === goal.badgeRuleId) : undefined
                  const percent = goalPercent(goal)
                  const active = goal.status === 'active'
                  return (
                    <li key={goal.id} className={`manage-row goal-manage-row ${active ? '' : 'muted'}`}>
                      <span className="manage-emoji">{category.emoji}</span>
                      <div className="manage-body">
                        <strong>
                          {goal.name}
                          <span className={`goal-status-tag ${goal.status}`}>{GOAL_STATUS_LABEL[goal.status]}</span>
                        </strong>
                        <span>
                          {category.label} · {formatCN(goal.startDate)} – {formatCN(goal.endDate)} · 进度{' '}
                          {goal.progress}/{goal.target} {goal.unit}
                        </span>
                        <span>
                          {activity
                            ? `绑定「${activity.emoji} ${activity.name}」：每次打卡 +${goal.stepPerCheckin ?? 1}`
                            : '未绑定打卡项目（手动推进）'}
                          {rule ? ` · 专属勋章 ${rule.emoji} ${rule.name}` : ''}
                        </span>
                        <div className="mini-bar goal-manage-bar">
                          <i style={{ width: `${percent}%` }} />
                        </div>
                        <details className="goal-history-toggle">
                          <summary>进度历史（{goal.history.length}）</summary>
                          {goal.history.length === 0 ? (
                            <p className="form-hint">还没有推进记录</p>
                          ) : (
                            <ul className="goal-history">
                              {[...goal.history]
                                .sort((a, b) => (a.date === b.date ? (a.at < b.at ? 1 : -1) : a.date < b.date ? 1 : -1))
                                .map((item) => (
                                  <li key={item.id} className="goal-history-item">
                                    <span className="goal-history-plus">+{item.amount}</span>
                                    <div className="goal-history-body">
                                      <strong>{item.note ?? '前进了一步'}</strong>
                                      <span>
                                        {formatCN(item.date)} ·{' '}
                                        {item.by === 'checkin' ? '打卡自动' : item.by === 'parent' ? '家长记录' : '孩子记录'}{' '}
                                        · 累计 {item.at}/{goal.target}
                                      </span>
                                    </div>
                                  </li>
                                ))}
                            </ul>
                          )}
                        </details>
                      </div>
                      <div className="manage-actions">
                        {active && goal.progress < goal.target && (
                          <button
                            type="button"
                            className="btn btn-secondary small"
                            onClick={() => actions.addGoalProgress(goal.id, { by: 'parent' })}
                          >
                            推进 +1
                          </button>
                        )}
                        {active && goal.progress >= goal.target && (
                          <button
                            type="button"
                            className="btn btn-primary small"
                            onClick={() => actions.completeGoal(goal.id, 'parent')}
                          >
                            标记完成
                          </button>
                        )}
                        <button type="button" className="btn btn-ghost small" onClick={() => openEditGoal(goal)}>
                          编辑
                        </button>
                        {active && (
                          <button type="button" className="btn btn-ghost small" onClick={() => tryAbandonGoal(goal)}>
                            放弃
                          </button>
                        )}
                        <button type="button" className="btn btn-danger small" onClick={() => tryDeleteGoal(goal)}>
                          删除
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )}

        {tab === 'badges' && (
          <section className="panel-section">
            <div className="panel-section-head">
              <div>
                <h3>勋章规则</h3>
                <p>达到条件会自动颁发，修改规则后会为满足条件的孩子补发</p>
              </div>
              <div className="panel-section-actions">
                <button type="button" className="btn btn-ghost small" onClick={() => setTemplateOpen(true)}>
                  套用模板
                </button>
                <button
                  type="button"
                  className="btn btn-primary small"
                  onClick={() =>
                    openRuleEditor({
                      id: '',
                      name: '',
                      emoji: '🎖️',
                      description: '',
                      type: 'total',
                      threshold: 20,
                      tier: 'silver',
                      enabled: true
                    })
                  }
                >
                  + 添加勋章
                </button>
              </div>
            </div>

            <ul className="manage-list">
              {data.rules.map((rule) => (
                <li key={rule.id} className={`manage-row ${rule.enabled ? '' : 'muted'}`}>
                  <span className={`manage-emoji tier-${rule.tier}`}>{rule.emoji}</span>
                  <div className="manage-body">
                    <strong>
                      {rule.name}
                      {!rule.enabled && <span className="muted-tag">已停用</span>}
                      {rule.repeat && <span className="rule-tag">{REPEAT_LABEL[rule.repeat]}</span>}
                      {rule.levels && rule.levels.length > 1 && (
                        <span className="rule-tag">可升级 Lv.1–{rule.levels.length}</span>
                      )}
                    </strong>
                    <span>
                      {RULE_TYPE_LABEL[rule.type]} · {rule.threshold}
                      {rule.type === 'ledgerCount' && ' 笔'}
                      {rule.type === 'ledgerStreak' && ' 天'}
                      {rule.type === 'activity' &&
                        ` 次（${data.activities.find((a) => a.id === rule.activityId)?.name ?? '已删除项目'}）`}
                      {rule.type === 'workGroup' &&
                        ` 个（${WORK_GROUPS[rule.group ?? 'art'].label}）`}
                      {rule.type === 'goalDone' &&
                        `（${data.goals.find((goal) => goal.id === rule.goalId)?.name ?? '目标已删除'}）`}
                      {' · '}
                      每次 {TIER_MEDALS[rule.tier]} 枚
                    </span>
                    {rule.levels && rule.levels.length > 1 && rule.id.startsWith('rule_tpl_') && (
                      <div className="rule-rounds">
                        {data.children.map((child) => {
                          const progress = badgeProgressByChild.get(child.id)?.get(rule.id)
                          const maxed = Boolean(progress?.earned && progress.level >= progress.maxLevel)
                          return (
                            <span key={child.id} className="rule-round">
                              <span>
                                {child.avatar} {child.name} · Lv.{progress?.level ?? 1}/
                                {progress?.maxLevel ?? rule.levels!.length}
                              </span>
                              <button
                                type="button"
                                className="btn btn-ghost small"
                                data-testid={`restart-badge-${rule.id}-${child.id}`}
                                disabled={!maxed}
                                title={maxed ? '清空本轮等级并开启新一轮，勋章余额保留' : '满级后才能重新开始'}
                                onClick={() => actions.restartBadge(rule.id, child.id)}
                              >
                                {maxed ? '满级重新开始' : '未满级'}
                              </button>
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>
                  <div className="manage-actions">
                    <button
                      type="button"
                      className={`switch ${rule.enabled ? 'on' : ''}`}
                      role="switch"
                      aria-checked={rule.enabled}
                      aria-label={`${rule.name} 启用状态`}
                      onClick={() => actions.saveRule({ ...rule, enabled: !rule.enabled })}
                    >
                      <span />
                    </button>
                    <button type="button" className="btn btn-ghost small" onClick={() => openRuleEditor(rule)}>
                      编辑
                    </button>
                    <button type="button" className="btn btn-danger small" onClick={() => tryDeleteRule(rule)}>
                      删除
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tab === 'rewards' && (
          <section className="panel-section">
            <div className="panel-section-head">
              <div>
                <h3>奖励库</h3>
                <p>实物/活动奖励和屏幕时间奖励共用同一个列表，孩子兑换时直接选用</p>
              </div>
              <div className="panel-section-actions">
                <button
                  type="button"
                  className="btn btn-ghost small"
                  onClick={() => {
                    setRewardTemplatePicked([])
                    setRewardTemplateOpen(true)
                  }}
                >
                  从模板添加
                </button>
                <button
                  type="button"
                  className="btn btn-primary small"
                  onClick={() =>
                    setRewardDraft({
                      id: '',
                      name: '',
                      emoji: '🎁',
                      type: 'item',
                      cost: 2,
                      device: '',
                      minutes: 20,
                      category: 'small',
                      stock: null
                    })
                  }
                >
                  + 添加奖励
                </button>
              </div>
            </div>

            <div className="reward-toolbar">
              <input
                type="search"
                className="reward-search"
                placeholder="搜索奖励名称…"
                value={rewardSearch}
                onChange={(e) => setRewardSearch(e.target.value)}
              />
              <div className="filter-chips">
                {(['all', 'item', 'screen', 'game', ...REWARD_CATEGORY_ORDER] as const).map((key) => {
                  const label =
                    key === 'all'
                      ? '全部'
                      : key === 'item'
                        ? '实物/活动'
                        : key === 'screen'
                          ? '屏幕时间'
                          : key === 'game'
                            ? '内置游戏'
                            : `${REWARD_CATEGORIES[key].emoji} ${REWARD_CATEGORIES[key].label}`
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`filter-chip ${rewardFilter === key ? 'active' : ''}`}
                      onClick={() => setRewardFilter(key)}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
            </div>

            <ul className="manage-list">
              {data.rewards
                .filter((reward) => !reward.archived)
                .filter((reward) => {
                  if (rewardSearch && !reward.name.toLowerCase().includes(rewardSearch.trim().toLowerCase()))
                    return false
                  if (rewardFilter === 'all') return true
                  if (rewardFilter === 'item' || rewardFilter === 'screen' || rewardFilter === 'game')
                    return reward.type === rewardFilter
                  return (reward.category ?? rewardCategoryOf(reward.cost)) === rewardFilter
                })
                .sort((a, b) => {
                  const ca = REWARD_CATEGORY_ORDER.indexOf(a.category ?? rewardCategoryOf(a.cost))
                  const cb = REWARD_CATEGORY_ORDER.indexOf(b.category ?? rewardCategoryOf(b.cost))
                  if (ca !== cb) return ca - cb
                  return a.cost - b.cost
                })
                .map((reward) => {
                  const cat = REWARD_CATEGORIES[reward.category ?? rewardCategoryOf(reward.cost)]
                  const stock = reward.stock
                  const period = reward.stockReset ? STOCK_RESET_LABEL[reward.stockReset] : ''
                  const stockLabel =
                    stock === null || stock === undefined
                      ? '不限量'
                      : stock <= 0
                        ? period
                          ? `${period}已兑完`
                          : '已兑完'
                        : period
                          ? `${period}剩 ${stock} 次`
                          : `剩 ${stock} 次`
                  const seasonLabel = reward.allowedMonths?.length
                    ? `仅 ${reward.allowedMonths.map((m) => `${m}月`).join('、')}`
                    : ''
                  const dayLabel =
                    reward.allowedDays === 'rest'
                      ? '仅节假日'
                      : reward.allowedDays === 'weekday'
                        ? '仅工作日'
                        : ''
                  const dailyParts: string[] = []
                  if (reward.weekdayDailyLimit != null) dailyParts.push(`学习日 ${reward.weekdayDailyLimit} 次`)
                  if (reward.restDailyLimit != null) dailyParts.push(`节假日 ${reward.restDailyLimit} 次`)
                  if (dailyParts.length === 0 && reward.dailyLimit != null) {
                    dailyParts.push(`每日 ${reward.dailyLimit} 次`)
                  }
                  const dailyLabel = dailyParts.length ? `每人每日 ${dailyParts.join(' · ')}` : ''
                  const perChildLabel = reward.perChildLimit
                    ? `每人累计 ${reward.perChildLimit} 次`
                    : ''
                  const limitTags = [seasonLabel, dayLabel, dailyLabel, perChildLabel]
                    .filter(Boolean)
                    .join(' · ')
                  return (
                    <li key={reward.id} className="manage-row">
                      <span className="manage-emoji">{reward.emoji}</span>
                      <div className="manage-body">
                        <strong>
                          {reward.name}
                          <span className={`reward-cat-tag cat-${cat.color}`}>
                            {cat.emoji} {cat.label}
                          </span>
                        </strong>
                        <span>
                          {reward.type === 'screen'
                            ? `屏幕时间 · ${reward.device ?? '设备'} ${reward.minutes ?? 0} 分钟`
                            : reward.type === 'game'
                              ? gameRewardLabel(reward)
                              : '实物 / 活动奖励'}{' '}
                          · {reward.cost} 枚勋章 · {stockLabel}
                          {limitTags ? ` · ${limitTags}` : ''}
                        </span>
                      </div>
                      <div className="manage-actions">
                        <button type="button" className="btn btn-ghost small" onClick={() => setRewardDraft(reward)}>
                          编辑
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger small"
                          onClick={async () => {
                            const ok = await confirm({
                              title: `删除奖励「${reward.name}」？`,
                              message: '奖励会从商店下架，历史兑换记录会保留。',
                              confirmText: '删除奖励',
                              tone: 'warn',
                              icon: '🎁'
                            })
                            if (ok) {
                              actions.archiveReward(reward.id)
                            }
                          }}
                        >
                          删除
                        </button>
                      </div>
                    </li>
                  )
                })}
            </ul>
          </section>
        )}

        {tab === 'medals' && (
          <section className="panel-section">
            <div className="panel-section-head">
              <div>
                <h3>勋章调整</h3>
                <p>扣减或奖励额外勋章，都会写清原因并留下记录，孩子也能在勋章墙看到</p>
              </div>
              <span className="balance-pill">
                当前 {activeChild.avatar} {activeChild.name}：{medalStats.balance} 枚
              </span>
            </div>

            <div className="medal-adjust-card">
              <div className="adjust-mode" role="tablist" aria-label="调整方向">
                <button
                  type="button"
                  className={`adjust-mode-btn ${adjustMode === 'minus' ? 'active minus' : ''}`}
                  onClick={() => setAdjustMode('minus')}
                >
                  扣减勋章
                </button>
                <button
                  type="button"
                  className={`adjust-mode-btn ${adjustMode === 'plus' ? 'active plus' : ''}`}
                  onClick={() => setAdjustMode('plus')}
                >
                  奖励勋章
                </button>
              </div>

              <div className="adjust-form">
                <div className="form-field small-field">
                  <label htmlFor="adjust-amount">数量</label>
                  <input
                    id="adjust-amount"
                    type="number"
                    min={1}
                    max={adjustMode === 'minus' ? Math.max(1, medalStats.balance) : 99}
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(Number(e.target.value))}
                  />
                  <div className="adjust-quick-amounts" role="group" aria-label="快捷数量">
                    {ADJUST_QUICK_AMOUNTS.map((n) => {
                      const disabled = adjustMode === 'minus' && n > medalStats.balance
                      return (
                        <button
                          key={n}
                          type="button"
                          className={`quick-amount ${adjustMode} ${adjustAmount === n ? 'active' : ''}`}
                          disabled={disabled}
                          onClick={() => pickQuickAmount(n)}
                        >
                          {adjustMode === 'minus' ? `-${n}` : `+${n}`}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div className="form-field">
                  <label htmlFor="adjust-reason">原因</label>
                  <input
                    id="adjust-reason"
                    value={adjustReason}
                    maxLength={40}
                    placeholder={
                      adjustMode === 'minus'
                        ? '例如：今天对奶奶发脾气'
                        : '例如：主动帮妈妈收拾餐桌'
                    }
                    onChange={(e) => setAdjustReason(e.target.value)}
                  />
                  <div className="adjust-quick-reasons" role="group" aria-label="常用原因">
                    {(adjustMode === 'minus' ? adjustSummary.minus : adjustSummary.plus).map(
                      (item) => (
                        <button
                          key={item.reason}
                          type="button"
                          className={`quick-reason ${adjustReason === item.reason ? 'active' : ''}`}
                          onClick={() => pickAdjustReason(item.reason)}
                        >
                          {item.reason}
                          {item.count > 0 && <em>×{item.count}</em>}
                        </button>
                      )
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  className={`btn ${adjustMode === 'minus' ? 'btn-danger' : 'btn-primary'}`}
                  onClick={submitAdjust}
                >
                  {adjustMode === 'minus' ? '确认扣减' : '确认奖励'}
                </button>
              </div>

              {adjustSummary.last && (
                <button type="button" className="adjust-last" onClick={applyLastAdjustment}>
                  ↩ 上次：
                  {adjustSummary.last.amount >= 0
                    ? `+${adjustSummary.last.amount}`
                    : adjustSummary.last.amount}{' '}
                  {adjustSummary.last.reason || '（未填原因）'}
                </button>
              )}

              <p className="form-hint">
                当前余额 {medalStats.balance} 枚，手动扣减不能超过余额。必打卡漏打由系统自动扣减，允许扣成负数；家长补记后会自动退回。此操作在家长 PIN 验证后可进入。
              </p>
            </div>

            <MedalFinancePanel data={data} childId={activeChild.id} />

            <h4 className="adjust-log-title">调整记录 · {activeChild.name}</h4>
            {adjustments.length === 0 ? (
              <div className="empty-card">还没有勋章调整记录。孩子可以在勋章墙看到这里的每一次调整。</div>
            ) : (
              <ul className="adjust-list" data-testid="adjust-list">
                {adjustments.map((item) => (
                  <li key={item.id} className="adjust-item">
                    <span className={`adjust-amount ${item.amount > 0 ? 'plus' : 'minus'}`}>
                      {item.amount > 0 ? `+${item.amount}` : item.amount}
                    </span>
                    <div className="adjust-body">
                      <strong>{item.reason}</strong>
                      <span>
                        {formatCN(item.date ?? dateKey(new Date(item.at)))} {timeLabel(item.at)} ·{' '}
                        {item.by === 'system'
                          ? item.amount >= 0
                            ? '补卡自动退回'
                            : '漏打自动扣减'
                          : item.by === 'child'
                            ? '孩子用勋章补签'
                            : '操作人：家长'}
                      </span>
                    </div>
                    <span className="adjust-child">{activeChild.avatar}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === 'habits' && <HabitsPage />}

        {tab === 'timers' && (
          <section className="panel-section">
            <div className="panel-section-head">
              <div>
                <h3>计时器</h3>
                <p>管理孩子常用的快捷场景，也可以临时添加倒计时</p>
              </div>
            </div>

            <div className="panel-section-head timer-manage-head">
              <div>
                <h3>快捷场景</h3>
                <p>孩子端会展示这些场景，点一下直接开始，不用填信息</p>
              </div>
            </div>

            {timerPresets.length === 0 ? (
              <div className="empty-card">还没有快捷场景，添加一个孩子常用的吧。</div>
            ) : (
              <ul className="timer-preset-manage-list">
                {timerPresets.map((preset) => (
                  <li key={preset.id} className="timer-preset-manage-item">
                    <span className="timer-manage-emoji">{preset.emoji}</span>
                    <div className="timer-preset-manage-body">
                      <strong>{preset.title}</strong>
                      <p>
                        {preset.minutes} 分钟
                        {preset.action === 'turnOffTv' ? ' · 到点关电视' : ''}
                      </p>
                    </div>
                    <div className="timer-preset-actions">
                      <button
                        type="button"
                        className="btn btn-ghost small"
                        onClick={() => editPreset(preset)}
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger small"
                        onClick={() => actions.deleteTimerPreset(preset.id)}
                      >
                        删除
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="settings-card timer-create-card timer-preset-form">
              <div className="timer-preset-form-head">
                <strong>{presetEditingId ? '编辑快捷场景' : '添加快捷场景'}</strong>
                {presetEditingId && (
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    onClick={resetPresetForm}
                  >
                    取消编辑
                  </button>
                )}
              </div>

              <div className="timer-emoji-row" aria-label="选择场景图标">
                {TIMER_EMOJIS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`timer-emoji-chip ${presetEmoji === item ? 'active' : ''}`}
                    onClick={() => setPresetEmoji(item)}
                    aria-pressed={presetEmoji === item}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <div className="timer-input-row">
                <label>
                  场景名称
                  <input
                    type="text"
                    maxLength={20}
                    value={presetTitle}
                    placeholder="例如：看电视 / 写作业 / 练琴"
                    onChange={(event) => setPresetTitle(event.target.value)}
                  />
                </label>
                <label>
                  时长（分钟）
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={presetMinutes}
                    placeholder="1–240"
                    onChange={(event) => setPresetMinutes(event.target.value)}
                  />
                </label>
              </div>

              <label className="timer-start-toggle">
                <input
                  type="checkbox"
                  checked={presetAutoOff}
                  onChange={(event) => setPresetAutoOff(event.target.checked)}
                />
                <span>
                  到点关闭电视
                  <em>需要米家已选择电视；孩子使用这个场景时自动关</em>
                </span>
              </label>

              <button type="button" className="btn btn-primary" onClick={submitPreset}>
                {presetEditingId ? '保存修改' : '添加场景'}
              </button>
            </div>

            <div className="panel-section-head timer-manage-head">
              <div>
                <h3>给孩子开始一个计时</h3>
                <p>临时计时，不会保存为快捷场景</p>
              </div>
            </div>

            <div className="settings-card timer-create-card">
              <div className="timer-input-row">
                <label>
                  孩子
                  <select
                    value={effectiveTimerChildId}
                    onChange={(event) => setTimerChildId(event.target.value)}
                  >
                    {data.children.map((child) => (
                      <option key={child.id} value={child.id}>
                        {child.avatar} {child.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="timer-emoji-row" aria-label="选择图标">
                {TIMER_EMOJIS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`timer-emoji-chip ${timerEmoji === item ? 'active' : ''}`}
                    onClick={() => setTimerEmoji(item)}
                    aria-pressed={timerEmoji === item}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <div className="timer-input-row">
                <label>
                  计时名称
                  <input
                    type="text"
                    maxLength={20}
                    value={timerTitle}
                    placeholder="例如：阅读时间 / 看电视 / 刷牙"
                    onChange={(event) => setTimerTitle(event.target.value)}
                  />
                </label>
                <label>
                  时长（分钟）
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={timerMinutes}
                    placeholder="1–240"
                    onChange={(event) => setTimerMinutes(event.target.value)}
                  />
                </label>
              </div>

              {timerSettings.tvDeviceId && (
                <label className="timer-start-toggle">
                  <input
                    type="checkbox"
                    checked={timerAutoOff}
                    onChange={(event) => setTimerAutoOff(event.target.checked)}
                  />
                  <span>
                    到点关闭电视
                    <em>需要米家已选择电视；只对这次计时生效</em>
                  </span>
                </label>
              )}

              <button type="button" className="btn btn-primary" onClick={startParentTimer}>
                开始计时
              </button>
            </div>

            <div className="panel-section-head timer-manage-head">
              <div>
                <h3>全部计时</h3>
                <p>进行中的计时可以随时结束，结束后点「知道啦」清除提醒</p>
              </div>
            </div>

            {allTimers.length === 0 ? (
              <div className="empty-card">还没有计时记录，先给孩子添加一个吧。</div>
            ) : (
              <ul className="timer-manage-list">
                {allTimers.map((timer) => {
                  const running = timer.status === 'running'
                  const over = running && isTimerEnded(timer, now)
                  const childName =
                    data.children.find((child) => child.id === timer.childId)?.name ?? '全家'
                  return (
                    <li key={timer.id} className="timer-manage-item">
                      <span className="timer-manage-emoji">{timer.emoji}</span>
                      <div className="timer-manage-body">
                        <div className="timer-manage-title">
                          <strong>
                            {childName} · {timer.title}
                          </strong>
                          <span>
                            {running
                              ? over
                                ? '时间到'
                                : formatRemaining(timerRemainingMs(timer, now))
                              : '已结束'}
                          </span>
                        </div>
                        <p>
                          共 {timer.minutes} 分钟
                          {running ? ' · 进行中' : timer.actionResult === 'ok' ? ' · 已关电视' : ''}
                        </p>
                      </div>
                      {running ? (
                        <button
                          type="button"
                          className="btn btn-ghost small"
                          onClick={() => actions.stopTimer(timer.id)}
                        >
                          结束
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-secondary small"
                          onClick={() => actions.ackTimer(timer.id)}
                        >
                          知道啦
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )}

        {tab === 'assistant' && <AssistantPanel />}

        {tab === 'relay' && <RelayServicePage />}
        {tab === 'txlog' && <ParentTxLogTab />}

        {tab === 'settings' && (
          <ParentSettingsTab
            activeSettingsGroup={activeSettingsGroup}
            addHoliday={addHoliday}
            addReminderTime={addReminderTime}
            addTvTime={addTvTime}
            appUpdate={appUpdate}
            appUpdateActionError={appUpdateActionError}
            appUpdateBusy={appUpdateBusy}
            appUpdatePercent={appUpdatePercent}
            authorizeTvCast={authorizeTvCast}
            changeMiDevice={changeMiDevice}
            checkin={checkin}
            display={display}
            epicSettings={epicSettings}
            filterMiScenes={filterMiScenes}
            gpuPreference={gpuPreference}
            holidayDraft={holidayDraft}
            jumpToSetting={jumpToSetting}
            loginMi={loginMi}
            logoutMi={logoutMi}
            mi={mi}
            miAllDevices={miAllDevices}
            miBusy={miBusy}
            miDevices={miDevices}
            miScenes={miScenes}
            miScenesBusy={miScenesBusy}
            miState={miState}
            miStatusClass={miStatusClass}
            miStatusText={miStatusText}
            onPreviewDisplay={onPreviewDisplay}
            openTvCastPreview={openTvCastPreview}
            pinDraft={pinDraft}
            powerOffSceneQuery={powerOffSceneQuery}
            powerOnSceneQuery={powerOnSceneQuery}
            redeem={redeem}
            refreshAllDevices={refreshAllDevices}
            refreshMiDevices={refreshMiDevices}
            refreshMiScenes={refreshMiScenes}
            reminderDraft={reminderDraft}
            removeHoliday={removeHoliday}
            removeReminderTime={removeReminderTime}
            removeTvTime={removeTvTime}
            repairSettings={repairSettings}
            runAppUpdate={runAppUpdate}
            savePin={savePin}
            saveSprout={saveSprout}
            scanTvCast={scanTvCast}
            selectTvCastDevice={selectTvCastDevice}
            setAppUpdateNotesOpen={setAppUpdateNotesOpen}
            setChangelogOpen={setChangelogOpen}
            setHolidayDraft={setHolidayDraft}
            setPinDraft={setPinDraft}
            setPowerOffSceneQuery={setPowerOffSceneQuery}
            setPowerOnSceneQuery={setPowerOnSceneQuery}
            setReminderDraft={setReminderDraft}
            setSettingHighlight={setSettingHighlight}
            setSettingsGroup={setSettingsGroup}
            setSettingsQuery={setSettingsQuery}
            setTab={setTab}
            settingsGroup={settingsGroup}
            settingsGroupActive={settingsGroupActive}
            settingsMatches={settingsMatches}
            settingsQuery={settingsQuery}
            setTvSetupOpen={setTvSetupOpen}
            setTvTimeDraft={setTvTimeDraft}
            sprout={sprout}
            startTvCast={startTvCast}
            stopTvCast={stopTvCast}
            testMiScene={testMiScene}
            testMiSpeak={testMiSpeak}
            testTvCast={testTvCast}
            timerSettings={timerSettings}
            toggleAutoLaunch={toggleAutoLaunch}
            toggleGpuAcceleration={toggleGpuAcceleration}
            tvCandidates={tvCandidates}
            tvCast={tvCast}
            tvCastBusy={tvCastBusy}
            tvCastDevices={tvCastDevices}
            tvCastFirewall={tvCastFirewall}
            tvCastPreviewBusy={tvCastPreviewBusy}
            tvCastScanning={tvCastScanning}
            tvCastState={tvCastState}
            tvTimeDraft={tvTimeDraft}
            updatePushSlot={updatePushSlot}
            updateWeekendPush={updateWeekendPush}
            weekendPush={weekendPush}
          />
        )}
          </div>
        </div>
      </main>

      {workDraft && (
        <WorkCheckinModal
          activity={workDraft}
          date={date}
          by="parent"
          onClose={() => setWorkDraft(null)}
        />
      )}

      {tvSetupOpen && <TvSetupWizard onClose={() => setTvSetupOpen(false)} />}

      {changelogOpen && (
        <Modal title="更新日志" onClose={() => setChangelogOpen(false)}>
          <ul className="changelog-list">
            {CHANGELOG.map((release) => (
              <li key={release.version} className="changelog-release">
                <div className="changelog-head">
                  <strong>v{release.version}</strong>
                  {release.version === packageInfo.version && (
                    <span className="settings-badge">当前版本</span>
                  )}
                  <span className="changelog-date">{release.date}</span>
                </div>
                <ul className="changelog-items">
                  {release.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </Modal>
      )}

      {appUpdateNotesOpen && appUpdate && (
        <Modal title={`v${appUpdate.latestVersion} 发行说明`} onClose={() => setAppUpdateNotesOpen(false)}>
          <div className="app-update-release-notes">{appUpdate.notes}</div>
        </Modal>
      )}

      {childDraft && (
        <Modal
          title={childDraft.id ? '编辑孩子档案' : '添加孩子'}
          onClose={() => setChildDraft(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setChildDraft(null)}>
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void saveChildDraft()}>
                保存
              </button>
            </>
          }
        >
          <div className="form-field">
            <label>小名</label>
            <input
              value={childDraft.name}
              maxLength={10}
              onChange={(e) => setChildDraft({ ...childDraft, name: e.target.value })}
              placeholder="例如：小星"
              autoFocus
            />
          </div>
          <div className="form-row">
            <div className="form-field">
              <label>年级</label>
              <select
                value={childDraft.grade ?? ''}
                onChange={(e) =>
                  setChildDraft({
                    ...childDraft,
                    grade: e.target.value
                      ? (Number(e.target.value) as NonNullable<Child['grade']>)
                      : undefined
                  })
                }
              >
                <option value="">还没填</option>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((value) => (
                  <option key={value} value={value}>
                    {CHILD_GRADE_LABELS[value as NonNullable<Child['grade']>]}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>生日（可选）</label>
              <input
                type="date"
                value={childDraft.birthday ?? ''}
                max={todayKey()}
                onChange={(e) => setChildDraft({ ...childDraft, birthday: e.target.value || undefined })}
              />
            </div>
          </div>
          <p className="form-hint">
            填好后，学习板块会自动匹配学科；没有填年级时按生日推算所在的学段
          </p>
          <div className="form-field">
            <label>各端展示</label>
            <div className="channel-pick">
              {CHILD_CHANNELS.map((item) => {
                const on = resolveChannels(childDraft.channels)[item.key]
                return (
                  <label key={item.key} className={`channel-option ${on ? 'on' : ''}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={(event) =>
                        setChildDraft({
                          ...childDraft,
                          channels: {
                            ...resolveChannels(childDraft.channels),
                            [item.key]: event.target.checked
                          }
                        })
                      }
                    />
                    <span>{item.label}</span>
                  </label>
                )
              })}
            </div>
            <p className="form-hint">
              默认全部勾选；取消后该端就不再出现这个孩子，历史打卡和勋章都保留，随时可以再勾回来
            </p>
          </div>
          <div className="form-field">
            <label>照片（可选）</label>
            <div className="child-photo-edit">
              <span className={`child-photo-preview tone-${childDraft.color}`}>
                {childDraft.photo ? (
                  <img src={childPhotoSrc(childDraft.photo)} alt="孩子照片预览" />
                ) : (
                  <span>{childDraft.avatar}</span>
                )}
              </span>
              <div className="child-photo-actions">
                <label className="btn btn-secondary small">
                  上传照片
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ''
                      if (file) void handleChildPhotoFile(file)
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-secondary small"
                  onClick={() => setPhotoCameraOpen(true)}
                >
                  📷 摄像头拍照
                </button>
                {childDraft.photo && (
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    onClick={() => setChildDraft({ ...childDraft, photo: undefined })}
                  >
                    移除
                  </button>
                )}
              </div>
            </div>
            <p className="form-hint">照片只保存在这台设备上，设置后会作为孩子头像</p>
          </div>
          <div className="form-field">
            <label>头像</label>
            <div className="avatar-pick">
              {AVATARS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`avatar-option ${childDraft.avatar === item ? 'active' : ''}`}
                  onClick={() => setChildDraft({ ...childDraft, avatar: item })}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
          <div className="form-field">
            <label>颜色</label>
            <div className="color-pick">
              {AVATAR_COLORS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`color-option tone-${item} ${childDraft.color === item ? 'active' : ''}`}
                  onClick={() => setChildDraft({ ...childDraft, color: item })}
                  aria-label={item}
                />
              ))}
            </div>
          </div>
        </Modal>
      )}

      {photoCameraOpen && (
        <CameraCapture
          title="给孩子拍照"
          hint="让孩子正对镜头，光线亮一点，拍清楚再保存"
          enhance="photo"
          onClose={() => setPhotoCameraOpen(false)}
          onCapture={async (image) => {
            const framed = await framePortrait(image)
            setChildDraft((draft) => (draft ? { ...draft, photo: framed.dataUrl } : draft))
            setPhotoCameraOpen(false)
          }}
        />
      )}

      {activityDraft && (
        <Modal
          title={activityDraft.id ? '编辑打卡项目' : '添加打卡项目'}
          onClose={() => setActivityDraft(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setActivityDraft(null)}>
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary"
                data-testid="activity-save"
                onClick={saveActivityDraft}
              >
                保存
              </button>
            </>
          }
        >
          <div className="form-field">
            <label>项目名称</label>
            <input
              value={activityDraft.name}
              maxLength={12}
              onChange={(e) => setActivityDraft({ ...activityDraft, name: e.target.value })}
              placeholder="例如：亲子阅读"
              autoFocus
            />
          </div>
          <div className="form-field">
            <label>打卡类型</label>
            <select
              value={activityDraft.type}
              onChange={(e) => {
                const type = e.target.value as ActivityType
                setActivityDraft({
                  ...activityDraft,
                  type,
                  group: type === 'work' ? activityDraft.group ?? 'code' : undefined,
                  category:
                    type === 'work'
                      ? 'create'
                      : activityDraft.category === 'create'
                        ? 'reading'
                        : activityDraft.category
                })
              }}
            >
              <option value="behavior">行为型 · 完成即打卡</option>
              <option value="work">作品型 · 写一句记录，可配作品截图</option>
            </select>
          </div>
          {activityDraft.type === 'work' && (
            <div className="form-field">
              <label>作品方向</label>
              <select
                value={activityDraft.group ?? 'code'}
                onChange={(e) =>
                  setActivityDraft({ ...activityDraft, group: e.target.value as WorkGroup })
                }
              >
                {WORK_GROUP_ORDER.map((group) => (
                  <option key={group} value={group}>
                    {WORK_GROUPS[group].emoji} {WORK_GROUPS[group].label}
                  </option>
                ))}
              </select>
            </div>
          )}
          <p className="form-hint activity-type-hint">
            {activityDraft.type === 'work'
              ? '作品型打卡需要填写“今天做了什么”，图片可选（最多 3 张）；不计入屏幕时间，也不与屏幕时间券扣减相关。'
              : '行为型打卡点一下卡片即可完成，适合阅读、运动、习惯、家务和才艺练习。'}
          </p>
          <div className="form-row">
            <div className="form-field">
              <label>分类</label>
              <select
                value={activityDraft.category}
                onChange={(e) =>
                  setActivityDraft({ ...activityDraft, category: e.target.value as Category })
                }
              >
                {Object.entries(CATEGORIES).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value.emoji} {value.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>每周目标次数</label>
              <input
                type="number"
                min={1}
                max={21}
                value={activityDraft.weeklyGoal}
                onChange={(e) => setActivityDraft({ ...activityDraft, weeklyGoal: Number(e.target.value) })}
              />
            </div>
          </div>
          {data.children.length > 1 && (
            <div className="form-field">
              <label>适用孩子</label>
              <div className="scope-chips">
                {data.children.map((child) => {
                  const picked = activityDraft.childIds ?? []
                  const on = picked.length === 0 || picked.includes(child.id)
                  return (
                    <button
                      key={child.id}
                      type="button"
                      aria-pressed={on}
                      data-testid={`activity-scope-${child.id}`}
                      className={`scope-chip ${on ? 'active' : ''}`}
                      onClick={() => {
                        const all = data.children.map((item) => item.id)
                        // 空数组代表全家共用，点一下先展开成全家再摘掉这个孩子
                        const base = picked.length === 0 ? all : picked
                        const next = base.includes(child.id)
                          ? base.filter((id) => id !== child.id)
                          : [...base, child.id]
                        setActivityDraft({
                          ...activityDraft,
                          childIds: normalizeActivityChildIds(next, all)
                        })
                      }}
                    >
                      {child.avatar} {child.name}
                    </button>
                  )
                })}
              </div>
              <p className="form-hint">
                {activityDraft.childIds?.length
                  ? `只对 ${activityChildScopeText(activityDraft, (id) => data.children.find((c) => c.id === id)?.name).replace('只给 ', '')} 生效，别的孩子看不到这一项`
                  : '默认全家共用；只给某个孩子做，就把其他孩子的圆点取消'}
              </p>
            </div>
          )}
          <div className="form-field">
            <label>图标</label>
            <div className="icon-picker">
              <input
                className="emoji-input icon-preview"
                value={activityDraft.emoji}
                maxLength={4}
                aria-label="当前图标"
                onChange={(e) => setActivityDraft({ ...activityDraft, emoji: e.target.value })}
              />
              <div className="emoji-row">
                {ACTIVITY_EMOJIS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`emoji-chip ${activityDraft.emoji === item ? 'active' : ''}`}
                    onClick={() => setActivityDraft({ ...activityDraft, emoji: item })}
                  >
                    {item}
                  </button>
                ))}
              </div>
              {/* 方块大陆主题下孩子端会用这组像素图标；不选就继续用上面的 emoji */}
              <p className="icon-picker-hint">
                方块大陆主题下的像素图标（可选，不选则用上面的表情）
              </p>
              <div className="emoji-row pixel-icon-row">
                {ACTIVITY_ICON_OPTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    aria-label={item.label}
                    aria-pressed={activityDraft.icon === item.id}
                    className={`emoji-chip pixel-chip ${activityDraft.icon === item.id ? 'active' : ''}`}
                    onClick={() =>
                      setActivityDraft({
                        ...activityDraft,
                        icon: activityDraft.icon === item.id ? undefined : item.id
                      })
                    }
                  >
                    <PixelIcon name={item.id} size={24} />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <label className={`required-toggle ${activityDraft.required ? 'on' : ''}`}>
            <span className="required-toggle-text">
              <strong>必打卡</strong>
              <em>未完成自动扣减勋章</em>
            </span>
            <input
              type="checkbox"
              data-testid="activity-required"
              checked={Boolean(activityDraft.required)}
              onChange={(e) =>
                setActivityDraft({
                  ...activityDraft,
                  required: e.target.checked,
                  requiredDays: e.target.checked ? activityDraft.requiredDays ?? 'everyday' : undefined,
                  penalty: e.target.checked ? activityDraft.penalty ?? 1 : undefined
                })
              }
            />
          </label>
          {activityDraft.required && (
            <div className="form-row">
              <div className="form-field">
                <label>必打卡日</label>
                <select
                  data-testid="activity-required-days"
                  value={activityDraft.requiredDays ?? 'everyday'}
                  onChange={(e) =>
                    setActivityDraft({
                      ...activityDraft,
                      requiredDays: e.target.value as Activity['requiredDays']
                    })
                  }
                >
                  {Object.entries(REQUIRED_DAY_LABEL).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label>每次扣减勋章</label>
                <input
                  type="number"
                  data-testid="activity-penalty"
                  min={1}
                  max={99}
                  value={activityDraft.penalty ?? 1}
                  onChange={(e) =>
                    setActivityDraft({ ...activityDraft, penalty: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          )}
          {activityDraft.required && (
            <p className="form-hint">
              必打卡从今天开始生效，漏打会在第二天自动扣减勋章，余额可以为负；家长补记当天打卡会自动退回。
            </p>
          )}
        </Modal>
      )}

      {habitTemplateOpen && (
        <Modal
          title="生活自理与作息模板"
          wide
          onClose={() => setHabitTemplateOpen(false)}
          footer={
            <>
              <span className="common-goal-count" data-testid="habit-template-count">
                已选 {habitTemplatePicked.length} 项
              </span>
              <button type="button" className="btn btn-ghost" onClick={() => setHabitTemplateOpen(false)}>
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary"
                data-testid="habit-template-confirm"
                disabled={habitTemplatePicked.length === 0}
                onClick={confirmHabitTemplate}
              >
                一键添加已选 {habitTemplatePicked.length} 项
              </button>
            </>
          }
        >
          <div data-testid="habit-template-modal">
            <p className="form-hint">
              适合小学中高年级；所有孩子共用项目，每个孩子的打卡和勋章进度分别累计。
            </p>
            <p className="form-hint">
              只添加打卡庆祝和进阶勋章，不添加任何奖励兑换项。勋章按累计次数升级，漏打不会清零；满级后可在「勋章规则」开启新一轮。
            </p>
            {HABIT_TEMPLATE_GROUPS.map((group) => (
              <section key={group.key} className="common-goal-group" data-testid={`habit-template-group-${group.key}`}>
                <div className="common-goal-group-head">
                  <strong>{group.label}</strong>
                  <span className="common-goal-meta">{group.defaultSelected ? '基础 · 默认勾选' : '扩展 · 按需勾选'}</span>
                </div>
                <div className="common-goal-list">
                  {group.items.map((item) => {
                    const picked = habitTemplatePicked.includes(item.key)
                    return (
                      <label key={item.key} className={`common-goal-item ${picked ? 'picked' : ''}`}>
                        <input
                          type="checkbox"
                          data-testid={`habit-template-item-${item.key}`}
                          checked={picked}
                          onChange={() => toggleHabitTemplateItem(item.key)}
                        />
                        <span className="common-goal-emoji">{item.activity.emoji}</span>
                        <span className="common-goal-body">
                          <strong>{item.activity.name}</strong>
                          <span>{item.criterion}</span>
                          <span>
                            {item.badge.name} · 铜 / 银 / 金 / 彩：{item.badge.levels?.join(' / ')} 次（累计）
                          </span>
                        </span>
                        <span className="common-goal-meta">每周 {item.activity.weeklyGoal} 次</span>
                      </label>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        </Modal>
      )}

      {commonOpen && (
        <Modal
          title="新建常用目标"
          wide
          onClose={() => setCommonOpen(false)}
          footer={
            <>
              <span className="common-goal-count">已选 {commonPicked.length} 个</span>
              <button type="button" className="btn btn-ghost" onClick={() => setCommonOpen(false)}>
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={commonPicked.length === 0}
                onClick={confirmCommonGoals}
              >
                确认添加
              </button>
            </>
          }
        >
          <p className="form-hint">
            给「{activeChild.name}」挑几个适合的目标，可以单个勾选，也可以按学段批量勾选；创建后还能继续调整起止日期和细节。
          </p>
          {COMMON_GOAL_GROUPS.map((group) => {
            const selectable = selectableCommonGoals(group, existingGoalNames)
            const allPicked =
              selectable.length > 0 && selectable.every((goal) => commonPicked.includes(goal.id))
            return (
              <section key={group.key} className="common-goal-group">
                <div className="common-goal-group-head">
                  <strong>{group.label}</strong>
                  {selectable.length > 0 && (
                    <label className="check-line compact">
                      <input type="checkbox" checked={allPicked} onChange={() => toggleCommonGroup(group)} />
                      本组全选
                    </label>
                  )}
                </div>
                <div className="common-goal-list">
                  {group.goals.map((goal) => {
                    const added = isCommonGoalAdded(goal, existingGoalNames)
                    const picked = commonPicked.includes(goal.id)
                    return (
                      <label
                        key={goal.id}
                        className={`common-goal-item ${added ? 'added' : ''} ${picked ? 'picked' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={added || picked}
                          disabled={added}
                          onChange={() => toggleCommonGoal(goal.id)}
                        />
                        <span className="common-goal-emoji">{CATEGORIES[goal.category].emoji}</span>
                        <span className="common-goal-body">
                          <strong>{goal.name}</strong>
                          <span>{goal.description}</span>
                        </span>
                        <span className="common-goal-meta">
                          {added ? '已添加' : `${goal.target} ${goal.unit} · ${goal.days} 天`}
                        </span>
                      </label>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </Modal>
      )}

      {goalDraft && (
        <Modal
          title={goalDraft.id ? '编辑目标' : '新建目标'}
          wide
          onClose={() => setGoalDraft(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setGoalDraft(null)}>
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={saveGoalDraft}>
                保存
              </button>
            </>
          }
        >
          <div className="form-field">
            <label>目标名称</label>
            <input
              value={goalDraft.name}
              maxLength={16}
              onChange={(e) => setGoalDraft({ ...goalDraft, name: e.target.value })}
              placeholder="例如：读完 3 本绘本"
              autoFocus
            />
          </div>

          <div className="form-field">
            <label>一句描述（可选）</label>
            <input
              value={goalDraft.description ?? ''}
              maxLength={40}
              onChange={(e) => setGoalDraft({ ...goalDraft, description: e.target.value })}
              placeholder="例如：每天读一点点，读完一本就前进一步"
            />
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>所属分类</label>
              <select
                value={goalDraft.category}
                onChange={(e) => setGoalDraft({ ...goalDraft, category: e.target.value as Category })}
              >
                {Object.entries(CATEGORIES).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value.emoji} {value.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label>目标总量</label>
              <input
                type="number"
                min={1}
                max={999}
                value={goalDraft.target}
                onChange={(e) => setGoalDraft({ ...goalDraft, target: Number(e.target.value) })}
              />
            </div>
            <div className="form-field small-field">
              <label>单位</label>
              <input
                value={goalDraft.unit}
                maxLength={4}
                onChange={(e) => setGoalDraft({ ...goalDraft, unit: e.target.value })}
                placeholder="本 / 次 / 项"
              />
            </div>
            <div className="form-field">
              <label>当前进度</label>
              <input
                type="number"
                min={0}
                max={goalDraft.target}
                value={goalDraft.progress}
                onChange={(e) => setGoalDraft({ ...goalDraft, progress: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>开始日期</label>
              <input
                type="date"
                value={goalDraft.startDate}
                onChange={(e) => setGoalDraft({ ...goalDraft, startDate: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label>结束日期</label>
              <input
                type="date"
                value={goalDraft.endDate}
                onChange={(e) => setGoalDraft({ ...goalDraft, endDate: e.target.value })}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>绑定打卡项目（自动累计）</label>
              <select
                value={goalDraft.boundActivityId ?? ''}
                onChange={(e) => setGoalDraft({ ...goalDraft, boundActivityId: e.target.value || undefined })}
              >
                <option value="">不绑定，手动推进</option>
                {activities.map((activity) => (
                  <option key={activity.id} value={activity.id}>
                    {activity.emoji} {activity.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field small-field">
              <label>每次打卡加</label>
              <input
                type="number"
                min={1}
                max={99}
                disabled={!goalDraft.boundActivityId}
                value={goalDraft.stepPerCheckin ?? 1}
                onChange={(e) => setGoalDraft({ ...goalDraft, stepPerCheckin: Number(e.target.value) })}
              />
            </div>
          </div>
          <p className="form-hint">
            绑定后，这个项目的每一次打卡（孩子打卡或家长补记）都会自动加进度，原来的打卡记录不需要改动。
          </p>

          <div className="form-field">
            <label>里程碑（可选）</label>
            <div className="milestone-list">
              {(goalDraft.milestones ?? []).map((item, index) => (
                <div key={item.id} className="milestone-row">
                  <input
                    value={item.title}
                    maxLength={16}
                    placeholder={`第 ${index + 1} 站，例如：读完第一本`}
                    onChange={(e) => updateMilestone(item.id, { title: e.target.value })}
                  />
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, goalDraft.target)}
                    value={item.at}
                    onChange={(e) => updateMilestone(item.id, { at: Number(e.target.value) })}
                  />
                  <span className="milestone-unit">{goalDraft.unit || '次'}</span>
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    onClick={() => removeMilestone(item.id)}
                    aria-label="删除这个里程碑"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <button type="button" className="btn btn-secondary small" onClick={addMilestone}>
              + 添加里程碑
            </button>
          </div>

          <label className="check-line">
            <input
              type="checkbox"
              checked={goalBadgeOn}
              onChange={(e) => {
                setGoalBadgeOn(e.target.checked)
                if (e.target.checked && !goalBadgeName) setGoalBadgeName(`${goalDraft.name || '目标'}达成`)
              }}
            />
            完成后发一枚专属勋章
          </label>

          {goalBadgeOn && (
            <div className="form-row">
              <div className="form-field">
                <label>勋章名称</label>
                <input
                  value={goalBadgeName}
                  maxLength={10}
                  onChange={(e) => setGoalBadgeName(e.target.value)}
                  placeholder="例如：绘本读完啦"
                />
              </div>
              <div className="form-field small-field">
                <label>图标</label>
                <input
                  className="emoji-input"
                  value={goalBadgeEmoji}
                  maxLength={4}
                  onChange={(e) => setGoalBadgeEmoji(e.target.value)}
                />
              </div>
            </div>
          )}

          <p className="form-hint">
            目标不会自动完成：进度满格后会提示，需要孩子或家长确认才标记完成并颁发勋章。放弃目标需要家长确认。
          </p>
        </Modal>
      )}

      {ruleDraft && (
        <Modal
          title={ruleDraft.id ? '编辑勋章规则' : '添加勋章规则'}
          wide
          onClose={() => setRuleDraft(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setRuleDraft(null)}>
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={saveRuleDraft}>
                保存
              </button>
            </>
          }
        >
          <div className="form-row">
            <div className="form-field">
              <label>勋章名称</label>
              <input
                value={ruleDraft.name}
                maxLength={10}
                onChange={(e) => setRuleDraft({ ...ruleDraft, name: e.target.value })}
                placeholder="例如：阅读家"
                autoFocus
              />
            </div>
            <div className="form-field small-field">
              <label>图标</label>
              <input
                className="emoji-input"
                value={ruleDraft.emoji}
                maxLength={4}
                onChange={(e) => setRuleDraft({ ...ruleDraft, emoji: e.target.value })}
              />
            </div>
          </div>

          <div className="form-field">
            <label>给孩子的说明</label>
            <input
              value={ruleDraft.description}
              maxLength={30}
              onChange={(e) => setRuleDraft({ ...ruleDraft, description: e.target.value })}
              placeholder="例如：连续打卡 7 天"
            />
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>规则类型</label>
              <select
                value={ruleDraft.type}
                onChange={(e) => {
                  const type = e.target.value as RuleType
                  const repeatSupported = ['total', 'activity', 'workTotal', 'workGroup', 'fullWeek', 'weeklyGoals', 'ledgerCount'].includes(type)
                  setRuleDraft({
                    ...ruleDraft,
                    type,
                    repeat: repeatSupported ? ruleDraft.repeat : undefined,
                    activityId: type === 'activity' ? (ruleDraft.activityId ?? activities[0]?.id) : undefined,
                    group: type === 'workGroup' ? ruleDraft.group ?? 'art' : undefined
                  })
                }}
              >
                {RULE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {RULE_TYPE_LABEL[type]}
                  </option>
                ))}
                {ruleDraft.type === 'goalDone' && (
                  <option value="goalDone">{RULE_TYPE_LABEL.goalDone}</option>
                )}
              </select>
              {ruleDraft.type === 'goalDone' && (
                <span className="form-hint">专属勋章，由目标卡片自动生成，绑定目标不可在这里更换。</span>
              )}
            </div>
            <div className="form-field">
              <label>
                {ruleDraft.type === 'workWeeks'
                  ? '连续周数'
                  : ruleDraft.type === 'ledgerStreak'
                    ? '连续天数'
                    : ruleDraft.type === 'ledgerCount'
                      ? '累计笔数'
                      : '达成数量 / 次数'}
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={ruleDraft.threshold}
                disabled={Boolean(ruleLevels.trim())}
                onChange={(e) => setRuleDraft({ ...ruleDraft, threshold: Number(e.target.value) })}
              />
              {ruleLevels.trim() && <span className="form-hint">已按等级阈值的第一级计算</span>}
            </div>
            <div className="form-field">
              <label>勋章等级</label>
              <select
                value={ruleDraft.tier}
                onChange={(e) => setRuleDraft({ ...ruleDraft, tier: e.target.value as BadgeTier })}
              >
                {TIERS.map((tier) => (
                  <option key={tier.key} value={tier.key}>
                    {tier.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label>重复周期</label>
              <select
                value={ruleDraft.repeat ?? ''}
                disabled={!ruleRepeatSupported}
                onChange={(e) => {
                  const repeat =
                    e.target.value === 'weekly' || e.target.value === 'monthly'
                      ? (e.target.value as 'weekly' | 'monthly')
                      : undefined
                  setRuleDraft({ ...ruleDraft, repeat })
                  if (repeat) setRuleLevels('')
                }}
              >
                <option value="">一次性</option>
                <option value="weekly">每周重复</option>
                <option value="monthly">每月重复</option>
              </select>
              <span className="form-hint">
                {ruleRepeatSupported ? '每周/每月达标后可重复获得' : '该类型仅支持一次性勋章'}
              </span>
            </div>
            <div className="form-field">
              <label>等级阈值（可选）</label>
              <input
                value={ruleLevels}
                disabled={Boolean(ruleDraft.repeat)}
                onChange={(e) => setRuleLevels(e.target.value)}
                placeholder="例如：10, 30, 60"
              />
              <span className="form-hint">
                {ruleDraft.repeat ? '周期勋章不支持等级晋升' : '最多 4 级，从小到大用逗号分隔'}
              </span>
            </div>
            <div className="form-field">
              <label>每次获得价值</label>
              <span className="form-value">🏅 {TIER_MEDALS[ruleDraft.tier]} 枚</span>
            </div>
          </div>

          {ruleDraft.type === 'workGroup' && (
            <div className="form-field">
              <label>作品方向</label>
              <select
                value={ruleDraft.group ?? 'art'}
                onChange={(e) => setRuleDraft({ ...ruleDraft, group: e.target.value as WorkGroup })}
              >
                {WORK_GROUP_ORDER.map((group) => (
                  <option key={group} value={group}>
                    {WORK_GROUPS[group].emoji} {WORK_GROUPS[group].label}
                  </option>
                ))}
              </select>
              <p className="form-hint">作品总数勋章（累计作品）会把编程、AI、艺术合并统计。</p>
            </div>
          )}

          {ruleDraft.type === 'activity' && (
            <div className="form-field">
              <label>关联项目</label>
              <select
                value={ruleDraft.activityId ?? ''}
                onChange={(e) => setRuleDraft({ ...ruleDraft, activityId: e.target.value })}
              >
                {data.activities
                  .filter((activity) => !activity.archived || activity.id === ruleDraft.activityId)
                  .map((activity) => (
                    <option key={activity.id} value={activity.id}>
                      {activity.emoji} {activity.name}
                      {activity.archived ? '（已删除，仅保留历史）' : ''}
                    </option>
                  ))}
              </select>
            </div>
          )}

          <p className="form-hint">保存后，所有已达成条件的孩子会自动获得这枚勋章。</p>
        </Modal>
      )}

      {ledgerOpen && (
        <LedgerEntryModal by="parent" onClose={() => setLedgerOpen(false)} />
      )}

      {templateOpen && (
        <Modal
          title="套用勋章模板"
          wide
          onClose={() => setTemplateOpen(false)}
          footer={
            <button type="button" className="btn btn-ghost" onClick={() => setTemplateOpen(false)}>
              关闭
            </button>
          }
        >
          <p className="form-hint">套用时会自动跳过已经存在的规则，不会重复添加。</p>
          <div className="template-list">
            {BADGE_TEMPLATES.map((template) => {
              const addCount = template.rules.filter(
                (rule) => !data.rules.some((item) => item.id === rule.id)
              ).length
              return (
                <div key={template.id} className="template-card">
                  <div className="template-head">
                    <span className="template-emoji">{template.emoji}</span>
                    <div>
                      <strong>{template.name}</strong>
                      <p>{template.description}</p>
                    </div>
                  </div>
                  <ul className="template-rules">
                    {template.rules.map((rule) => (
                      <li key={rule.id}>
                        <span>{rule.emoji}</span>
                        <span>{rule.name}</span>
                        <em>
                          {rule.levels && rule.levels.length > 1
                            ? `Lv.1–${rule.levels.length}`
                            : rule.repeat
                              ? REPEAT_LABEL[rule.repeat]
                              : '一次性'}
                        </em>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className="btn btn-primary small"
                    disabled={addCount === 0}
                    onClick={() => applyTemplate(template)}
                  >
                    {addCount === 0 ? '已全部添加' : `添加 ${addCount} 条`}
                  </button>
                </div>
              )
            })}
          </div>
        </Modal>
      )}

      {rewardDraft && (
        <Modal
          title={rewardDraft.id ? '编辑奖励' : '添加奖励'}
          onClose={() => setRewardDraft(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setRewardDraft(null)}>
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={saveRewardDraft}>
                保存
              </button>
            </>
          }
        >
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="reward-name">奖励名称</label>
              <input
                id="reward-name"
                value={rewardDraft.name}
                maxLength={12}
                onChange={(e) => setRewardDraft({ ...rewardDraft, name: e.target.value })}
                placeholder="例如：看电视 / 看一场电影"
                autoFocus
              />
            </div>
            <div className="form-field small-field">
              <label htmlFor="reward-emoji">图标</label>
              <input
                id="reward-emoji"
                className="emoji-input"
                value={rewardDraft.emoji}
                maxLength={4}
                onChange={(e) => setRewardDraft({ ...rewardDraft, emoji: e.target.value })}
              />
            </div>
          </div>

          <div className="emoji-row">
            {REWARD_EMOJIS.map((item) => (
              <button
                key={item}
                type="button"
                className="emoji-chip"
                onClick={() => setRewardDraft({ ...rewardDraft, emoji: item })}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="reward-type">奖励类型</label>
              <select
                id="reward-type"
                value={rewardDraft.type}
                onChange={(e) => {
                  const type = e.target.value as RewardType
                  if (type === 'game') {
                    const first = GAME_CATALOG[0]
                    setRewardDraft({
                      ...rewardDraft,
                      type,
                      device: undefined,
                      minutes: rewardDraft.minutes || first.defaultMinutes,
                      gameId: rewardDraft.gameId ?? first.id,
                      playMode: rewardDraft.playMode ?? 'time',
                      plays: rewardDraft.plays ?? first.defaultPlays,
                      name: rewardDraft.name.trim() ? rewardDraft.name : `玩 ${first.name}`,
                      emoji: rewardDraft.emoji === '🎁' ? first.emoji : rewardDraft.emoji
                    })
                    return
                  }
                  setRewardDraft({
                    ...rewardDraft,
                    type,
                    device: type === 'screen' ? (rewardDraft.device || '电视') : undefined,
                    minutes: type === 'screen' ? (rewardDraft.minutes || 20) : undefined,
                    gameId: undefined,
                    playMode: undefined,
                    plays: undefined
                  })
                }}
              >
                <option value="item">实物 / 活动奖励</option>
                <option value="screen">屏幕时间</option>
                <option value="game">内置游戏</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="reward-cost">需要勋章</label>
              <input
                id="reward-cost"
                type="number"
                min={1}
                max={99}
                value={rewardDraft.cost}
                onChange={(e) => {
                  const cost = Number(e.target.value)
                  setRewardDraft({ ...rewardDraft, cost, category: rewardCategoryOf(cost) })
                }}
              />
            </div>
            <div className="form-field">
              <label htmlFor="reward-category">分类</label>
              <select
                id="reward-category"
                value={rewardDraft.category ?? rewardCategoryOf(rewardDraft.cost)}
                onChange={(e) =>
                  setRewardDraft({ ...rewardDraft, category: e.target.value as RewardCategory })
                }
              >
                {REWARD_CATEGORY_ORDER.map((key) => (
                  <option key={key} value={key}>
                    {REWARD_CATEGORIES[key].emoji} {REWARD_CATEGORIES[key].label}（{REWARD_CATEGORIES[key].min}
                    {REWARD_CATEGORIES[key].max === Infinity ? '+' : `-${REWARD_CATEGORIES[key].max}`} 枚）
                  </option>
                ))}
              </select>
            </div>
          </div>

          {rewardDraft.type === 'screen' && (
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="reward-device">设备</label>
                <input
                  id="reward-device"
                  value={rewardDraft.device ?? ''}
                  maxLength={8}
                  onChange={(e) => setRewardDraft({ ...rewardDraft, device: e.target.value })}
                  placeholder="例如：电视 / 平板 / 手机"
                />
              </div>
              <div className="form-field">
                <label htmlFor="reward-minutes">单次时长（分钟）</label>
                <input
                  id="reward-minutes"
                  type="number"
                  min={1}
                  max={240}
                  value={rewardDraft.minutes ?? 20}
                  onChange={(e) => setRewardDraft({ ...rewardDraft, minutes: Number(e.target.value) })}
                />
              </div>
            </div>
          )}

          {rewardDraft.type === 'game' && (
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="reward-game">内置游戏</label>
                <select
                  id="reward-game"
                  value={rewardDraft.gameId ?? GAME_CATALOG[0].id}
                  onChange={(e) => {
                    const meta = getGameMeta(e.target.value) ?? GAME_CATALOG[0]
                    setRewardDraft({
                      ...rewardDraft,
                      gameId: meta.id,
                      minutes: meta.defaultMinutes,
                      plays: meta.defaultPlays,
                      name: rewardDraft.name.trim() && rewardDraft.name !== '奖励' ? rewardDraft.name : `玩 ${meta.name}`,
                      emoji: meta.emoji
                    })
                  }}
                >
                  {GAME_CATALOG.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.emoji} {game.name}（{game.ageHint}）
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label htmlFor="reward-play-mode">游玩方式</label>
                <select
                  id="reward-play-mode"
                  value={rewardDraft.playMode ?? 'time'}
                  onChange={(e) =>
                    setRewardDraft({
                      ...rewardDraft,
                      playMode: e.target.value as GamePlayMode
                    })
                  }
                >
                  <option value="time">按时长</option>
                  <option value="rounds">按局数</option>
                </select>
              </div>
              <div className="form-field">
                {rewardDraft.playMode === 'rounds' ? (
                  <>
                    <label htmlFor="reward-game-plays">可玩局数</label>
                    <input
                      id="reward-game-plays"
                      type="number"
                      min={1}
                      max={20}
                      value={rewardDraft.plays ?? 1}
                      onChange={(e) =>
                        setRewardDraft({ ...rewardDraft, plays: Number(e.target.value) })
                      }
                    />
                  </>
                ) : (
                  <>
                    <label htmlFor="reward-game-minutes">单次时长（分钟）</label>
                    <input
                      id="reward-game-minutes"
                      type="number"
                      min={1}
                      max={60}
                      value={rewardDraft.minutes ?? 10}
                      onChange={(e) =>
                        setRewardDraft({ ...rewardDraft, minutes: Number(e.target.value) })
                      }
                    />
                  </>
                )}
              </div>
            </div>
          )}

          <div className="form-block">
            <div className="form-block-head">
              <span className="form-block-icon">
                <Icon name="wallet" size={18} />
              </span>
              <div>
                <strong>总量库存</strong>
                <span>全家一共能兑多少次；终身限量不恢复，每周/每月/每年限量到期自动补满</span>
              </div>
            </div>
            <div className="form-field">
              <label htmlFor="reward-stock-reset">库存限制方式</label>
            <select
              id="reward-stock-reset"
              value={
                rewardDraft.stock === null || rewardDraft.stock === undefined
                  ? 'unlimited'
                  : rewardDraft.stockReset ?? 'lifetime'
              }
              onChange={(e) => {
                const val = e.target.value
                if (val === 'unlimited') {
                  setRewardDraft({
                    ...rewardDraft,
                    stock: null,
                    stockReset: null,
                    stockLimit: null,
                    stockPeriod: null
                  })
                } else if (val === 'lifetime') {
                  setRewardDraft({
                    ...rewardDraft,
                    stock: rewardDraft.stock ?? 1,
                    stockReset: null,
                    stockLimit: null,
                    stockPeriod: null
                  })
                } else {
                  setRewardDraft({
                    ...rewardDraft,
                    stock: rewardDraft.stock ?? 1,
                    stockReset: val as StockReset,
                    stockLimit: rewardDraft.stock ?? 1,
                    stockPeriod: null
                  })
                }
              }}
            >
              <option value="unlimited">不限量</option>
              <option value="lifetime">终身限量</option>
              <option value="weekly">每周限量</option>
              <option value="monthly">每月限量</option>
              <option value="yearly">每年限量</option>
            </select>
          </div>

          {rewardDraft.stock !== null && rewardDraft.stock !== undefined && (
            <div className="form-field">
              <label htmlFor="reward-stock">
                可兑换次数{rewardDraft.stockReset ? `（${STOCK_RESET_LABEL[rewardDraft.stockReset]}）` : ''}
              </label>
              <input
                id="reward-stock"
                type="number"
                min={0}
                max={999}
                value={String(rewardDraft.stock)}
                onChange={(e) => {
                  const n = e.target.value === '' ? 0 : Number(e.target.value)
                  setRewardDraft({
                    ...rewardDraft,
                    stock: n,
                    stockLimit: rewardDraft.stockReset ? n : null
                  })
                }}
                placeholder="例如：1"
              />
            </div>
          )}
          </div>

          <div className="form-block">
            <div className="form-block-head">
              <span className="form-block-icon">📅</span>
              <div>
                <strong>开放时间</strong>
                <span>限定在哪些月份、工作日或节假日开放兑换，不设限则全年全天可兑</span>
              </div>
            </div>
            <div className="form-field">
              <label>可兑换月份</label>
            <div className="chip-row">
              {MONTH_PRESETS.map((preset) => {
                const active =
                  preset.id === 'custom'
                    ? !MONTH_PRESETS.slice(0, 4).some((p) => {
                        const m = rewardDraft.allowedMonths!
                        return (
                          (p.months === null && (m === null || m === undefined)) ||
                          (p.months !== null &&
                            m !== null &&
                            m !== undefined &&
                            m.length === p.months.length &&
                            p.months.every((x) => m.includes(x)))
                        )
                      })
                    : preset.months === null
                      ? rewardDraft.allowedMonths === null || rewardDraft.allowedMonths === undefined
                      : rewardDraft.allowedMonths?.length === preset.months.length &&
                        preset.months.every((m) => rewardDraft.allowedMonths!.includes(m))
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`chip ${active ? 'chip-active' : ''}`}
                    onClick={() =>
                      setRewardDraft({ ...rewardDraft, allowedMonths: preset.months })
                    }
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
            {rewardDraft.allowedMonths &&
              rewardDraft.allowedMonths !== undefined &&
              !MONTH_PRESETS.slice(0, 4).some((p) => {
                const m = rewardDraft.allowedMonths!
                return (
                  p.months !== null &&
                  m.length === p.months.length &&
                  p.months.every((x) => m.includes(x))
                )
              }) && (
                <div className="chip-row" style={{ marginTop: 6 }}>
                  {MONTH_LABELS.map((label, idx) => {
                    const month = idx + 1
                    const checked = rewardDraft.allowedMonths!.includes(month)
                    return (
                      <button
                        key={month}
                        type="button"
                        className={`chip ${checked ? 'chip-active' : ''}`}
                        onClick={() => {
                          const next = checked
                            ? rewardDraft.allowedMonths!.filter((m) => m !== month)
                            : [...rewardDraft.allowedMonths!, month].sort((a, b) => a - b)
                          setRewardDraft({ ...rewardDraft, allowedMonths: next })
                        }}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
              )}
          </div>

          <div className="form-field">
            <label>可兑换日期</label>
            <div className="chip-row">
              {DAY_PRESETS.map((preset) => {
                const active =
                  preset.days === null
                    ? rewardDraft.allowedDays === null || rewardDraft.allowedDays === undefined
                    : rewardDraft.allowedDays === preset.days
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`chip ${active ? 'chip-active' : ''}`}
                    onClick={() => setRewardDraft({ ...rewardDraft, allowedDays: preset.days })}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
          </div>
          </div>

          <div className="form-block">
            <div className="form-block-head">
              <span className="form-block-icon">🔢</span>
              <div>
                <strong>频次限制</strong>
                <span>按孩子各自、按天、按人限制兑换次数；留空表示不限，撤销兑换会释放额度</span>
              </div>
            </div>
            <div className="chip-row">
              {QUICK_DAY_PRESETS.map((preset) => {
                const active =
                  rewardDraft.weekdayDailyLimit === preset.weekday &&
                  rewardDraft.restDailyLimit === preset.rest
                return (
                  <button
                    key={preset.key}
                    type="button"
                    className={`chip ${active ? 'chip-active' : ''}`}
                    onClick={() =>
                      setRewardDraft({
                        ...rewardDraft,
                        dailyLimit: null,
                        weekdayDailyLimit: preset.weekday,
                        restDailyLimit: preset.rest
                      })
                    }
                  >
                    {preset.label}
                  </button>
                )
              })}
            </div>
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="reward-weekday-daily">学习日每人每日（次 / 天）</label>
                <div className="chip-row">
                  <button
                    type="button"
                    className={`chip ${rewardDraft.weekdayDailyLimit == null ? 'chip-active' : ''}`}
                    onClick={() => setRewardDraft({ ...rewardDraft, weekdayDailyLimit: null })}
                  >
                    不限
                  </button>
                  {LIMIT_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`chip ${rewardDraft.weekdayDailyLimit === n ? 'chip-active' : ''}`}
                      onClick={() =>
                        setRewardDraft({
                          ...rewardDraft,
                          weekdayDailyLimit: rewardDraft.weekdayDailyLimit === n ? null : n
                        })
                      }
                    >
                      {n} 次
                    </button>
                  ))}
                </div>
                <input
                  id="reward-weekday-daily"
                  type="number"
                  min={1}
                  max={999}
                  value={rewardDraft.weekdayDailyLimit ?? ''}
                  onChange={(e) =>
                    setRewardDraft({
                      ...rewardDraft,
                      weekdayDailyLimit: clampLimitCount(e.target.value)
                    })
                  }
                  placeholder="不限"
                />
              </div>

              <div className="form-field">
                <label htmlFor="reward-rest-daily">节假日每人每日（次 / 天）</label>
                <div className="chip-row">
                  <button
                    type="button"
                    className={`chip ${rewardDraft.restDailyLimit == null ? 'chip-active' : ''}`}
                    onClick={() => setRewardDraft({ ...rewardDraft, restDailyLimit: null })}
                  >
                    不限
                  </button>
                  {LIMIT_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`chip ${rewardDraft.restDailyLimit === n ? 'chip-active' : ''}`}
                      onClick={() =>
                        setRewardDraft({
                          ...rewardDraft,
                          restDailyLimit: rewardDraft.restDailyLimit === n ? null : n
                        })
                      }
                    >
                      {n} 次
                    </button>
                  ))}
                </div>
                <input
                  id="reward-rest-daily"
                  type="number"
                  min={1}
                  max={999}
                  value={rewardDraft.restDailyLimit ?? ''}
                  onChange={(e) =>
                    setRewardDraft({
                      ...rewardDraft,
                      restDailyLimit: clampLimitCount(e.target.value)
                    })
                  }
                  placeholder="不限"
                />
              </div>

              <div className="form-field">
                <label htmlFor="reward-per-child-limit">每人累计上限（次）</label>
                <div className="chip-row">
                  <button
                    type="button"
                    className={`chip ${rewardDraft.perChildLimit == null ? 'chip-active' : ''}`}
                    onClick={() => setRewardDraft({ ...rewardDraft, perChildLimit: null })}
                  >
                    不限
                  </button>
                  {LIMIT_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`chip ${rewardDraft.perChildLimit === n ? 'chip-active' : ''}`}
                      onClick={() =>
                        setRewardDraft({
                          ...rewardDraft,
                          perChildLimit: rewardDraft.perChildLimit === n ? null : n
                        })
                      }
                    >
                      {n} 次
                    </button>
                  ))}
                </div>
                <input
                  id="reward-per-child-limit"
                  type="number"
                  min={1}
                  max={999}
                  value={rewardDraft.perChildLimit ?? ''}
                  onChange={(e) =>
                    setRewardDraft({
                      ...rewardDraft,
                      perChildLimit: clampLimitCount(e.target.value)
                    })
                  }
                  placeholder="不限"
                />
              </div>
            </div>
          </div>

          <p className="form-hint">
            屏幕时间奖励兑换后生成待使用额度券，在兑换记录里核销后才算用完；撤销兑换会自动回补库存与频次额度。
          </p>
        </Modal>
      )}

      {rewardTemplateOpen && (
        <Modal
          title="从模板添加奖励"
          onClose={() => setRewardTemplateOpen(false)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setRewardTemplateOpen(false)}>
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={addRewardsFromTemplates}>
                添加选中（{rewardTemplatePicked.length}）
              </button>
            </>
          }
        >
          <p className="form-hint">勾选常用奖励，一键加入奖励库（已存在的同名奖励会自动跳过）。</p>
          <div className="reward-template-list">
            {REWARD_TEMPLATES.map((tpl) => {
              const checked = rewardTemplatePicked.includes(tpl.id)
              const cat = REWARD_CATEGORIES[tpl.category ?? rewardCategoryOf(tpl.cost)]
              return (
                <label key={tpl.id} className={`reward-template-item ${checked ? 'checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) =>
                      setRewardTemplatePicked((prev) =>
                        e.target.checked ? [...prev, tpl.id] : prev.filter((id) => id !== tpl.id)
                      )
                    }
                  />
                  <span className="manage-emoji">{tpl.emoji}</span>
                  <div className="manage-body">
                    <strong>{tpl.name}</strong>
                    <span>
                      {tpl.type === 'screen'
                        ? `屏幕时间 · ${tpl.device} ${tpl.minutes} 分钟`
                        : tpl.type === 'game'
                          ? gameRewardLabel(tpl)
                          : '实物 / 活动奖励'}{' '}
                      · {tpl.cost} 枚 · {cat.emoji} {cat.label}
                    </span>
                  </div>
                </label>
              )
            })}
          </div>
        </Modal>
      )}

      {tvCastPreviewOpen && (
        <Modal
          title="投屏预览"
          wide
          onClose={() => setTvCastPreviewOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={tvCastPreviewBusy}
                onClick={() => void openTvCastPreview()}
              >
                {tvCastPreviewBusy ? '生成中…' : '刷新预览'}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setTvCastPreviewOpen(false)}
              >
                关闭
              </button>
            </>
          }
        >
          <p className="form-hint">
            这是电视上会看到的画面（4K 分辨率），正在进行的计时会显示在底部，并随刷新间隔更新剩余时间。
          </p>
          {tvCastPreviewBusy && !tvCastPreviewImage ? (
            <div className="tvcast-preview-empty">正在生成预览…</div>
          ) : tvCastPreviewImage ? (
            <img className="tvcast-preview-image" src={tvCastPreviewImage} alt="电视投屏画面预览" />
          ) : (
            <div className="tvcast-preview-empty">暂时无法生成预览，请稍后再试</div>
          )}
        </Modal>
      )}
    </div>
  )
}
