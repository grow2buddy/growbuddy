import type { UsageResource } from '../db/index.js'
import type { Repository } from '../db/repository.js'
import { DEFAULT_USAGE_PRICES, DEFAULT_USAGE_QUOTAS } from '../config.js'
import type { ServerConfig } from '../config.js'

/**
 * 云资源用量计价。
 *
 * - 金额对外一律是「整数分」：`amountCents` 由整数运算得出，展示时再格式化成两位小数。
 * - 单价按秒 / 按字符时数值很小，因此 settings 里存「微元 / 计费单位」（1 元 = 1_000_000 微元），
 *   聚合时一次性换算成整数分，避免浮点累加误差。
 * - 单价与免费额度都放服务端 settings，环境变量只作为初始值；两者都可以不配置，
 *   未配置时不显示金额 / 免费额度。
 */

export interface UsageResourceMeta {
  key: UsageResource
  label: string
  /** 计费单位 */
  unit: 'call' | 'second' | 'session' | 'char'
  unitLabel: string
  description: string
}

export const USAGE_RESOURCES: readonly UsageResourceMeta[] = [
  {
    key: 'soe',
    label: 'SOE 评测',
    unit: 'call',
    unitLabel: '次',
    description: '古诗脱稿背诵的腾讯云智聆口语评测，按次计费'
  },
  {
    key: 'asr',
    label: '一句话 ASR',
    unit: 'second',
    unitLabel: '秒',
    description: '小芽语音对话的一句话识别，按音频秒数计费'
  },
  {
    key: 'asr_stream',
    label: '流式 ASR',
    unit: 'session',
    unitLabel: '会话',
    description: '实时语音识别，一次会话计 1 次'
  },
  {
    key: 'tts',
    label: 'TTS 语音合成',
    unit: 'char',
    unitLabel: '字符',
    description: '小芽语音播报的语音合成，按发送字符数计费；缓存命中不计费'
  }
] as const

export const USAGE_RESOURCE_KEYS = USAGE_RESOURCES.map((item) => item.key)

/** 未接入的资源，后台页面保留说明位 */
export const USAGE_UNAVAILABLE = ['LLM', '存储', '带宽'] as const

const MICRO_YUAN_PER_CNY = 1_000_000
const MICRO_YUAN_PER_CENT = 10_000

export type UsagePriceSource = 'default' | 'settings' | 'env' | 'none'

export interface UsagePriceRule {
  resource: UsageResource
  /** 微元 / 计费单位；null 表示未配置 */
  unitPriceMicroYuan: number | null
  /** 每月免费额度（计费单位）；null 表示未配置 */
  quotaPerMonth: number | null
  priceSource: UsagePriceSource
  quotaSource: UsagePriceSource
}

export function usageSettingKey(kind: 'price' | 'quota', resource: UsageResource): string {
  return `usage.${kind}.${resource}`
}

/** 记录该配置的来源：出厂种子 / 后台修改 / 环境变量初值 */
export function usageSettingSourceKey(kind: 'price' | 'quota', resource: UsageResource): string {
  return `${usageSettingKey(kind, resource)}.source`
}

/** 十进制「元」→ 整数微元；最多 6 位小数，非法或负数返回 null */
export function parsePriceToMicroYuan(value: unknown): number | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null
    return Math.round(value * MICRO_YUAN_PER_CNY)
  }
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text) return null
  if (!/^\d+(?:\.\d{1,6})?$/.test(text)) return null
  const [yuan, fraction = ''] = text.split('.')
  const micro = Number(yuan) * MICRO_YUAN_PER_CNY + Number(fraction.padEnd(6, '0'))
  return Number.isSafeInteger(micro) ? micro : null
}

/** 微元 → 元，保留最多 6 位小数并去掉末尾 0；用于后台表单回显 */
export function formatMicroYuan(micro: number | null): string {
  if (micro === null || !Number.isFinite(micro)) return ''
  const yuan = Math.trunc(micro / MICRO_YUAN_PER_CNY)
  const fraction = String(micro % MICRO_YUAN_PER_CNY).padStart(6, '0').replace(/0+$/, '')
  return fraction ? `${yuan}.${fraction}` : String(yuan)
}

