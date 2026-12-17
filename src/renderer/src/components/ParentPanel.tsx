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
import { gameEmoji, gameRewardLabel } from '../lib/games/labels'
import {
  CATEGORIES,
  ACTIVITY_TYPE_LABEL,
  AVATARS,
  deviceEmoji,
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
import ParentReciteRecordings from './ParentReciteRecordings'
import MobileInstallCard from './MobileInstallCard'
import MobileDevicePreview from './MobileDevicePreview'
import BackupCard from './BackupCard'
import { addDays, dateKey, formatCN, monthKey, pad2, timeLabel, todayKey, uid, weekdayCN, weekdayShort } from '../lib/date'
import { normalizePenalty } from '../lib/penalties'
import {
  ALLOWANCE_PERIOD_LABEL,
  allowanceStatusOf
} from '../lib/allowance'
import {
  formatMoney,
  formatMoneyCN,
  groupLedgerByDate,
  ledgerEntriesOf,
  ledgerSummary,
  monthSummary,
  parseMoney
} from '../lib/ledger'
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
import { buildGuideSuggestions, type GuideTarget } from '../lib/parentGuide'
import { dailySummaryOf } from '../lib/daily'
import { EPIC_PACKS } from '../lib/epics'
import { epicMedalsEarned, getEnrollment, recordsOf } from '../lib/epics/progress'
import { workImageSrc, prepareImage, persistChildPhoto, childPhotoSrc } from '../lib/image'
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

type PanelTab =
  | 'assistant'
  | 'daily'
  | 'checkin'
  | 'timers'
  | 'devices'
  | 'children'
  | 'growth'
  | 'study'
  | 'activities'
  | 'goals'
  | 'ledger'
  | 'works'
  | 'badges'
  | 'habits'
  | 'rewards'
  | 'medals'
  | 'relay'
  | 'settings'

const TABS: { key: PanelTab; label: string; icon: IconName }[] = [
  { key: 'assistant', label: '小芽助手', icon: 'sprout' },
  { key: 'daily', label: '今日动态', icon: 'news' },
  { key: 'checkin', label: '打卡管理', icon: 'checkCircle' },
  { key: 'timers', label: '计时器', icon: 'timer' },
  { key: 'devices', label: '设备', icon: 'router' },
  { key: 'children', label: '孩子档案', icon: 'child' },
  { key: 'growth', label: '成长档案', icon: 'growth' },
  { key: 'study', label: '学习管理', icon: 'book' },
  { key: 'activities', label: '打卡项目', icon: 'target' },
  { key: 'goals', label: '目标管理', icon: 'flag' },
  { key: 'ledger', label: '记账本', icon: 'wallet' },
  { key: 'works', label: '作品集', icon: 'image' },
  { key: 'badges', label: '勋章规则', icon: 'medal' },
  { key: 'habits', label: '习惯提醒', icon: 'target' },
  { key: 'rewards', label: '奖励库', icon: 'gift' },
  { key: 'medals', label: '勋章调整', icon: 'coin' },
  { key: 'relay', label: '中转服务', icon: 'cloud' },
  { key: 'settings', label: '设置', icon: 'settings' }
]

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
    tabs: ['relay', 'settings']
  }
]

type SettingsGroup = 'basic' | 'checkin' | 'display' | 'tvcast' | 'smart' | 'mobile' | 'epic' | 'about'


