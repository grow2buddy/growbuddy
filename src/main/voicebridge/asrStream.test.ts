import { describe, expect, it, vi } from 'vitest'
import {
  ASR_CHUNK_BYTES,
  openTranscriptStream,
  type AsrSocketLike
} from './asrStream.js'

/**
 * 实时识别流的三件事必须钉住：
 * 1. ready 之前不能发音频（服务端要先建上游连接，早发会丢）；
 * 2. 分片必须正好 40ms（1280 字节），腾讯云按这个粒度切；
 * 3. 任何异常都要收敛成「返回一个字符串」，因为上层要靠空串回落整段识别。
 */

class FakeSocket implements AsrSocketLike {
  readyState = 1
  readonly sent: Array<{ data: string | Buffer; binary: boolean }> = []
  closed = false
  private handlers = new Map<string, Array<(...args: unknown[]) => void>>()

  constructor(readonly url: string, readonly headers: Record<string, string>) {}

  on(event: string, handler: (...args: unknown[]) => void): void {
    const list = this.handlers.get(event) ?? []
    list.push(handler)
    this.handlers.set(event, list)
  }

  emit(event: string, ...args: unknown[]): void {
    for (const handler of this.handlers.get(event) ?? []) handler(...args)
  }

  send(data: string | Buffer, options?: { binary?: boolean }): void {
    this.sent.push({ data, binary: options?.binary ?? false })
  }

  close(): void {
    this.closed = true
    this.readyState = 3
  }

  get audioChunks(): Buffer[] {
    return this.sent.filter((item) => item.binary).map((item) => item.data as Buffer)
  }

  get texts(): string[] {
    return this.sent.filter((item) => !item.binary).map((item) => item.data as string)
  }
}

function factory(sockets: FakeSocket[]) {
  return (url: string, headers: Record<string, string>): AsrSocketLike => {
    const socket = new FakeSocket(url, headers)
    sockets.push(socket)
    return socket
  }
}

const options = () => ({
  endpoint: () => ({ baseUrl: 'https://growbuddy.example.com/', token: 'dev-token' })
})