/** 整数分 → 两位小数的元 */
export function formatCents(cents: number | null): string | null {
  if (cents === null || !Number.isFinite(cents)) return null
  const rounded = Math.round(cents)
  const sign = rounded < 0 ? '-' : ''
  const abs = Math.abs(rounded)
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`
}

/** 查询区间覆盖的日历月份数：同月为 1，跨月按自然月累加（免费额度按月） */
export function countMonths(from: string, to: string): number {
  const start = /^(\d{4})-(\d{2})/.exec(from)
  const end = /^(\d{4})-(\d{2})/.exec(to)
  if (!start || !end) return 1
  const startIndex = Number(start[1]) * 12 + Number(start[2]) - 1
  const endIndex = Number(end[1]) * 12 + Number(end[2]) - 1
  return Math.max(1, endIndex - startIndex + 1)
}

/** settings 里存的是整数微元（不是十进制元），单独解析 */
function parseStoredMicroYuan(value: string): number | null {
  if (!/^\d+$/.test(value)) return null
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) ? parsed : null
}

function parseQuota(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 0 ? value : null
  }
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text || !/^\d+$/.test(text)) return null
  const parsed = Number(text)
  return Number.isSafeInteger(parsed) ? parsed : null
}

function readSource(
  repo: Repository,
  kind: 'price' | 'quota',
  resource: UsageResource
): UsagePriceSource {
  const value = repo.getSettingOrNull(usageSettingSourceKey(kind, resource))
  if (value === 'default' || value === 'env' || value === 'settings') return value
  // 老库升级：已有值但没有来源标记，按后台配置处理
  return 'settings'
}

/**
 * 首次启动 / 老库升级时补齐缺失的计费配置。
 *
 * - 只在 settings 行完全不存在时写入；用户清空后行仍在（值为空串），不会被重新种子覆盖。
 * - 有 env 初始值时写 env 值并标记 env；没有 env 时写出厂产品价并标记 default。
 * - env 值非法时不写种子，保持未配置（与既有非法值处理一致）。
 */
export function seedUsageSettings(repo: Repository, config: ServerConfig): void {
  const envPrices = config.usage?.prices ?? {}
  const envQuotas = config.usage?.quotas ?? {}

  const seed = (
    kind: 'price' | 'quota',
    resource: UsageResource,
    envText: string | undefined,
    defaultText: string
  ): void => {
    const key = usageSettingKey(kind, resource)
    // 关键：区分「没有这一行」与「用户清空后的空值」
    if (repo.getSettingOrNull(key) !== null) return
    const envValue = (envText ?? '').trim()
    let value: number | null
    let source: UsagePriceSource
    if (envValue) {
      value = kind === 'price' ? parsePriceToMicroYuan(envValue) : parseQuota(envValue)
      if (value === null) return
      source = 'env'
    } else {
      value = kind === 'price' ? parsePriceToMicroYuan(defaultText) : parseQuota(defaultText)
      source = 'default'
    }
    if (value === null) return
    repo.setSetting(key, String(value))
    repo.setSetting(usageSettingSourceKey(kind, resource), source)
  }

  for (const meta of USAGE_RESOURCES) {
    seed('price', meta.key, envPrices[meta.key], DEFAULT_USAGE_PRICES[meta.key])
    seed('quota', meta.key, envQuotas[meta.key], DEFAULT_USAGE_QUOTAS[meta.key])
  }
}

/** 只读 settings（含出厂种子），不再回退 env / 内置默认价；空值表示未配置 */
export function resolveUsagePricing(
  repo: Repository,
  _config?: ServerConfig
): Record<UsageResource, UsagePriceRule> {
  const result = {} as Record<UsageResource, UsagePriceRule>

  for (const meta of USAGE_RESOURCES) {
    const storedPrice = repo.getSettingOrNull(usageSettingKey('price', meta.key))
    const priceText = storedPrice === null ? '' : storedPrice.trim()
    const priceFromSettings = priceText ? parseStoredMicroYuan(priceText) : null
    const unitPriceMicroYuan = priceFromSettings
    const priceSource: UsagePriceSource =
      priceFromSettings === null ? 'none' : readSource(repo, 'price', meta.key)

    const storedQuota = repo.getSettingOrNull(usageSettingKey('quota', meta.key))
    const quotaText = storedQuota === null ? '' : storedQuota.trim()
    const quotaFromSettings = quotaText ? parseQuota(quotaText) : null
    const quotaPerMonth = quotaFromSettings
    const quotaSource: UsagePriceSource =
      quotaFromSettings === null ? 'none' : readSource(repo, 'quota', meta.key)

    result[meta.key] = {
      resource: meta.key,
      unitPriceMicroYuan,
      quotaPerMonth,
      priceSource,
      quotaSource
    }
  }
  return result
}

export interface UsageCost {
  /** 计费用量（已扣除免费额度前的实际用量） */
  quantity: number
  /** 查询区间内的免费额度；未配置为 null */
  freeQuota: number | null
  /** 实际计费用量：配置了免费额度就扣除，最少 0 */
  billableQuantity: number
  unitPriceMicroYuan: number | null
  /** 整数分；单价未配置为 null */
  amountCents: number | null
  amountCny: string | null
}

export function computeUsageCost(
  quantity: number,
  rule: UsagePriceRule,
  months: number
): UsageCost {
  const safeQuantity = Math.max(0, Math.floor(quantity))
  const freeQuota =
    rule.quotaPerMonth === null ? null : Math.max(0, Math.floor(rule.quotaPerMonth)) * Math.max(1, months)
  const billableQuantity =
    freeQuota === null ? safeQuantity : Math.max(0, safeQuantity - freeQuota)
  const amountCents =
    rule.unitPriceMicroYuan === null
      ? null
      : Math.round((billableQuantity * rule.unitPriceMicroYuan) / MICRO_YUAN_PER_CENT)
  return {
    quantity: safeQuantity,
    freeQuota,
    billableQuantity,
    unitPriceMicroYuan: rule.unitPriceMicroYuan,
    amountCents,
    amountCny: formatCents(amountCents)
  }
}
