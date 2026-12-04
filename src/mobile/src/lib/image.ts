import { readBase64, deleteFile, fileUri, writeBase64 } from './storage'
import { mediaMime, normalizeMediaName } from './mediaName'
import { uid } from './format'
import type { Transport } from './transport'

export interface CompressedImage {
  blob: Blob
  base64: string
  width: number
  height: number
  size: number
  mime: string
}

const objectUrls = new Map<string, string>()

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'))
    reader.readAsDataURL(blob)
  })
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return new Blob([bytes], { type: mime })
}

async function decode(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file)
    } catch {
      // 部分 WebView 不支持，回退到 Image
    }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('无法读取这张图片'))
    }
    image.src = url
  })
}

export async function compressImage(file: File, maxSize = 1600, quality = 0.82): Promise<CompressedImage> {
  const source = await decode(file)
  const width = 'width' in source ? source.width : 0
  const height = 'height' in source ? source.height : 0
  if (!width || !height) throw new Error('图片尺寸不正确')
  const scale = Math.min(1, maxSize / Math.max(width, height))
  const targetWidth = Math.max(1, Math.round(width * scale))
  const targetHeight = Math.max(1, Math.round(height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = targetWidth
  canvas.height = targetHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法处理图片')
  context.drawImage(source as CanvasImageSource, 0, 0, targetWidth, targetHeight)
  if ('close' in source && typeof source.close === 'function') source.close()
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', quality)
  })
  if (!blob) throw new Error('图片压缩失败')
  const base64 = await blobToBase64(blob)
  return {
    blob,
    base64,
    width: targetWidth,
    height: targetHeight,
    size: blob.size,
    mime: 'image/jpeg'
  }
}

/** 保存为本地待上传图片，返回 local:<文件名> */
export async function saveLocalImage(image: CompressedImage): Promise<string> {
  const name = `upload-${uid('img')}.jpg`
  await writeBase64(name, image.base64)
  return `local:${name}`
}

export async function localImageUrl(localPath: string): Promise<string | null> {
  const name = localPath.replace(/^local:/, '')
  const cached = objectUrls.get(`local:${name}`)
  if (cached) return cached
  const uri = await fileUri(name)
  if (uri) {
    objectUrls.set(`local:${name}`, uri)
    return uri
  }
  const base64 = await readBase64(name)
  if (!base64) return null
  const url = URL.createObjectURL(base64ToBlob(base64, mediaMime(name)))
  objectUrls.set(`local:${name}`, url)
  return url
}

export async function deleteLocalImage(localPath: string): Promise<void> {
  const name = localPath.replace(/^local:/, '')
  const url = objectUrls.get(`local:${name}`)
  if (url && url.startsWith('blob:')) URL.revokeObjectURL(url)
  objectUrls.delete(`local:${name}`)
  await deleteFile(name)
}

export async function uploadLocalImage(
  transport: Transport,
  localPath: string,
  mime: string
): Promise<string> {
  const name = localPath.replace(/^local:/, '')
  const base64 = await readBase64(name)
  if (!base64) throw new Error('本地图片已丢失，请重新拍摄')
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
  const uploadName = `mobile-${uid('m')}.${ext}`
  const blob = base64ToBlob(base64, mime)
  const result = await transport.upload({ name: uploadName, mime, blob })
  return result.name
}

function cacheName(name: string, variant: 'thumb' | 'full'): string {
  const safe = name.replace(/[^a-zA-Z0-9._-]/g, '_')
  return `media-${variant}-${safe}`
}

/** 远程图片：优先本地缓存，返回可直接用于 img 的 URL */
export async function loadMedia(
  transport: Transport,
  name: string,
  variant: 'thumb' | 'full'
): Promise<string | null> {
  // 兼容旧同步数据：path 可能带 works/ 前缀，而远端接口只认纯文件名
  const mediaName = normalizeMediaName(name)
  // 缓存只按文件名区分：同一张图无论从局域网还是云端取回，内容都一样，
  // 换网络后仍应命中已有缓存，不能因为通道变了就重新下载。
  const key = cacheName(mediaName, variant)
  const cached = objectUrls.get(key)
  if (cached) return cached

  const stored = await readBase64(cacheName(mediaName, variant))
  if (stored) {
    const url = URL.createObjectURL(base64ToBlob(stored, mediaMime(mediaName)))
    objectUrls.set(key, url)
    return url
  }

  try {
    const blob = await transport.fetchMedia(mediaName, variant)
    const base64 = await blobToBase64(blob)
    await writeBase64(cacheName(mediaName, variant), base64)
    const url = URL.createObjectURL(blob)
    objectUrls.set(key, url)
    return url
  } catch {
    return null
  }
}
