/** 米家云端错误码的归类与提示文案（纯函数，便于单元测试） */

/**
 * 「设备没接住指令」这一类错误码：电视处于待机/离线，或该机型根本不支持远程开机指令。
 * 它们不是网络抖动，立刻重试同样会失败，调用方应直接走米家场景兜底并进入退避。
 */
const UNREACHABLE_CODES = new Set([
  -704040005, // 指令无响应（本次 12-14 的三次远程开机失败均为此码）
  -704042011, // 设备未响应（自动关电视失败）
  -704030013, // 设备离线
  -704030014, // 设备离线（局域网不可达）
  -704220043 // 设备连接超时
])

/** 从异常对象上取米家错误码：优先取结构化字段，其次从「电视没有响应（-704040005）」这类文案里解析 */
export function miErrorCodeOf(error: unknown): number | null {
  if (!error || typeof error !== 'object') {
    return codeFromText(error instanceof Error ? error.message : String(error ?? ''))
  }
  const raw = (error as { code?: unknown }).code
  if (typeof raw === 'number' && Number.isInteger(raw)) return raw
  const message = error instanceof Error ? error.message : ''
  return codeFromText(message)
}

function codeFromText(text: string): number | null {
  const match = /[（(]\s*(-\d{5,})\s*[）)]/.exec(text)
  if (!match) return null
  const code = Number(match[1])
  return Number.isFinite(code) ? code : null
}

/** 是否属于「设备未响应 / 离线」这一类：重试无意义，应直接兜底 */
export function isMiDeviceUnreachable(code: number | null): boolean {
  return code !== null && UNREACHABLE_CODES.has(code)
}

/**
 * 给日志与界面用的中文提示。
 * 只描述可确认的事实（设备未响应），不猜具体机型能力，避免误导家长。
 */
export function miErrorHint(code: number | null): string {
  if (code === null) return ''
  if (isMiDeviceUnreachable(code)) {
    return '电视未响应：可能已关机、断网，或这台电视不支持远程开关机，已改用米家场景'
  }
  if (code === -704010000 || code === -704010001) {
    return '米家指令参数不被接受，请重新选择电视型号后再试'
  }
  if (code === 401 || code === 403 || code === -10000) {
    return '米家授权可能已过期，请到设置里重新登录米家账号'
  }
  return ''
}

/** 把原始错误拼成「原始信息（提示）」；没有提示时保持原样 */
export function miErrorText(error: unknown, fallback: string): string {
  const base = error instanceof Error ? error.message : String(error ?? '') || fallback
  const hint = miErrorHint(miErrorCodeOf(error))
  if (!hint || base.includes(hint)) return base
  return `${base}｜${hint}`
}
