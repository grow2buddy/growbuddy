import { describe, expect, it } from 'vitest'
import {
  isMiDeviceUnreachable,
  miErrorCodeOf,
  miErrorHint,
  miErrorText
} from './codes'

describe('miErrorCodeOf', () => {
  it('优先读异常上的结构化 code', () => {
    const error = Object.assign(new Error('设备未响应'), { code: -704042011 })
    expect(miErrorCodeOf(error)).toBe(-704042011)
  })

  it('能从「电视没有响应（-704040005）」这类文案里解析', () => {
    expect(miErrorCodeOf(new Error('电视没有响应（-704040005）'))).toBe(-704040005)
    expect(miErrorCodeOf('场景执行失败(-704040005)')).toBe(-704040005)
  })

  it('普通网络错误不带米家码', () => {
    expect(miErrorCodeOf(new Error('fetch failed'))).toBeNull()
    expect(miErrorCodeOf(null)).toBeNull()
  })
})

describe('isMiDeviceUnreachable', () => {
  it('远程开机/关机无响应属于设备没接住指令', () => {
    expect(isMiDeviceUnreachable(-704040005)).toBe(true)
    expect(isMiDeviceUnreachable(-704042011)).toBe(true)
  })

  it('未知码与空值不算', () => {
    expect(isMiDeviceUnreachable(-704010000)).toBe(false)
    expect(isMiDeviceUnreachable(null)).toBe(false)
  })
})

describe('miErrorHint', () => {
  it('设备未响应时给出可操作的中文提示', () => {
    const hint = miErrorHint(-704040005)
    expect(hint).toContain('电视未响应')
    expect(hint).toContain('米家场景')
  })

  it('没有码或未知码不编造提示', () => {
    expect(miErrorHint(null)).toBe('')
    expect(miErrorHint(-999999)).toBe('')
  })
})

describe('miErrorText', () => {
  it('原始信息后补一条提示', () => {
    const text = miErrorText(new Error('电视没有响应（-704040005）'), '打开电视失败')
    expect(text).toContain('电视没有响应（-704040005）')
    expect(text).toContain('电视未响应')
  })

  it('没有码时保持原样，不重复拼接', () => {
    expect(miErrorText(new Error('fetch failed'), '打开电视失败')).toBe('fetch failed')
    expect(miErrorText('', '打开电视失败')).toBe('打开电视失败')
  })
})
