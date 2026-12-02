import { readFile, stat } from 'fs/promises'
import { extname, resolve, sep } from 'path'
import { generateText } from 'ai'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { AiChatResult, AiChatMessage } from '../../shared/types'

interface GenerateTextUsage {
  inputTokens?: number
  outputTokens?: number
  totalTokens?: number
}

export interface GenerateTextLike {
  (options: unknown): Promise<{ text?: string; finishReason?: string; usage?: GenerateTextUsage }>
}

export interface GatewayChatInput {
  presetId: string
  baseUrl: string
  apiKey: string
  model: string
  messages: AiChatMessage[]
  imagePaths?: string[]
  worksDir: string
  temperature?: number
  maxTokens?: number
  /** 单次请求超时，默认 60 秒 */
  timeoutMs?: number
  /** 失败重试次数，默认 1 次 */
  maxRetries?: number
  /**
   * 思考强度。智谱等「始终思考」的模型若不压低思考预算，
   * 会在长图或长提示下把输出 token 全部用在推理上，导致正文为空。
   */
  reasoningEffort?: 'low' | 'medium' | 'high'
}

const MEDIA_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024

export function resolveWorksImage(worksDir: string, relativePath: string): string | null {
  if (!relativePath || relativePath.includes('..')) return null
  const base = resolve(worksDir)
  const target = resolve(base, relativePath)
  if (!target.startsWith(`${base}${sep}`)) return null
  return target
}

async function loadImageParts(
  worksDir: string,
  imagePaths: string[] | undefined
): Promise<Array<{ type: 'image'; image: Uint8Array; mediaType: string }>> {
  if (!imagePaths || imagePaths.length === 0) return []
  const parts: Array<{ type: 'image'; image: Uint8Array; mediaType: string }> = []
  for (const inputPath of imagePaths.slice(0, 2)) {
    // 绝对路径（RTSP 抓帧、桌面截屏、作业拍照）或 worksDir 相对路径
    const absolute = inputPath.startsWith(sep) || inputPath.match(/^[A-Za-z]:/)
      ? inputPath
      : resolveWorksImage(worksDir, inputPath)
    if (!absolute) continue
    try {
      const info = await stat(absolute)
      if (!info.isFile() || info.size > MAX_IMAGE_BYTES) continue
      const buffer = await readFile(absolute)
      const mediaType = MEDIA_TYPES[extname(absolute).toLowerCase()]
      if (!mediaType) continue
      parts.push({ type: 'image', image: new Uint8Array(buffer), mediaType })
    } catch {
      // 单张图片读取失败时跳过，降级为文字点评
    }
  }
  return parts
}

function splitInstructions(messages: AiChatMessage[]): {
  instructions?: string
  messages: AiChatMessage[]
} {
  const systemParts: string[] = []
  const rest: AiChatMessage[] = []
  for (const message of messages) {
    if (message.role === 'system') systemParts.push(message.content)
    else rest.push(message)
  }
  return {
    instructions: systemParts.length > 0 ? systemParts.join('\n\n') : undefined,
    messages: rest
  }
}

function toSdkMessages(
  messages: AiChatMessage[],
  images: Array<{ type: 'image'; image: Uint8Array; mediaType: string }>
): Array<Record<string, unknown>> {
  const result: Array<Record<string, unknown>> = []
  let imageAttached = false
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]
    if (!imageAttached && message.role === 'user' && images.length > 0) {
      result.unshift({
        role: 'user',
        content: [{ type: 'text', text: message.content }, ...images]
      })
      imageAttached = true
    } else {
      result.unshift({ role: message.role, content: message.content })
    }
  }
  return result
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    const statusCode = (error as { statusCode?: number }).statusCode
    const suffix = statusCode ? `（HTTP ${statusCode}）` : ''
    return `${error.message}${suffix}`
  }
  return '模型调用失败，请检查配置后重试'
}

export function createGateway(deps: { generateTextImpl?: GenerateTextLike } = {}) {
  const generate = deps.generateTextImpl ?? (generateText as unknown as GenerateTextLike)

  return async function chat(input: GatewayChatInput): Promise<AiChatResult> {
    if (!input.apiKey) return { ok: false, error: '还没有配置 API Key' }
    if (!input.baseUrl) return { ok: false, error: '接口地址为空' }
    if (!input.model) return { ok: false, error: '模型名为空' }
    if (!input.messages.some((message) => message.role === 'user')) {
      return { ok: false, error: '缺少用户消息' }
    }

    const images = await loadImageParts(input.worksDir, input.imagePaths)
    const prompt = splitInstructions(input.messages)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 60_000)

    try {
      const provider = createOpenAICompatible({
        name: input.presetId || 'custom',
        baseURL: input.baseUrl,
        apiKey: input.apiKey
      })
      const result = await generate({
        model: provider(input.model),
        instructions: prompt.instructions,
        messages: toSdkMessages(prompt.messages, images),
        temperature: input.temperature ?? 0.4,
        maxOutputTokens: input.maxTokens ?? 1200,
        maxRetries: input.maxRetries ?? 1,
        abortSignal: controller.signal,
        ...(input.reasoningEffort
          ? { providerOptions: { openaiCompatible: { reasoningEffort: input.reasoningEffort } } }
          : {})
      })
      return {
        ok: true,
        text: result.text ?? '',
        model: input.model,
        finishReason: result.finishReason,
        usage: result.usage
          ? {
              inputTokens: result.usage.inputTokens,
              outputTokens: result.usage.outputTokens,
              totalTokens: result.usage.totalTokens
            }
          : undefined
      }
    } catch (error) {
      if (controller.signal.aborted) {
        return { ok: false, error: '请求超时，请检查网络或稍后重试' }
      }
      return { ok: false, error: errorMessage(error) }
    } finally {
      clearTimeout(timer)
    }
  }
}
