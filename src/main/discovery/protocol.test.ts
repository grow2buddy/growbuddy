import { describe, expect, it } from 'vitest'
import {
  LAN_DISCOVERY_PORT,
  LAN_PROTOCOL_VERSION,
  broadcastTargets,
  buildLanPayload,
  isPrivateAddress,
  lanAddressesFrom,
  parseLanPayload,
  parseLanQuery,
  serverIdOf
} from './protocol'

describe('通用局域网发现协议（v2）', () => {
  it('广播内容带服务清单、票据与有效期，不带长期令牌', () => {
    const payload = buildLanPayload({
      name: 'LOYS',
      urls: ['http://192.168.1.23:18760', ''],
      appVersion: '1.16.9',
      serverId: 'abc123',
      services: [
        { id: 'tv', path: '/tv-link', ticket: 't-1' },
        { id: 'cast', path: '/tv' }
      ]
    })
    expect(payload.service).toBe('growbuddy')
    expect(payload.proto).toBe(LAN_PROTOCOL_VERSION)
    expect(payload.serverId).toBe('abc123')
    expect(payload.urls).toEqual(['http://192.168.1.23:18760'])
    expect(payload.services).toEqual([
      { id: 'tv', path: '/tv-link', ticket: 't-1' },
      { id: 'cast', path: '/tv' }
    ])
    expect(payload.ttlMs).toBeGreaterThan(0)
    // 端口被电视端 Discovery.java 写死，改这里必须同步改安卓侧
    expect(LAN_DISCOVERY_PORT).toBe(18771)
    expect(JSON.stringify(payload)).not.toContain('token')
  })

  it('解析时拒绝旧格式、缺地址和低版本广播', () => {
    expect(parseLanPayload('not json')).toBeNull()
    expect(parseLanPayload(JSON.stringify({ service: 'growbuddy-tv', proto: 1 }))).toBeNull()
    expect(
      parseLanPayload(
        JSON.stringify({ service: 'growbuddy', proto: 2, serverId: 'a', urls: [] })
      )
    ).toBeNull()
    expect(
      parseLanPayload(
        JSON.stringify({
          service: 'growbuddy',
          proto: 2,
          serverId: 'a',
          name: 'PC',
          urls: ['http://192.168.1.2:18760'],
          services: [{ id: 'tv', path: '/tv-link', ticket: 'x' }],
          ttlMs: 15000
        })
      )
    ).toMatchObject({ serverId: 'a', urls: ['http://192.168.1.2:18760'] })
  })

  it('设备主动查询能被识别，普通广播不会当成查询', () => {
    expect(parseLanQuery(JSON.stringify({ gb: 'query', proto: 2, dev: 'tv' }))).toEqual({ dev: 'tv' })
    expect(parseLanQuery(JSON.stringify({ service: 'growbuddy' }))).toBeNull()
    expect(parseLanQuery('')).toBeNull()
  })

  it('serverId 稳定且非空', () => {
    const first = serverIdOf()
    expect(first).toMatch(/^[0-9a-f]{16}$/)
    expect(serverIdOf()).toBe(first)
  })

  it('广播地址合法，且包含受限广播地址', () => {
    const targets = broadcastTargets()
    expect(targets).toContain('255.255.255.255')
    for (const target of targets) {
      expect(target).toMatch(/^\d{1,3}(\.\d{1,3}){3}$/)
    }
  })

  it('给手机的直连地址只保留真实私网，排除虚拟网卡并按常见网段排序', () => {
    const hosts = lanAddressesFrom([
      { name: 'FlClash', family: 'IPv4', address: '28.0.0.1', internal: false },
      { name: 'vEthernet (Default Switch)', family: 'IPv4', address: '172.17.192.1', internal: false },
      { name: 'vEthernet (Home)', family: 'IPv4', address: '192.168.31.105', internal: false },
      { name: '以太网', family: 'IPv4', address: '10.0.0.8', internal: false },
      { name: 'Loopback', family: 'IPv4', address: '127.0.0.1', internal: true },
      { name: 'WLAN', family: 'IPv6', address: 'fe80::1', internal: false },
      { name: '以太网', family: 'IPv4', address: '169.254.10.20', internal: false },
      { name: '以太网', family: 'IPv4', address: '192.168.31.105', internal: false }
    ])
    expect(hosts).toEqual(['192.168.31.105', '10.0.0.8'])
  })

  it('只认内网来源，公网地址一律拒绝', () => {
    expect(isPrivateAddress('192.168.31.162')).toBe(true)
    expect(isPrivateAddress('::ffff:192.168.31.105')).toBe(true)
    expect(isPrivateAddress('10.1.2.3')).toBe(true)
    expect(isPrivateAddress('172.20.0.5')).toBe(true)
    expect(isPrivateAddress('8.8.8.8')).toBe(false)
    expect(isPrivateAddress('172.40.0.5')).toBe(false)
  })
})