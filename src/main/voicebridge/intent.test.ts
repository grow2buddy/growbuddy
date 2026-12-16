import { describe, expect, it } from 'vitest'
import { parseVoiceIntent } from './intent'

describe('语音意图解析', () => {
  it('认得打卡动作', () => {
    const intent = parseVoiceIntent('{"say":"好，我看看","action":{"type":"checkin","activity":"跳绳"}}')
    expect(intent?.action).toEqual({ type: 'checkin', activity: '跳绳' })
    expect(intent?.say).toBe('好，我看看')
  })

  it('月数越界的倒计时直接丢弃，只留下要说的话', () => {
    for (const minutes of [0, 999, -5]) {
      const intent = parseVoiceIntent(`{"say":"好","action":{"type":"timer","minutes":${minutes}}}`)
      expect(intent?.action).toBeNull()
    }
  })

  it('未知动作类型不认', () => {
    const intent = parseVoiceIntent('{"say":"好","action":{"type":"launchRocket"}}')
    expect(intent?.action).toBeNull()
  })

  it('查询种类必须在白名单里', () => {
    expect(parseVoiceIntent('{"say":"好","action":{"type":"query","kind":"secrets"}}')?.action).toBeNull()
    expect(parseVoiceIntent('{"say":"好","action":{"type":"query","kind":"medals"}}')?.action).toEqual({
      type: 'query',
      kind: 'medals'
    })
  })

  it('项目名超长会被裁掉，不会把整段废话当项目名', () => {
    const intent = parseVoiceIntent(`{"say":"好","action":{"type":"checkin","activity":"${'跳'.repeat(50)}"}}`)
    expect((intent?.action as { activity: string }).activity).toHaveLength(20)
  })

  it('模型直接说人话时按纯文本用，不打断对话', () => {
    const intent = parseVoiceIntent('今天也要加油哦')
    expect(intent).toEqual({ say: '今天也要加油哦', action: null })
  })

  it('空回复返回 null，交给上层报错', () => {
    expect(parseVoiceIntent('   ')).toBeNull()
  })
})