const SETTINGS_GROUPS: { key: SettingsGroup; label: string; icon: IconName; desc: string }[] = [
  { key: 'basic', label: '常用与安全', icon: 'lock', desc: '家长 PIN、开机自启与图形加速' },
  { key: 'checkin', label: '打卡与兑换', icon: 'checkCircle', desc: '孩子端可用时段' },
  { key: 'display', label: '成长看板', icon: 'monitor', desc: '自动展示与节假日' },
  { key: 'tvcast', label: '电视投屏', icon: 'tv', desc: 'DLNA 投屏与家庭电视大屏' },
  { key: 'smart', label: '智能家居', icon: 'home', desc: '米家小爱音箱与计时播报' },
  { key: 'mobile', label: '手机与平板', icon: 'phone', desc: '无线安装与界面预览' },
  { key: 'epic', label: '史诗探险', icon: 'compass', desc: '单独重置史诗进度' },
  { key: 'about', label: '数据与关于', icon: 'database', desc: '本地数据与版本信息' }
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

function shiftMonth(month: string, delta: number): string {
  const [year, value] = month.split('-').map(Number)
  const date = new Date(year, value - 1 + delta, 1)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`
}

function monthLabel(month: string): string {
  const [year, value] = month.split('-').map(Number)
  return `${year}年${value}月`
}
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

const TIMER_STATUS_LABEL = {
  running: '进行中',
  finished: '已结束',
  stopped: '已停止'
} as const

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
  const guideSuggestions = guideDismissed
    ? []
    : buildGuideSuggestions(data, activeChild?.id ?? null)
  const existingGoalNames = new Set(childGoals.map((goal) => goal.name))
  const ruleRepeatSupported = Boolean(
    ruleDraft &&
      ['total', 'activity', 'workTotal', 'workGroup', 'fullWeek', 'weeklyGoals', 'ledgerCount'].includes(
        ruleDraft.type
      )
  )

  const childLedger = ledgerEntriesOf(data.ledger ?? [], activeChild.id)
  const ledgerTotal = ledgerSummary(childLedger)
  const ledgerStats = monthSummary(childLedger, ledgerMonth)
  const ledgerGroups = groupLedgerByDate(
    childLedger.filter((entry) => entry.date.slice(0, 7) === ledgerMonth)
  )
  const ledgerBalanceText = `${ledgerTotal.balance < 0 ? '-' : ''}${formatMoneyCN(Math.abs(ledgerTotal.balance))}`
  const allowanceStatus = allowanceStatusOf(data, activeChild.id)

  const saveAllowance = () => {
    const cents = parseMoney(allowanceAmount)
    if (cents === null) {
      actions.showToast('请输入 0.01 ~ 9999.99 之间的零花钱金额')
      return
    }
    actions.saveLedgerAllowance({
      enabled: allowanceEnabled,
      period: allowancePeriod,
      amount: cents,
      requireStreak: allowanceStreak,
      minRecords: allowanceMinRecords
    })
  }

  // 今日动态：按所选日期汇总孩子当天的打卡、作品、目标、勋章、奖励与记账
  const activityById = new Map(data.activities.map((activity) => [activity.id, activity]))
  const {
    checkins: dailyCheckins,
    doneCount: dailyDoneCount,
    totalCount: dailyTotalCount,
    percent: dailyPercent,
    pending: dailyPending,
    works: dailyWorks,
    awards: dailyAwards,
    medals: dailyMedals,
    adjustments: dailyAdjustments,
    goalEvents: dailyGoalEvents,
    completedGoals: dailyCompletedGoals,
    redemptions: dailyRedemptions,
    ledger: dailyLedger,
    timers: dailyTimers,
    epicStages: dailyEpicStages
  } = dailySummaryOf(data, activeChild.id, dailyDate)
  const todayOverview = useMemo(
    () => dailySummaryOf(data, activeChild.id, isoToday),
    [data, activeChild.id, isoToday]
  )
  const activeGoalCount = childGoals.filter((goal) => goal.status === 'active').length
  const currentTab = TABS.find((item) => item.key === tab) ?? TABS[1]
  const currentGroup = TAB_GROUPS.find((group) => group.tabs.includes(tab)) ?? TAB_GROUPS[0]

  // 亲子任务：孩子通关后把这一关讲给家人听，家人在家长空间点亮
  const tellTasks = (data.epicStageRecords ?? [])
    .filter(
      (record) =>
        record.childId === activeChild.id && record.by !== 'parent' && !record.tell?.confirmedAt
    )
    .sort((a, b) => b.at.localeCompare(a.at))
  const tellDoneCount = (data.epicStageRecords ?? []).filter(
    (record) => record.childId === activeChild.id && record.tell?.confirmedAt
  ).length

  // 今日动态总览：把完成度、分类进度、近 7 天节奏和家庭记录放在首屏
  const dailyDoneIds = new Set(dailyCheckins.map((checkin) => checkin.activityId))
  const dailyRemaining = dailyTotalCount - dailyDoneCount
  const dailyCategoryStats = Object.entries(CATEGORIES)
    .map(([key, meta]) => {
      const items = activities.filter((activity) => activity.category === key)
      const done = items.filter((activity) => dailyDoneIds.has(activity.id)).length
      return { key, label: meta.label, emoji: meta.emoji, color: meta.color, total: items.length, done }
    })
    .filter((row) => row.total > 0)
  const dailyRequiredTotal = activities.filter((activity) => activity.required).length
  const dailyRequiredDone = activities.filter(
    (activity) => activity.required && dailyDoneIds.has(activity.id)
  ).length
  const dailyRequiredPending = dailyPending.filter((activity) => activity.required).length
  let dailyStreak = 0
  for (let offset = 0; offset < 60; offset += 1) {
    const day = addDays(dailyDate, -offset)
    const hasRecord = data.checkins.some(
      (checkin) => checkin.childId === activeChild.id && checkin.date === day
    )
    if (!hasRecord) break
    dailyStreak += 1
  }
  const dailyTrend = Array.from({ length: 7 }, (_, index) => addDays(dailyDate, index - 6)).map(
    (day) => {
      const doneSet = new Set(
        data.checkins
          .filter((checkin) => checkin.childId === activeChild.id && checkin.date === day)
          .map((checkin) => checkin.activityId)
      )
      const done = activities.filter((activity) => doneSet.has(activity.id)).length
      const percent = activities.length === 0 ? 0 : Math.round((done / activities.length) * 100)
      return { date: day, done, total: activities.length, percent }
    }
  )
  const dailyTrendAverage = Math.round(
    dailyTrend.reduce((sum, item) => sum + item.percent, 0) / dailyTrend.length
  )
  const dailyLedgerIncome = dailyLedger
    .filter((entry) => entry.direction === 'income')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const dailyLedgerExpense = dailyLedger
    .filter((entry) => entry.direction === 'expense')
    .reduce((sum, entry) => sum + entry.amount, 0)
  const dailyLedgerNet = dailyLedgerIncome - dailyLedgerExpense
  const dailyRedeemSpent = dailyRedemptions.reduce((sum, record) => sum + record.cost, 0)
  const dailyTimerMinutes = dailyTimers.reduce((sum, timer) => sum + timer.minutes, 0)
  const dailyMedalNet =
    dailyMedals + dailyAdjustments.reduce((sum, adjustment) => sum + adjustment.amount, 0)
  const dailyGoalAdvances = dailyGoalEvents.reduce((sum, event) => sum + event.entry.amount, 0)
  const dailyHeroTitle =
    dailyTotalCount === 0
      ? '还没有可打卡项目'
      : dailyRemaining === 0
        ? dailyDate === isoToday
          ? '今天全部完成'
          : '这一天全部完成'
        : dailyDoneCount === 0
          ? dailyDate === isoToday
            ? '今天还没有开始'
            : '这一天还没有开始'
          : `已完成 ${dailyDoneCount} 项，还差 ${dailyRemaining} 项`
  const dailyHeroNote =
    dailyTotalCount === 0
      ? '先在「打卡项目」里添加今天想培养的习惯。'
      : dailyRemaining === 0
        ? `各项都完成了，可以看看${dailyDate === isoToday ? '今天' : '当天'}的勋章和作品。`
        : dailyRequiredPending > 0
          ? `还有 ${dailyRequiredPending} 项必打卡没完成，优先补上更稳妥。`
          : tellTasks.length > 0
            ? `还有 ${tellTasks.length} 个亲子任务等家人点亮。`
            : '从剩余项目里挑一项最容易的先做，节奏就起来了。'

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
  const PUSH_SLOT_META: Record<TvPushSlotKind, { emoji: string; title: string; hint: string }> = {
    morning: { emoji: '☀️', title: '晨间引导', hint: '先完成必达任务，安排阅读与户外运动' },
    afternoon: { emoji: '📚', title: '闯关与学习', hint: '查看史诗关卡进度与待完成作业' },
    evening: { emoji: '🌙', title: '习惯与奖励', hint: '留意刷牙就寝，盘点勋章与可兑换奖励' }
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
    if (!/^\d{4}$/.test(pinDraft)) {
      actions.showToast('PIN 需要是 4 位数字')
      return
    }
    actions.updateSettings({ parentPin: pinDraft })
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
          <section className="panel-section daily-section">
            <div className="panel-section-head">
              <div>
                <h3>
                  今日动态 · {activeChild.avatar} {activeChild.name}
                </h3>
                <p>按日期查看孩子当天的打卡、作品、目标、勋章、奖励、记账与计时情况</p>
              </div>
              <div className="date-nav">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setDailyDate(addDays(dailyDate, -1))}
                  aria-label="前一天"
                >
                  ‹
                </button>
                <input
                  type="date"
                  value={dailyDate}
                  max={isoToday}
                  onChange={(e) => setDailyDate(e.target.value || isoToday)}
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setDailyDate(addDays(dailyDate, 1))}
                  disabled={dailyDate >= isoToday}
                  aria-label="后一天"
                >
                  ›
                </button>
                <button type="button" className="btn btn-ghost small" onClick={() => setDailyDate(isoToday)}>
                  今天
                </button>
              </div>
            </div>
            <p className="panel-note">
              {formatCN(dailyDate)} · {weekdayCN(dailyDate)}
              {dailyDate === isoToday ? ' · 今天' : ' · 历史记录'}
            </p>

            {guideSuggestions.length > 0 && (
              <section className="guide-card" aria-label="使用引导">
                <div className="guide-card-head">
                  <span className="guide-card-icon">🧭</span>
                  <div className="guide-card-copy">
                    <h4>使用引导</h4>
                    <p>根据当前使用情况，优先完善这些环节</p>
                  </div>
                  <button
                    type="button"
                    className="icon-btn guide-dismiss"
                    aria-label="收起引导"
                    onClick={() => setGuideDismissed(true)}
                  >
                    ✕
                  </button>
                </div>
                <ul className="guide-list">
                  {guideSuggestions.map((item) => {
                    const tab = TABS.find((entry) => entry.key === item.target)
                    return (
                      <li key={item.target} className="guide-item">
                        <span className="guide-item-icon">
                          {tab ? <Icon name={tab.icon} size={18} /> : '✨'}
                        </span>
                        <div className="guide-item-body">
                          <strong>{item.title}</strong>
                          <span>{item.detail}</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost small guide-action"
                          onClick={() => setTab(item.target as PanelTab)}
                        >
                          去{tab?.label ?? '看看'} ›
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            <div className="daily-hero">
              <div
                className="daily-ring"
                style={{
                  background: `conic-gradient(#6f9c82 ${dailyPercent * 3.6}deg, #f1e5d4 0deg)`
                }}
              >
                <div className="daily-ring-inner">
                  <strong>
                    {dailyPercent}
                    <i>%</i>
                  </strong>
                  <span>
                    {dailyDoneCount}/{dailyTotalCount} 项
                  </span>
                </div>
              </div>

              <div className="daily-hero-main">
                <span className="daily-kicker">
                  {dailyDate === isoToday ? '今天' : formatCN(dailyDate)} · 每日简报
                </span>
                <h3>{dailyHeroTitle}</h3>
                <p>{dailyHeroNote}</p>
                <div className="daily-hero-chips">
                  <span className="daily-chip">
                    {dailyStreak > 0 ? `🔥 连续 ${dailyStreak} 天` : '🌱 暂无连续'}
                  </span>
                  <span className="daily-chip">
                    🏅 勋章 {dailyMedalNet >= 0 ? '+' : ''}
                    {dailyMedalNet}
                  </span>
                  <span className="daily-chip">
                    🎯 目标 {dailyGoalAdvances > 0 ? `+${dailyGoalAdvances}` : '暂无推进'}
                  </span>
                  {tellTasks.length > 0 && (
                    <span className="daily-chip attention">🗣 {tellTasks.length} 个亲子任务待点亮</span>
                  )}
                </div>
              </div>

              <div className="daily-trend">
                <div className="daily-trend-head">
                  <span>近 7 天完成度</span>
                  <b>平均 {dailyTrendAverage}%</b>
                </div>
                <div className="daily-trend-bars">
                  {dailyTrend.map((day) => (
                    <button
                      key={day.date}
                      type="button"
                      className={`daily-trend-day ${day.date === dailyDate ? 'active' : ''} ${
                        day.percent === 0 ? 'empty' : ''
                      }`}
                      onClick={() => setDailyDate(day.date)}
                      aria-label={`切换到 ${formatCN(day.date)} ${weekdayCN(day.date)}`}
                      aria-pressed={day.date === dailyDate}
                      title={`${formatCN(day.date)} ${weekdayCN(day.date)} · ${day.done}/${day.total}`}
                    >
                      <em>{day.percent}%</em>
                      <i style={{ height: `${Math.max(8, Math.round(day.percent * 0.62))}px` }} />
                      <span>{weekdayShort(day.date)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="daily-insight-grid">
              <div className="daily-insight-card">
                <div className="daily-insight-head">
                  <span>🧩 打卡分布</span>
                  <strong>
                    {dailyDoneCount}/{dailyTotalCount}
                  </strong>
                </div>
                {dailyCategoryStats.length === 0 ? (
                  <p className="daily-insight-empty">还没有打卡项目</p>
                ) : (
                  <div className="daily-cat-grid">
                    {dailyCategoryStats.map((row) => (
                      <div key={row.key} className="daily-cat">
                        <div className="daily-cat-label">
                          <span>
                            {row.emoji} {row.label}
                          </span>
                          <b>
                            {row.done}/{row.total}
                          </b>
                        </div>
                        <div className="daily-cat-track">
                          <i
                            className={`daily-cat-fill ${row.color}`}
                            style={{
                              width: `${row.total === 0 ? 0 : Math.round((row.done / row.total) * 100)}%`
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="daily-insight-foot">
                  <span className={dailyRequiredPending > 0 ? 'attention' : ''}>
                    {dailyRequiredTotal > 0
                      ? `必打卡 ${dailyRequiredDone}/${dailyRequiredTotal}`
                      : '必打卡 未设置'}
                  </span>
                  <span>待完成 {dailyRemaining}</span>
                </div>
              </div>

              <div className="daily-insight-card">
                <div className="daily-insight-head">
                  <span>🌱 今日收获</span>
                  <strong>
                    {dailyMedalNet >= 0 ? '+' : ''}
                    {dailyMedalNet} 枚
                  </strong>
                </div>
                <div className="daily-gain-grid">
                  <div>
                    <span>🏅 勋章变动</span>
                    <b>
                      {dailyMedalNet >= 0 ? '+' : ''}
                      {dailyMedalNet}
                    </b>
                    <small>{dailyAwards.length + dailyAdjustments.length} 条记录</small>
                  </div>
                  <div>
                    <span>🎨 作品</span>
                    <b>{dailyWorks.length}</b>
                    <small>件新作品</small>
                  </div>
                  <div>
                    <span>🏆 史诗通关</span>
                    <b>{dailyEpicStages.length}</b>
                    <small>关已确认</small>
                  </div>
                  <div>
                    <span>🎯 目标推进</span>
                    <b>{dailyGoalEvents.length}</b>
                    <small>
                      进度 +{dailyGoalAdvances}
                      {dailyCompletedGoals.length > 0 ? ` · 完成 ${dailyCompletedGoals.length}` : ''}
                    </small>
                  </div>
                </div>
              </div>

              <div className="daily-insight-card">
                <div className="daily-insight-head">
                  <span>👛 家庭记录</span>
                  <strong>{dailyLedger.length} 笔账</strong>
                </div>
                <div className={`daily-money ${dailyLedgerNet >= 0 ? 'income' : 'expense'}`}>
                  <strong>
                    {dailyLedgerNet >= 0 ? '+' : '-'}
                    {formatMoneyCN(Math.abs(dailyLedgerNet))}
                  </strong>
                  <span>当日净额</span>
                </div>
                <div className="daily-money-split">
                  <span>收入 {formatMoneyCN(dailyLedgerIncome)}</span>
                  <span>支出 {formatMoneyCN(dailyLedgerExpense)}</span>
                </div>
                <div className="daily-money-balance">
                  <span>账本余额</span>
                  <b>{ledgerBalanceText}</b>
                </div>
                <div className="daily-money-meta">
                  <span>🎁 兑换 {dailyRedemptions.length} 次</span>
                  <span>花费 {dailyRedeemSpent} 枚</span>
                  <span>⏱ 计时 {dailyTimerMinutes} 分钟</span>
                </div>
              </div>
            </div>

            {tellTasks.length > 0 && (
              <div className="daily-block epic-tell" data-testid="epic-tell">
                <div className="daily-block-head">
                  <h4>亲子任务 · 讲给家人听</h4>
                  <span>
                    {tellTasks.length} 个待点亮
                    {tellDoneCount > 0 ? ` · 已点亮 ${tellDoneCount}` : ''}
                  </span>
                </div>
                <p className="epic-tell-note">
                  {activeChild.name} 通关后把这一关讲给家人听，讲完由家人点一下「听到了」。
                </p>
                <ul className="epic-tell-list">
                  {tellTasks.map((record) => (
                    <li
                      key={record.id}
                      className="epic-tell-task tell-task"
                      data-testid={`tell-task-${record.id}`}
                    >
                      <span className="epic-tell-emoji" aria-hidden="true">
                        {record.stageEmoji}
                      </span>
                      <div className="epic-tell-body">
                        <strong>{record.stageTitle}</strong>
                        <span>
                          {record.date} 通关 · 等家人听
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary small"
                        onClick={() => actions.confirmEpicTelling(record.id)}
                        data-testid="tell-confirm"
                      >
                        听到了 · 点亮
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="daily-detail-head">
              <div>
                <h4>当天明细</h4>
                <span>按类型查看原始记录</span>
              </div>
              <em>
                打卡 {dailyCheckins.length} · 勋章 {dailyAwards.length + dailyAdjustments.length} · 记账{' '}
                {dailyLedger.length}
              </em>
            </div>

            <div className="daily-detail-grid">
            <div className="daily-block daily-block-wide">
              <div className="daily-block-head">
                <h4>打卡记录</h4>
                <span>
                  {dailyDoneCount}/{dailyTotalCount} 项完成
                </span>
              </div>
              {dailyCheckins.length === 0 ? (
                <div className="empty-card">这一天还没有打卡记录。</div>
              ) : (
                <ul className="manage-list">
                  {dailyCheckins.map((checkin) => {
                    const activity = activityById.get(checkin.activityId)
                    return (
                      <li key={checkin.id} className="manage-row">
                        <span className="manage-emoji">{activity?.emoji ?? '✅'}</span>
                        <div className="manage-body">
                          <strong>
                            {activity?.name ?? '已删除项目'}
                            {activity?.type === 'work' && <span className="work-type-tag">作品</span>}
                            {checkin.by === 'parent' && <span className="work-type-tag">家长补记</span>}
                          </strong>
                          <span>
                            {timeLabel(checkin.at)} · {checkin.note || '完成打卡'}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
              {dailyPending.length > 0 && (
                <div className="daily-pending">
                  <span>未完成 {dailyPending.length} 项</span>
                  <div>
                    {dailyPending.map((activity) => (
                      <em key={activity.id}>
                        {activity.emoji} {activity.name}
                      </em>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {dailyWorks.length > 0 && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>作品</h4>
                  <span>{dailyWorks.length} 件</span>
                </div>
                <ul className="daily-works">
                  {dailyWorks.map((work) => {
                    const activity = activityById.get(work.activityId)
                    const src = workImageSrc(work.images?.[0])
                    return (
                      <li key={work.id} className="daily-work">
                        <div className="daily-work-thumb">
                          {src ? <img src={src} alt={work.note ?? '作品图片'} loading="lazy" /> : <span>{activity?.emoji ?? '🛠️'}</span>}
                        </div>
                        <div>
                          <strong>{work.note || activity?.name || '作品'}</strong>
                          <span>
                            {activity?.name ?? '作品'} · {timeLabel(work.at)}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {dailyEpicStages.length > 0 && (
              <div className="daily-block" data-testid="daily-epic">
                <div className="daily-block-head">
                  <h4>史诗探险</h4>
                  <span>{dailyEpicStages.length} 关</span>
                </div>
                <ul className="daily-works">
                  {dailyEpicStages.map((record) => {
                    const src = workImageSrc(record.work?.images?.[0])
                    return (
                      <li key={record.id} className="daily-work">
                        <div className="daily-work-thumb">
                          {src ? <img src={src} alt={record.work?.note ?? '史诗作品'} loading="lazy" /> : <span>{record.stageEmoji}</span>}
                        </div>
                        <div>
                          <strong>
                            {record.stageTitle}
                            {record.work?.images?.length ? <span className="work-type-tag">作品</span> : null}
                            {record.by === 'parent' ? <span className="work-type-tag">家长补记</span> : null}
                          </strong>
                          <span>
                            古诗词 · 诗境之旅 · {timeLabel(record.at)}
                            {record.play?.attempts > 1 ? ` · 试了 ${record.play.attempts} 次` : ''}
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {(dailyGoalEvents.length > 0 || dailyCompletedGoals.length > 0) && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>目标进展</h4>
                  <span>{dailyGoalEvents.length} 次推进</span>
                </div>
                {dailyGoalEvents.length > 0 && (
                  <ul className="goal-history">
                    {dailyGoalEvents.map(({ goal, entry }) => (
                      <li key={`${goal.id}-${entry.id}`} className="goal-history-item">
                        <span className="goal-history-plus">+{entry.amount}</span>
                        <div className="goal-history-body">
                          <strong>
                            {goal.name} · {entry.at}/{goal.target} {goal.unit}
                          </strong>
                          <span>
                            {entry.note || '推进进度'} ·{' '}
                            {entry.by === 'parent' ? '家长推进' : entry.by === 'checkin' ? '打卡自动推进' : '孩子推进'}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {dailyCompletedGoals.length > 0 && (
                  <div className="daily-pending done">
                    <span>🎉 完成目标</span>
                    <div>
                      {dailyCompletedGoals.map((goal) => (
                        <em key={goal.id}>{goal.name}</em>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {(dailyAwards.length > 0 || dailyAdjustments.length > 0) && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>勋章</h4>
                  <span>{dailyAwards.length + dailyAdjustments.length} 条</span>
                </div>
                <div className="daily-badge-chips">
                  {dailyAwards.map((award) => {
                    const rule = data.rules.find((item) => item.id === award.ruleId)
                    return (
                      <span
                        key={award.id}
                        className={`daily-badge-chip ${rule ? `tier-${rule.tier}` : ''}`}
                        title={`${rule?.repeat ? REPEAT_LABEL[rule.repeat] : '新获得'} · ${timeLabel(award.at)}`}
                      >
                        <em>{rule?.emoji ?? '🏅'}</em>
                        <span>{rule?.name ?? '勋章'}</span>
                        <b>+{award.medals ?? 1}</b>
                      </span>
                    )
                  })}
                </div>
                {dailyAdjustments.length > 0 && (
                  <ul className="manage-list daily-adjust-list">
                    {dailyAdjustments.map((item) => (
                      <li key={item.id} className="manage-row">
                        <span className="manage-emoji">{item.amount >= 0 ? '🪙' : '🔻'}</span>
                        <div className="manage-body">
                          <strong>
                            {item.reason}
                            <span className={item.amount >= 0 ? 'status-done' : 'status-minus'}>
                              {item.amount >= 0 ? '+' : '-'}
                              {Math.abs(item.amount)} 枚
                            </span>
                          </strong>
                          <span>
                            家长{item.amount >= 0 ? '奖励' : '扣减'} · {timeLabel(item.at)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {dailyRedemptions.length > 0 && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>奖励兑换</h4>
                  <span>{dailyRedemptions.length} 次</span>
                </div>
                <ul className="manage-list">
                  {dailyRedemptions.map((record) => (
                    <li key={record.id} className="manage-row">
                      <span className="manage-emoji">
                        {record.type === 'screen'
                          ? deviceEmoji(record.device)
                          : record.type === 'game'
                            ? gameEmoji(record.gameId)
                            : '🎁'}
                      </span>
                      <div className="manage-body">
                        <strong>
                          {record.reward}
                          <span className="work-type-tag">-{record.cost} 枚</span>
                        </strong>
                        <span>
                          {record.type === 'screen'
                            ? `屏幕时间${record.device ? ` · ${record.device}` : ''}${
                                record.minutes ? ` · ${record.minutes} 分钟` : ''
                              } · ${record.used === false ? '待使用' : '已核销'}`
                            : record.type === 'game'
                              ? `${gameRewardLabel(record)}${
                                  record.playMode === 'rounds'
                                    ? ` · 已玩 ${record.playsUsed ?? 0}/${record.plays ?? 1} 局`
                                    : ` · ${record.used === false ? '待开始' : '已开始'}`
                                }`
                              : '已兑换'}
                          {' · '}
                          {timeLabel(record.at)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {dailyLedger.length > 0 && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>记账</h4>
                  <span>{dailyLedger.length} 笔</span>
                </div>
                <ul className="manage-list">
                  {dailyLedger.map((entry) => {
                    const meta = LEDGER_DIRECTIONS[entry.direction]
                    return (
                      <li key={entry.id} className="manage-row">
                        <span className="manage-emoji">{meta.emoji}</span>
                        <div className="manage-body">
                          <strong>{entry.note}</strong>
                          <span>
                            {meta.label} · {entry.by === 'parent' ? '家长记录' : '孩子记录'} ·{' '}
                            {timeLabel(entry.at)}
                          </span>
                        </div>
                        <strong className={`ledger-amount ${entry.direction}`}>
                          {meta.sign}
                          {formatMoneyCN(entry.amount)}
                        </strong>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}

            {dailyTimers.length > 0 && (
              <div className="daily-block">
                <div className="daily-block-head">
                  <h4>计时器</h4>
                  <span>{dailyTimers.length} 次</span>
                </div>
                <ul className="manage-list">
                  {dailyTimers.map((timer) => (
                    <li key={timer.id} className="manage-row">
                      <span className="manage-emoji">{timer.emoji}</span>
                      <div className="manage-body">
                        <strong>{timer.title}</strong>
                        <span>
                          {timer.minutes} 分钟 · {timer.source === 'reward' ? '兑换屏幕时间' : '手动计时'} ·{' '}
                          {timeLabel(timer.startedAt)} · {TIMER_STATUS_LABEL[timer.status]}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            </div>
          </section>
        )}

        {tab === 'daily' && (
          <ParentReciteRecordings childId={activeChild?.id ?? null} childName={activeChild?.name ?? ''} />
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
          <section className="panel-section">
            <div className="panel-section-head">
              <div>
                <h3>记账本 · {activeChild.name}</h3>
                <p>
                  孩子记账后会自动完成「记一笔收入 / 支出」打卡；家长可以在这里代记或删除，删除自动打卡生成的账目会同步撤销打卡
                </p>
              </div>
              <div className="panel-head-actions">
                <div className="date-nav">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="上个月"
                    onClick={() => setLedgerMonth((value) => shiftMonth(value, -1))}
                  >
                    ‹
                  </button>
                  <strong>{monthLabel(ledgerMonth)}</strong>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="下个月"
                    disabled={ledgerMonth >= monthKey(isoToday)}
                    onClick={() => setLedgerMonth((value) => shiftMonth(value, 1))}
                  >
                    ›
                  </button>
                </div>
                <button type="button" className="btn btn-primary small" onClick={() => setLedgerOpen(true)}>
                  + 代记一笔
                </button>
              </div>
            </div>

            <div className="allowance-config">
              <div className="allowance-config-head">
                <span className="allowance-config-icon" aria-hidden="true">
                  🎁
                </span>
                <div className="allowance-config-title">
                  <div className="allowance-config-title-row">
                    <strong>零花钱自动发放</strong>
                    <span className={`allowance-state ${allowanceEnabled ? 'on' : 'off'}`}>
                      {allowanceEnabled ? '已开启' : '已暂停'}
                    </span>
                  </div>
                  <p>到期自动记一笔收入；每周规则可要求孩子记满 N 次才发放</p>
                </div>
                <button
                  type="button"
                  className={`switch ${allowanceEnabled ? 'on' : ''}`}
                  aria-pressed={allowanceEnabled}
                  aria-label="开启零花钱自动发放"
                  onClick={() => setAllowanceEnabled((value) => !value)}
                >
                  <span />
                </button>
              </div>

              <div className="allowance-config-body">
                <div className="allowance-field">
                  <div className="allowance-field-text">
                    <strong>发放周期</strong>
                    <p>
                      {allowancePeriod === 'weekly'
                        ? '每周一发放上一周的零花钱'
                        : '每月 1 日发放上个月的零花钱'}
                    </p>
                  </div>
                  <div className="allowance-segment" role="group" aria-label="发放周期">
                    {(['weekly', 'monthly'] as AllowancePeriod[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        className={`allowance-segment-btn ${allowancePeriod === key ? 'active' : ''}`}
                        aria-pressed={allowancePeriod === key}
                        onClick={() => setAllowancePeriod(key)}
                      >
                        <span aria-hidden="true">{key === 'weekly' ? '📅' : '🗓️'}</span>
                        {ALLOWANCE_PERIOD_LABEL[key]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="allowance-field">
                  <div className="allowance-field-text">
                    <strong>每次金额</strong>
                    <p>发放时自动记入当天账目</p>
                  </div>
                  <label className="allowance-amount">
                    <span>¥</span>
                    <input
                      value={allowanceAmount}
                      inputMode="decimal"
                      aria-label="零花钱金额"
                      onChange={(event) => setAllowanceAmount(event.target.value)}
                    />
                  </label>
                </div>

                {allowancePeriod === 'weekly' && (
                  <div className="allowance-field">
                    <div className="allowance-field-text">
                      <strong>记满次数才发放</strong>
                      <p>
                        本周记满 {allowanceMinRecords} 次，下周一自动到账；少记则本周不发，也不补发
                      </p>
                    </div>
                    <div className="allowance-streak">
                      {allowanceStreak && (
                        <div className="allowance-min-records" role="group" aria-label="每周需记账次数">
                          <button
                            type="button"
                            aria-label="减少每周记账次数"
                            disabled={allowanceMinRecords <= 1}
                            onClick={() => setAllowanceMinRecords((value) => Math.max(1, value - 1))}
                          >
                            −
                          </button>
                          <span>{allowanceMinRecords} 次</span>
                          <button
                            type="button"
                            aria-label="增加每周记账次数"
                            disabled={allowanceMinRecords >= 7}
                            onClick={() => setAllowanceMinRecords((value) => Math.min(7, value + 1))}
                          >
                            +
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        className={`switch ${allowanceStreak ? 'on' : ''}`}
                        aria-pressed={allowanceStreak}
                        aria-label="记满次数才发放"
                        onClick={() => setAllowanceStreak((value) => !value)}
                      >
                        <span />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="allowance-config-foot">
                <div className="allowance-status">
                  <span
                    className={`allowance-status-dot ${allowanceStatus ? 'live' : ''}`}
                    aria-hidden="true"
                  />
                  <span className="allowance-status-text">
                    {allowanceStatus
                      ? allowanceStatus.rule.requireStreak
                        ? `本周期已记 ${allowanceStatus.recorded}/${allowanceStatus.required} 次${
                            allowanceStatus.qualified ? '，已达标' : ''
                          }`
                        : '到期自动到账'
                      : '保存并开启后，从下一个周期开始自动发放'}
                  </span>
                  {allowanceStatus && (
                    <span className="allowance-status-next">
                      下次发放 {formatCN(allowanceStatus.nextGrantDate)}
                    </span>
                  )}
                  {allowanceStatus?.rule.requireStreak && (
                    <span className="allowance-progress" aria-hidden="true">
                      <span
                        style={{
                          width: `${Math.round(
                            (allowanceStatus.recorded / Math.max(1, allowanceStatus.required)) * 100
                          )}%`
                        }}
                      />
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-primary allowance-save"
                  onClick={saveAllowance}
                >
                  保存规则
                </button>
              </div>
            </div>

            <div className="ledger-parent-summary">
              <div>
                <span>当前结余</span>
                <strong className={ledgerTotal.balance < 0 ? 'negative' : ''}>{ledgerBalanceText}</strong>
              </div>
              <div>
                <span>本月收入</span>
                <strong className="income">+{formatMoneyCN(ledgerStats.income)}</strong>
              </div>
              <div>
                <span>本月支出</span>
                <strong className="expense">
                  {ledgerStats.expense > 0 ? '-' : ''}
                  {formatMoneyCN(ledgerStats.expense)}
                </strong>
              </div>
              <div>
                <span>本月笔数</span>
                <strong>{ledgerStats.count} 笔</strong>
              </div>
            </div>

            {ledgerGroups.length === 0 ? (
              <div className="empty-card">这个月还没有账目，可以用「代记一笔」帮孩子记录。</div>
            ) : (
              <ul className="manage-list">
                {ledgerGroups.map((group) => (
                  <li key={group.date} className="ledger-parent-group">
                    <div className="ledger-parent-day">
                      <strong>
                        {formatCN(group.date)} · {weekdayCN(group.date)}
                      </strong>
                      <span>
                        {group.income > 0 && <em className="income">收入 +{formatMoneyCN(group.income)}</em>}
                        {group.expense > 0 && <em className="expense">支出 -{formatMoneyCN(group.expense)}</em>}
                      </span>
                    </div>
                    <ul className="ledger-parent-list">
                      {group.entries.map((entry) => {
                        const meta = LEDGER_DIRECTIONS[entry.direction]
                        const activity = entry.activityId
                          ? data.activities.find((item) => item.id === entry.activityId)
                          : undefined
                        return (
                          <li key={entry.id} className="manage-row">
                            <span className="manage-emoji">{meta.emoji}</span>
                            <div className="manage-body">
                              <strong>{entry.note}</strong>
                              <span>
                                {meta.label} · {entry.by === 'parent' ? '家长记录' : '孩子记录'}
                                {activity && ` · 已自动打卡「${activity.emoji} ${activity.name}」`}
                                {entry.allowanceId && ' · 零花钱自动发放'}
                              </span>
                            </div>
                            <strong className={`ledger-amount ${entry.direction}`}>
                              {meta.sign}
                              {formatMoneyCN(entry.amount)}
                            </strong>
                            <button
                              type="button"
                              className="btn btn-danger small"
                              aria-label={`删除账目：${entry.note}`}
                              onClick={async () => {
                                const ok = await confirm({
                                  title: `删除「${entry.note}」这笔账？`,
                                  message: entry.checkinId
                                    ? '对应的自动打卡也会同步撤销。'
                                    : '这笔收支会从账本里移除。',
                                  confirmText: '删除账目',
                                  tone: 'danger',
                                  icon: '🧾'
                                })
                                if (ok) {
                                  actions.undoLedgerEntry(entry.id)
                                }
                              }}
                            >
                              删除
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </section>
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
                      {activity.weeklyGoal} 次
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

        {tab === 'settings' && (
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
                <div className="settings-row sub">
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
                <div className="settings-row sub">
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
                <div className="settings-row sub">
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
                <div className="settings-row sub">
                  <div>
                    <strong>免打扰时段</strong>
                    <p>这个时段里小芽只回应孩子主动按的麦，不主动说话、不出声</p>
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
                <div className="settings-row sub">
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
                      <p>周一至周五到这个时间后自动进入看板</p>
                    </div>
                    <input
                      type="time"
                      className="num-input"
                      value={display.weekdayStart}
                      onChange={(e) => actions.updateDisplay({ weekdayStart: e.target.value || '16:30' })}
                    />
                  </div>

                  <div className="settings-row sub" id="set-display-holiday">
                    <div>
                      <strong>周末与假期全天显示</strong>
                      <p>周末和法定假日的任何时间都进入看板</p>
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
