/**
 * 诊断包脱敏规则。
 *
 * 目标：只把「哪里出错」带出去，不带「孩子是谁、做了什么」。
 * 处理顺序：先保护 URL / 路径，再抹掉凭证与联系方式，最后处理业务字段。
 * 诊断包只采集 warn / error 摘要，不复制原始日志行，也不包含结构化附加数据。
 */

export interface RedactOptions {
  /** 应用数据目录，导出时替换成 <userData> */
  userDataDir?: string
  /** 当前用户主目录，替换成 <home> */
  homeDir?: string
}

/** 出现这些词说明日志正文可能带了孩子的业务内容，直接丢弃该条摘要 */
const BUSINESS_PATTERN =
  /(transcript|childId|childName|child_id|child_name|familyId|familyName|poemId|poem_id|prompt|reply|作品|日记|点评|背诵|对话内容|录音|头像|照片|昵称|姓名|家庭名|静夜思|咏鹅|春晓)/i

/** 业务字段名：即使出现在 JSON 片段里也要把值抹掉 */
const SENSITIVE_KEY_PATTERN =
  /("(?:token|access_token|refresh_token|password|passwd|secret|api[_-]?key|apikey|authorization|cookie|email|phone|familyId|familyName|deviceId|deviceName|childId|childName|poem|poemId|title|name|transcript|reply|prompt|content)"\s*:\s*")([^"]*)(")/gi

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function replaceRoots(text: string, options: RedactOptions): string {
  let result = text
  for (const [dir, placeholder] of [
    [options.userDataDir, '<userData>'],
    [options.homeDir, '<home>']
  ] as const) {
    if (!dir) continue
    const normalized = dir.replace(/[\\/]+$/, '')
    if (!normalized) continue
    const variants = new Set([
      normalized,
      normalized.replace(/\\/g, '/'),
      normalized.replace(/\//g, '\\')
    ])
    for (const variant of variants) {
      result = result.replace(new RegExp(escapeRegExp(variant), 'gi'), placeholder)
    }
  }
  return result
}

function redactUrls(text: string): string {
  return text.replace(/https?:\/\/[^\s"'<>]+/gi, (raw) => {
    try {
      const url = new URL(raw)
      // 保留协议与主机，路径统一折叠，避免 URL 里的家庭 / 文件标识外泄
      return `${url.protocol}//${url.host}/<path>`
    } catch {
      return '<url>'
    }
  })
}

function redactPaths(text: string): string {
  let result = text
  // Windows 用户目录：C:\Users\someone
  result = result.replace(/\b[A-Za-z]:\\Users\\[^\\\s"']+/gi, '<home>')
  // macOS / Linux 用户目录
  result = result.replace(/\/(?:Users|home)\/[^/\s"']+/g, '<home>')
  // 剩余盘符路径（只保留 <path>，不保留用户名或作品文件名）
  result = result.replace(/\b[A-Za-z]:\\(?:[^\\\s"']+\\)*[^\\\s"']+/g, '<path>')
  // Unix 绝对路径（至少两级，避免误伤 /health 这类路由）
  result = result.replace(/\/(?:[^/\s"'<>]+\/){2,}[^/\s"'<>]+/g, '<path>')
  return result
}

function redactSecrets(text: string): string {
  let result = text
  result = result.replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1<redacted>')
  result = result.replace(
    /((?:token|password|passwd|secret|api[_-]?key|apikey|authorization|cookie|session)\s*[:=]\s*["']?)([^"'\s,;&}]+)/gi,
    '$1<redacted>'
  )
  result = result.replace(/\bsk-[A-Za-z0-9_-]{8,}/g, 'sk-<redacted>')
  result = result.replace(/\bgh[pousr]_[A-Za-z0-9]{20,}/g, 'gh<redacted>')
  // 32 位以上的十六进制串通常是令牌 / 哈希，保留占位即可
  result = result.replace(/\b[A-Fa-f0-9]{32,}\b/g, '<hash>')
  return result
}

function redactPersonalInfo(text: string): string {
  let result = text
  result = result.replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '<email>')
  result = result.replace(/\b1[3-9]\d{9}\b/g, '<phone>')
  result = result.replace(/\b\d{17}[\dXx]\b/g, '<id>')
  result = result.replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '<ip>')
  return result
}

/** 通用文本脱敏：可用于任意字段，不保证丢弃业务语义（业务日志请用 sanitizeLogMessage） */
export function redactText(value: string, options: RedactOptions = {}): string {
  if (!value) return ''
  let result = replaceRoots(String(value), options)
  result = redactUrls(result)
  result = redactPaths(result)
  result = redactSecrets(result)
  result = redactPersonalInfo(result)
  result = result.replace(SENSITIVE_KEY_PATTERN, '$1<redacted>$3')
  // 去掉控制字符，避免诊断包里的文本破坏显示
  result = result.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
  return result.trim()
}

export function containsBusinessContent(value: string): boolean {
  return BUSINESS_PATTERN.test(value)
}

function errorCodesIn(text: string): string {
  return [...text.matchAll(/\b[A-Z][A-Z0-9_]{2,}\b/g)]
    .map((match) => match[0])
    .slice(0, 6)
    .join(' ')
}

/**
 * 去掉日志里的动态片段：括号里的设备名、引号里的内容、追加的 JSON。
 * 只保留其中少量大写错误码，避免把电视名、孩子作品名带出去。
 */
function redactDynamicSegments(text: string): string {
  let result = text.replace(/\s*\{[\s\S]*$/, '')
  result = result.replace(/（([^）]{0,120})）/g, (_raw, inner: string) => {
    const codes = errorCodesIn(inner)
    return codes ? `（${codes}）` : '（<detail>）'
  })
  result = result.replace(/\(([^)]{0,120})\)/g, (_raw, inner: string) => {
    const codes = errorCodesIn(inner)
    return codes ? `(${codes})` : '(<detail>)'
  })
  result = result.replace(/"[^"]{1,120}"/g, '"<detail>"').replace(/'[^']{1,120}'/g, "'<detail>'")
  return result
}

/**
 * 日志摘要脱敏：
 * - 有冒号的消息只保留模板前缀，动态部分统一成 <detail>；
 * - 保留少量大写错误码（ENOENT / ECONNREFUSED 等），方便定位；
 * - 命中业务关键词的整条丢弃，返回空串。
 */
export function sanitizeLogMessage(message: string, options: RedactOptions = {}): string {
  if (!message) return ''
  if (containsBusinessContent(message)) return ''

  const redacted = redactDynamicSegments(redactText(message, options))
  if (!redacted) return ''
  if (containsBusinessContent(redacted)) return ''

  const colon = redacted.indexOf('：')
  if (colon < 0) return redacted.slice(0, 240)
  const head = redacted.slice(0, colon + 1)
  const tail = redacted.slice(colon + 1)
  const codes = errorCodesIn(tail)
  const detail = codes ? codes : '<detail>'
  return `${head}${detail}`.slice(0, 240)
}
