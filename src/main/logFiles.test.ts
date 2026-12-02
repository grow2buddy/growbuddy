import { describe, expect, it } from 'vitest'
import { dailyLogFileName, parseDailyLogDate, shouldDeleteLog } from './logFiles'

describe('日志按天分文件', () => {
  it('按本地日期生成文件名', () => {
    expect(dailyLogFileName(new Date(2026, 10, 30, 23, 59, 59))).toBe('main-2026-11-30.log')
    expect(dailyLogFileName(new Date(2026, 0, 5, 0, 0, 1))).toBe('main-2026-01-05.log')
  })

  it('能解析按天文件与归档文件里的日期', () => {
    const date = parseDailyLogDate('main-2026-11-30.log')
    expect(date?.getFullYear()).toBe(2026)
    expect(date?.getMonth()).toBe(10)
    expect(date?.getDate()).toBe(30)
    expect(parseDailyLogDate('main-2026-11-30.old.log')?.getDate()).toBe(30)
    expect(parseDailyLogDate('main.log')).toBeNull()
    expect(parseDailyLogDate('renderer.log')).toBeNull()
    expect(parseDailyLogDate('main-2026-02-31.log')).toBeNull()
  })

  it('只删除超过保留天数的日志，遗留文件按修改时间判断', () => {
    const now = new Date(2026, 10, 30, 18, 0, 0)
    expect(shouldDeleteLog('main-2026-10-30.log', 0, now)).toBe(true)
    expect(shouldDeleteLog('main-2026-11-01.log', 0, now)).toBe(false)
    expect(shouldDeleteLog('main-2026-11-30.old.log', 0, now)).toBe(false)
    expect(shouldDeleteLog('main-2026-10-31.log', 0, now)).toBe(false)

    const longAgo = new Date(2026, 9, 1).getTime()
    expect(shouldDeleteLog('main.log', longAgo, now)).toBe(true)
    expect(shouldDeleteLog('main.log', now.getTime(), now)).toBe(false)
  })

  it('保留天数可配置', () => {
    const now = new Date(2026, 10, 30, 12, 0, 0)
    expect(shouldDeleteLog('main-2026-11-25.log', 0, now, 7)).toBe(false)
    expect(shouldDeleteLog('main-2026-11-20.log', 0, now, 7)).toBe(true)
  })
})
