import type { ThemePack, ThemeValidationResult } from './types'

const VAR_KEY_RE = /^[a-z][a-z0-9-]{0,40}$/
const UNSAFE_VALUE_RE = /(url\s*\(|expression\s*\(|javascript:|<|>|\\)/i
const HEX_OR_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\([^()]{1,60}\)|hsla?\([^()]{1,60}\)|[a-zA-Z]{3,20}|[0-9.]+(px|rem|em|%|s|ms|vh|vw)|[a-zA-Z0-9\s,.'"()-]+)$/

/** 解析版本号成数字数组，非数字段落按 0 计 */
export function parseVersion(input: string): number[] {
  return String(input ?? '')
    .split(/[.+-]/)
    .slice(0, 4)
    .map((part) => {
      const n = Number.parseInt(part, 10)
      return Number.isFinite(n) ? n : 0
    })
}

/** current >= required */
export function isVersionAtLeast(current: string, required: string): boolean {
  const a = parseVersion(current)
  const b = parseVersion(required)
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x > y) return true
    if (x < y) return false
  }
  return true
}

/**
 * 校验一个主题包。
 * 只做结构与安全校验，不做业务判断；失败一律回落到默认主题，不抛异常。
 */
export function validateThemePack(input: unknown): ThemeValidationResult {
  const errors: string[] = []
  if (!input || typeof input !== 'object') {
    return { ok: false, errors: ['主题包不是一个对象'] }
  }
  const pack = input as Partial<ThemePack>

  if (!pack.id || typeof pack.id !== 'string' || !/^[a-z0-9-]{2,32}$/.test(pack.id)) {
    errors.push('id 必须是 2-32 位小写字母、数字或连字符')
  }
  if (!pack.name || typeof pack.name !== 'string') errors.push('缺少 name')
  if (!pack.version || typeof pack.version !== 'string') errors.push('缺少 version')

  if (!pack.vars || typeof pack.vars !== 'object') {
    errors.push('缺少 vars')
  } else {
    for (const [key, value] of Object.entries(pack.vars)) {
      if (!VAR_KEY_RE.test(key)) {
        errors.push(`变量名不合法：${key}`)
        continue
      }
      if (typeof value !== 'string' || !value.trim()) {
        errors.push(`变量 ${key} 的值为空`)
        continue
      }
      if (value.length > 160) {
        errors.push(`变量 ${key} 的值过长`)
        continue
      }
      if (UNSAFE_VALUE_RE.test(value)) {
        errors.push(`变量 ${key} 的值包含不允许的字符：${value.slice(0, 24)}`)
        continue
      }
      if (!HEX_OR_COLOR_RE.test(value.trim())) {
        errors.push(`变量 ${key} 的值格式无法识别：${value.slice(0, 24)}`)
      }
    }
  }

  const availability = pack.availability
  if (availability !== undefined && availability !== 'free' && availability !== 'collectible') {
    errors.push('availability 必须是 free 或 collectible')
  }
  const isFree = availability === 'free'

  if (isFree) {
    if (!pack.assets?.cover) errors.push('免费主题必须配置封面 cover')
    if (pack.assets?.tiles?.length) errors.push('免费主题不配置碎片图集 tiles')
    if (pack.dropRate) errors.push('免费主题不配置抽卡概率 dropRate')
    if (pack.chapters?.length) errors.push('免费主题不配置章节奖励 chapters')
  }

  if (pack.assets?.tiles && pack.assets.tiles.length !== 9) {
    errors.push(`碎片图必须是 9 张，当前 ${pack.assets.tiles.length} 张`)
  }
  if (pack.assets?.tiles?.some((t) => typeof t !== 'string' || UNSAFE_VALUE_RE.test(t) || /^[a-z]+:/i.test(t))) {
    errors.push('碎片图路径必须是相对路径且不含协议头')
  }
  if (pack.assets?.cover && (typeof pack.assets.cover !== 'string' || /^[a-z]+:/i.test(pack.assets.cover))) {
    errors.push('封面必须是相对路径且不含协议头')
  }

  if (pack.dropRate) {
    const { rare, pity } = pack.dropRate
    if (typeof rare !== 'number' || !(rare > 0 && rare <= 1)) errors.push('dropRate.rare 必须在 (0,1] 之间')
    if (typeof pity !== 'number' || !Number.isInteger(pity) || pity < 1 || pity > 50) {
      errors.push('dropRate.pity 必须是 1-50 的整数')
    }
  }

  if (pack.terms) {
    for (const [key, value] of Object.entries(pack.terms)) {
      if (typeof value !== 'string' || !value.trim() || value.length > 20) {
        errors.push(`术语 ${key} 不合法`)
      }
    }
  }

  if (pack.minAppVersion && typeof pack.minAppVersion !== 'string') {
    errors.push('minAppVersion 必须是字符串')
  }

  return errors.length === 0 ? { ok: true, errors, pack: pack as ThemePack } : { ok: false, errors }
}