import {
  distance,
  isPlausibleQuad,
  orderCorners,
  quadAspectRatio,
  type Quad
} from './analysis'
import type { OpenCv } from './cv'
import { YUNET_MODEL_BASE64 } from './cascades/yunetModel'

export type ImageMode = 'document' | 'artwork' | 'photo'

export interface AnalyzeResult {
  brightness: number
  sharpness: number
  quad: Quad | null
  quadAreaRatio: number | null
}

interface MatLike {
  delete: () => void
}

type Mats = MatLike[]

function track<T extends MatLike>(mats: Mats, mat: T): T {
  mats.push(mat)
  return mat
}

function release(mats: Mats): void {
  for (let index = mats.length - 1; index >= 0; index -= 1) {
    try {
      mats[index].delete()
    } catch {
      // 已释放过的 Mat 忽略即可
    }
  }
}

function matToImageData(cv: OpenCv, mat: any, mats: Mats): ImageData {
  let rgba = mat
  if (mat.channels() === 1) {
    rgba = track(mats, new cv.Mat())
    cv.cvtColor(mat, rgba, cv.COLOR_GRAY2RGBA)
  } else if (mat.channels() === 3) {
    rgba = track(mats, new cv.Mat())
    cv.cvtColor(mat, rgba, cv.COLOR_RGB2RGBA)
  }
  return new ImageData(new Uint8ClampedArray(rgba.data), rgba.cols, rgba.rows)
}

interface QuadDetection {
  quad: Quad
  areaRatio: number
}

/** 在一张 Mat 上检测面积最大的可信纸张四边形，返回归一化角点 */
function detectQuadFromMat(
  cv: OpenCv,
  src: any,
  maxEdge: number,
  mats: Mats
): QuadDetection | null {
  const scale = Math.min(1, maxEdge / Math.max(src.cols, src.rows))
  let work = src
  if (scale < 1) {
    work = track(mats, new cv.Mat())
    cv.resize(
      src,
      work,
      new cv.Size(Math.max(1, Math.round(src.cols * scale)), Math.max(1, Math.round(src.rows * scale))),
      0,
      0,
      cv.INTER_AREA
    )
  }

  const gray = track(mats, new cv.Mat())
  const edges = track(mats, new cv.Mat())
  const kernel = track(mats, cv.Mat.ones(3, 3, cv.CV_8U))
  cv.cvtColor(work, gray, cv.COLOR_RGBA2GRAY)
  cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0)
  cv.Canny(gray, edges, 50, 150)
  cv.dilate(edges, edges, kernel, new cv.Point(-1, -1), 1)

  const contours = track(mats, new cv.MatVector())
  const hierarchy = track(mats, new cv.Mat())
  cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE)

  const frameArea = work.cols * work.rows
  let best: { areaRatio: number; quad: Quad } | null = null
  for (let index = 0; index < contours.size(); index += 1) {
    const contour = contours.get(index)
    try {
      const area = cv.contourArea(contour)
      const areaRatio = area / frameArea
      if (areaRatio < 0.12 || areaRatio > 0.95) continue
      const perimeter = cv.arcLength(contour, true)
      const approx = new cv.Mat()
      try {
        cv.approxPolyDP(contour, approx, perimeter * 0.02, true)
        if (approx.rows !== 4 || !cv.isContourConvex(approx)) continue
        const corners = []
        for (let point = 0; point < 4; point += 1) {
          corners.push({
            x: approx.data32S[point * 2],
            y: approx.data32S[point * 2 + 1]
          })
        }
        const ordered = orderCorners(corners)
        const ratio = quadAspectRatio(ordered)
        if (!isPlausibleQuad(areaRatio, ratio)) continue
        if (!best || areaRatio > best.areaRatio) {
          best = {
            areaRatio,
            quad: ordered.map((point) => ({
              x: point.x / work.cols,
              y: point.y / work.rows
            })) as Quad
          }
        }
      } finally {
        approx.delete()
      }
    } finally {
      contour.delete()
    }
  }
  return best ? { quad: best.quad, areaRatio: best.areaRatio } : null
}

