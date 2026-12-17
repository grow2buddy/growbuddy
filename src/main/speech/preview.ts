/**
 * 家长端语音试听：只依赖统一 TTS 入口，方便单测覆盖成功与全链失败。
 * 返回 data URL 的 WAV，渲染层直接 new Audio() 播放。
 */

import type { VoicePreviewResult } from '../../shared/types'
import type { SpokenWav } from './index'

export type PreviewSpeak = (text: string, options: { sampleRate: number }) => Promise<SpokenWav>

export async function previewVoice(speak: PreviewSpeak, raw: unknown): Promise<VoicePreviewResult> {
  const text = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f]/g, ' ').trim() : ''
  if (!text) return { ok: false, error: '先写一句要试听的话' }
  try {
    // 试听与设备播报同一口径：24kHz
    const result = await speak(text, { sampleRate: 24_000 })
    // 24kHz / 16bit / 单声道：每秒 48000 字节，去掉 44 字节 WAV 头
    const seconds = Math.max(
      0.1,
      Math.round(((result.wav.length - 44) / (result.sampleRate * 2)) * 10) / 10
    )
    return {
      ok: true,
      dataUrl: `data:audio/wav;base64,${result.wav.toString('base64')}`,
      seconds,
      provider: result.provider,
      ...(result.modelId ? { model: result.modelId } : {})
    }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '语音合成失败'
    }
  }
}
