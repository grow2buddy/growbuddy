/** 兼容旧同步数据里的 works/ 前缀，统一成远端文件名 */
export function normalizeMediaName(name: string): string {
  return name.trim().replace(/^works[\\/]/i, '')
}

/** 根据文件名推断图片类型；缓存里只剩 base64，必须靠扩展名还原，不能一律当 JPEG */
export function mediaMime(name: string): string {
  const dot = name.lastIndexOf('.')
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
  if (ext === 'png') return 'image/png'
  if (ext === 'webp') return 'image/webp'
  return 'image/jpeg'
}
