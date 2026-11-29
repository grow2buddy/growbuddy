import { useEffect } from 'react'

const FOCUSABLE = '[data-focusable]:not([disabled])'

type Direction = 'left' | 'right' | 'up' | 'down'

function visible(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0 && element.offsetParent !== null
}

/** 弹层打开时只在弹层内移动焦点 */
function activeScope(): ParentNode {
  const scopes = document.querySelectorAll<HTMLElement>('[data-focus-scope]')
  return scopes.length ? scopes[scopes.length - 1] : document
}

function focusables(): HTMLElement[] {
  return Array.from(activeScope().querySelectorAll<HTMLElement>(FOCUSABLE)).filter(visible)
}

function centerOf(element: HTMLElement): { x: number; y: number } {
  const rect = element.getBoundingClientRect()
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

/** 按方向寻找几何上最接近的焦点；轴向偏差权重大，避免跳到斜对角 */
export function moveFocus(direction: Direction): boolean {
  const all = focusables()
  if (!all.length) return false
  const active = document.activeElement as HTMLElement | null
  if (!active || !all.includes(active)) {
    all[0].focus()
    return true
  }
  const from = centerOf(active)
  const horizontal = direction === 'left' || direction === 'right'
  let best: HTMLElement | null = null
  let bestScore = Number.POSITIVE_INFINITY
  for (const element of all) {
    if (element === active) continue
    const point = centerOf(element)
    const dx = point.x - from.x
    const dy = point.y - from.y
    const primary = horizontal ? dx : dy
    if (direction === 'left' && primary > -6) continue
    if (direction === 'right' && primary < 6) continue
    if (direction === 'up' && primary > -6) continue
    if (direction === 'down' && primary < 6) continue
    const perpendicular = Math.abs(horizontal ? dy : dx)
    const score = Math.abs(primary) + perpendicular * 1.8
    if (score < bestScore) {
      bestScore = score
      best = element
    }
  }
  if (!best) return false
  best.focus()
  try {
    best.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  } catch {
    // 部分老 WebView 不支持参数对象
  }
  return true
}

export function focusDefault(): void {
  window.setTimeout(() => {
    const preferred =
      activeScope().querySelector<HTMLElement>('[data-focus-default]') ??
      activeScope().querySelector<HTMLElement>('[data-autofocus]') ??
      focusables()[0]
    preferred?.focus()
  }, 80)
}

type BackHandler = () => boolean

const backStack: BackHandler[] = []

/** 返回键处理采用后进先出，弹层可以拦截返回 */
export function useBack(handler: BackHandler): void {
  useEffect(() => {
    backStack.push(handler)
    return () => {
      const index = backStack.lastIndexOf(handler)
      if (index >= 0) backStack.splice(index, 1)
    }
  }, [handler])
}

function handleBackKey(): boolean {
  for (let index = backStack.length - 1; index >= 0; index -= 1) {
    if (backStack[index]()) return true
  }
  return false
}

/** 安装遥控器方向键导航，返回卸载函数 */
export function installSpatialNav(): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return
    const key = event.key
    if (key === 'ArrowLeft') {
      if (moveFocus('left')) event.preventDefault()
      return
    }
    if (key === 'ArrowRight') {
      if (moveFocus('right')) event.preventDefault()
      return
    }
    if (key === 'ArrowUp') {
      if (moveFocus('up')) event.preventDefault()
      return
    }
    if (key === 'ArrowDown') {
      if (moveFocus('down')) event.preventDefault()
      return
    }
    if (key === 'Enter') {
      const active = document.activeElement as HTMLElement | null
      if (active && active.matches(FOCUSABLE)) {
        event.preventDefault()
        active.click()
      }
      return
    }
    if (key === 'Backspace' || key === 'Escape' || key === 'BrowserBack') {
      if (handleBackKey()) event.preventDefault()
    }
  }
  window.addEventListener('keydown', onKeyDown)
  return () => window.removeEventListener('keydown', onKeyDown)
}
