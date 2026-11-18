import type { MemoryItem, MemoryKind } from '../types'

const VALID_KINDS: MemoryKind[] = ['habit', 'preference', 'interest', 'trait', 'event', 'limit']

export function isValidMemoryKind(value: unknown): value is MemoryKind {
  return typeof value === 'string' && (VALID_KINDS as string[]).includes(value)
}

export function memoryKindLabel(kind: MemoryKind): string {
  switch (kind) {
    case 'habit':
      return '习惯'
    case 'preference':
      return '偏好'
    case 'interest':
      return '兴趣'
    case 'trait':
      return '性格'
    case 'event':
      return '事件'
    case 'limit':
      return '限制'
  }
}

const PUNCTUATION = /[\s，。！？、；：""''（）()【】[\]…·,.!?;:'"—-]/g

export function normalizeMemoryText(text: string): string {
  return text.toLowerCase().replace(PUNCTUATION, '')
}

function tokens(text: string): string[] {
  const normalized = normalizeMemoryText(text)
  if (!normalized) return []
  const result = new Set<string>()
  for (let i = 0; i < normalized.length - 1; i += 1) {
    result.add(normalized.slice(i, i + 2))
  }
  if (normalized.length === 1) result.add(normalized)
  for (const word of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (word.length > 1) result.add(word)
  }
  return [...result]
}

export function keywordScore(content: string, tags: string[], queryText: string): number {
  if (!queryText.trim()) return 0
  const queryTokens = new Set(tokens(queryText))
  if (queryTokens.size === 0) return 0
  const contentTokens = new Set(tokens(content))
  let hits = 0
  for (const token of queryTokens) {
    if (contentTokens.has(token)) hits += 1
  }
  let score = Math.min(20, hits * 2)
  for (const tag of tags) {
    if (tag && (queryText.includes(tag) || tag.includes(queryText))) score += 8
  }
  return score
}

export interface MemoryQuery {
  text?: string
  kind?: MemoryKind
  tags?: string[]
}

export interface SelectMemoryOptions {
  limit?: number
  maxChars?: number
  now?: Date
}

/** 结构化过滤 + 关键词 + 置顶/置信度/时效排序（本期不使用向量） */
export function selectMemories(
  memories: MemoryItem[],
  childId: string,
  query: MemoryQuery = {},
  options: SelectMemoryOptions = {}
): MemoryItem[] {
  const { limit = 20, maxChars = 1200, now = new Date() } = options
  const scored = memories
    .filter((memory) => memory.childId === childId && memory.status === 'active')
    .map((memory) => {
      let score = memory.pinned ? 100 : 0
      score += memory.confidence * 20
      if (query.kind && memory.kind === query.kind) score += 6
      if (query.tags?.length) {
        const matched = query.tags.filter((tag) => memory.tags.includes(tag)).length
        score += matched * 6
      }
      if (query.text) score += keywordScore(memory.content, memory.tags, query.text)
      const seen = Date.parse(memory.lastSeenAt || memory.updatedAt)
      if (Number.isFinite(seen)) {
        const days = (now.getTime() - seen) / 86400000
        if (days <= 30) score += 5
        else if (days <= 90) score += 2
      }
      return { memory, score }
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.memory.pinned) - Number(a.memory.pinned) ||
        b.memory.confidence - a.memory.confidence ||
        Date.parse(b.memory.lastSeenAt || b.memory.updatedAt) -
          Date.parse(a.memory.lastSeenAt || a.memory.updatedAt)
    )

  const result: MemoryItem[] = []
  let chars = 0
  for (const { memory } of scored) {
    if (result.length >= limit) break
    if (chars + memory.content.length > maxChars && result.length > 0) break
    result.push(memory)
    chars += memory.content.length
  }
  return result
}

export interface IncomingMemory {
  kind: MemoryKind
  content: string
  confidence?: number
  evidence?: string[]
  tags?: string[]
}

function newId(): string {
  return `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function memoryKey(memory: Pick<MemoryItem, 'kind' | 'content'>): string {
  return `${memory.kind}:${normalizeMemoryText(memory.content)}`
}

/** 同孩子 + 同类型 + 归一化内容一致视为同一条，合并置信度与证据 */
export function mergeMemories(
  existing: MemoryItem[],
  childId: string,
  incoming: IncomingMemory[],
  nowISO: string,
  maxPerChild = 200
): MemoryItem[] {
  const next = existing.map((memory) => ({ ...memory }))
  for (const item of incoming) {
    if (!isValidMemoryKind(item.kind)) continue
    const content = item.content.trim().slice(0, 80)
    if (!content) continue
    const key = memoryKey({ kind: item.kind, content })
    const confidence = Math.max(0, Math.min(1, item.confidence ?? 0.6))
    const index = next.findIndex(
      (memory) =>
        memory.childId === childId &&
        memory.status === 'active' &&
        memoryKey(memory) === key
    )
    if (index >= 0) {
      const current = next[index]
      next[index] = {
        ...current,
        confidence: Math.min(0.95, Math.max(current.confidence + 0.1, confidence)),
        evidence: Array.from(new Set([...current.evidence, ...(item.evidence ?? [])])).slice(-5),
        tags: Array.from(new Set([...current.tags, ...(item.tags ?? [])])).slice(0, 6),
        lastSeenAt: nowISO,
        updatedAt: nowISO
      }
      continue
    }
    next.push({
      id: newId(),
      childId,
      kind: item.kind,
      content,
      tags: (item.tags ?? []).slice(0, 6),
      confidence,
      source: 'ai',
      evidence: (item.evidence ?? []).slice(0, 5),
      pinned: false,
      status: 'active',
      createdAt: nowISO,
      updatedAt: nowISO,
      lastSeenAt: nowISO
    })
  }
  return trimMemories(next, childId, maxPerChild)
}

/** 超出上限时归档置信度最低且未置顶的记忆 */
export function trimMemories(
  memories: MemoryItem[],
  childId: string,
  maxPerChild = 200
): MemoryItem[] {
  const mine = memories.filter(
    (memory) => memory.childId === childId && memory.status === 'active'
  )
  if (mine.length <= maxPerChild) return memories
  const removable = mine
    .filter((memory) => !memory.pinned)
    .sort(
      (a, b) =>
        a.confidence - b.confidence ||
        Date.parse(a.lastSeenAt || a.updatedAt) - Date.parse(b.lastSeenAt || b.updatedAt)
    )
  const archiveIds = new Set(
    removable.slice(0, mine.length - maxPerChild).map((memory) => memory.id)
  )
  if (archiveIds.size === 0) return memories
  return memories.map((memory) =>
    archiveIds.has(memory.id) ? { ...memory, status: 'archived', updatedAt: new Date().toISOString() } : memory
  )
}
