import type { ClientMessage, ServerMessage, VoiceState } from './protocol.js'
import { AUDIO_RATE, MAX_AUDIO_FRAME_SAMPLES, MAX_UTTERANCE_MS, checkAudioFrame } from './protocol.js'
import { durationMsOf, slicePcm, wavToPcmAt } from './audio.js'
import { TurnError, runTurn, type TurnDeps, type TurnResult } from './pipeline.js'

/**
 * 一条终端连接 = 一个会话。串行：同一时刻只跑一轮对话，
 * 期间的按键一律回 Busy —— 儿歌问答要是并发，声音会叠在一起。
 *
 * 打断（abort / 播放中再次按下）用 generation 递增实现：
 * 正在下发 TTS 的循环每帧检查 generation 是否变化，变了就停手，
 * 不需要去 await 一个可能永远不返回的合成 Promise。
 */

export interface SessionSocket {
  send(text: string): void
  sendBinary(data: Buffer): void
  close(): void
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export interface VoiceSessionOptions {
  sessionId: string
  deviceId: string
  socket: SessionSocket
  deps: TurnDeps
  /** 单句上限，默认与协议一致（15s） */
  maxUtteranceMs?: number
  /** 下行分帧大小，默认 200ms */
  frameSamples?: number
  onState?(state: VoiceState): void
  /** 一轮说完了：给孩子说了什么、小芽回了什么，外加耗时，供家长端记录 */
  onTurn?(info: TurnResult & { ms: number; audioMs: number }): void
  log?(event: string, data?: Record<string, unknown>): void
}

export class VoiceSession {
  private state: VoiceState = 'idle'
  private chunks: Buffer[] = []
  private bytes = 0
  private generation = 0
  private busy = false
  private closed = false
  /** 本轮 listen 期间的实时识别流；松手即收，abort/close 时丢弃 */
  private stream: { push(pcm: Buffer): void; finish(): Promise<string>; cancel(): void } | null = null
  /** 本轮 listen 的起点，用来记「开了麦克风多久、收到多少音频」 */
  private listenAt = 0

  constructor(private readonly options: VoiceSessionOptions) {
    this.send({
      type: 'ready',
      sessionId: options.sessionId,
      audio: { rate: AUDIO_RATE, format: 'pcm16' }
    })
    this.setState('idle')
  }

  get currentState(): VoiceState {
    return this.state
  }

  private send(message: ServerMessage): void {
    if (this.closed) return
    this.options.socket.send(JSON.stringify(message))
  }

  private setState(state: VoiceState): void {
    this.state = state
    this.send({ type: 'state', state })
    this.options.onState?.(state)
  }

  private fail(code: string, message: string, retryable = false): void {
    this.send({ type: 'error', code, message, retryable })
  }

  private resetBuffer(): void {
    this.chunks = []
    this.bytes = 0
  }

  private collected(): Buffer {
    if (this.chunks.length === 0) return Buffer.alloc(0)
    if (this.chunks.length === 1) return this.chunks[0]!
    return Buffer.concat(this.chunks, this.bytes)
  }

  handleMessage(message: ClientMessage): void {
    void this.route(message)
  }

  private async route(message: ClientMessage): Promise<void> {
    if (this.closed) return
    switch (message.type) {
      case 'ping':
        this.send({ type: 'pong', ts: message.ts })
        return
      case 'abort':
        this.abort()
        return
      case 'speak':
        /* 终端到点提醒：请电脑端合成，再走 notify 下发回来 */
        void this.notify(message.text)
        return
      case 'listen':
        if (message.state === 'start') {
          this.startListening()
        } else {
          await this.stopListening()
        }
        return
      case 'hello':
        // hello 由 server 层校验并建档；会话里重复收到只当心跳
        return
      default:
        return
    }
  }

