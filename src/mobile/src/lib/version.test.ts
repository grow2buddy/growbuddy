import { describe, expect, it, vi } from 'vitest'
import { APP_VERSION } from '@shared/version'

vi.mock('@capacitor/app', () => ({
  App: {
    // 浏览器预览 / 插件不可用时，Capacitor 会抛错
    getInfo: vi.fn().mockRejectedValue(new Error('not implemented'))
  }
}))

import { MOBILE_VERSION_FALLBACK, loadMobileVersion, mobileVersion } from './version'

describe('mobileVersion 兜底', () => {
  it('兜底版本与共享 APP_VERSION 同源，不再手写版本号', () => {
    expect(MOBILE_VERSION_FALLBACK).toBe(APP_VERSION)
  })

  it('原生版本读取失败时走回退值', async () => {
    await expect(loadMobileVersion()).resolves.toBe(MOBILE_VERSION_FALLBACK)
    expect(mobileVersion()).toBe(MOBILE_VERSION_FALLBACK)
  })
})
