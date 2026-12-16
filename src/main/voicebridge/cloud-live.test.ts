import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createCloudVoice } from './cloud.js'
import { openTranscriptStream } from './asrStream.js'

/**
 * 云端真跑（默认跳过）：拿电脑端已经登录的云同步令牌，走一遍
 * 「流式识别 + 对话记录上报」这两条 M4 欠账。
 *
 * 跑法：
 *   $env:GB_LIVE_CLOUD=1; npx vitest run src/main/voicebridge/cloud-live.test.ts
 * 前置：电脑端登录过云端同步（%APPDATA%\GrowBuddy\cloud-sync.json 里有 deviceToken），
 * 服务端 voice.enabled=1。会往该家庭写一条对话记录，跑完自己删掉。
 */

const ENABLED = process.env.GB_LIVE_CLOUD === '1'

function endpoint() {
  const file = join(process.env.APPDATA ?? '', 'GrowBuddy', 'cloud-sync.json')
  const config = JSON.parse(readFileSync(file, 'utf8')) as { serverUrl: string; deviceToken: string }
  return { baseUrl: config.serverUrl, token: config.deviceToken }
}

describe.skipIf(!ENABLED)('云端真跑：流式识别与对话记录', () => {
  it('合成一句话再流式识别，能拿到 final', async () => {
    const cloud = createCloudVoice({ endpoint })
    const wav = await cloud.synthesize('我想听个小故事')
    expect(wav.length).toBeGreaterThan(44)

    const stream = cloud.openTranscriptStream({})
    expect(stream).not.toBeNull()
    if (!stream) return

    const pcm = wav.subarray(44)
    // 按 40ms 一片往里灌，跟固件 PTT 的节奏一致
    for (let offset = 0; offset < pcm.length; offset += 640) {
      stream.push(pcm.subarray(offset, offset + 640))
      await new Promise((resolve) => setTimeout(resolve, 40))
    }
    const text = await stream.finish()
    console.log('stream final =', text)
    expect(text).toContain('故事')
  }, 30_000)

  it('对话记录上报后能读回，再清掉', async () => {
    const cloud = createCloudVoice({ endpoint })
    await cloud.uploadVoiceTurn({
      transcript: '验收：我想听个小故事',
      reply: '好啊，我给你讲一个。',
      emotion: 'happy',
      latencyMs: 1234,
      audioMs: 2600
    })
    const turns = await cloud.listVoiceTurns(5)
    expect(turns[0]?.transcript).toContain('验收')
    expect(turns[0]?.reply).toContain('讲一个')

    const removed = await cloud.clearVoiceTurns()
    console.log('cleared turns =', removed)
    expect(removed).toBeGreaterThan(0)
    expect(await cloud.listVoiceTurns(5)).toHaveLength(0)
  }, 30_000)
})

/** 让 openTranscriptStream 的类型在未启用时也参与编译 */
void openTranscriptStream
