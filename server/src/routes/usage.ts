import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServerConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import type { UsageOutcome, UsageResource } from '../db/index.js'
import { createAdminAuth } from '../auth/admin.js'
import { hashLogId } from '../observability/hash-id.js'
import {
  USAGE_RESOURCES,
  USAGE_RESOURCE_KEYS,
  USAGE_UNAVAILABLE,
  computeUsageCost,
  countMonths,
  formatCents,
  formatMicroYuan,
  parsePriceToMicroYuan,
  resolveUsagePricing,
  usageSettingKey,
  type UsagePriceRule
} from '../usage/pricing.js'

/**
 * 云资源用量后台接口。
 *
 * 边界：
 * - 只统计服务端四个语音入口（SOE 评测 / 一句话 ASR / 流式 ASR / TTS）；
 * - 不返回音频、识别文本、提示词、令牌，也不返回家庭主账号邮箱；
 * - 聚合表在 server 本地库，客户端 schema 与同步分区完全不变。
 */

const MAX_RANGE_DAYS = 366
const DEFAULT_RANGE_DAYS = 30
const OUTCOMES: UsageOutcome[] = [
  'success',
  'failure',
  'timeout',
  'rate_limited',
  'not_configured'
]

interface AdminIdentity {
  id: string
  email: string
}

interface UsageQuery {
  from: string
  to: string
  resource?: UsageResource
  familyId?: string
}

function adminOf(request: FastifyRequest): AdminIdentity {
  return (request as unknown as { __admin: AdminIdentity }).__admin
}

function dayOf(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function parseDay(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text) return null
  const day = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? text
    : Number.isFinite(Date.parse(text))
      ? dayOf(new Date(Date.parse(text)))
      : ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const time = Date.parse(`${day}T00:00:00.000Z`)
  return Number.isFinite(time) && dayOf(new Date(time)) === day ? day : null
}

function defaultRange(): { from: string; to: string } {
  const to = new Date()
  const from = new Date(to.getTime() - (DEFAULT_RANGE_DAYS - 1) * 24 * 60 * 60 * 1000)
  return { from: dayOf(from), to: dayOf(to) }
}

