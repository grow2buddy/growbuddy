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

export interface AutoCropResult {
  image: PreparedImage
  /** 是否真的裁掉了多余背景 */
  applied: boolean
}

/** 只在第一次拍照识别时按需加载 OpenCV，避免拖慢应用启动 */
const CROP_ANALYSIS_EDGE = 640
let opencvPromise: Promise<Record<string, any>> | null = null

interface Point2 {
  x: number
  y: number
}

async function loadOpenCv(): Promise<Record<string, any>> {
  if (!opencvPromise) {
    opencvPromise = (async () => {
      const mod = (await import('@techstark/opencv-js')) as unknown as { default?: unknown }
      const exported = mod.default ?? mod
      const created = typeof exported === 'function' ? (exported as () => unknown)() : exported
      const instance = (await created) as Record<string, any> | undefined
      if (
        !instance ||
        typeof instance.Mat !== 'function' ||
        typeof instance.imread !== 'function'
      ) {
        throw new Error('图像处理库初始化失败')
      }
      return instance
    })().catch((error) => {
      opencvPromise = null
      throw error
    })
  }
  return opencvPromise
}

function distance(a: Point2, b: Point2): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** 把四个角排成「左上、右上、右下、左下」，透视变换才有稳定的方向 */
function orderCorners(points: Point2[]): Point2[] {
  const sum = points.map((point) => point.x + point.y)
  const diff = points.map((point) => point.x - point.y)
  return [
    points[sum.indexOf(Math.min(...sum))],
    points[diff.indexOf(Math.max(...diff))],
    points[sum.indexOf(Math.max(...sum))],
    points[diff.indexOf(Math.min(...diff))]
  ]
}

function drawToCanvas(
  image: HTMLImageElement,
  width: number,
  height: number
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return null
  context.drawImage(image, 0, 0, width, height)
  return canvas
}

/**
 * 自动裁边：用 OpenCV 检测照片里面积最大的四边形（奖状、作业纸、身高尺），
 * 再做透视矫正并裁成正面图。找不到可信的纸张轮廓时保持原图。
 */
export async function autoCropImage(prepared: PreparedImage): Promise<AutoCropResult> {
  const unchanged: AutoCropResult = { image: prepared, applied: false }
  let image: HTMLImageElement
  try {
    image = await loadImage(prepared.dataUrl)
  } catch {
    return unchanged
  }
  const width = image.naturalWidth || image.width
  const height = image.naturalHeight || image.height
  if (!width || !height) return unchanged

  let cv: Record<string, any>
  try {
    cv = await loadOpenCv()
  } catch {
    return unchanged
  }

  const scale = Math.min(1, CROP_ANALYSIS_EDGE / Math.max(width, height))
  const aw = Math.max(1, Math.round(width * scale))
  const ah = Math.max(1, Math.round(height * scale))
  const analysis = drawToCanvas(image, aw, ah)
  if (!analysis) return unchanged

  const mats: { delete: () => void }[] = []
  try {
    const src = cv.imread(analysis)
    mats.push(src)
    const gray = new cv.Mat()
    mats.push(gray)
    const edges = new cv.Mat()
    mats.push(edges)
    const kernel = cv.Mat.ones(3, 3, cv.CV_8U)
    mats.push(kernel)
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY)
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0)
    cv.Canny(gray, edges, 50, 150)
    cv.dilate(edges, edges, kernel, new cv.Point(-1, -1), 1)

    const contours = new cv.MatVector()
    mats.push(contours)
    const hierarchy = new cv.Mat()
    mats.push(hierarchy)
    cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE)

    const frameArea = aw * ah
    let best: { area: number; corners: Point2[] } | null = null
    for (let index = 0; index < contours.size(); index += 1) {
      const contour = contours.get(index)
      try {
        const area = cv.contourArea(contour)
        if (area < frameArea * 0.12 || area > frameArea * 0.95) continue
        const perimeter = cv.arcLength(contour, true)
        const approx = new cv.Mat()
        try {
          cv.approxPolyDP(contour, approx, perimeter * 0.02, true)
          if (approx.rows !== 4 || !cv.isContourConvex(approx)) continue
          const corners: Point2[] = []
          for (let point = 0; point < 4; point += 1) {
            corners.push({
              x: approx.data32S[point * 2],
              y: approx.data32S[point * 2 + 1]
            })
          }
          const ordered = orderCorners(corners)
          const ratio =
            Math.max(distance(ordered[0], ordered[1]), distance(ordered[3], ordered[2])) /
            Math.max(
              1,
              Math.max(distance(ordered[0], ordered[3]), distance(ordered[1], ordered[2]))
            )
          // 纸张通常是接近矩形的四边形，比例太极端说明是误检
          if (ratio < 0.15 || ratio > 6) continue
          if (!best || area > best.area) best = { area, corners: ordered }
        } finally {
          approx.delete()
        }
      } finally {
        contour.delete()
      }
    }
    if (!best) return unchanged

    const [topLeft, topRight, bottomRight, bottomLeft] = best.corners.map((point) => ({
      x: point.x / scale,
      y: point.y / scale
    }))
    const cropWidth = Math.max(distance(topLeft, topRight), distance(bottomLeft, bottomRight))
    const cropHeight = Math.max(distance(topLeft, bottomLeft), distance(topRight, bottomRight))
    if (cropWidth < 40 || cropHeight < 40) return unchanged

    const outScale = Math.min(1, MAX_EDGE / Math.max(cropWidth, cropHeight))
    const outWidth = Math.max(1, Math.round(cropWidth * outScale))
    const outHeight = Math.max(1, Math.round(cropHeight * outScale))

    const full = drawToCanvas(image, width, height)
    if (!full) return unchanged
    const fullSrc = cv.imread(full)
    mats.push(fullSrc)
    const srcQuad = cv.matFromArray(4, 1, cv.CV_32FC2, [
      topLeft.x,
      topLeft.y,
      topRight.x,
      topRight.y,
      bottomRight.x,
      bottomRight.y,
      bottomLeft.x,
      bottomLeft.y
    ])
    mats.push(srcQuad)
    const dstQuad = cv.matFromArray(4, 1, cv.CV_32FC2, [
      0,
      0,
      outWidth - 1,
      0,
      outWidth - 1,
      outHeight - 1,
      0,
      outHeight - 1
    ])
    mats.push(dstQuad)
    const matrix = cv.getPerspectiveTransform(srcQuad, dstQuad)
    mats.push(matrix)
    const warped = new cv.Mat()
    mats.push(warped)
    cv.warpPerspective(
      fullSrc,
      warped,
      matrix,
      new cv.Size(outWidth, outHeight),
      cv.INTER_LINEAR,
      cv.BORDER_CONSTANT,
      new cv.Scalar(0, 0, 0, 255)
    )

    const output = document.createElement('canvas')
    output.width = outWidth
    output.height = outHeight
    cv.imshow(output, warped)
    const dataUrl = output.toDataURL('image/webp', 0.9)
    return {
      image: {
        dataUrl,
        width: outWidth,
        height: outHeight,
        size: dataUrlBytes(dataUrl),
        mime: 'image/webp'
      },
      applied: true
    }
  } catch {
    return unchanged
  } finally {
    for (const mat of mats.reverse()) {
      try {
        mat.delete()
      } catch {
        // 已经释放过的 Mat 忽略即可
      }
    }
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
