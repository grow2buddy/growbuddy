import { afterAll, describe, expect, it } from 'vitest'
import dgram from 'node:dgram'
import { buildWav } from './audio.js'
import { startVoiceServer, type VoiceServerHandle } from './server.js'
import type { TurnDeps } from './pipeline.js'

/**
 * 台架联调（默认跳过）：真板子 ↔ 电脑端 ↔ 假云端，验证 8789 全链路。
 *
 * 跑法：
 *   $env:VOICE_BENCH=1; npx vitest run src/main/voicebridge/bench.hardware.test.ts
 * 前提：固件是台架版（CONFIG_XIAOZHI_LOOPBACK_SELFTEST=y），开机 12 秒自动进小芽、
 * 再 4 秒自动按住说话 2 秒。这个用例会：
 *   1. 在 8788 上充当家庭桥的 UDP 发现应答（给板子发 token 与端口）；
 *   2. 在 8789 上跑真 VoiceBridge（假 ASR/模型/合成，省云端费用）；
 *   3. 等板子 hello → 等一整轮 listen/音频/stt/reply/tts 走完。
 * 看到 "BENCH 一整轮完成" 就是通了。
 */

const ENABLED = process.env.VOICE_BENCH === '1'
const BENCH_TOKEN = 'bench-token-0001'

function pcm(ms: number, amplitude = 900): Buffer {
  const rate = 16_000
  const count = Math.round((ms / 1000) * rate)
  const buffer = Buffer.alloc(count * 2)
  for (let i = 0; i < count; i++) {
    buffer.writeInt16LE(Math.round(amplitude * Math.sin((2 * Math.PI * 220 * i) / rate)), i * 2)
  }
  return buffer
}

const deps: TurnDeps = {
  transcribe: async () => '台架测试：我今天读完英语了',
  reply: async () => ({ text: '台架通过，真棒', emotion: 'happy' }),
  synthesize: async () => buildWav(pcm(1200), 16_000),
  // 台架验的是链路，不是嗓子：屋里没人说话时麦克风只有底噪（rms≈4），
  // 线上默认 60 的静音闸门会把这一轮判成「没听到」，这里放开
  silenceRms: 0
}

describe.skipIf(!ENABLED)('台架联调（真板子）', () => {
  const cleanups: (() => Promise<void> | void)[] = []
  afterAll(async () => {
    while (cleanups.length) await cleanups.pop()?.()
  })

  it('板子自动上行一句话并收到回应音频', async () => {
    const events: string[] = []
    const udp = dgram.createSocket('udp4')
    udp.on('message', (message, remote) => {
      const text = message.toString('utf8')
      if (!text.includes('"gb":"hello"')) return
      events.push(`discovery from ${remote.address}:${remote.port}`)
      const reply = JSON.stringify({ gb: 'bridge', token: BENCH_TOKEN, port: 8788 })
      udp.send(reply, remote.port, remote.address)
    })
    await new Promise<void>((resolve, reject) => {
      udp.once('error', reject)
      udp.bind(8788, () => resolve())
    })
    cleanups.push(() => new Promise<void>((resolve) => udp.close(() => resolve())))

    let server: VoiceServerHandle | null = null
    server = await startVoiceServer({
      port: 8789,
      host: '0.0.0.0',
      verbose: true,
      authorize: (hello, remote, token) => {
        events.push(`hello ${hello.deviceId} fw=${hello.fw} token=${token} from ${remote}`)
        return token === BENCH_TOKEN
      },
      depsFor: () => deps,
      log: (event, data) => {
        events.push(`server ${event} ${JSON.stringify(data ?? {})}`)
      }
    })
    cleanups.push(() => server?.close())

    // 观察 45 秒：够板子重启一次、配对、进小芽、自动说一句、收完整回应
    const deadline = Date.now() + 45_000
    while (Date.now() < deadline) {
      if (events.some((item) => item.includes('session.turn'))) break
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
    console.log('BENCH events:\n' + events.join('\n'))
    expect(events.some((item) => item.startsWith('hello '))).toBe(true)
    expect(events.some((item) => item.includes('session.turn'))).toBe(true)
    console.log('BENCH 一整轮完成')
  }, 120_000)
})
