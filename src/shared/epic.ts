import type { WorkImage } from './types'
import type { EpicReciteRecord } from './speech'
import type {
  HardwareAssist,
  HardwareEvidenceMetric,
  HardwarePrerequisites,
  HardwareTutorial
} from './hardware'

/** 学段：小学低/中/高年级、初中 */
export type ChildStage = 'lower' | 'middle' | 'upper' | 'junior'

/** 学科标签 */
export type Subject =
  | 'chinese'
  | 'math'
  | 'science'
  | 'geography'
  | 'history'
  | 'art'
  | 'music'
  | 'cs'
  | 'social'
  | 'labor'

/** 关卡性质 */
export type EpicStageKind = 'story' | 'game' | 'project' | 'fusion' | 'boss'

/** 通过判定：游戏内达成、游戏达成 + 作品，或真实装置 + 证据 */
export type EpicVerifyMode = 'game' | 'gameWork' | 'build'

/** 玩法模板 id：内容包只能引用这里的值，不能注入自定义代码 */
export type EpicTemplateId =
  | 'story'
  | 'assemble'
  | 'sortLine'
  | 'groupBoard'
  | 'matchScene'
  | 'findHidden'
  | 'simulate'
  | 'buildMap'
  | 'pathPlan'
  | 'rhythmTap'
  | 'flowWire'
  | 'codeBlocks'
  | 'puzzleArt'
  | 'linkChars'
  /** 认人：四行谜面 + 三档提示，猜出同一时刻的四个人 */
  | 'guessWho'

/** 通关条件类型 */
export type EpicWinType =
  | 'storySeen'
  | 'allPlaced'
  | 'allSorted'
  | 'allGrouped'
  | 'allMatched'
  | 'allFound'
  | 'targetReached'
  | 'metricsMet'
  | 'pathConnected'
  | 'comboReached'
  | 'flowComplete'
  | 'outputMatched'
  | 'artSaved'
  | 'allLinked'
  /** 认人：同一格的四个人全部猜出 */
  | 'allGuessed'

export interface EpicStoryboardLine {
  speaker: string
  text: string
  /** 角色姿态：idle / wave / think / point */
  pose?: string
  /** 轻动效：fade / slide / glow */
  fx?: string
}

export interface EpicStoryboard {
  scene: string
  lines: EpicStoryboardLine[]
  skippable?: boolean
}

export interface EpicSlot {
  id: string
  /** 接受哪些碎片；缺省表示任意碎片 */
  accept?: string
  label?: string
}

export interface EpicPiece {
  id: string
  label: string
  emoji?: string
  /** 与 slot.id 对应；拼图类可省略，靠拖拽位置判定 */
  slot?: string
}

export interface EpicCard {
  id: string
  label: string
  emoji?: string
  /** 分类归属（sortLine / groupBoard 用） */
  group?: string
}

export interface EpicGroup {
  id: string
  label: string
  emoji?: string
}

export interface EpicZone {
  id: string
  label: string
  /** 该区收哪些 group 的卡片 */
  acceptGroups?: string[]
}

export interface EpicPair {
  left: string
  right: string
}

export interface EpicHotspot {
  id: string
  label: string
  /** 百分比坐标 0–100；代码找错关按 line 内联摆放，无需坐标 */
  x?: number
  y?: number
  /** findHidden 代码找错：错误所在的行索引，从 0 开始 */
  line?: number
  r?: number
}

export interface EpicControl {
  id: string
  label: string
  min: number
  max: number
  step: number
  value: number
  unit?: string
}

/** 星图上的一个星点，坐标为 0–100 的百分比 */
export interface EpicStarPoint {
  id: string
  label?: string
  x: number
  y: number
}

/** 星座连线：按 order 顺序把星点连起来 */
export interface EpicStarMap {
  points: EpicStarPoint[]
  order: string[]
  /** 讲解用的一句话 */
  fact?: string
}

/** 拼装关完成后追加的发射窗口小实验 */
export interface EpicLaunchWindow {
  label: string
  min: number
  max: number
  step: number
  value: number
  unit?: string
  target: [number, number]
  hint?: string
}

export interface EpicGrid {
  cols: number
  rows: number
  /** 禁止通行的格子索引 */
  blocked?: number[]
  start?: number
  end?: number
  /** 必须经过的格子 */
  waypoints?: number[]
  /** 会扣分的危险格 */
  danger?: number[]
}

