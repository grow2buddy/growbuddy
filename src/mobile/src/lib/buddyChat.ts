/**
 * 移动端 AI 伙伴首页对话适配层。
 *
 * - 本机分孩子历史：存于本机 JSON（`buddy-chat`），不进同步队列、不上云、不与家长对话混写；
 * - 文本一轮：POST `/v1/sprout/chat`，经家庭电脑中转到同一套提示词 / 校验 / 动作裁决；
 * - 语音转写：POST `/v1/sprout/transcribe`，只把识别文本回填输入框，不直接触发动作，不做 TTS 播报；
 * - 电脑离线 / 未配对 / AI 未配置 / 网络失败各自降级，不发起无效重试。
 */
import type { AssistantChatMessage } from '@shared/types'
import {
  appendBuddyChatMessages,
  clearBuddyChatMessages,
  getBuddyChatMessages
} from '@shared/buddy/history'
import { readJson, writeJson, type MobileConfig } from './storage'

const HISTORY_KEY = 'buddy-chat'

/* ------------------------------ 本机历史 ------------------------------ */

export async function loadBuddyChatRecord(): Promise<Record<string, AssistantChatMessage[]>> {
  const record = await readJson<Record<string, AssistantChatMessage[]>>(HISTORY_KEY)
  return record && typeof record === 'object' ? record : {}
}

export async function saveBuddyChatRecord(
  record: Record<string, AssistantChatMessage[]>
): Promise<void> {
  await writeJson(HISTORY_KEY, record)
}

export function buddyChatMessagesOf(
  record: Record<string, AssistantChatMessage[]>,
  childId: string
): AssistantChatMessage[] {
  return getBuddyChatMessages(record, childId)
}

export function appendToBuddyChat(
  record: Record<string, AssistantChatMessage[]>,
  childId: string,
  messages: AssistantChatMessage[]
): Record<string, AssistantChatMessage[]> {
  return appendBuddyChatMessages(record, childId, messages)
}

export function clearBuddyChatRecord(
  record: Record<string, AssistantChatMessage[]>,
  childId: string
): Record<string, AssistantChatMessage[]> {
  return clearBuddyChatMessages(record, childId)
}

/* ------------------------------ 传输适配 ------------------------------ */

function baseUrl(serverUrl: string): string {
  const text = serverUrl.trim().replace(/\/+$/, '')
  if (!text) return ''
  return /^https?:\/\//i.test(text) ? text : `https://${text}`
}

export interface BuddyChatReply {
  ok: boolean
  reply: string
  /** 电脑端裁决回传的动作（checkin / redeem / timer / query），由手机按现有规则落地 */
  action?: { type: string; activity?: string; reward?: string; minutes?: number; title?: string; kind?: string }
  pendingRedeem?: { reward: string; rewardId?: string }
  code?: string
  error?: string
}

export interface BuddyTranscribeReply {
  ok: boolean
  transcript: string
  code?: string
  error?: string
}

async function postJson<T>(
  config: MobileConfig,
  path: string,
  body: unknown,
  timeoutMs: number
): Promise<T> {
  const url = `${baseUrl(config.serverUrl)}${path}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${config.deviceToken}` },
      body: JSON.stringify(body),
      signal: controller.signal
    })
    const data = (await response.json().catch(() => ({}))) as T & { error?: string; code?: string }
    if (!response.ok && !('ok' in data)) {
      throw Object.assign(new Error(data.error || `请求失败（HTTP ${response.status}`), {
        code: data.code,
        offline: response.status === 503
      })
    }
    return data
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') {
      throw Object.assign(new Error('等太久了，没听清'), { code: 'Timeout', offline: true })
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

/** 文本一轮对话；history 只传最近若干条，用于上下文，不上云存档 */
export async function postBuddyChat(
  config: MobileConfig,
  input: { childId: string; text: string; history: AssistantChatMessage[] }
): Promise<BuddyChatReply> {
  const result = await postJson<BuddyChatReply>(
    config,
    '/v1/sprout/chat',
    { childId: input.childId, text: input.text, history: input.history.slice(-8) },
    30_000
  )
  return result
}

/** 仅语音转写：回填输入框，不触发动作、不播报 */
export async function postBuddyTranscribe(
  config: MobileConfig,
  input: { childId: string; audio: string }
): Promise<BuddyTranscribeReply> {
  const result = await postJson<BuddyTranscribeReply>(
    config,
    '/v1/sprout/transcribe',
    { childId: input.childId, audio: input.audio },
    30_000
  )
  return result
}

/** 把错误码映射成孩子能看懂的降级文案 */
export function buddyErrorText(code: string | undefined, fallback?: string): string {
  switch (code) {
    case 'desktop_offline':
    case 'desktop_not_ready':
      return '电脑没有连上，先用点按和我玩吧。'
    case 'desktop_not_paired':
    case 'Unauthorized':
      return '设备还没和电脑配对，配对后才能聊天。'
    case 'Limited':
      return '说得有点快，等一分钟再聊。'
    case 'NotConfigured':
      return '语音 / AI 还没配置好，稍后再试。'
    case 'Timeout':
      return '等太久了，网络不太好，再试一次吧。'
    default:
      return fallback || '小芽暂时没连上，请稍后再试。'
  }
}