/** 自动裁边：检测最大纸张四边形并做透视矫正 */
export function cropDocument(cv: OpenCv, imageData: ImageData): ImageData | null {
  const mats: Mats = []
  try {
    const src = track(mats, cv.matFromImageData(imageData))
    const detection = detectQuadFromMat(cv, src, 640, mats)
    if (!detection) return null

    const corners = detection.quad.map((point) => ({
      x: point.x * src.cols,
      y: point.y * src.rows
    })) as Quad
    const [topLeft, topRight, bottomRight, bottomLeft] = corners
    const cropWidth = Math.max(distance(topLeft, topRight), distance(bottomLeft, bottomRight))
    const cropHeight = Math.max(distance(topLeft, bottomLeft), distance(topRight, bottomRight))
    if (cropWidth < 40 || cropHeight < 40) return null

    const outScale = Math.min(1, 1600 / Math.max(cropWidth, cropHeight))
    const outWidth = Math.max(1, Math.round(cropWidth * outScale))
    const outHeight = Math.max(1, Math.round(cropHeight * outScale))

    const srcQuad = track(
      mats,
      cv.matFromArray(4, 1, cv.CV_32FC2, [
        topLeft.x,
        topLeft.y,
        topRight.x,
        topRight.y,
        bottomRight.x,
        bottomRight.y,
        bottomLeft.x,
        bottomLeft.y
      ])
    )
    const dstQuad = track(
      mats,
      cv.matFromArray(4, 1, cv.CV_32FC2, [
        0,
        0,
        outWidth - 1,
        0,
        outWidth - 1,
        outHeight - 1,
        0,
        outHeight - 1
      ])
    )
    const matrix = track(mats, cv.getPerspectiveTransform(srcQuad, dstQuad))
    const warped = track(mats, new cv.Mat())
    cv.warpPerspective(
      src,
      warped,
      matrix,
      new cv.Size(outWidth, outHeight),
      cv.INTER_LINEAR,
      cv.BORDER_CONSTANT,
      new cv.Scalar(0, 0, 0, 255)
    )
    return matToImageData(cv, warped, mats)
  } finally {
    release(mats)
  }
}

function whiteBalance(cv: OpenCv, rgb: any, mats: Mats): any {
  const channels = track(mats, new cv.MatVector())
  cv.split(rgb, channels)
  const parts: any[] = []
  const means: number[] = []
  for (let index = 0; index < 3; index += 1) {
    const part = channels.get(index)
    parts.push(part)
    means.push(cv.mean(part)[0])
  }
  const target = (means[0] + means[1] + means[2]) / 3 || 1
  for (let index = 0; index < parts.length; index += 1) {
    const mean = means[index] || target
    const scale = Math.min(1.15, Math.max(0.85, target / Math.max(1, mean)))
    if (Math.abs(scale - 1) > 0.005) {
      parts[index].convertTo(parts[index], -1, scale, 0)
    }
  }
  const balanced = track(mats, new cv.Mat())
  cv.merge(channels, balanced)
  for (const part of parts) part.delete()
  return balanced
}

function createClahe(cv: OpenCv, clip: number): any {
  try {
    if (typeof cv.createCLAHE === 'function') return cv.createCLAHE(clip, new cv.Size(8, 8))
  } catch {
    // 当前构建没有导出工厂函数
  }
  try {
    if (typeof cv.CLAHE === 'function') return new cv.CLAHE(clip, new cv.Size(8, 8))
  } catch {
    // 当前构建没有导出 CLAHE 类
  }
  return null
}

function applyClahe(cv: OpenCv, rgb: any, clip: number, mode: ImageMode, mats: Mats): any {
  const lab = track(mats, new cv.Mat())
  cv.cvtColor(rgb, lab, cv.COLOR_RGB2Lab)
  const channels = track(mats, new cv.MatVector())
  cv.split(lab, channels)
  const lightness = channels.get(0)
  const clahe = createClahe(cv, clip)
  const enhancedL = track(mats, new cv.Mat())
  if (clahe) {
    track(mats, clahe)
    clahe.apply(lightness, enhancedL)
  } else if (mode === 'document') {
    // 没有 CLAHE 时用全图均衡，优先保证纸面文字可读
    cv.equalizeHist(lightness, enhancedL)
  } else {
    lightness.convertTo(enhancedL, -1, 1.06, 4)
  }
  channels.set(0, enhancedL)
  const merged = track(mats, new cv.Mat())
  cv.merge(channels, merged)
  const result = track(mats, new cv.Mat())
  cv.cvtColor(merged, result, cv.COLOR_Lab2RGB)
  lightness.delete()
  return result
}

