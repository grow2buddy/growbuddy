import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./account', () => ({
  ensureIotAuth: vi.fn(async () => ({
    ssecurity: Buffer.alloc(32, 1).toString('base64'),
    cUserId: 'user',
    serviceToken: 'service-token'
  })),
  getAuth: vi.fn(() => ({ deviceId: 'device' })),
  MI_UA: 'test-agent',
  refreshIotToken: vi.fn(async () => undefined)
}))

import { getDeviceProps } from './tv'

const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

describe('getDeviceProps', () => {
  it('通过 /miotspec/prop/get 只读查询并保留每项状态码', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      code: 0,
      result: [{ did: '123', siid: 2, piid: 1, value: 24.5, code: 0 }]
    }), { status: 200 }))
    await expect(getDeviceProps('123', [{ siid: 2, piid: 1 }])).resolves.toEqual([
      { siid: 2, piid: 1, value: 24.5, code: 0 }
    ])
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.io.mi.com/app/miotspec/prop/get')
    const params = new URLSearchParams(init.body as string)
    expect(JSON.parse(params.get('data') ?? '{}')).toEqual({ params: [{ did: '123', siid: 2, piid: 1 }] })
    expect(JSON.stringify(init)).not.toContain('prop/set')
  })

  it('拒绝非法 did、空/重复属性和未知参数字段且不发起请求', async () => {
    const invalid: Array<[string, Array<{ siid: number; piid: number }>]> = [
      ['123/other', [{ siid: 2, piid: 1 }]],
      ['123', []],
      ['123', [{ siid: 0, piid: 1 }]],
      ['123', [{ siid: 2, piid: 1 }, { siid: 2, piid: 1 }]],
      ['123', [{ siid: 2, piid: 1, value: 3 } as unknown as { siid: number; piid: number }]]
    ]
    for (const [did, props] of invalid) await expect(getDeviceProps(did, props)).rejects.toThrow()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('云端错误、网络失败和异常结果均向上报告', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 500, message: 'cloud failed' }), { status: 200 }))
    await expect(getDeviceProps('123', [{ siid: 2, piid: 1 }])).rejects.toThrow('cloud failed')
    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await expect(getDeviceProps('123', [{ siid: 2, piid: 1 }])).rejects.toThrow('offline')
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 0, result: {} }), { status: 200 }))
    await expect(getDeviceProps('123', [{ siid: 2, piid: 1 }])).rejects.toThrow('格式异常')
  })
})
