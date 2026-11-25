export type RouteId = 'today' | 'growth' | 'epic' | 'gallery'

export interface RouteMeta {
  id: RouteId
  label: string
  emoji: string
  hint: string
}

export const ROUTES: RouteMeta[] = [
  { id: 'today', label: '今日打卡', emoji: '🌞', hint: '看看今天完成了多少' },
  { id: 'growth', label: '成长看板', emoji: '🌱', hint: '身高体重与勋章墙' },
  { id: 'epic', label: '亲子点亮', emoji: '✨', hint: '讲完史诗，点亮勋章' },
  { id: 'gallery', label: '作品展厅', emoji: '🖼️', hint: '照片与录屏都能看' }
]

export function routeMeta(id: RouteId): RouteMeta {
  return ROUTES.find((route) => route.id === id) ?? ROUTES[0]
}

export function currentRoute(): RouteId {
  const hash = window.location.hash.replace(/^#\/?/, '')
  return (ROUTES.find((route) => route.id === hash)?.id ?? 'today') as RouteId
}

export function navigate(id: RouteId): void {
  window.location.hash = `#/${id}`
}