function applySaturation(cv: OpenCv, rgb: any, factor: number, mats: Mats): any {
  const hsv = track(mats, new cv.Mat())
  cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV)
  const channels = track(mats, new cv.MatVector())
  cv.split(hsv, channels)
  const saturation = channels.get(1)
  saturation.convertTo(saturation, -1, factor, 0)
  const merged = track(mats, new cv.Mat())
  cv.merge(channels, merged)
  const result = track(mats, new cv.Mat())
  cv.cvtColor(merged, result, cv.COLOR_HSV2RGB)
  saturation.delete()
  return result
}

function unsharp(cv: OpenCv, rgb: any, amount: number, mats: Mats): any {
  const blur = track(mats, new cv.Mat())
  cv.GaussianBlur(rgb, blur, new cv.Size(0, 0), 3)
  const result = track(mats, new cv.Mat())
  cv.addWeighted(rgb, amount, blur, 1 - amount, 0, result)
  return result
}

/** 按模式做画质增强，输出 RGBA ImageData */
export function enhanceImage(cv: OpenCv, imageData: ImageData, mode: ImageMode): ImageData {
  const mats: Mats = []
  try {
    const src = track(mats, cv.matFromImageData(imageData))
    const rgb = track(mats, new cv.Mat())
    cv.cvtColor(src, rgb, cv.COLOR_RGBA2RGB)

    let current = whiteBalance(cv, rgb, mats)
    if (mode === 'document') {
      current = applyClahe(cv, current, 2.0, mode, mats)
      current = unsharp(cv, current, 1.4, mats)
    } else if (mode === 'artwork') {
      current = applyClahe(cv, current, 1.5, mode, mats)
      current = applySaturation(cv, current, 1.12, mats)
      current = unsharp(cv, current, 1.2, mats)
    } else {
      current = applyClahe(cv, current, 1.5, mode, mats)
      current = unsharp(cv, current, 1.2, mats)
    }
    return matToImageData(cv, current, mats)
  } finally {
    release(mats)
  }
}

/** 计算亮度、清晰度（Laplacian 方差）与纸张四边形 */
export function analyzeFrame(cv: OpenCv, imageData: ImageData): AnalyzeResult {
  const mats: Mats = []
  try {
    const src = track(mats, cv.matFromImageData(imageData))
    const gray = track(mats, new cv.Mat())
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY)
    const brightness = cv.mean(gray)[0] as number

    const laplacian = track(mats, new cv.Mat())
    const mean = track(mats, new cv.Mat())
    const stddev = track(mats, new cv.Mat())
    cv.Laplacian(gray, laplacian, cv.CV_64F)
    cv.meanStdDev(laplacian, mean, stddev)
    const sharpness = Number(stddev.data64F?.[0] ?? 0) ** 2

    const detection = detectQuadFromMat(cv, src, 480, mats)
    return {
      brightness,
      sharpness,
      quad: detection?.quad ?? null,
      quadAreaRatio: detection?.areaRatio ?? null
    }
  } finally {
    release(mats)
  }
}

/** 64 位 dHash，返回 16 位十六进制字符串 */
export function dHash(cv: OpenCv, imageData: ImageData): string {
  const mats: Mats = []
  try {
    const src = track(mats, cv.matFromImageData(imageData))
    const gray = track(mats, new cv.Mat())
    const small = track(mats, new cv.Mat())
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY)
    cv.resize(gray, small, new cv.Size(9, 8), 0, 0, cv.INTER_AREA)
    const data = small.data as Uint8Array
    let hash = ''
    for (let row = 0; row < 8; row += 1) {
      for (let column = 0; column < 8; column += 4) {
        let nibble = 0
        for (let bit = 0; bit < 4; bit += 1) {
          const index = row * 9 + column + bit
          nibble = (nibble << 1) | (data[index] > data[index + 1] ? 1 : 0)
        }
        hash += nibble.toString(16)
      }
    }
    return hash
  } finally {
    release(mats)
  }
}