/** 诗词点读数据 */
export interface EpicPoem {
  title: string
  author: string
  lines: string[]
  /** 多音字 / 古读覆盖：字 → 拼音 */
  pinyin?: Record<string, string>
  /** 白话意境，一句即可 */
  hint?: string
}

/** 认人关：一张人名图鉴卡（对应《人名图鉴》六字段） */
export interface EpicGuessPerson {
  id: string
  name: string
  /** 一句身份 */
  blurb: string
  /** 生卒 */
  life: string
  /** 前三个谜面行；第四行是反转行 */
  riddles: string[]
  /** 反转行 */
  twist?: string
  /** 三档提示：物件 / 动作 / 一句话 */
  hints: string[]
  /** 判真假用的史实 */
  truth?: { claim: string; truth: string; verdict: string; kind?: string }
  /** 篇名级出处 */
  source?: { title: string; nature: string; provable: string; notProvable: string }
  emoji?: string
  /** 认知档：认得 / 听过 / 陌生 */
  tier?: string
  civ?: string
  voice?: string
  /** 同期同框的另外三人 */
  peers?: string[]
}

/** 认人关：一格 = 同一时刻的四个人 */
export interface EpicGuessData {
  /** 格号，如「卷一·A」 */
  slot?: string
  /** 四人同处的年份 */
  year?: string
  /** 这一格在讲什么 */
  intro?: string
  people: EpicGuessPerson[]
}

export interface EpicGameData {
  /** guessWho */
  guess?: EpicGuessData
  /** assemble */
  slots?: EpicSlot[]
  pieces?: EpicPiece[]
  /** sortLine / groupBoard */
  cards?: EpicCard[]
  groups?: EpicGroup[]
  zones?: EpicZone[]
  /** matchScene */
  left?: EpicCard[]
  right?: EpicCard[]
  pairs?: EpicPair[]
  /** findHidden */
  hotspots?: EpicHotspot[]
  targetCount?: number
  /** findHidden 代码找错：按行展示的代码，错误行由 hotspot.line 指定 */
  codeLines?: string[]
  /** simulate */
  controls?: EpicControl[]
  sim?: 'moonPhase' | 'waterLevel' | 'balances' | 'planetMoons' | 'blackHole'
  target?: Record<string, [number, number]>
  /** assemble 完成拼装后追加的发射窗口选择 */
  launchWindow?: EpicLaunchWindow
  /** flowWire 星座连线模式 */
  starMap?: EpicStarMap
  /** pathPlan */
  grid?: EpicGrid
  /** rhythmTap */
  sequence?: string[]
  bpm?: number
  /** puzzleArt */
  palette?: string[]
  stickers?: string[]
  background?: string
  /** story */
  scenes?: EpicStoryboard[]
  /** 诗词：所有展示诗句的地方都带点读与拼音 */
  poem?: EpicPoem
  /** 模板可扩展字段，读取方需自行校验 */
  [key: string]: unknown
}

export interface EpicGameSpec {
  template: EpicTemplateId
  /** 皮肤：ink / star / city / shop / archive / code */
  skin: string
  taskCard: string
  hints: string[]
  storyboard?: EpicStoryboard[]
  data: EpicGameData
  win: { type: EpicWinType; value?: number; tolerance?: number }
  fx?: { progress?: string; success?: string }
}

export interface EpicStageWork {
  /** 是否必须提交作品才能收下这一关 */
  required?: boolean
  minImages?: number
  minNote?: number
  /** AI 生成底图必须叠加手绘/贴纸才计入作品 */
  requireHandEdit?: boolean
  /** 代码文本计入作品（项目关、融合关） */
  allowCode?: boolean
}

export interface EpicStage {
  id: string
  chapterId: string
  title: string
  emoji: string
  ageBands: ChildStage[]
  kind: EpicStageKind
  verify: EpicVerifyMode
  primarySubject: Subject
  subjects?: Subject[]
  summary: string
  /** 封面插画地址；月亮史诗每格一张，其它内容包可不填 */
  cover?: string
  /** 原始编号（如「卷一·A」），卡面上作为小字出现 */
  code?: string
  game: EpicGameSpec
  /** 实物史诗教程；verify=build 时必填 */
  hardware?: HardwareTutorial
  /** ALL / ANY / 最少完成数 / 首次通过彩蛋依赖 */
  prerequisites?: HardwarePrerequisites
  work?: EpicStageWork
  /** 家长共玩的一句话，不是门禁 */
  coPlay?: string
  /** 支线关：不阻塞主线 */
  optional?: boolean
  /** 隐藏关：满足 unlockAfter 后才出现在地图上 */
  hidden?: boolean
  /** 隐藏关解锁所需的最小必做关完成数 */
  unlockAfter?: number
  /** 前置关卡；缺省按章节顺序解锁 */
  requires?: string[]
  collectibleId?: string
}