  private startListening(): void {
    // 播放中可以抢话（打断播报）；思考中再按就等一等，避免同一句并发两轮
    if (this.busy && this.state !== 'speaking') {
      this.fail('Busy', '上一句还在处理，稍等一下', true)
      return
    }
    this.generation += 1
    this.resetBuffer()
    this.discardStream()
    /* 边说边识别：中间结果顺手下发，让终端在「聆听」时就先显示听到的字 */
    this.stream =
      this.options.deps.createTranscriptStream?.({
        onPartial: (text) => {
          if (this.state === 'listening') this.send({ type: 'stt', text, partial: true })
        }
      }) ?? null
    this.setState('listening')
    this.listenAt = Date.now()
    this.options.log?.('session.listen', { device: this.options.deviceId, state: 'start' })
  }

  private discardStream(): void {
    const stream = this.stream
    this.stream = null
    try {
      stream?.cancel()
    } catch {
      // 取消失败无所谓，反正不会再读它的结果
    }
  }

  handleBinary(frame: Buffer): void {
    if (this.closed) return
    try {
      checkAudioFrame(frame.length)
    } catch (error) {
      this.fail('BadAudio', error instanceof Error ? error.message : '音频帧不合法')
      return
    }
    if (this.state !== 'listening') {
      // 终端偶尔会在 stop 之后多送一帧，丢掉即可，不打断当前流程
      return
    }
    const limit = (this.options.maxUtteranceMs ?? MAX_UTTERANCE_MS) * AUDIO_RATE * 2 / 1000
    if (this.bytes + frame.length > limit) {
      void this.finishTurn(true)
      return
    }
    this.chunks.push(frame)
    this.bytes += frame.length
    try {
      this.stream?.push(frame)
    } catch {
      // 流式通道断了不影响整段识别：缓冲照样留着
    }
  }

  private async stopListening(): Promise<void> {
    if (this.state !== 'listening') return
    await this.finishTurn(false)
  }

  private async finishTurn(overflow: boolean): Promise<void> {
    const pcm = this.collected()
    this.resetBuffer()
    const stream = this.stream
    this.stream = null
    /* 声纹追问后孩子没接上、终端自己把麦克风关掉，这一轮就是空的：
     * 以前什么都不记，现场只看到「问了没回」，分不清是没在听还是没说话 */
    this.options.log?.('session.listen', {
      device: this.options.deviceId,
      state: pcm.length ? 'stop' : 'empty',
      ms: this.listenAt ? Date.now() - this.listenAt : 0,
      bytes: pcm.length
    })
    if (overflow) {
      this.fail('TooLong', `一次最多说 ${Math.round((this.options.maxUtteranceMs ?? MAX_UTTERANCE_MS) / 1000)} 秒`)
    }
    if (!pcm.length) {
      try {
        stream?.cancel()
      } catch {
        // 空录音，随便
      }
      this.setState('idle')
      return
    }

    const generation = ++this.generation
    this.busy = true
    this.setState('thinking')
    const startedAt = Date.now()

    try {
      /* 流式识别在转「思考」之后才收尾：上游 final 一般已经在路上，
       * 拿不到就留空串，runTurn 内部自动回落整段识别 */
      let streamed = ''
      if (stream) {
        try {
          streamed = await stream.finish()
        } catch {
          streamed = ''
        }
        if (generation !== this.generation || this.closed) return
      }
      const result = await runTurn(pcm, this.options.deps, { transcript: streamed })
      if (generation !== this.generation || this.closed) return
      this.send({ type: 'stt', text: result.transcript })
      this.send({ type: 'reply', text: result.reply, emotion: result.emotion })

      this.setState('speaking')
      this.send({ type: 'tts', state: 'start', rate: AUDIO_RATE })
      const frameSamples = this.options.frameSamples ?? MAX_AUDIO_FRAME_SAMPLES
      const frames = slicePcm(result.pcm, frameSamples)
      // 按播放速度下发：一是给终端留缓冲余量（否则一次性灌 15 秒），
      // 二是让 abort / 抢话有机会在帧之间生效
      const frameMs = (frameSamples / AUDIO_RATE) * 1000
      for (const frame of frames) {
        if (generation !== this.generation || this.closed) break
        this.options.socket.sendBinary(frame)
        await sleep(frameMs)
      }
      // 先清 busy 再发 tts stop：终端收到 stop 会立刻开下一轮 listen（连续对话），
      // 若此刻还 busy，startListening 的 generation++ 会把这一轮的 onTurn 记账冲掉。
      this.busy = false
      this.send({ type: 'tts', state: 'stop' })
      const turnInfo = {
        ...result,
        ms: Date.now() - startedAt,
        audioMs: durationMsOf(result.pcm, AUDIO_RATE)
      }
      this.options.onTurn?.(turnInfo)
      this.options.log?.('session.turn', {
        device: this.options.deviceId,
        ms: turnInfo.ms,
        audioMs: durationMsOf(result.pcm, AUDIO_RATE)
      })
    } catch (error) {
      if (generation !== this.generation || this.closed) return
      if (error instanceof TurnError) {
        this.fail(error.code, error.message, error.retryable)
      } else {
        this.options.log?.('session.turn-failed', {
          device: this.options.deviceId,
          error: error instanceof Error ? error.message : String(error)
        })
        this.fail('Internal', '电脑端处理这句时出错了，再说一次试试', true)
      }
    } finally {
      if (generation === this.generation) {
        this.busy = false
        this.setState('idle')
      }
    }
  }

