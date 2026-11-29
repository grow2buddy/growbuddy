import { createServer } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import type { TvSetupCandidate } from '../../shared/types'
import { isPrivateIPv4 } from '../../shared/tv'
import { localSubnetHosts, mergeCandidates, probePort } from './scan'

describe('isPrivateIPv4', () => {
  it('只接受常见局域网私有地址', () => {
    expect(isPrivateIPv4('192.168.31.105')).toBe(true)
    expect(isPrivateIPv4('10.0.0.5')).toBe(true)
    expect(isPrivateIPv4('172.16.8.2')).toBe(true)
    expect(isPrivateIPv4('172.31.255.254')).toBe(true)
  })

  it('排除 VPN、APIPA 与公网地址，避免扫出大量假电视', () => {
    expect(isPrivateIPv4('28.0.0.1')).toBe(false)
    expect(isPrivateIPv4('169.254.60.61')).toBe(false)
    expect(isPrivateIPv4('172.32.0.1')).toBe(false)
    expect(isPrivateIPv4('8.8.8.8')).toBe(false)
    expect(isPrivateIPv4('not-an-ip')).toBe(false)
  })
})

describe('localSubnetHosts', () => {
  it('展开 /24 并跳过本机地址', () => {
    const hosts = localSubnetHosts('192.168.31.5')
    expect(hosts).toHaveLength(253)
    expect(hosts[0]).toBe('192.168.31.1')
    expect(hosts).not.toContain('192.168.31.5')
    expect(hosts[hosts.length - 1]).toBe('192.168.31.254')
  })

  it('非法地址返回空数组', () => {
    expect(localSubnetHosts('not-an-ip')).toEqual([])
    expect(localSubnetHosts('192.168.1.300')).toEqual([])
  })
})

describe('mergeCandidates', () => {
  it('同一 IP 合并为一条，DLNA 名称优先', () => {
    const candidates: TvSetupCandidate[] = [
      { host: '192.168.31.20', port: 5555, name: '192.168.31.20', source: 'scan' },
      { host: '192.168.31.20', port: 5555, name: '客厅电视', source: 'dlna' }
    ]
    const merged = mergeCandidates(candidates)
    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({
      host: '192.168.31.20',
      name: '客厅电视',
      source: 'dlna'
    })
  })

  it('保留最强的 adb 状态', () => {
    const merged = mergeCandidates([
      { host: '192.168.31.21', port: 5555, name: '电视', source: 'adb', adbState: 'unauthorized' },
      { host: '192.168.31.21', port: 5555, name: '192.168.31.21', source: 'scan' }
    ])
    expect(merged[0].adbState).toBe('unauthorized')
  })

  it('已授权设备排在前面', () => {
    const merged = mergeCandidates([
      { host: '192.168.31.30', port: 5555, name: 'A', source: 'scan', adbState: 'unknown' },
      { host: '192.168.31.10', port: 5555, name: 'B', source: 'adb', adbState: 'device' }
    ])
    expect(merged.map((item) => item.host)).toEqual(['192.168.31.10', '192.168.31.30'])
  })

  it('忽略没有 host 的候选', () => {
    expect(mergeCandidates([{ host: '  ', port: 5555, name: 'x', source: 'scan' }])).toEqual([])
  })
})

describe('probePort', () => {
  const servers: Array<ReturnType<typeof createServer>> = []

  afterEach(() => {
    for (const server of servers.splice(0)) server.close()
  })

  it('端口开放时返回 true', async () => {
    const server = createServer()
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    expect(await probePort('127.0.0.1', port, 1000)).toBe(true)
  })

  it('端口关闭时返回 false', async () => {
    const server = createServer()
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address ? address.port : 0
    await new Promise<void>((resolve) => server.close(() => resolve()))
    servers.length = 0
    expect(await probePort('127.0.0.1', port, 800)).toBe(false)
  })
})
