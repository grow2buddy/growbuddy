/**
 * 固定话术音频缓存。
 *
 * 为什么要缓存：孩子一天会听到几十遍「打卡成功」「还有 3 分钟到点」，
 * 每次都去腾讯云合成既慢（300–800ms）又花钱。命中缓存直接下发 PCM。
 *
 * 只用内存：一段 3 秒 16k PCM ≈ 96KB，200 条也就 19MB，
 * 放磁盘反而要处理跨版本失效与清理，收益不大。
 */

import { ttsCacheKey, type TtsProviderId } from '../../shared/speech/provider'

export interface TtsCacheOptions {
  /** 最多保留条数，默认 200 */
  maxEntries?: number
  /** 最多占用字节，默认 24MB */
  maxBytes?: number
}

interface Entry {
  pcm: Buffer
  /** 缓存的是裸 PCM，必须连采样率一起记，不能默认 16k */
  sampleRate: number
  at: number
}

export class TtsCache {
  private readonly entries = new Map<string, Entry>()
  private readonly maxEntries: number
  private readonly maxBytes: number
  private bytes = 0
  private hits = 0
  private misses = 0

  constructor(options: TtsCacheOptions = {}) {
    this.maxEntries = options.maxEntries ?? 200
    this.maxBytes = options.maxBytes ?? 24 * 1024 * 1024
  }

  /**
   * 键里带上 provider / 模型 / 音色 / 语速 / 采样率：
   * 改了设置就该重新合成，切引擎也不能拿上一个引擎的音频糊弄。
   */
  static keyOf(
    text: string,
    voice = '',
    options: {
      provider?: TtsProviderId | 'legacy'
      modelId?: string
      speed?: number
      sampleRate?: number
    } = {}
  ): string {
    return ttsCacheKey({
      provider: options.provider ?? 'legacy',
      text,
      sampleRate: options.sampleRate ?? 16_000,
      modelId: options.modelId,
      voice,
      speed: options.speed
    })
  }

  get(key: string): { pcm: Buffer; sampleRate: number } | null {
    const entry = this.entries.get(key)
    if (!entry) {
      this.misses += 1
      return null
    }
    // 命中就提到队尾，Map 的插入顺序天然就是 LRU
    this.entries.delete(key)
    entry.at = Date.now()
    this.entries.set(key, entry)
    this.hits += 1
    return { pcm: entry.pcm, sampleRate: entry.sampleRate }
  }

  set(key: string, pcm: Buffer, sampleRate = 16_000): void {
    if (!pcm.length) return
    const existing = this.entries.get(key)
    if (existing) {
      this.bytes -= existing.pcm.length
      this.entries.delete(key)
    }
    this.entries.set(key, { pcm, sampleRate, at: Date.now() })
    this.bytes += pcm.length
    this.trim()
  }

  private trim(): void {
    while (this.entries.size > this.maxEntries || this.bytes > this.maxBytes) {
      const oldest = this.entries.keys().next().value as string | undefined
      if (!oldest) break
      const entry = this.entries.get(oldest)
      if (entry) this.bytes -= entry.pcm.length
      this.entries.delete(oldest)
    }
  }

  stats(): { entries: number; bytes: number; hits: number; misses: number } {
    return { entries: this.entries.size, bytes: this.bytes, hits: this.hits, misses: this.misses }
  }

  clear(): void {
    this.entries.clear()
    this.bytes = 0
    this.hits = 0
    this.misses = 0
  }
}
