/**
 * 线上流式识别真跑一遍（手动执行，不进口径用例）：
 *   node scripts/voice-stream-e2e.mjs
 *
 * 做三件事：
 * 1. 用邀请码注册一个临时家庭，拿到设备令牌（跑完就删记录，库里只留一次临时账号）
 * 2. 用服务端 TTS 合成一句「我想听个小故事」的音频
 * 3. 把这段音频按 1280 字节切片推给 /v1/voice/asr/stream，打印 partial 与 final
 */

const BASE = process.env.GB_BASE ?? 'https://growbuddy.xin-lai.com'
const INVITE = process.env.GB_INVITE ?? 'c7aec524'

async function post(path, body, token, method = 'POST') {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      ...(token ? { authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(body)
  })
  const text = await res.text()
  let json = {}
  try {
    json = text ? JSON.parse(text) : {}
  } catch {
    json = { raw: text.slice(0, 200) }
  }
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(json)}`)
  return json
}

const stamp = (msg) => console.log(`[${new Date().toISOString().slice(11, 23)}] ${msg}`)

async function main() {
  const email = `voice-e2e-${Date.now()}@example.com`
  const reg = await post('/v1/auth/register', {
    email,
    password: 'password123',
    familyName: '流式验收',
    deviceName: '验收电脑',
    deviceId: `dev_${Math.random().toString(36).slice(2, 10)}`,
    inviteCode: INVITE
  })
  const token = reg.token
  stamp(`注册成功 ${email}`)

  const status = await post('/v1/voice/status', undefined, token, 'GET')
  stamp(`语音状态 enabled=${status.enabled} configured=${status.configured} asr=${status.asrEngine}`)

  const tts = await post('/v1/voice/tts', { text: '我想听个小故事' }, token)
  if (!tts.audio) throw new Error('TTS 没返回音频')
  const wav = Buffer.from(tts.audio, 'base64')
  stamp(`TTS 拿到 ${wav.length} 字节音频`)

  // 去掉 44 字节 WAV 头，只推 PCM；服务端按 16k/单声道处理
  const pcm = wav.subarray(44)
  const url = `${BASE.replace(/^http/, 'ws')}/v1/voice/asr/stream`
  stamp(`连接 ${url}`)
  const socket = new WebSocket(url, { headers: { authorization: `Bearer ${token}` } })
  const partials = []
  let finalText = null
  let ready = null

  const done = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('60 秒内没等到 final')), 60_000)
    socket.addEventListener('message', (event) => {
      let msg
      try {
        msg = JSON.parse(String(event.data))
      } catch {
        return
      }
      if (msg.type === 'ready') {
        ready = msg
        stamp(`ready engine=${msg.engine} rate=${msg.rate} chunk=${msg.chunkBytes}`)
        void send()
      } else if (msg.type === 'partial') {
        partials.push(msg.text)
        stamp(`partial: ${msg.text}`)
      } else if (msg.type === 'final') {
        finalText = msg.text
        stamp(`final: ${msg.text}`)
        clearTimeout(timer)
        resolve()
      } else if (msg.type === 'error') {
        clearTimeout(timer)
        reject(new Error(`服务端报错 ${msg.code ?? ''} ${msg.message ?? ''}`))
      }
    })
    socket.addEventListener('error', (event) => {
      clearTimeout(timer)
      reject(new Error(`WS 出错 ${event.message ?? ''}`))
    })
  })

  async function send() {
    const CHUNK = 1280
    for (let offset = 0; offset < pcm.length; offset += CHUNK) {
      socket.send(pcm.subarray(offset, offset + CHUNK))
      await new Promise((r) => setTimeout(r, 40))
    }
    socket.send(JSON.stringify({ type: 'end' }))
    stamp(`已推完 ${pcm.length} 字节并发送 end`)
  }

  try {
    await done
  } finally {
    socket.close()
  }
  stamp(`partial 共 ${partials.length} 条；final=${finalText}`)
  if (!finalText || !finalText.includes('故事')) {
    console.log('RESULT: 识别结果与预期不符，请人工看日志')
    process.exitCode = 1
  } else {
    console.log('RESULT: OK 流式识别端到端跑通')
  }
  process.exit(0)
}

main().catch((error) => {
  console.log('RESULT: FAIL', error.message)
  process.exit(1)
})



