import { IMAGE_MAX_BYTES, type PreparedImage } from '../image'
import {
  classifyQuality,
  isSimilarHash,
  type ImageQuality,
  type Quad
} from './analysis'
import { runWorker } from './client'
import type { AnalyzeResult, ImageMode } from './ops'

export type { ImageMode } from './ops'
export type { ImageQuality, QualityIssue, Quad } from './analysis'

export interface AutoCropResult {
  image: PreparedImage
  applied: boolean
}

export interface FrameAnalysis {
  quad: Quad | null
  quality: ImageQuality
}

function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  if (comma < 0) return 0
  return Math.floor((dataUrl.length - comma - 1) * 0.75)
}

function dataUrlMime(dataUrl: string): string {
  const match = /^data:([^;,]+)/i.exec(dataUrl)
  return match?.[1] ?? 'image/webp'
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('图片解码失败'))
    image.src = src
  })
}

type DrawSource = HTMLImageElement | ImageBitmap

function sourceSize(source: DrawSource): { width: number; height: number } {
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth || source.width, height: source.naturalHeight || source.height }
  }
  return { width: source.width, height: source.height }
}

function drawToCanvas(source: DrawSource, maxEdge: number): HTMLCanvasElement {
  const { width, height } = sourceSize(source)
  const scale = maxEdge > 0 ? Math.min(1, maxEdge / Math.max(1, width, height)) : 1
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前环境无法处理图片')
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

function canvasImageData(canvas: HTMLCanvasElement): ImageData {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前环境无法处理图片')
  return context.getImageData(0, 0, canvas.width, canvas.height)
}

function imageDataCanvas(image: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前环境无法处理图片')
  context.putImageData(image, 0, 0)
  return canvas
}

function toPrepared(canvas: HTMLCanvasElement, quality = 0.88): PreparedImage {
  const dataUrl = canvas.toDataURL('image/webp', quality)
  return {
    dataUrl,
    width: canvas.width,
    height: canvas.height,
    size: dataUrlBytes(dataUrl),
    mime: 'image/webp'
  }
}

async function preparedFromDataUrl(dataUrl: string): Promise<PreparedImage> {
  const image = await loadImageElement(dataUrl)
  return {
    dataUrl,
    width: image.naturalWidth || image.width,
    height: image.naturalHeight || image.height,
    size: dataUrlBytes(dataUrl),
    mime: dataUrlMime(dataUrl)
  }
}

async function bitmapFromUrl(url: string): Promise<ImageBitmap> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('图片读取失败')
  const blob = await response.blob()
  return createImageBitmap(blob)
}

/** 自动裁边：检测照片里面积最大的纸张四边形并做透视矫正，失败时返回原图 */
export async function autoCropImage(prepared: PreparedImage): Promise<AutoCropResult> {
  const unchanged: AutoCropResult = { image: prepared, applied: false }
  try {
    const image = await loadImageElement(prepared.dataUrl)
    const canvas = drawToCanvas(image, 1600)
    const input = canvasImageData(canvas)
    const cropped = await runWorker<ImageData | null>(
      (id) => ({ id, kind: 'crop', image: input }),
      [input.data.buffer]
    )
    if (!cropped) return unchanged
    const output = toPrepared(imageDataCanvas(cropped), 0.9)
    if (output.size > IMAGE_MAX_BYTES) return unchanged
    return { image: output, applied: true }
  } catch (error) {
    console.warn('[imaging] 自动裁边失败，已保留原图', error)
    return unchanged
  }
}

/** 画质增强：失败或体积明显变大时保留原图 */
export async function enhanceImage(prepared: PreparedImage, mode: ImageMode): Promise<PreparedImage> {
  try {
    const image = await loadImageElement(prepared.dataUrl)
    const canvas = drawToCanvas(image, 1600)
    const input = canvasImageData(canvas)
    const enhanced = await runWorker<ImageData>(
      (id) => ({ id, kind: 'enhance', image: input, mode }),
      [input.data.buffer]
    )
    const output = toPrepared(imageDataCanvas(enhanced), 0.88)
    const limit = Math.max(prepared.size * 1.5, 2 * 1024 * 1024)
    if (output.size > IMAGE_MAX_BYTES || output.size > limit) return prepared
    return output
  } catch (error) {
    console.warn('[imaging] 画质增强失败，已保留原图', error)
    return prepared
  }
}

