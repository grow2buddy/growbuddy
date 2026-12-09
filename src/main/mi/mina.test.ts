import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const minaRequest = vi.fn()

vi.mock('./account', () => ({
  minaRequest: (...args: unknown[]) => minaRequest(...args),
  ensureIotAuth: vi.fn(),
  getAuth: vi.fn(() => null),
  MI_UA: 'test-agent',
  refreshIotToken: vi.fn(),
  loadAuth: vi.fn(),
  saveAuth: vi.fn(),
  clearAuth: vi.fn(),
  newDeviceId: vi.fn(() => 'device'),
  refreshServiceToken: vi.fn()
}))

import { SpeakTimeoutError, textToSpeech } from './mina'

beforeEach(() => {
  minaRequest.mockReset()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('textToSpeech', () => {
  it('正常返回时不抛错，并按单次最长 100 字裁剪', async () => {
    minaRequest.mockResolvedValue({ code: 0 })
    const long = '宝'.repeat(150)
    await expect(textToSpeech('device-1', long)).resolves.toBeUndefined()
    const [, payload] = minaRequest.mock.calls[0] as [string, { message: string }]
    const text = (JSON.parse(payload.message) as { text: string }).text
    expect(text.endsWith('…')).toBe(true)
    expect(text.length).toBe(100)
  })

  it('超过 3 秒没有响应就抛超时，而不是无限等待', async () => {
    vi.useFakeTimers()
    minaRequest.mockReturnValue(new Promise(() => {}))
    const task = textToSpeech('device-1', '该打卡啦')
    const assertion = expect(task).rejects.toBeInstanceOf(SpeakTimeoutError)
    await vi.advanceTimersByTimeAsync(3000)
    await assertion
  })

  it('服务端回 timed out 时重试一次', async () => {
    minaRequest
      .mockResolvedValueOnce({ code: 1, message: 'request timed out' })
      .mockResolvedValueOnce({ code: 0 })
    await expect(textToSpeech('device-1', '该打卡啦')).resolves.toBeUndefined()
    expect(minaRequest).toHaveBeenCalledTimes(2)
  })

  it('设备报错时不再重试，直接向上报', async () => {
    minaRequest.mockResolvedValue({ code: 1, message: '设备离线' })
    await expect(textToSpeech('device-1', '该打卡啦')).rejects.toThrow('设备离线')
    expect(minaRequest).toHaveBeenCalledTimes(1)
  })
})