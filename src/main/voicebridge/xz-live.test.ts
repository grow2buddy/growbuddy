import { afterAll, describe, expect, it } from 'vitest'
import dgram from 'node:dgram'
import { buildWav } from './audio.js'
import { startVoiceServer, type VoiceServerHandle } from './server.js'
import type { TurnDeps } from './pipeline.js'

/**
 * 小芽 M4 真人联调（默认跳过）：唤醒 → 免按说话 → 回应 → 抢话。
 *
 * 跑法：
 *   $env:XZ_LIVE=1; npx vitest run src/main/voicebridge/xz-live.test.ts
 * 前提：板子已进「小芽」，第一次听见过「你好小智」。这台服务器只做三件事：
 *   1. 8788 应答 UDP 发现（给板子 token 与端口）；
 *   2. 8789 跑真 VoiceBridge，ASR/模型/合成全用假数据（不花钱、不等云端）；
 *   3. 回应故意给一段 8 秒的长音，好让人在播报中间插话验证抢话。
 * 观察窗口 110 秒，日志里能看到：
 *   hello → session.listen start → 音频帧 → session.turn → tts 帧 → 再来一次抢话。
 */

const ENABLED = process.env.XZ_LIVE === '1'
const TOKEN = 'bench-token-0001'

/** 8 秒 330Hz 长音，够长到能中途插话 */
function tone(ms: number, hz = 330): Buffer {
  const rate = 16_000
  const count = Math.round((ms / 1000) * rate)
  const buffer = Buffer.alloc(count * 2)
  for (let i = 0; i < count; i++) {
    const env = Math.min(1, i / 800, (count - i) / 800)
    buffer.writeInt16LE(Math.round(3000 * env * Math.sin((2 * Math.PI * hz * i) / rate)), i * 2)
  }
  return buffer
}

const deps: TurnDeps = {
  // 真人说话不送去云端识别，固定回一句，省得联调还要配密钥
  transcribe: async () => '我想听个小故事',
  reply: async () => ({
    text: '好啊，从前有一只小熊，它每天早上都会自己去刷牙，刷完还会照照镜子。',
    emotion: 'happy'
  }),
  synthesize: async () => buildWav(tone(8000), 16_000),
  silenceRms: 0
}

describe.skipIf(!ENABLED)('小芽真机：唤醒 / 免按说话 / 抢话', () => {
  const cleanups: (() => Promise<void> | void)[] = []
  afterAll(async () => {
    while (cleanups.length) await cleanups.pop()?.()
  })

  it('说唤醒词后能说话、能听到回应、能在播报中插话', async () => {
    const events: string[] = []
    const stamp = (line: string) => {
      const item = `${new Date().toISOString().slice(11, 23)} ${line}`
      events.push(item)
      console.log('XZ ' + item)
    }

    const udp = dgram.createSocket('udp4')
    udp.on('message', (message, remote) => {
      const text = message.toString('utf8')
      if (!text.includes('"gb":"hello"')) return
      stamp(`discovery from ${remote.address}:${remote.port}`)
      const reply = JSON.stringify({ gb: 'bridge', token: TOKEN, port: 8788 })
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
        stamp(`hello ${hello.deviceId} fw=${hello.fw} token=${token} from ${remote}`)
        return token === TOKEN
      },
      depsFor: () => deps,
      log: (event, data) => stamp(`server ${event} ${JSON.stringify(data ?? {})}`)
    })
    cleanups.push(() => server?.close())

    // 默认挂 10 分钟：联调时人要走到板子跟前说唤醒词，不能只等几十秒
    const seconds = Number(process.env.XZ_LIVE_SECONDS ?? 600)
    const deadline = Date.now() + seconds * 1000
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    const turns = events.filter((item) => item.includes('session.turn')).length
    console.log(`XZ 观察结束，一共走了 ${turns} 轮`)
    expect(events.some((item) => item.includes('hello '))).toBe(true)
    expect(turns).toBeGreaterThanOrEqual(1)
  }, 660_000)
})