function daysBetween(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00.000Z`)
  const end = Date.parse(`${to}T00:00:00.000Z`)
  return Math.floor((end - start) / (24 * 60 * 60 * 1000)) + 1
}

/** 解析查询串；日期支持 YYYY-MM-DD 或 ISO 时间，非法值返回错误文案 */
function parseUsageQuery(
  request: FastifyRequest
): { ok: true; query: UsageQuery } | { ok: false; error: string } {
  const raw = (request.query ?? {}) as Record<string, unknown>
  const fallback = defaultRange()

  let from = fallback.from
  if (raw.from !== undefined && raw.from !== '') {
    const parsed = parseDay(raw.from)
    if (!parsed) return { ok: false, error: '开始日期格式不正确，请用 YYYY-MM-DD 或 ISO 时间' }
    from = parsed
  }
  let to = fallback.to
  if (raw.to !== undefined && raw.to !== '') {
    const parsed = parseDay(raw.to)
    if (!parsed) return { ok: false, error: '结束日期格式不正确，请用 YYYY-MM-DD 或 ISO 时间' }
    to = parsed
  }
  const days = daysBetween(from, to)
  if (days < 1) return { ok: false, error: '结束日期不能早于开始日期' }
  if (days > MAX_RANGE_DAYS) {
    return { ok: false, error: `一次最多查询 ${MAX_RANGE_DAYS} 天，请缩小日期范围` }
  }

  let resource: UsageResource | undefined
  if (typeof raw.resource === 'string' && raw.resource.trim()) {
    const value = raw.resource.trim()
    if (!(USAGE_RESOURCE_KEYS as string[]).includes(value)) {
      return { ok: false, error: '资源类型不正确，可选 soe / asr / asr_stream / tts' }
    }
    resource = value as UsageResource
  }

  const familyId =
    typeof raw.familyId === 'string' && raw.familyId.trim()
      ? raw.familyId.trim().slice(0, 120)
      : undefined

  return { ok: true, query: { from, to, resource, familyId } }
}

interface ResourceSummary {
  resource: UsageResource
  label: string
  unit: string
  unitLabel: string
  description: string
  events: number
  calls: number
  quantity: number
  cacheHits: number
  outcomes: Record<UsageOutcome, number>
  price: { configured: boolean; cnyPerUnit: string | null; source: string }
  quota: { configured: boolean; perMonth: number | null; months: number; freeQuota: number | null }
  billableQuantity: number
  amountCents: number | null
  amountCny: string | null
}

interface FamilyResourceSummary {
  resource: UsageResource
  calls: number
  quantity: number
  cacheHits: number
  amountCents: number | null
  amountCny: string | null
}

interface FamilySummary {
  familyId: string
  familyName: string
  events: number
  calls: number
  cacheHits: number
  amountCents: number | null
  amountCny: string | null
  amountComplete: boolean
  resources: FamilyResourceSummary[]
}

function buildUsageView(
  rows: ReturnType<Repository['aggregateUsage']>,
  query: UsageQuery,
  pricing: Record<UsageResource, UsagePriceRule>
) {
  const months = countMonths(query.from, query.to)
  const metas = USAGE_RESOURCES.filter((meta) => !query.resource || meta.key === query.resource)

  const familyMap = new Map<
    string,
    {
      familyName: string
      events: number
      calls: number
      cacheHits: number
      resources: Map<
        UsageResource,
        { calls: number; quantity: number; cacheHits: number }
      >
    }
  >()

  for (const row of rows) {
    const familyId = row.family_id
    const entry =
      familyMap.get(familyId) ??
      {
        familyName: row.family_name || '未知家庭',
        events: 0,
        calls: 0,
        cacheHits: 0,
        resources: new Map()
      }
    entry.events += Number(row.event_count) || 0
    entry.calls += Number(row.calls) || 0
    entry.cacheHits += Number(row.cache_hits) || 0
    const resourceEntry =
      entry.resources.get(row.resource) ?? { calls: 0, quantity: 0, cacheHits: 0 }
    resourceEntry.calls += Number(row.calls) || 0
    resourceEntry.quantity += Number(row.quantity) || 0
    resourceEntry.cacheHits += Number(row.cache_hits) || 0
    entry.resources.set(row.resource, resourceEntry)
    familyMap.set(familyId, entry)
  }

  const resources: ResourceSummary[] = metas.map((meta) => {
    const rule = pricing[meta.key]
    const outcomes = Object.fromEntries(OUTCOMES.map((outcome) => [outcome, 0])) as Record<
      UsageOutcome,
      number
    >
    let events = 0
    let calls = 0
    let quantity = 0
    let cacheHits = 0

    for (const row of rows) {
      if (row.resource !== meta.key) continue
      outcomes[row.outcome] = (outcomes[row.outcome] ?? 0) + (Number(row.event_count) || 0)
      events += Number(row.event_count) || 0
      calls += Number(row.calls) || 0
      quantity += Number(row.quantity) || 0
      cacheHits += Number(row.cache_hits) || 0
    }

    // 免费额度按家庭分别抵扣，金额与计费用量也按家庭累加
    let amountCents = 0
    let billableQuantity = 0
    for (const family of familyMap.values()) {
      const usage = family.resources.get(meta.key)
      if (!usage) continue
      const cost = computeUsageCost(usage.quantity, rule, months)
      billableQuantity += cost.billableQuantity
      if (cost.amountCents !== null) amountCents += cost.amountCents
    }

    const freeQuota = computeUsageCost(quantity, rule, months).freeQuota
    const configured = rule.unitPriceMicroYuan !== null
    return {
      resource: meta.key,
      label: meta.label,
      unit: meta.unit,
      unitLabel: meta.unitLabel,
      description: meta.description,
      events,
      calls,
      quantity,
      cacheHits,
      outcomes,
      price: {
        configured,
        cnyPerUnit: configured ? formatMicroYuan(rule.unitPriceMicroYuan) : null,
        source: rule.priceSource
      },
      quota: {
        configured: rule.quotaPerMonth !== null,
        perMonth: rule.quotaPerMonth,
        months,
        freeQuota
      },
      billableQuantity,
      amountCents: configured ? amountCents : null,
      amountCny: configured ? formatCents(amountCents) : null
    }
  })

  const families: FamilySummary[] = []
  for (const [familyId, family] of familyMap) {
    const resourceSummaries: FamilyResourceSummary[] = []
    let familyAmount = 0
    let amountComplete = true
    for (const meta of metas) {
      const usage = family.resources.get(meta.key)
      if (!usage) continue
      const rule = pricing[meta.key]
      const cost = computeUsageCost(usage.quantity, rule, months)
      if (cost.amountCents === null) amountComplete = false
      else familyAmount += cost.amountCents
      resourceSummaries.push({
        resource: meta.key,
        calls: usage.calls,
        quantity: usage.quantity,
        cacheHits: usage.cacheHits,
        amountCents: cost.amountCents,
        amountCny: cost.amountCny
      })
    }
    families.push({
      familyId,
      familyName: family.familyName,
      events: family.events,
      calls: family.calls,
      cacheHits: family.cacheHits,
      amountCents: amountComplete ? familyAmount : null,
      amountCny: amountComplete ? formatCents(familyAmount) : null,
      amountComplete,
      resources: resourceSummaries
    })
  }

  families.sort((a, b) => b.calls - a.calls || b.events - a.events)

  const pricedResources = resources.filter((item) => item.quantity > 0 || item.calls > 0)
  const amountComplete = pricedResources.every((item) => item.price.configured)
  const totalCents = resources.reduce((sum, item) => sum + (item.amountCents ?? 0), 0)

  return {
    range: {
      from: query.from,
      to: query.to,
      days: daysBetween(query.from, query.to),
      months
    },
    filter: {
      resource: query.resource ?? null,
      familyId: query.familyId ?? null
    },
    resources,
    totals: {
      events: resources.reduce((sum, item) => sum + item.events, 0),
      calls: resources.reduce((sum, item) => sum + item.calls, 0),
      cacheHits: resources.reduce((sum, item) => sum + item.cacheHits, 0),
      amountCents: amountComplete ? totalCents : null,
      amountCny: amountComplete ? formatCents(totalCents) : null,
      amountComplete
    },
    families,
    ranking: families.slice(0, 10).map((item) => ({
      familyName: item.familyName,
      calls: item.calls,
      amountCents: item.amountCents,
      amountCny: item.amountCny
    })),
    unavailable: USAGE_UNAVAILABLE,
    note: '只统计服务端四个语音入口的调用次数与计费用量；不记录音频、文本、提示词与令牌，家庭明细只展示家庭名。'
  }
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value)
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`
  return text
}

