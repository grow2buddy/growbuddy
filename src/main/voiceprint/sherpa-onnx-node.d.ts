/**
 * sherpa-onnx-node 没有自带类型，这里只声明我们真正用到的那一小块。
 * 具体 API 见 https://github.com/k2-fsa/sherpa-onnx 的 nodejs 示例。
 */
declare module 'sherpa-onnx-node' {
  export interface SpeakerStream {
    acceptWaveform(input: { samples: Float32Array; sampleRate: number; enableExternalBuffer?: boolean }): void
    inputFinished?(): void
    free?(): void
  }
  export class SpeakerEmbeddingExtractor {
    constructor(config: { model: string; numThreads?: number; debug?: boolean; provider?: string })
    createStream(): SpeakerStream
    compute(stream: SpeakerStream, enableExternalBuffer?: boolean): Float32Array
  }
  const sherpa: { SpeakerEmbeddingExtractor: typeof SpeakerEmbeddingExtractor }
  export default sherpa
}
