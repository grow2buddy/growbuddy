import { describe, expect, it } from 'vitest'
import { containsBusinessContent, redactText, sanitizeLogMessage } from './redact'

const options = {
  userDataDir: 'C:\\Users\\Alice\\AppData\\Roaming\\GrowBuddy',
  homeDir: 'C:\\Users\\Alice'
}

describe('诊断包脱敏', () => {
  it('替换用户目录与应用数据目录', () => {
    expect(redactText('C:\\Users\\Alice\\AppData\\Roaming\\GrowBuddy\\logs', options)).toBe(
      '<userData>\\logs'
    )
    expect(redactText('C:\\Users\\Alice\\Documents\\a.txt', options)).toBe('<home>\\Documents\\a.txt')
  })

  it('抹掉令牌、邮箱、手机号、IP 与长哈希', () => {
    const text = redactText(
      'Authorization: Bearer abcdef123456789 token=plain-secret a@b.com 13800138000 10.1.2.3 ' +
        '0123456789abcdef0123456789abcdef',
      options
    )
    expect(text).not.toContain('abcdef123456789')
    expect(text).not.toContain('plain-secret')
    expect(text).not.toContain('a@b.com')
    expect(text).not.toContain('13800138000')
    expect(text).not.toContain('10.1.2.3')
    expect(text).not.toContain('0123456789abcdef')
    expect(text).toContain('<email>')
    expect(text).toContain('<phone>')
    expect(text).toContain('<ip>')
    expect(text).toContain('<hash>')
  })

  it('抹掉 JSON 里的业务字段值', () => {
    const text = redactText(
      '{"childName":"小明","poem":"静夜思","deviceId":"dev_123","token":"secret-token"}',
      options
    )
    expect(text).toContain('"childName":"<redacted>"')
    expect(text).toContain('"poem":"<redacted>"')
    expect(text).toContain('"deviceId":"<redacted>"')
    expect(text).not.toContain('小明')
    expect(text).not.toContain('静夜思')
  })

  it('识别可能包含业务内容的日志', () => {
    expect(containsBusinessContent('背诵评测成功')).toBe(true)
    expect(containsBusinessContent('transcript 内容')).toBe(true)
    expect(containsBusinessContent('数据库连接失败')).toBe(false)
  })

  it('日志摘要只保留模板前缀与错误码', () => {
    expect(sanitizeLogMessage('同步失败：家庭名 小明家', options)).toBe('')
    expect(sanitizeLogMessage('背诵评测失败：静夜思', options)).toBe('')
    expect(sanitizeLogMessage('连接失败：ECONNREFUSED 192.168.1.10:8787', options)).toBe(
      '连接失败：ECONNREFUSED'
    )
    expect(sanitizeLogMessage('投屏失败：小卧室电视', options)).toBe('投屏失败：<detail>')
    expect(sanitizeLogMessage('投屏在准备阶段被中止（小卧室电视）', options)).toBe(
      '投屏在准备阶段被中止（<detail>）'
    )
    expect(sanitizeLogMessage('同步失败 {"transcript":"今天下雨了"}', options)).toBe('')
    expect(sanitizeLogMessage('[perf] main-window-ready-to-show +3326ms', options)).toBe(
      '[perf] main-window-ready-to-show +3326ms'
    )
  })
})
