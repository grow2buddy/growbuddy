/**
 * 系统语音兜底：保留原有 Windows PowerShell + System.Speech（SAPI）实现。
 *
 * 为什么放在合成链末位：它零配置、完全在本机，但音色机械、首次加载慢、
 * 而且只有 Windows 有。云端或语音包可用时不该轮到它；
 * macOS 上直接报 Unavailable，交给上面的引擎，行为不比以前差。
 */

import { synthesizeWav } from '../voice/tts'
import {
  SpeechError,
  decodeWav,
  pcmAt,
  ttsCapabilities,
  type SpeechCapabilities,
  type TtsProvider,
  type TtsRequest,
  type TtsResult
} from '../../shared/speech/provider'

export interface SystemSapiOptions {
  /** 测试注入；默认用 node:process.platform */
  platform?: NodeJS.Platform
  synth?: (text: string) => Promise<Buffer>
  log?: (event: string, data?: Record<string, unknown>) => void
}

export function createSystemSapiTtsProvider(options: SystemSapiOptions = {}): TtsProvider {
  const platform = options.platform ?? process.platform
  const synth = options.synth ?? synthesizeWav

  return {
    id: 'system-sapi',
    label: '系统语音',

    capabilities(): SpeechCapabilities {
      return ttsCapabilities(true, [24_000])
    },

    async synthesize(request: TtsRequest): Promise<TtsResult> {
      if (platform !== 'win32') {
        throw new SpeechError('Unavailable', '这台电脑不是 Windows，没有系统语音可用', false)
      }
      let wav: Buffer
      try {
        wav = await synth(request.text)
      } catch (error) {
        const message = error instanceof Error ? error.message : '系统语音合成失败'
        const code = /超时/.test(message) ? 'Timeout' : /上限|太长/.test(message) ? 'TooLong' : 'Upstream'
        options.log?.('speech.sapi.failed', { code, error: message })
        throw new SpeechError(code, message, code !== 'TooLong')
      }
      const audio = decodeWav(wav)
      return {
        ...pcmAt(audio, request.sampleRate),
        provider: 'system-sapi'
      }
    }
  }
}
