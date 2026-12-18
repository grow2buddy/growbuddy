import { setVoiceHeardSink } from '@renderer/lib/voice/heard'
import { syncEngine } from './sync'

/**
 * 把播放器"这句播过了"接到同步引擎。
 *
 * 手机端此前没有 sink，播过的句子会被丢弃，声音图鉴永远点亮不了；
 * 这里挂上后，小芽、宠物、植物与小剧场的台词都会记进 `voice_heard`。
 */
export function installVoiceHeardSink(): () => void {
  setVoiceHeardSink((role, text) => {
    void syncEngine.markVoiceHeard(role, text)
  })
  return () => setVoiceHeardSink(null)
}