export interface EpicChapter {
  id: string
  title: string
  emoji: string
  summary: string
  /** 卷首缩略图；月亮史诗取这一册第一格的封面 */
  cover?: string
  stageIds: string[]
}

export type EpicTitleCondition =
  | { type: 'stageCount'; value: number }
  | { type: 'chapterDone'; chapterId: string }
  | { type: 'fusionDone' }
  | { type: 'epicDone' }
  | { type: 'independentCount'; value: number }
  | { type: 'stageSet'; stageIds: string[] }

export interface EpicTitle {
  id: string
  name: string
  emoji: string
  description: string
  condition: EpicTitleCondition
}

/** 收集册里的一件收集品 */
export interface EpicCollectible {
  id: string
  name: string
  emoji: string
  hint?: string
}

export interface EpicPack {
  id: string
  /** 内容包格式版本，v1.0 固定为 2 */
  formatVersion: 2
  version: string
  title: string
  subtitle: string
  emoji: string
  skin: string
  /** 实物轨道不按学段筛选，也不需要 Phaser */
  track?: 'game' | 'physical'
  chapters: EpicChapter[]
  stages: EpicStage[]
  titles: EpicTitle[]
  /** 可选的收集册条目；没填则不显示收集册 */
  collectibles?: EpicCollectible[]
  /** 内容许可，运行时第三方组件也在此登记 */
  license?: string
  /** 参考或移植来源，便于版权审计 */
  sources?: { name: string; license: string; url?: string }[]
  /** 完成整首史诗的专属勋章 */
  badge?: { id: string; name: string; emoji: string }
}

export interface EpicPlayResult {
  template: EpicTemplateId
  attempts: number
  durationMs: number
  stats?: Record<string, number>
}

export interface EpicWork {
  note?: string
  images?: WorkImage[]
  /** 代码作品：项目关与融合关的真实 Python 文本 */
  code?: string
  /** 硬件测量证据 */
  data?: HardwareEvidenceMetric[]
  /** 复用 recordings 集合中的视频 */
  videoId?: string
}

/** 亲子任务：孩子讲给家人听，家人在家长空间点亮 */
export interface EpicTellTask {
  requestedAt: string
  confirmedAt?: string
  /** by-recite = 脱稿背诵达到过关分后系统自动点亮，无需家长再确认 */
  auto?: 'recite'
}

export interface EpicStageRecord {
  id: string
  childId: string
  epicId: string
  stageId: string
  stageTitle: string
  stageEmoji: string
  /** 本地日期 YYYY-MM-DD */
  date: string
  at: string
  by: 'child' | 'parent'
  play: EpicPlayResult
  work?: EpicWork
  tell?: EpicTellTask
  /** 脱稿背诵的语音评测留痕：默认自动测评，分数与漏读字都在这里 */
  recite?: EpicReciteRecord
  /** 硬件协助档位只影响提示、统计与独立称号 */
  assist?: HardwareAssist
  hw?: { deviceId?: string; metrics?: Record<string, number>; noHardware?: boolean }
}

export interface EpicEnrollment {
  id: string
  childId: string
  epicId: string
  /** 开营时的学段快照，之后改学段不影响已解锁关卡 */
  stageBand: ChildStage
  startedAt: string
  completedAt?: string
  titles: string[]
  collectibles: string[]
}

export interface EpicSettings {
  /** 诗句是否显示拼音 */
  showPinyin: boolean
  /** 朗读语速 0.6–1.4 */
  speakRate: number
  /** 开始闯关时自动打开电视并投屏（画面含当前关卡）；缺省视为开启 */
  autoCast?: boolean
  /**
   * 脱稿背诵过关分数线（60–100，缺省 90），家长在「设置 → 史诗探险」里调。
   * 桌面端评测时随请求带上，手机端从同步下来的 meta.settings.epic 读同一份。
   */
  recitePassScore?: number
}
