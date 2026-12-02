import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AiChatMessage } from '../../shared/types'
import { createGateway, resolveWorksImage } from './gateway'

const MESSAGES: AiChatMessage[] = [
  { role: 'system', content: '你是儿童成长助手' },
  { role: 'user', content: '总结一下本周' }
]

let dir = ''

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'growbuddy-gateway-'))
})

afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('createGateway', () => {
  it('缺少密钥、地址、模型或用户消息时直接返回错误', async () => {
    const chat = createGateway({ generateTextImpl: async () => ({ text: '' }) })
    expect((await chat({ presetId: 'custom', baseUrl: 'x', apiKey: '', model: 'm', messages: MESSAGES, worksDir: dir })).ok).toBe(false)
    expect((await chat({ presetId: 'custom', baseUrl: '', apiKey: 'k', model: 'm', messages: MESSAGES, worksDir: dir })).ok).toBe(false)
    expect((await chat({ presetId: 'custom', baseUrl: 'x', apiKey: 'k', model: '', messages: MESSAGES, worksDir: dir })).ok).toBe(false)
    expect(
      (
        await chat({
          presetId: 'custom',
          baseUrl: 'x',
          apiKey: 'k',
          model: 'm',
          messages: [{ role: 'system', content: 'x' }],
          worksDir: dir
        })
      ).ok
    ).toBe(false)
  })

  it('成功调用时透传温度、token 上限与用量', async () => {
    let captured: Record<string, unknown> = {}
    const chat = createGateway({
      generateTextImpl: async (options) => {
        captured = options as Record<string, unknown>
        return { text: '好的', usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 } }
      }
    })
    const result = await chat({
      presetId: 'deepseek',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: 'sk-test',
      model: 'deepseek-chat',
      messages: MESSAGES,
      worksDir: dir,
      temperature: 0.2,
      maxTokens: 256
    })
    expect(result).toMatchObject({ ok: true, text: '好的', model: 'deepseek-chat' })
    expect(result.usage?.totalTokens).toBe(15)
    expect(captured.temperature).toBe(0.2)
    expect(captured.maxOutputTokens).toBe(256)
    expect(captured.maxRetries).toBe(1)
  })

  it('系统消息转为 instructions，不留在 messages 中', async () => {
    let captured: Record<string, unknown> = {}
    const chat = createGateway({
      generateTextImpl: async (options) => {
        captured = options as Record<string, unknown>
        return { text: '好的' }
      }
    })
    const result = await chat({
      presetId: 'zhipu',
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      apiKey: 'k',
      model: 'glm-4-flash',
      messages: MESSAGES,
      worksDir: dir
    })
    expect(result.ok).toBe(true)
    expect(captured.instructions).toBe('你是儿童成长助手')
    const sent = captured.messages as Array<{ role: string }>
    expect(sent.some((message) => message.role === 'system')).toBe(false)
    expect(sent).toHaveLength(1)
  })

  it('作品图片以图片块附加到最后一条用户消息', async () => {
    await writeFile(join(dir, 'work.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    let messages: unknown
    const chat = createGateway({
      generateTextImpl: async (options) => {
        messages = (options as { messages: unknown }).messages
        return { text: '点评' }
      }
    })
    const result = await chat({
      presetId: 'custom',
      baseUrl: 'https://example.com/v1',
      apiKey: 'k',
      model: 'm',
      messages: MESSAGES,
      imagePaths: ['work.png'],
      worksDir: dir
    })
    expect(result.ok).toBe(true)
    const last = (messages as Array<{ content: Array<{ type: string }> }>).at(-1)
    expect(last?.content.some((part) => part.type === 'image')).toBe(true)
  })

  it('思考强度以 providerOptions 透传，并带回结束原因', async () => {
    let captured: Record<string, unknown> = {}
    const chat = createGateway({
      generateTextImpl: async (options) => {
        captured = options as Record<string, unknown>
        return { text: '点评', finishReason: 'stop' } as never
      }
    })
    const result = await chat({
      presetId: 'zhipu',
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      apiKey: 'k',
      model: 'glm-5.3-flash',
      messages: MESSAGES,
      worksDir: dir,
      reasoningEffort: 'low'
    })
    expect(result.ok).toBe(true)
    expect(result.finishReason).toBe('stop')
    expect(captured.providerOptions).toEqual({
      openaiCompatible: { reasoningEffort: 'low' }
    })
  })

  it('模型异常转换为可读错误', async () => {
    const chat = createGateway({
      generateTextImpl: async () => {
        const error = new Error('unauthorized') as Error & { statusCode?: number }
        error.statusCode = 401
        throw error
      }
    })
    const result = await chat({
      presetId: 'custom',
      baseUrl: 'https://example.com/v1',
      apiKey: 'k',
      model: 'm',
      messages: MESSAGES,
      worksDir: dir
    })
    expect(result.ok).toBe(false)
    expect(result.error).toContain('401')
  })
})

describe('resolveWorksImage', () => {
  it('拒绝路径穿越与目录外的文件', () => {
    expect(resolveWorksImage(dir, '../secret.txt')).toBeNull()
    expect(resolveWorksImage(dir, 'nested/../../secret.txt')).toBeNull()
    expect(resolveWorksImage(dir, 'work.png')).toContain('work.png')
  })
})
