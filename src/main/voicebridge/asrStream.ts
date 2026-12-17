import WebSocket from 'ws'

/**
 * 电脑端 → 服务端 `/v1/voice/asr/stream` 的实时识别客户端（M4 欠账补齐）。
 *
 * 一句话识别（/v1/voice/asr）要等整段录音传完、服务端再调用一次腾讯云，
 * 孩子说完到听见回应中间白白多等 1～2 秒。这里改成：
 * 按住/唤醒那一刻就建流，音频边说边按 40ms 分片灌上去，松手只等最后的 final。
 *
 * 设计上把「流」做成可失败对象：建流失败、上游报错、超时都只是返回空串，
 * 上层照旧回落 `/v1/voice/asr`（方案 DoD⑥「流式失败要有兜底」）。
 */

/** 40ms @16k/16bit，和服务端 ASR_STREAM_CHUNK_BYTES 保持一致 */
export const ASR_CHUNK_BYTES = 1280

export interface AsrEndpoint {
  baseUrl: string
  token: string
  /** 临时热词：打卡项目名、孩子名这类词，服务端会转给腾讯云 */
  hotwords?: string[]
}

export interface AsrSocketLike {
  readyState: number
  on(event: 'open' | 'message' | 'close' | 'error', handler: (...args: unknown[]) => void): void
  send(data: string | Buffer, options?: { binary?: boolean }): void
  close(): void
}

export interface TranscriptStream {
  push(pcm: Buffer): void
  /** 松手后调用：等待 final，失败/超时返回空串由上层回落 */
  finish(): Promise<string>
  cancel(): void
}

export interface OpenTranscriptOptions {
  /** 每次现取地址与令牌（云端同步可能在启动之后才配对成功） */
  endpoint: () => AsrEndpoint | null
  /** 边说边出的中间结果，终端拿来显示「聆听中」 */
  onPartial?: (text: string) => void
  onError?: (code: string, message: string) => void
  /** 单测注入假 socket */
  socketFactory?: (url: string, headers: Record<string, string>) => AsrSocketLike
  /** finish() 等 final 的上限 */
  finalTimeoutMs?: number
}

const DEFAULT_FINAL_TIMEOUT_MS = 2500
const WS_OPEN = 1

function toWsUrl(baseUrl: string, hotwords: string[] = []): string {
  const trimmed = baseUrl.replace(/\/+$/, '')
  const url = `${trimmed.replace(/^http/i, 'ws')}/v1/voice/asr/stream`
  const words = hotwords
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 64)
  return words.length ? `${url}?hotwords=${encodeURIComponent(words.join(','))}` : url
}

interface AsrServerMessage {
  type?: string
  text?: string
  code?: string
  message?: string
}

/**
 * 建一条识别流。返回 null 表示「电脑端还没配云端」，上层直接走整段识别。
 */
export function openTranscriptStream(options: OpenTranscriptOptions): TranscriptStream | null {
  const endpoint = options.endpoint()
  if (!endpoint || !endpoint.baseUrl.trim() || !endpoint.token) return null

  const url = toWsUrl(endpoint.baseUrl, endpoint.hotwords)
  const headers: Record<string, string> = {
    authorization: `Bearer ${endpoint.token}`,
    'x-client-platform': 'desktop-voicebridge'
  }
  const socket = options.socketFactory
    ? options.socketFactory(url, headers)
    : (new WebSocket(url, { headers }) as unknown as AsrSocketLike)

  const timeoutMs = options.finalTimeoutMs ?? DEFAULT_FINAL_TIMEOUT_MS
  /** ready 之前先攒着——服务端要先建上游连接、回一条 ready */
  let ready = false
  let pending: Buffer = Buffer.alloc(0)
  let lastPartial = ''
  let closed = false
  let finished = false
  let failed = false
  let settle: ((text: string) => void) | null = null

  const finishWith = (text: string) => {
    if (finished) return
    finished = true
    const done = settle
    settle = null
    done?.(text)
  }

  const fail = (code: string, message: string) => {
    if (failed || finished) return
    failed = true
    options.onError?.(code, message)
    /* 已经拿到中间结果就先用它，总比整段重放一遍强 */
    finishWith(lastPartial)
  }

  const sendChunk = (chunk: Buffer) => {
    if (closed || finished) return
    if (socket.readyState !== WS_OPEN) return
    try {
      socket.send(chunk, { binary: true })
    } catch (error) {
      fail('AsrStreamSendFailed', error instanceof Error ? error.message : String(error))
    }
  }

  const flushPending = () => {
    while (pending.length >= ASR_CHUNK_BYTES && !closed && !finished) {
      sendChunk(pending.subarray(0, ASR_CHUNK_BYTES))
      pending = pending.subarray(ASR_CHUNK_BYTES)
    }
  }

  socket.on('message', (...args: unknown[]) => {
    const raw = args[0]
    const text = typeof raw === 'string' ? raw : Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw)
    let payload: AsrServerMessage
    try {
      payload = JSON.parse(text) as AsrServerMessage
    } catch {
      return
    }
    if (payload.type === 'ready') {
      ready = true
      flushPending()
      return
    }
    if (payload.type === 'partial') {
      lastPartial = (payload.text ?? '').trim()
      if (lastPartial) options.onPartial?.(lastPartial)
      return
    }
    if (payload.type === 'final') {
      finishWith((payload.text ?? '').trim())
      return
    }
    if (payload.type === 'error') {
      fail(payload.code || 'AsrStreamFailed', payload.message || '实时识别出错了')
    }
  })

  socket.on('close', () => {
    closed = true
    if (!finished) fail('AsrStreamClosed', '实时识别连接断了')
  })
  socket.on('error', (...args: unknown[]) => {
    const error = args[0]
    fail('AsrStreamError', error instanceof Error ? error.message : String(error))
  })

  return {
    push(pcm: Buffer) {
      if (closed || finished || !pcm.length) return
      pending = pending.length ? Buffer.concat([pending, pcm]) : pcm
      if (ready) flushPending()
    },

    async finish(): Promise<string> {
      if (closed || finished) return lastPartial
      const wait = new Promise<string>((resolve) => {
        settle = resolve
      })
      /* 尾巴不足一片也发出去：丢掉最后 40ms 以内的话尾不值得 */
      if (pending.length > 0) {
        sendChunk(pending)
        pending = Buffer.alloc(0)
      }
      if (socket.readyState === WS_OPEN) {
        try {
          socket.send(JSON.stringify({ type: 'end' }))
        } catch {
          // 发不出去就走超时分支
        }
      }
      const timer = setTimeout(() => finishWith(lastPartial), timeoutMs)
      const text = await wait
      clearTimeout(timer)
      closed = true
      try {
        socket.close()
      } catch {
        // 已经关了
      }
      return text
    },

    cancel() {
      if (closed) return
      closed = true
      finished = true
      pending = Buffer.alloc(0)
      try {
        socket.close()
      } catch {
        // 已经关了
      }
    }
  }
}