export async function enhanceDataUrl(dataUrl: string, mode: ImageMode): Promise<PreparedImage> {
  try {
    return await enhanceImage(await preparedFromDataUrl(dataUrl), mode)
  } catch {
    return {
      dataUrl,
      width: 0,
      height: 0,
      size: dataUrlBytes(dataUrl),
      mime: dataUrlMime(dataUrl)
    }
  }
}

/** 只评估画面质量，不期望画面里一定有纸张 */
export async function assessImage(prepared: PreparedImage): Promise<ImageQuality> {
  try {
    const image = await loadImageElement(prepared.dataUrl)
    const canvas = drawToCanvas(image, 480)
    const input = canvasImageData(canvas)
    const result = await runWorker<AnalyzeResult>(
      (id) => ({ id, kind: 'analyze', image: input }),
      [input.data.buffer]
    )
    return classifyQuality({
      brightness: result.brightness,
      sharpness: result.sharpness,
      quadAreaRatio: result.quadAreaRatio
    })
  } catch {
    return { brightness: 0, sharpness: 0, level: 'good', issues: [] }
  }
}

export async function assessDataUrl(dataUrl: string): Promise<ImageQuality> {
  try {
    return await assessImage(await preparedFromDataUrl(dataUrl))
  } catch {
    return { brightness: 0, sharpness: 0, level: 'good', issues: [] }
  }
}

/** 实时取景分析：期望画面里存在纸张边缘 */
export async function analyzeVideoFrame(image: ImageData): Promise<FrameAnalysis> {
  const result = await runWorker<AnalyzeResult>(
    (id) => ({ id, kind: 'analyze', image }),
    [image.data.buffer]
  )
  return {
    quad: result.quad,
    quality: classifyQuality({
      brightness: result.brightness,
      sharpness: result.sharpness,
      quadAreaRatio: result.quadAreaRatio,
      requireDocument: true
    })
  }
}

async function hashPrepared(prepared: PreparedImage): Promise<string> {
  const image = await loadImageElement(prepared.dataUrl)
  const canvas = drawToCanvas(image, 320)
  const input = canvasImageData(canvas)
  return runWorker<string>((id) => ({ id, kind: 'hash', image: input }), [input.data.buffer])
}

async function hashUrl(url: string): Promise<string> {
  const bitmap = await bitmapFromUrl(url)
  try {
    const canvas = drawToCanvas(bitmap, 320)
    const input = canvasImageData(canvas)
    return await runWorker<string>((id) => ({ id, kind: 'hash', image: input }), [
      input.data.buffer
    ])
  } finally {
    bitmap.close()
  }
}

/** 计算图片的 dHash，可用于相似图片判断 */
export async function hashImage(prepared: PreparedImage): Promise<string> {
  return hashPrepared(prepared)
}

/** 在候选作品里找与本次提交相似的一张，返回它的日期 */
export async function findSimilarWork(
  previews: PreparedImage[],
  candidates: { url: string; date: string }[],
  extraHashes: string[] = []
): Promise<{ date: string } | null> {
  const hashes: string[] = extraHashes.filter(Boolean)
  for (const preview of previews) {
    try {
      hashes.push(await hashPrepared(preview))
    } catch {
      // 单张失败不影响其余图片
    }
  }
  if (hashes.length === 0) return null

  for (const candidate of candidates) {
    if (!candidate.url) continue
    try {
      const hash = await hashUrl(candidate.url)
      if (hashes.some((item) => isSimilarHash(item, hash))) return { date: candidate.date }
    } catch {
      // 读取不到的历史图片跳过
    }
  }
  return null
}

/** 孩子头像自动取景：检测不到人脸时保持原图 */
export async function framePortrait(prepared: PreparedImage): Promise<PreparedImage> {
  try {
    const image = await loadImageElement(prepared.dataUrl)
    const canvas = drawToCanvas(image, 1600)
    const input = canvasImageData(canvas)
    const cropped = await runWorker<ImageData | null>(
      (id) => ({ id, kind: 'portrait', image: input }),
      [input.data.buffer]
    )
    if (!cropped) return prepared
    const output = toPrepared(imageDataCanvas(cropped), 0.9)
    return output.size > IMAGE_MAX_BYTES ? prepared : output
  } catch {
    return prepared
  }
}
