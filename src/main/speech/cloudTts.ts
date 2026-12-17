/**
 * 云端 TTS：把现有的腾讯云合成（经自家 server 中转）套进统一 provider。
 *
 * 这里不新增任何云端协议，仍然调用 CloudVoice.synthesize；区别只是
 * 统一返回 PCM16 + sampleRate，并把 CloudVoiceError 映射成统一错误码，
 * 让合成链可以据此决定「继续往下试」还是「直接报给家长」。
 */

import type { CloudVoice } from '../voicebridge/cloud'
import { CloudVoiceError } from '../voicebridge/cloud'
import {
  SpeechError,
  pcmAt,
  ttsCapabilities,
  type SpeechCapabilities,
  type SpeechErrorCode,
  type TtsProvider,
  type TtsRequest,
  type TtsResult
} from '../../shared/speech/provider'
import { decodeWav } from '../../shared/speech/provider'

export interface CloudTtsOptions {
  /** 云端可能还没登录，所以每次现取 */
  getCloud: () => CloudVoice | null
  log?: (event: string, data?: Record<string, unknown>) => void
}

function codeOf(error: unknown): SpeechErrorCode {
  if (error instanceof CloudVoiceError) {
    switch (error.code) {
      case 'NotConfigured':
        return 'NotConfigured'
      case 'Timeout':
        return 'Timeout'
      case 'RateLimited':
      case 'RateLimit':
        return 'RateLimited'
      case 'EmptyAudio':
      case 'BadAudio':
        return 'BadAudio'
      default:
        return 'Upstream'
    }
  }
  return 'Upstream'
}

export function createCloudTtsProvider(options: CloudTtsOptions): TtsProvider {
  return {
    id: 'cloud',
    label: '云端语音',

    capabilities(): SpeechCapabilities {
      return ttsCapabilities(false, [16_000, 24_000])
    },

    async synthesize(request: TtsRequest): Promise<TtsResult> {
      const cloud = options.getCloud()
      if (!cloud) {
        throw new SpeechError('NotConfigured', '电脑端还没有登录云端同步，云端语音暂时用不了', false)
      }
      const voiceType = Number(request.voice)
      const extra = Number.isInteger(voiceType) && voiceType > 0 ? { voiceType } : {}
      let wav: Buffer
      try {
        wav = await cloud.synthesize(request.text, extra)
      } catch (error) {
        const code = codeOf(error)
        options.log?.('speech.cloud.failed', { code, error: String(error) })
        throw new SpeechError(
          code,
          error instanceof CloudVoiceError ? error.message : '云端语音刚才没应答',
          error instanceof CloudVoiceError ? error.retryable : true
        )
      }
      const audio = decodeWav(wav)
      const out = pcmAt(audio, request.sampleRate)
      return {
        ...out,
        provider: 'cloud',
        voice: request.voice
      }
    }
  }
}
