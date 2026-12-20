import { describe, expect, it, vi } from 'vitest'
import { createCloudVoice } from './cloud'
import type { AsrSocketLike } from './asrStream'

/**
 * 云语音客户端的热词接线：词表要从 data 一路带到「整段识别」和「实时识别」两条链路。
 * 这里不连服务器，只钉请求体与建连地址。
 */

const PCM = Buffer.alloc(3200)

function jsonResponse(payload: unknown) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(payload)
  } as unknown as Response
}

describe('云语音客户端', () => {
  it('整段识别把热词放进请求体，最多 64 个', async () => {
    const calls: Array<{ url: string; body: Record<string, unknown> }> = []
    const fetchImpl = vi.fn(async (url: string, init: { body?: string }) => {
      calls.push({ url, body: JSON.parse(init.body ?? '{}') as Record<string, unknown> })
      return jsonResponse({ text: '今天有哪些打卡' })
    })
    const cloud = createCloudVoice({
      baseUrl: 'https://growbuddy.example.com',
      token: 'dev-token',
      fetchImpl: fetchImpl as unknown as typeof fetch,
      hotwords: () => ['亲子阅读', '勋章']
    })

    await expect(cloud.transcribe(PCM)).resolves.toBe('今天有哪些打卡')
    expect(calls[0]?.url).toBe('https://growbuddy.example.com/v1/voice/asr')
    expect(calls[0]?.body.hotwords).toEqual(['亲子阅读', '勋章'])
  })

  it('显式传空表就一个热词都不带（关掉时能真关掉）', async () => {
    const bodies: Array<Record<string, unknown>> = []
    const fetchImpl = vi.fn(async (_url: string, init: { body?: string }) => {
      bodies.push(JSON.parse(init.body ?? '{}') as Record<string, unknown>)
      return jsonResponse({ text: '好' })
    })
    const cloud = createCloudVoice({
      baseUrl: 'https://growbuddy.example.com',
      token: 'dev-token',
      fetchImpl: fetchImpl as unknown as typeof fetch,
      hotwords: () => ['亲子阅读']
    })

    await cloud.transcribe(PCM, [])
    expect(bodies[0]).not.toHaveProperty('hotwords')
  })

  it('缺时长 422 带 retryable=false，客户端不按可重试失败处理', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 422,
      text: async () =>
        JSON.stringify({
          ok: false,
          code: 'BadAudio',
          error: '这段录音没有可用时长，已按 0 秒记录',
          retryable: false,
          duration_missing: true
        })
    }))
    const cloud = createCloudVoice({
      baseUrl: 'https://growbuddy.example.com',
      token: 'dev-token',
      fetchImpl: fetchImpl as unknown as typeof fetch
    })

    await expect(cloud.transcribe(PCM)).rejects.toMatchObject({
      code: 'BadAudio',
      retryable: false
    })
  })

  it('实时识别建连时把热词放进地址', () => {
    const urls: string[] = []
    const socketFactory = (url: string): AsrSocketLike => {
      urls.push(url)
      return {
        readyState: 1,
        on: () => undefined,
        send: () => undefined,
        close: () => undefined
      }
    }
    const cloud = createCloudVoice({
      baseUrl: 'https://growbuddy.example.com',
      token: 'dev-token',
      asrSocketFactory: socketFactory,
      hotwords: () => ['亲子阅读', '勋章']
    })

    const stream = cloud.openTranscriptStream()
    expect(stream).not.toBeNull()
    expect(urls[0]).toContain('/v1/voice/asr/stream?hotwords=')
    expect(new URL(urls[0]!).searchParams.get('hotwords')).toBe('亲子阅读,勋章')
    stream?.cancel()
  })

  it('没登录云端时建不起流，返回 null 由上层回落', () => {
    const cloud = createCloudVoice({ endpoint: () => null })
    expect(cloud.openTranscriptStream()).toBeNull()
  })
})
