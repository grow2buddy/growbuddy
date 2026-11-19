import { describe, expect, it } from 'vitest'
import {
  diagnoseOutput,
  normalizeOutputLine,
  outputMatches,
  sameOutputLine
} from './codeOutput'

describe('codeOutput', () => {
  it('保留行首空格，只忽略行尾空白', () => {
    expect(normalizeOutputLine('  *   ')).toBe('  *')
    expect(normalizeOutputLine('*')).toBe('*')
    expect(sameOutputLine('  *', '*')).toBe(false)
  })

  it('数字比较兼容空格', () => {
    expect(sameOutputLine(' 3 ', '3')).toBe(true)
    expect(sameOutputLine('', '0')).toBe(false)
    expect(sameOutputLine('   ', '0')).toBe(false)
  })

  it('精确模式要求每一行、每个缩进都一致', () => {
    const expected = ['  *', ' ***', '*****']
    expect(outputMatches(expected, expected, 'exact')).toBe(true)
    expect(outputMatches(['*', '***', '*****'], expected, 'exact')).toBe(false)
    expect(outputMatches(['  *', ' ***'], expected, 'exact')).toBe(false)
  })

  it('支持 lastLine 与 contains 模式', () => {
    expect(outputMatches(['准备', '结果 3'], ['结果 3'], 'lastLine')).toBe(true)
    expect(outputMatches(['第一行', '中间', '最后'], ['第一行', '最后'], 'contains')).toBe(true)
    expect(outputMatches(['其它'], ['第一行'], 'contains')).toBe(false)
  })

  it('最后一排少一颗星时指出具体数量', () => {
    const expected = ['  *', ' ***', '*****']
    expect(diagnoseOutput(expected, ['  *', ' ***', '****'])).toBe(
      '第 3 行要 5 个「*」，现在有 4 个。'
    )
  })

  it('打印倒三角时指出第一行数量不对', () => {
    const expected = ['  *', ' ***', '*****']
    expect(diagnoseOutput(expected, ['*****', ' ***', '  *'])).toBe(
      '第 1 行要 1 个「*」，现在有 5 个。'
    )
  })

  it('缺少缩进时指出空格数量', () => {
    const expected = ['  *', ' ***', '*****']
    expect(diagnoseOutput(expected, ['*', ' ***', '*****'])).toBe(
      '第 1 行前面的空格要 2 个，现在有 0 个。'
    )
  })

  it('行数不对时提示应有的行数', () => {
    expect(diagnoseOutput(['  *', ' ***', '*****'], ['  *'])).toBe(
      '要打印 3 行，现在打印了 1 行。'
    )
  })

  it('星星图案同样给出数量提示', () => {
    expect(diagnoseOutput(['  ★', ' ★★', '★★★'], ['  ★', ' ★★', '★★'])).toBe(
      '第 3 行要 3 个「★」，现在有 2 个。'
    )
  })

  it('完全正确时不输出诊断', () => {
    expect(diagnoseOutput(['  *', ' ***', '*****'], ['  *', ' ***', '*****'])).toBe('')
  })

  it('非图案关卡只提示行数，不直接公布答案', () => {
    expect(diagnoseOutput(['A', 'B', 'C'], ['A', 'B'], false)).toBe('要打印 3 行，现在打印了 2 行。')
    expect(diagnoseOutput(['A', 'B', 'C'], ['A', 'C', 'B'], false)).toBe('')
  })

  it('内容不同时展示空格标记', () => {
    expect(diagnoseOutput(['  *'], ['  +'])).toBe('第 1 行应该是「␣␣*」，现在是「␣␣+」。')
  })
})
