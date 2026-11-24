import type { AnalyzeResult, ImageMode } from './ops'

export type WorkerRequest =
  | { id: number; kind: 'crop'; image: ImageData }
  | { id: number; kind: 'enhance'; image: ImageData; mode: ImageMode }
  | { id: number; kind: 'analyze'; image: ImageData }
  | { id: number; kind: 'hash'; image: ImageData }
  | { id: number; kind: 'portrait'; image: ImageData }

export type WorkerResult = ImageData | AnalyzeResult | string | null

export type WorkerResponse =
  | { id: number; ok: true; result: WorkerResult }
  | { id: number; ok: false; error: string }