export function registerUsage(
  app: FastifyInstance,
  repo: Repository,
  config: ServerConfig
): void {
  const authenticateAdmin = createAdminAuth(repo, config.sessionSecret)

  const guard = async (request: FastifyRequest, reply: FastifyReply) => {
    const auth = authenticateAdmin(request)
    if (!auth) return reply.code(401).send({ ok: false, error: '未登录或会话已过期' })
    ;(request as unknown as { __admin?: AdminIdentity }).__admin = {
      id: auth.admin.id,
      email: auth.admin.email
    }
  }

  const audit = (
    request: FastifyRequest,
    action: string,
    targetType: string,
    targetId: string,
    detail: unknown
  ): void => {
    const admin = adminOf(request)
    repo.recordAdminAction({
      adminId: admin.id,
      action,
      targetType,
      targetId,
      detail,
      ip: request.ip
    })
    app.log.info(
      {
        event: 'relay.admin.action',
        action,
        targetType,
        targetId,
        adminIdHash: hashLogId(config.sessionSecret, 'admin', admin.id),
        result: 'ok'
      },
      '管理后台操作'
    )
  }

  const settingsView = () => {
    const pricing = resolveUsagePricing(repo, config)
    return {
      resources: USAGE_RESOURCES.map((meta) => {
        const rule = pricing[meta.key]
        return {
          resource: meta.key,
          label: meta.label,
          unit: meta.unit,
          unitLabel: meta.unitLabel,
          priceCnyPerUnit: formatMicroYuan(rule.unitPriceMicroYuan),
          priceSource: rule.priceSource,
          quotaPerMonth: rule.quotaPerMonth,
          quotaSource: rule.quotaSource
        }
      }),
      unavailable: USAGE_UNAVAILABLE,
      envFallback: {
        prices: config.usage?.prices ?? {},
        quotas: config.usage?.quotas ?? {}
      }
    }
  }

  app.get('/admin/api/usage', { preHandler: [guard] }, async (request, reply) => {
    const parsed = parseUsageQuery(request)
    if (!parsed.ok) return reply.code(400).send({ ok: false, error: parsed.error })
    const rows = repo.aggregateUsage(parsed.query)
    const pricing = resolveUsagePricing(repo, config)
    return {
      ok: true,
      ...buildUsageView(rows, parsed.query, pricing),
      settings: settingsView()
    }
  })

  app.get('/admin/api/usage/settings', { preHandler: [guard] }, async () => {
    return { ok: true, ...settingsView() }
  })

  app.patch('/admin/api/usage/settings', { preHandler: [guard] }, async (request, reply) => {
    const body = (request.body ?? {}) as Record<string, unknown>
    const prices = (body.prices ?? {}) as Record<string, unknown>
    const quotas = (body.quotas ?? {}) as Record<string, unknown>
    const changed: string[] = []
    const before: Record<string, unknown> = {}
    const after: Record<string, unknown> = {}

    for (const key of Object.keys(prices)) {
      if (!(USAGE_RESOURCE_KEYS as string[]).includes(key)) {
        return reply.code(400).send({ ok: false, error: `未知资源类型：${key}` })
      }
      const resource = key as UsageResource
      const settingKey = usageSettingKey('price', resource)
      const previous = repo.getSettingOrNull(settingKey)
      const raw = prices[key]
      let nextValue = ''
      let display: string | null = null
      if (!(raw === null || raw === '')) {
        const micro = parsePriceToMicroYuan(raw)
        if (micro === null) {
          return reply.code(400).send({ ok: false, error: `单价格式不正确：${resource}（元 / 计费单位，最多 6 位小数）` })
        }
        nextValue = String(micro)
        display = formatMicroYuan(micro)
      }
      if ((previous ?? '') === nextValue) continue
      repo.setSetting(settingKey, nextValue)
      before[`price.${resource}`] = previous ? formatMicroYuan(Number(previous)) : null
      after[`price.${resource}`] = display
      changed.push(`price.${resource}`)
    }

    for (const key of Object.keys(quotas)) {
      if (!(USAGE_RESOURCE_KEYS as string[]).includes(key)) {
        return reply.code(400).send({ ok: false, error: `未知资源类型：${key}` })
      }
      const resource = key as UsageResource
      const settingKey = usageSettingKey('quota', resource)
      const previous = repo.getSettingOrNull(settingKey)
      const raw = quotas[key]
      let nextValue = ''
      let display: number | null = null
      if (!(raw === null || raw === '')) {
        const value = typeof raw === 'number' ? raw : Number(raw)
        if (!Number.isInteger(value) || value < 0 || value > 1_000_000_000) {
          return reply.code(400).send({ ok: false, error: `免费额度需要是 0–1000000000 的整数：${resource}` })
        }
        nextValue = String(value)
        display = value
      }
      if ((previous ?? '') === nextValue) continue
      repo.setSetting(settingKey, nextValue)
      before[`quota.${resource}`] = previous === null || previous === '' ? null : Number(previous)
      after[`quota.${resource}`] = display
      changed.push(`quota.${resource}`)
    }

    if (!changed.length) {
      // 没有实际变化：不写审计，直接回当前配置
      return { ok: true, changed: [], ...settingsView() }
    }

    // 审计只记改了哪些字段与前后值；价格与额度都不是密钥
    audit(request, 'update_usage_pricing', 'setting', 'usage', { changed, before, after })
    return { ok: true, changed, ...settingsView() }
  })

  app.get('/admin/api/usage/export', { preHandler: [guard] }, async (request, reply) => {
    const parsed = parseUsageQuery(request)
    if (!parsed.ok) return reply.code(400).send({ ok: false, error: parsed.error })
    const rows = repo.aggregateUsage(parsed.query)
    const pricing = resolveUsagePricing(repo, config)
    const view = buildUsageView(rows, parsed.query, pricing)

    const header = [
      'section',
      'resource',
      'resource_label',
      'family',
      'unit',
      'events',
      'calls',
      'quantity',
      'free_quota',
      'billable_quantity',
      'amount_cny',
      'cache_hits'
    ]
    const lines = [header.join(',')]
    for (const item of view.resources) {
      lines.push(
        [
          'summary',
          item.resource,
          item.label,
          '全部家庭',
          item.unitLabel,
          item.events,
          item.calls,
          item.quantity,
          item.quota.freeQuota ?? '',
          item.billableQuantity,
          item.amountCny ?? '',
          item.cacheHits
        ]
          .map(csvCell)
          .join(',')
      )
    }
    for (const family of view.families) {
      for (const item of family.resources) {
        const meta = USAGE_RESOURCES.find((entry) => entry.key === item.resource)
        lines.push(
          [
            'family',
            item.resource,
            meta?.label ?? item.resource,
            family.familyName,
            meta?.unitLabel ?? '',
            '',
            item.calls,
            item.quantity,
            '',
            '',
            item.amountCny ?? '',
            item.cacheHits
          ]
            .map(csvCell)
            .join(',')
        )
      }
    }

    // BOM 让 Excel 直接按 UTF-8 打开中文家庭名
    const csv = `\uFEFF${lines.join('\r\n')}\r\n`
    reply.header(
      'Content-Disposition',
      `attachment; filename="growbuddy-usage-${parsed.query.from}-${parsed.query.to}.csv"`
    )
    return reply.type('text/csv; charset=utf-8').send(csv)
  })
}
