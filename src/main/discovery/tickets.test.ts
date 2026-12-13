import { afterEach, describe, expect, it } from 'vitest'
import { clearTickets, consumeTicket, currentTicket, mintTicket, ticketCount } from './tickets'

afterEach(() => clearTickets())

describe('短期接入票据', () => {
  it('票据只能换一次，换过就作废', () => {
    const { ticket } = mintTicket('tv')
    expect(consumeTicket(ticket, 'tv')).toBe(true)
    expect(consumeTicket(ticket, 'tv')).toBe(false)
  })

  it('换错服务不算数，票据仍然可用', () => {
    const { ticket } = mintTicket('tv')
    expect(consumeTicket(ticket, 'cast')).toBe(false)
    expect(consumeTicket(ticket, 'tv')).toBe(true)
  })

  it('过期票据不能兑换', () => {
    const { ticket } = mintTicket('tv', -1)
    expect(consumeTicket(ticket, 'tv')).toBe(false)
  })

  it('广播复用同一张票据，避免每 5 秒新生成', () => {
    const first = currentTicket('tv')
    expect(currentTicket('tv')).toBe(first)
    expect(currentTicket('cast')).not.toBe(first)
    expect(ticketCount()).toBeGreaterThanOrEqual(2)
  })
})