let faceDetector: any = null
let faceDetectorFailed = false

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

function ensureFaceDetector(cv: OpenCv, width: number, height: number): any {
  if (faceDetector) {
    faceDetector.setInputSize(new cv.Size(width, height))
    return faceDetector
  }
  if (faceDetectorFailed) return null
  const fileName = 'growbuddy-yunet.onnx'
  try {
    try {
      cv.FS_createDataFile('/', fileName, base64ToBytes(YUNET_MODEL_BASE64), true, false, false)
    } catch {
      // 文件已存在时沿用虚拟文件系统中的旧模型
    }
    const size = new cv.Size(width, height)
    const attempts: unknown[][] = [
      [fileName, '', size, 0.6, 0.3, 5000],
      [fileName, '', size, 0.6, 0.3],
      [fileName, '', size]
    ]
    for (const args of attempts) {
      try {
        const detector = new cv.FaceDetectorYN(...args)
        detector.setInputSize(size)
        faceDetector = detector
        return faceDetector
      } catch {
        // 尝试下一种构造函数参数形式
      }
    }
    throw new Error('YuNet 初始化失败')
  } catch (error) {
    faceDetectorFailed = true
    console.info('[imaging] 人脸检测不可用，头像将保持原图', error)
    return null
  }
}

function cropLargestFace(cv: OpenCv, src: any, faces: any, mats: Mats): ImageData | null {
  if (faces.rows <= 0 || !faces.data32F?.length) return null
  const stride = Math.max(15, faces.cols)
  let best = { x: 0, y: 0, width: 0, height: 0 }
  for (let row = 0; row < faces.rows; row += 1) {
    const offset = row * stride
    const face = {
      x: faces.data32F[offset],
      y: faces.data32F[offset + 1],
      width: faces.data32F[offset + 2],
      height: faces.data32F[offset + 3]
    }
    if (face.width * face.height > best.width * best.height) best = face
  }
  if (best.width <= 0 || best.height <= 0) return null

  const centerX = best.x + best.width / 2
  const centerY = best.y + best.height / 2
  let side = Math.round(Math.max(best.width, best.height) * 1.9)
  side = Math.min(side, Math.min(src.cols, src.rows))
  if (side < 40) return null
  const left = Math.round(Math.min(Math.max(0, centerX - side / 2), src.cols - side))
  const top = Math.round(Math.min(Math.max(0, centerY - side / 2), src.rows - side))

  const roi = track(mats, src.roi(new cv.Rect(left, top, side, side)))
  const output = track(mats, new cv.Mat())
  if (side > 512) {
    cv.resize(roi, output, new cv.Size(512, 512), 0, 0, cv.INTER_AREA)
  } else {
    roi.copyTo(output)
  }
  return matToImageData(cv, output, mats)
}

/** 用 YuNet 检测最大人脸并裁成正方形；没人脸或模型不可用时返回 null */
export function cropFace(cv: OpenCv, imageData: ImageData): ImageData | null {
  const mats: Mats = []
  try {
    const src = track(mats, cv.matFromImageData(imageData))
    const detector = ensureFaceDetector(cv, src.cols, src.rows)
    if (!detector) return null

    const bgr = track(mats, new cv.Mat())
    cv.cvtColor(src, bgr, cv.COLOR_RGBA2BGR)
    const faces = track(mats, new cv.Mat())
    detector.detect(bgr, faces)
    const cropped = cropLargestFace(cv, src, faces, mats)
    if (cropped) return cropped

    // 兼容少数把输入按 RGBA 解释的构建
    const rgbaFaces = track(mats, new cv.Mat())
    try {
      detector.detect(src, rgbaFaces)
    } catch {
      return null
    }
    return cropLargestFace(cv, src, rgbaFaces, mats)
  } catch {
    return null
  } finally {
    release(mats)
  }
}
