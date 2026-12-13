import { describe, expect, it } from 'vitest'
import { buildBeaconPayload, broadcastTargets, TV_BEACON_PORT } from './beacon'

describe('电视自动发现广播', () => {
  it('广播内容带服务标识、地址列表与令牌', () => {
    const payload = buildBeaconPayload({
      name: 'LOYS',
      urls: ['http://192.168.1.23:18760', ''],
      token: 'abc123',
      appVersion: '1.16.6'
    })
    expect(payload).toEqual({
      service: 'growbuddy-tv',
      proto: 1,
      name: 'LOYS',
      urls: ['http://192.168.1.23:18760'],
      token: 'abc123',
      appVersion: '1.16.6'
    })
    // 电视端写死了同一个端口，改端口要一起改
    expect(TV_BEACON_PORT).toBe(18770)
  })

  it('广播地址都是合法的 IPv4 广播，且包含受限广播地址', () => {
    const targets = broadcastTargets()
    expect(targets).toContain('255.255.255.255')
    for (const target of targets) {
      expect(target).toMatch(/^\d{1,3}(\.\d{1,3}){3}$/)
      for (const part of target.split('.')) {
        const value = Number(part)
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(255)
      }
    }
  })
})