  /**
   * 主动播报（提醒到点）：电脑端合成，音频走同一条 WS 的 notify 下发。
   * 提醒优先于对话——正在听/思考/播报就先掐掉这一轮，别让两路声音叠在一起；
   * 播完不开连续对话窗口（固件那边 notify 有单独分支）。
   */
  async notify(text: string): Promise<boolean> {
    if (this.closed) return false
    const content = text.replace(/\s+/g, ' ').trim().slice(0, 200)
    if (!content) return false
    if (this.busy || this.state !== 'idle') this.abort()
    this.busy = true
    const generation = ++this.generation
    try {
      const wav = await this.options.deps.synthesize(content)
      if (generation !== this.generation || this.closed) return false
      const pcm = wavToPcmAt(wav, AUDIO_RATE)
      if (!pcm.length) {
        this.fail('EmptyAudio', '提醒没有合成出声音', true)
        return false
      }
      this.send({ type: 'notify', state: 'start', text: content })
      const frameSamples = this.options.frameSamples ?? MAX_AUDIO_FRAME_SAMPLES
      const frameMs = (frameSamples / AUDIO_RATE) * 1000
      for (const frame of slicePcm(pcm, frameSamples)) {
        if (generation !== this.generation || this.closed) return false
        this.options.socket.sendBinary(frame)
        // 按播放速度下发：终端缓冲只有 10 秒，一次灌完会顶掉后续
        await sleep(frameMs)
      }
      this.send({ type: 'notify', state: 'stop' })
      this.options.log?.('session.notify', {
        device: this.options.deviceId,
        chars: content.length,
        audioMs: durationMsOf(pcm, AUDIO_RATE)
      })
      return true
    } catch (error) {
      if (generation === this.generation) {
        this.options.log?.('session.notify-failed', {
          device: this.options.deviceId,
          error: error instanceof Error ? error.message : String(error)
        })
        this.fail('NotifyFailed', '提醒语音没合成出来', true)
      }
      return false
    } finally {
      if (generation === this.generation) this.busy = false
    }
  }

  abort(): void {
    this.generation += 1
    this.busy = false
    this.resetBuffer()
    this.discardStream()
    if (this.state !== 'idle') this.setState('idle')
  }

  close(): void {
    if (this.closed) return
    this.closed = true
    this.generation += 1
    this.resetBuffer()
    this.discardStream()
  }
}

