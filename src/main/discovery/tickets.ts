import { randomBytes } from 'node:crypto'

/**
 * 短期接入票据：广播里带的是「一次性票据」，不是长期令牌。
 *
 * 为什么这么做——广播是明文的，同一个 Wi-Fi 下的任何人（包括租客、访客、
 * 隔壁蹭网的邻居）都能抓到。如果直接把令牌播出去，等于把家门钥匙贴在楼道里。
 * 票据只能换一次令牌、60 秒后作废，抓到也只能在你来不及用时抢一次，
 * 而且换到的令牌还能被电脑端随时作废。
 */
export const TICKET_TTL_MS = 60_000
/** 广播里复用的票据：快过期前提前换一张新的，避免每 5 秒都生成 */
const TICKET_REFRESH_AHEAD_MS = 20_000

interface TicketRecord {
  serviceId: string
  expiresAt: number
}

const tickets = new Map<string, TicketRecord>()

function sweep(now: number): void {
  for (const [value, record] of tickets) {
    if (record.expiresAt <= now) tickets.delete(value)
  }
}

export function mintTicket(serviceId: string, ttlMs = TICKET_TTL_MS): { ticket: string; expiresAt: number } {
  const now = Date.now()
  sweep(now)
  const ticket = randomBytes(12).toString('hex')
  const expiresAt = now + ttlMs
  tickets.set(ticket, { serviceId, expiresAt })
  return { ticket, expiresAt }
}

/** 广播用：同一服务在有效期内复用同一张票据 */
export function currentTicket(serviceId: string): string {
  const now = Date.now()
  for (const [value, record] of tickets) {
    if (record.serviceId !== serviceId) continue
    if (record.expiresAt - now > TICKET_REFRESH_AHEAD_MS) return value
  }
  return mintTicket(serviceId).ticket
}

/** 兑换票据：对得上服务、没过期就作废它并返回 true（单次使用） */
export function consumeTicket(ticket: string, serviceId: string): boolean {
  if (!ticket) return false
  const now = Date.now()
  sweep(now)
  const record = tickets.get(ticket)
  if (!record) return false
  if (record.serviceId !== serviceId) return false
  tickets.delete(ticket)
  return true
}

export function clearTickets(): void {
  tickets.clear()
}

export function ticketCount(): number {
  sweep(Date.now())
  return tickets.size
}