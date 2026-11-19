/** 行尾空白不参与判断，行首空格保留（缩进图案需要精确比较） */
export function normalizeOutputLine(line: string): string {
  return line.replace(/\s+$/, '')
}

export function sameOutputLine(a: string, b: string): boolean {
  const leftText = normalizeOutputLine(a)
  const rightText = normalizeOutputLine(b)
  if (leftText === rightText) return true
  if (leftText === '' || rightText === '') return false
  const left = Number(leftText)
  const right = Number(rightText)
  return Number.isFinite(left) && Number.isFinite(right) && left === right
}

/** 空格用 ␣ 显示，方便孩子数清楚缩进 */
function showLine(line: string): string {
  return line.replace(/ /g, '␣')
}

export function outputMatches(actual: string[], expected: string[], mode: string): boolean {
  if (expected.length === 0) return false
  if (mode === 'lastLine') {
    if (actual.length === 0) return false
    return sameOutputLine(actual[actual.length - 1], expected[expected.length - 1])
  }
  if (mode === 'contains') {
    let index = 0
    for (const line of actual) {
      if (index < expected.length && sameOutputLine(line, expected[index])) index += 1
    }
    return index === expected.length
  }
  if (actual.length !== expected.length) return false
  return actual.every((line, index) => sameOutputLine(line, expected[index]))
}

/** 图案关卡失败时，指出具体是哪一行、少了几个符号或少了几个空格 */
export function diagnoseOutput(expected: string[], actual: string[], detailed = true): string {
  if (actual.length !== expected.length) {
    return `要打印 ${expected.length} 行，现在打印了 ${actual.length} 行。`
  }
  if (!detailed) return ''
  for (let index = 0; index < expected.length; index += 1) {
    const want = normalizeOutputLine(expected[index])
    const got = normalizeOutputLine(actual[index])
    if (sameOutputLine(want, got)) continue
    const line = index + 1
    const wantTrim = want.trim()
    const gotTrim = got.trim()
    if (wantTrim === gotTrim) {
      return `第 ${line} 行前面的空格要 ${want.length - wantTrim.length} 个，现在有 ${
        got.length - gotTrim.length
      } 个。`
    }
    const symbol = wantTrim[0]
    if (
      symbol &&
      /^\S$/.test(symbol) &&
      wantTrim === symbol.repeat(wantTrim.length) &&
      gotTrim === symbol.repeat(gotTrim.length)
    ) {
      return `第 ${line} 行要 ${wantTrim.length} 个「${symbol}」，现在有 ${gotTrim.length} 个。`
    }
    return `第 ${line} 行应该是「${showLine(want)}」，现在是「${showLine(got)}」。`
  }
  return ''
}
