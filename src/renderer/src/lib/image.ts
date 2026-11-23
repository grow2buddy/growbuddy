import type { WorkImage } from '@shared/types'
import { androidMediaUrl, isAndroid } from './native'

/** 作品截图：单张上限 10MB；超过 1600px 或体积偏大时自动压缩 */
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024
const MAX_EDGE = 1600
const TARGET_BYTES = 1536 * 1024
const HARD_SOURCE_BYTES = 40 * 1024 * 1024
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']

export interface PreparedImage {
  dataUrl: string
  width: number
  height: number
  size: number
  mime: string
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('读取图片失败，请换一张试试'))
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('这张图片打不开，请换一张试试'))
    image.src = src
  })
}

function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',')
  if (comma < 0) return 0
  const base64 = dataUrl.slice(comma + 1)
  return Math.floor((base64.length * 3) / 4)
}

function drawToDataUrl(
  image: HTMLImageElement,
  width: number,
  height: number,
  quality: number
): string {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前环境无法处理图片')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/webp', quality)
}

export async function prepareImage(file: Blob): Promise<PreparedImage> {
  if (!ACCEPTED.includes(file.type)) {
    throw new Error('只支持 jpg / png / webp 格式的图片')
  }
  if (file.size > HARD_SOURCE_BYTES) {
    throw new Error('图片太大了（超过 40MB），请换一张小一点的')
  }

  const original = await readAsDataUrl(file)
  const image = await loadImage(original)
  const width = image.naturalWidth || image.width
  const height = image.naturalHeight || image.height
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height))
  const needsResize = scale < 1
  const needsShrink = file.size > TARGET_BYTES

  if (!needsResize && !needsShrink) {
    return { dataUrl: original, width, height, size: file.size, mime: file.type }
  }

  let currentScale = scale
  let quality = 0.85
  let dataUrl = drawToDataUrl(image, width * currentScale, height * currentScale, quality)
  let bytes = dataUrlBytes(dataUrl)

  while (bytes > TARGET_BYTES && quality > 0.55) {
    quality -= 0.1
    dataUrl = drawToDataUrl(image, width * currentScale, height * currentScale, quality)
    bytes = dataUrlBytes(dataUrl)
  }
  let guard = 0
  while (bytes > TARGET_BYTES && guard < 4) {
    guard += 1
    currentScale *= 0.8
    dataUrl = drawToDataUrl(image, width * currentScale, height * currentScale, quality)
    bytes = dataUrlBytes(dataUrl)
  }

  if (bytes > IMAGE_MAX_BYTES) {
    throw new Error('图片压缩后仍然太大，请换一张更小的截图')
  }

  return {
    dataUrl,
    width: Math.max(1, Math.round(width * currentScale)),
    height: Math.max(1, Math.round(height * currentScale)),
    size: bytes,
    mime: 'image/webp'
  }
}

/** 把压缩后的图片交给主进程落盘，返回数据文件里要保存的相对路径与元信息 */
export async function persistWorkImage(prepared: PreparedImage): Promise<WorkImage> {
  const api = window.babyAPI
  if (!api) {
    // 网页预览没有文件系统，只能内联展示
    return {
      path: prepared.dataUrl,
      width: prepared.width,
      height: prepared.height,
      size: prepared.size,
      mime: prepared.mime
    }
  }
  const saved = await api.saveWorkImage(prepared.dataUrl)
  if (!saved) throw new Error('图片保存失败，请换一张再试')
  return {
    path: saved.path,
    width: prepared.width,
    height: prepared.height,
    size: saved.size,
    mime: saved.mime
  }
}

export function workImageSrc(image?: WorkImage): string | undefined {
  if (!image?.path) return undefined
  if (image.path.startsWith('data:') || image.path.startsWith('app-media://')) return image.path
  if (isAndroid()) return androidMediaUrl(`works/${encodeURIComponent(image.path)}`)
  return `app-media://works/${encodeURIComponent(image.path)}`
}

/** 孩子照片保存到本地文件；没有文件系统（网页/平板）时直接返回 dataURL */
export async function persistChildPhoto(dataUrl: string): Promise<string | null> {
  const api = window.babyAPI
  if (!api?.saveChildPhoto) return dataUrl
  try {
    const saved = await api.saveChildPhoto(dataUrl)
    return saved?.path ?? null
  } catch {
    return null
  }
}

/** 孩子照片地址：文件名为 child-photos 目录下的相对名，dataURL 直接使用 */
export function childPhotoSrc(photo?: string): string | undefined {
  if (!photo) return undefined
  if (photo.startsWith('data:') || photo.startsWith('app-media://')) return photo
  if (isAndroid()) return androidMediaUrl(`child-photos/${encodeURIComponent(photo)}`)
  return `app-media://child-photos/${encodeURIComponent(photo)}`
}
