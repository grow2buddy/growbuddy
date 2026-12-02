import type { EpicPack, EpicStage } from '@shared/epic'

export const HARDWARE_ASSISTS = [
  { id: 'independent', name: '独立', detail: '孩子全程动手，家人只在安全红线处把关' },
  { id: 'hint', name: '提示', detail: '孩子动手，卡住时逐条看提示' },
  { id: 'together', name: '共做', detail: '亲子分工，孩子完成其中一半' },
  { id: 'parent', name: '家长操作', detail: '家长操作，孩子观察、检查并讲解' }
] as const

export function stageTitle(pack: EpicPack, id: string): string {
  return pack.stages.find((stage) => stage.id === id)?.title ?? id
}

export function prerequisiteSummary(
  pack: EpicPack,
  stage: EpicStage,
  completed: Set<string>
): string {
  const missing = [...(stage.requires ?? []), ...(stage.prerequisites?.all ?? [])].filter(
    (id) => !completed.has(id)
  )
  const parts: string[] = []
  if (missing.length) parts.push(`先完成 ${[...new Set(missing)].map((id) => stageTitle(pack, id)).join('、')}`)
  const any = stage.prerequisites?.any ?? []
  const anyMin = Math.max(1, stage.prerequisites?.anyMin ?? 1)
  if (any.length && any.filter((id) => completed.has(id)).length < anyMin) {
    parts.push(`以下关卡完成 ${anyMin} 关：${any.map((id) => stageTitle(pack, id)).join(' / ')}`)
  }
  const minimum = stage.prerequisites?.minCompleted
  if (minimum !== undefined) {
    const requiredDone = pack.stages.filter(
      (item) => !item.optional && !item.hardware?.oshw && completed.has(item.id)
    ).length
    if (requiredDone < minimum) parts.push(`主线累计完成 ${minimum} 关（现在 ${requiredDone} 关）`)
  }
  if (stage.prerequisites?.firstTryStreak) {
    parts.push(`连续 ${stage.prerequisites.firstTryStreak} 关首次提交通过`)
  }
  return parts.join('；') || '可以开始'
}

export function formatPrice(range?: [number, number]): string {
  if (!range) return '家中自备或按实际询价'
  return `¥${range[0]}–${range[1]}`
}

export function clampWaterSeconds(value: number): number {
  return Math.min(5, Math.max(1, Math.round(Number.isFinite(value) ? value : 1)))
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const copied = document.execCommand('copy')
    area.remove()
    return copied
  } catch {
    return false
  }
}

export function downloadText(logicalPath: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = logicalPath
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export function formatDateTime(value?: string): string {
  if (!value) return '尚未记录'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN', { hour12: false })
}
