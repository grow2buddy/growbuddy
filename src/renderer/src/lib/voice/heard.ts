import type { VoiceRole } from '@shared/voice'

/**
 * 「已听台词」的上报通道。
 *
 * 播放器是单例、不认识 store；这里做一层极薄的转接：播放器只管喊「这句播过了」，
 * store 挂上 sink 之后写进孩子数据。挂载前播的（极少数）先排队，等 sink 来了再补录。
 */

export type VoiceHeardSink = (role: VoiceRole, text: string) => void

const MAX_QUEUE = 200
let sink: VoiceHeardSink | null = null
let queue: { role: VoiceRole; text: string }[] = []

export function setVoiceHeardSink(next: VoiceHeardSink | null): void {
  sink = next
  if (!sink) return
  const pending = queue
  queue = []
  for (const item of pending) sink(item.role, item.text)
}

/** 播放成功后调用；没有 sink 就先攒着 */
export function markVoiceHeard(role: VoiceRole, text: string): void {
  if (sink) {
    sink(role, text)
    return
  }
  if (queue.length >= MAX_QUEUE) queue.shift()
  queue.push({ role, text })
}
