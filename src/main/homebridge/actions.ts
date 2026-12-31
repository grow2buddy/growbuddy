import type { AppData, CameraCaptureResult } from '../../shared/types'
import type { HardwareEvent } from '../../shared/hardware'
import { activityAppliesToChild } from '../../shared/activityScope'
import type { HardwareAiInput, HardwareAiMode } from './ai'
import type { HardwareAiResult } from '../../shared/hardware'
import type { MainDataStore } from './store'

export interface HardwareCapabilities {
  speak: (text: string) => void
  cast: () => Promise<{ ok: boolean; error?: string }>
  capture: (cameraId?: string) => Promise<CameraCaptureResult>
  runScene: (sceneId: string) => Promise<void>
}

interface HardwareActionOptions {
  store: MainDataStore
  storeCurrent: () => AppData | null
  notify: (channel: string, payload: unknown) => void
  capabilities: HardwareCapabilities
  runAi: (input: HardwareAiInput) => Promise<HardwareAiResult>
}

function numberValue(event: HardwareEvent, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const value = event.payload[key]
    if (typeof value === 'number') return value
  }
  return undefined
}

function localDate(iso: string): string {
  const date = new Date(iso)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

async function attempt(task: () => void | Promise<unknown>): Promise<void> {
  try {
    await task()
  } catch {
    // 外部能力失败不影响已保存的本地硬件事件。
  }
}

export function createHardwareEventHandler(options: HardwareActionOptions) {
  const patchEvent = async (event: HardwareEvent, patch: Record<string, string | number>): Promise<void> => {
    await options.store.mutate((data) => {
      const current = data.hardwareEvents?.find((item) => item.id === event.id)
      if (current) current.payload = { ...current.payload, ...patch }
    })
    const next = { ...event, payload: { ...event.payload, ...patch } }
    options.notify('hardware:event', next)
  }

  const propose = async (
    event: HardwareEvent,
    mode: HardwareAiMode,
    input: string,
    extra: Record<string, string | number> = {},
    imagePath?: string
  ): Promise<void> => {
    const result = await options.runAi({ mode, input, imagePath })
    const patch: Record<string, string | number> = {
      ...extra,
      aiMode: mode,
      aiOffline: result.offline ? 1 : 0,
      aiStatus: result.ok ? 'pending_parent' : 'rejected',
      requiresParentConfirmation: 1
    }
    if (result.ok) patch.aiProposal = JSON.stringify(result.data)
    else patch.aiError = result.error.slice(0, 160)
    await patchEvent(event, patch)
  }

  const checkin = async (event: HardwareEvent): Promise<void> => {
    const data = options.storeCurrent()
    if (!data) return
    const uid = typeof event.payload.uid === 'string' ? event.payload.uid : ''
    // 计时硬件上报的是「这一段多少分钟」，同一天同一活动累加，不重复造打卡
    const minutes = typeof event.payload.minutes === 'number' ? Math.round(event.payload.minutes) : undefined
    const bindings = data.settings.hardware.rfidBindings
    const bound = bindings[uid] ?? bindings[event.deviceId]
    // 设备上选了哪个孩子就记给谁（板子支持切换孩子），没带就退到默认孩子
    const claimed = typeof event.payload.childId === 'string' ? event.payload.childId : ''
    const claimedValid = claimed && data.children.some((child) => child.id === claimed)
    // RFID 卡必须绑定过孩子；计时设备没有卡片，退到默认孩子
    const childId = bound ??
      (minutes === undefined ? '' : claimedValid ? claimed : data.children[0]?.id ?? '')
    if (!childId || !data.children.some((child) => child.id === childId)) return
    const requested = typeof event.payload.activityId === 'string' ? event.payload.activityId : ''
    // 兜底选项目时只在这个孩子适用的项目里挑，别把别的孩子的项目记过来
    const activity =
      data.activities.find((item) => item.id === requested && !item.archived) ??
      data.activities.find(
        (item) => !item.archived && activityAppliesToChild(item, childId)
      )
    if (!activity) return

    const note = typeof event.payload.note === 'string' ? event.payload.note : undefined
    const date = localDate(event.at)
    const checkinId = minutes === undefined ? `hw_${event.id}` : `hw_day_${childId}_${activity.id}_${date}`
    let created = false
    await options.store.mutate((current) => {
      if (current.checkins.some((item) => item.id === checkinId)) {
        const existing = current.checkins.find((item) => item.id === checkinId)
        if (!existing || minutes === undefined) return
        existing.minutes = (existing.minutes ?? 0) + minutes
        existing.at = event.at
        if (note) existing.note = [existing.note, note].filter(Boolean).join(' / ').slice(-160)
        created = true
        return
      }
      current.checkins.push({
        id: checkinId,
        childId,
        activityId: activity.id,
        date,
        at: event.at,
        by: 'child',
        minutes,
        note: note ?? (minutes === undefined ? '智能硬件 RFID 打卡' : '桌面作业钟计时')
      })
      created = true
    })
    if (created && data.settings.hardware.allowAnnounce) {
      const childName = data.children.find((child) => child.id === childId)?.name ?? '宝贝'
      await attempt(() => options.capabilities.speak(`${childName}，${activity.name}打卡成功。`))
    }
  }

  const capture = async (event: HardwareEvent): Promise<CameraCaptureResult | null> => {
    if (!options.storeCurrent()?.settings.hardware.allowCamera) return null
    const cameraId = typeof event.payload.cameraId === 'string' ? event.payload.cameraId : undefined
    let result: CameraCaptureResult | null = null
    await attempt(async () => {
      result = await options.capabilities.capture(cameraId)
      if (result?.ok && result.path) await patchEvent(event, { photoPath: result.path })
    })
    return result
  }

  return async function handleHardwareEvent(event: HardwareEvent): Promise<void> {
    const settings = options.storeCurrent()?.settings.hardware
    if (!settings) return
    switch (event.type) {
      case 'climate': {
        const temperature = numberValue(event, 'temperature', 't')
        if (settings.allowAnnounce && temperature !== undefined && (temperature >= 30 || temperature <= 10)) {
          await attempt(() => options.capabilities.speak(`当前温度 ${temperature} 度，请注意环境变化。`))
        }
        break
      }
      case 'checkin':
        await attempt(() => checkin(event))
        break
      case 'door_motion': {
        await capture(event)
        if (settings.allowAnnounce) await attempt(() => options.capabilities.speak('门口有动静，已记录硬件事件。'))
        break
      }
      case 'focus_start':
        if (settings.allowCast) await attempt(() => options.capabilities.cast())
        break
      case 'focus_done':
        if (settings.allowAnnounce) await attempt(() => options.capabilities.speak('专注时间完成啦，休息一下吧。'))
        break
      case 'plant': {
        const moisture = numberValue(event, 'moisture')
        if (settings.allowAnnounce && moisture !== undefined && moisture < 20) {
          await attempt(() => options.capabilities.speak('植物土壤有点干，请先检查后再决定是否浇水。'))
        }
        break
      }
      case 'button': {
        if (event.payload.action === 'announce' && settings.allowAnnounce) {
          const message = typeof event.payload.message === 'string' && event.payload.message
            ? event.payload.message
            : '硬件按钮被按下了。'
          await attempt(() => options.capabilities.speak(message))
        } else if (event.payload.action === 'cast' && settings.allowCast) {
          await attempt(() => options.capabilities.cast())
        } else if (event.payload.action === 'scene' && typeof event.payload.sceneId === 'string') {
          await attempt(() => options.capabilities.runScene(event.payload.sceneId as string))
        }
        break
      }
      case 'voice_command':
        await attempt(() => propose(event, 'intent', String(event.payload.text)))
        break
      case 'story_request':
        await attempt(() => propose(event, 'story', String(event.payload.theme ?? '一颗勇敢的小种子')))
        break
      case 'plant_check': {
        const photo = await capture(event)
        await attempt(() => propose(
          event,
          'vision',
          '根据这张植物照片进行诊断，只给待确认建议。',
          photo?.ok && photo.path ? { photoPath: photo.path } : {},
          photo?.ok ? photo.path : undefined
        ))
        break
      }
      case 'rule_candidate':
        await attempt(() => propose(event, 'analysis', String(event.payload.summary)))
        break
      default:
        break
    }
  }
}
