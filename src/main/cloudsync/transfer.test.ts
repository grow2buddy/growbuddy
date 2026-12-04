import { describe, expect, it } from 'vitest'
import { downloadTransferId } from './transfer'

describe('downloadTransferId', () => {
  it('从服务端请求 id 还原 transferId', () => {
    expect(downloadTransferId('m_12')).toBe(12)
    expect(downloadTransferId('m_0')).toBe(0)
  })

  it('优先使用显式 transferId', () => {
    expect(downloadTransferId('m_12', 7)).toBe(7)
    expect(downloadTransferId('sync:manifest', 7)).toBe(7)
  })

  it('无法解析时返回 null，由调用方兜底', () => {
    expect(downloadTransferId('sync:manifest')).toBeNull()
    expect(downloadTransferId('m_abc')).toBeNull()
  })
})
