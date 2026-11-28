/** 养成物模型地址：桌面端走 app-pets 协议读取用户数据目录，Web/Android 走静态资源。 */
export function petModelUrl(model: string): string {
  const relative = model.replace(/^\/+/, '').replace(/^pets\//, '')
  const api = typeof window !== 'undefined' ? window.babyAPI : undefined
  if (api) return `app-pets://models/${relative}`
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  return `${base}/pets/${relative}`
}