describe('openTranscriptStream', () => {
  it('没配置云端时返回 null，调用方走整段识别', () => {
    expect(openTranscriptStream({ endpoint: () => null })).toBeNull()
    expect(openTranscriptStream({ endpoint: () => ({ baseUrl: '', token: 'x' }) })).toBeNull()
  })

  it('把 http(s) 地址换成 ws 并带设备令牌', () => {
    const sockets: FakeSocket[] = []
    openTranscriptStream({ ...options(), socketFactory: factory(sockets) })
    expect(sockets[0]!.url).toBe('wss://growbuddy.example.com/v1/voice/asr/stream')
    expect(sockets[0]!.headers.authorization).toBe('Bearer dev-token')
  })

  it('热词随建连参数带上（项目名、勋章这类词），空表不加参数', () => {
    const sockets: FakeSocket[] = []
    openTranscriptStream({
      endpoint: () => ({
        baseUrl: 'https://growbuddy.example.com',
        token: 'dev-token',
        hotwords: ['亲子阅读', '勋章']
      }),
      socketFactory: factory(sockets)
    })
    const url = new URL(sockets[0]!.url)
    expect(url.searchParams.get('hotwords')).toBe('亲子阅读,勋章')

    const plain: FakeSocket[] = []
    openTranscriptStream({
      endpoint: () => ({ baseUrl: 'https://growbuddy.example.com', token: 'dev-token', hotwords: [] }),
      socketFactory: factory(plain)
    })
    expect(plain[0]!.url).not.toContain('hotwords')
  })

  it('ready 之前先攒着，ready 之后按 1280 字节切片发出', async () => {
    const sockets: FakeSocket[] = []
    const stream = openTranscriptStream({ ...options(), socketFactory: factory(sockets) })!
    stream.push(Buffer.alloc(3000, 1))
    expect(sockets[0]!.audioChunks).toHaveLength(0)

    sockets[0]!.emit('message', JSON.stringify({ type: 'ready', rate: 16000, chunkBytes: 1280 }))
    const chunks = sockets[0]!.audioChunks
    expect(chunks).toHaveLength(2)
    expect(chunks[0]!.length).toBe(ASR_CHUNK_BYTES)
    expect(chunks[1]!.length).toBe(ASR_CHUNK_BYTES)

    /* 剩下的 440 字节在 finish 时补发，不丢话尾 */
    const done = stream.finish()
    sockets[0]!.emit('message', JSON.stringify({ type: 'final', text: '我想听个故事' }))
    await expect(done).resolves.toBe('我想听个故事')
    const tail = sockets[0]!.audioChunks.at(-1)!
    expect(tail.length).toBe(3000 - ASR_CHUNK_BYTES * 2)
    expect(sockets[0]!.texts).toContain(JSON.stringify({ type: 'end' }))
    expect(sockets[0]!.closed).toBe(true)
  })

  it('中间结果回调给上层显示', async () => {
    const sockets: FakeSocket[] = []
    const partials: string[] = []
    openTranscriptStream({ ...options(), socketFactory: factory(sockets), onPartial: (t) => partials.push(t) })
    sockets[0]!.emit('message', JSON.stringify({ type: 'partial', text: '我想' }))
    sockets[0]!.emit('message', JSON.stringify({ type: 'partial', text: '我想听个故事' }))
    expect(partials).toEqual(['我想', '我想听个故事'])
  })

  it('上游报错时用最后的中间结果收场，并报一次错', async () => {
    const sockets: FakeSocket[] = []
    const errors: string[] = []
    const stream = openTranscriptStream({
      ...options(),
      socketFactory: factory(sockets),
      onError: (code) => errors.push(code)
    })!
    sockets[0]!.emit('message', JSON.stringify({ type: 'partial', text: '我想听' }))
    sockets[0]!.emit('message', JSON.stringify({ type: 'error', code: 'AsrStreamFailed', message: '挂了' }))
    await expect(stream.finish()).resolves.toBe('我想听')
    expect(errors).toEqual(['AsrStreamFailed'])
  })

  it('迟迟没有 final 就超时返回空串（由上层回落整段识别）', async () => {
    const sockets: FakeSocket[] = []
    const stream = openTranscriptStream({
      ...options(),
      socketFactory: factory(sockets),
      finalTimeoutMs: 30
    })!
    stream.push(Buffer.alloc(1280, 7))
    await expect(stream.finish()).resolves.toBe('')
  })

  it('cancel 之后不再发包', () => {
    const sockets: FakeSocket[] = []
    const stream = openTranscriptStream({ ...options(), socketFactory: factory(sockets) })!
    stream.cancel()
    stream.push(Buffer.alloc(1280, 1))
    sockets[0]!.emit('message', JSON.stringify({ type: 'ready' }))
    expect(sockets[0]!.audioChunks).toHaveLength(0)
  })

  it('socket 断开时不抛错，只是拿不到文本', async () => {
    const sockets: FakeSocket[] = []
    const stream = openTranscriptStream({ ...options(), socketFactory: factory(sockets) })!
    sockets[0]!.emit('close')
    await expect(stream.finish()).resolves.toBe('')
  })
})

describe('pipeline 使用流式结果', () => {
  it('有流式文本就不再调整段识别', async () => {
    const { runTurn } = await import('./pipeline.js')
    const pcm = Buffer.alloc(16_000 * 2, 0)
    /* 让 rms 过静音闸门 */
    for (let i = 0; i < pcm.length; i += 2) pcm.writeInt16LE(4000, i)
    const transcribe = vi.fn(async () => '整段识别的结果')
    const { buildWav } = await import('./audio.js')
    const result = await runTurn(
      pcm,
      {
        transcribe,
        reply: async () => ({ text: '好呀' }),
        synthesize: async () => buildWav(Buffer.alloc(3200, 0), 16_000)
      },
      { transcript: '流式识别的结果' }
    )
    expect(result.transcript).toBe('流式识别的结果')
    expect(transcribe).not.toHaveBeenCalled()
  })
})
