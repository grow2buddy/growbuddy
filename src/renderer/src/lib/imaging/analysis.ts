/** 图像处理的纯算法：不依赖 DOM / OpenCV，方便在 node 环境单元测试 */

export interface Point {
  x: number
  y: number
}

/** 归一化坐标（0–1），顺序固定为左上、右上、右下、左下 */
export type Quad = [Point, Point, Point, Point]

export type QualityIssue = 'dark' | 'bright' | 'blurry' | 'far' | 'no-edge'

export interface ImageQuality {
  brightness: number
  sharpness: number
  level: 'good' | 'warn'
  issues: QualityIssue[]
}

export const QUALITY_THRESHOLDS = {
  dark: 60,
  bright: 235,
  blurry: 55,
  farAreaRatio: 0.12,
  minAreaRatio: 0.12,
  maxAreaRatio: 0.95,
  minAspectRatio: 0.15,
  maxAspectRatio: 6
} as const

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** 把四个角排成「左上、右上、右下、左下」，透视变换才有稳定的方向 */
export function orderCorners(points: Point[]): Quad {
  if (points.length !== 4) throw new Error('需要四个角点')
  const centerX = points.reduce((sum, point) => sum + point.x, 0) / 4
  const centerY = points.reduce((sum, point) => sum + point.y, 0) / 4
  // 屏幕坐标 y 向下，atan2 升序刚好是顺时针
  const sorted = [...points].sort(
    (a, b) => Math.atan2(a.y - centerY, a.x - centerX) - Math.atan2(b.y - centerY, b.x - centerX)
  )
  let start = 0
  for (let index = 1; index < sorted.length; index += 1) {
    if (sorted[index].x + sorted[index].y < sorted[start].x + sorted[start].y) start = index
  }
  const rotated = [...sorted.slice(start), ...sorted.slice(0, start)]
  const [first, second, third] = rotated
  const cross = (second.x - first.x) * (third.y - second.y) - (second.y - first.y) * (third.x - second.x)
  if (cross < 0) return [rotated[0], rotated[3], rotated[2], rotated[1]]
  return rotated as Quad
}

export function quadAspectRatio(quad: Quad): number {
  const [topLeft, topRight, bottomRight, bottomLeft] = quad
  const width = Math.max(distance(topLeft, topRight), distance(bottomLeft, bottomRight))
  const height = Math.max(distance(topLeft, bottomLeft), distance(topRight, bottomRight))
  return width / Math.max(1, height)
}

/** 纸张通常是接近矩形的四边形，比例太极端说明是误检 */
export function isPlausibleQuad(areaRatio: number, ratio: number): boolean {
  if (areaRatio < QUALITY_THRESHOLDS.minAreaRatio) return false
  if (areaRatio > QUALITY_THRESHOLDS.maxAreaRatio) return false
  return ratio >= QUALITY_THRESHOLDS.minAspectRatio && ratio <= QUALITY_THRESHOLDS.maxAspectRatio
}

export interface QualityMetrics {
  brightness: number
  sharpness: number
  /** 最大可信四边形占画面的比例；没有检测到时为 null */
  quadAreaRatio: number | null
  /** 拍摄文档时，期望画面里存在纸张边缘 */
  requireDocument?: boolean
}

/** 根据亮度、清晰度与纸张占比给出拍摄建议；issues 顺序固定，便于界面稳定展示 */
export function classifyQuality(metrics: QualityMetrics): ImageQuality {
  const issues: QualityIssue[] = []
  if (metrics.brightness < QUALITY_THRESHOLDS.dark) issues.push('dark')
  else if (metrics.brightness > QUALITY_THRESHOLDS.bright) issues.push('bright')
  if (metrics.sharpness < QUALITY_THRESHOLDS.blurry) issues.push('blurry')
  if (metrics.requireDocument) {
    if (metrics.quadAreaRatio === null) issues.push('no-edge')
    else if (metrics.quadAreaRatio < QUALITY_THRESHOLDS.farAreaRatio) issues.push('far')
  }
  return {
    brightness: metrics.brightness,
    sharpness: metrics.sharpness,
    level: issues.length === 0 ? 'good' : 'warn',
    issues
  }
}

/** 对实时取景的四边形做指数平滑，减少手抖导致的框体跳动 */
export function smoothQuad(previous: Quad | null, next: Quad, alpha = 0.6): Quad {
  if (!previous) return next
  const clamp = (value: number): number => Math.min(1, Math.max(0, value))
  return previous.map((point, index) => ({
    x: clamp(point.x + (next[index].x - point.x) * alpha),
    y: clamp(point.y + (next[index].y - point.y) * alpha)
  })) as Quad
}

/**
 * 视频用 object-fit: cover 铺满舞台时，四周会被裁掉。
 * 把归一化的视频坐标映射到舞台坐标，覆盖层才能和画面里的纸张对齐。
 */
export function mapQuadToCover(
  quad: Quad,
  videoWidth: number,
  videoHeight: number,
  stageWidth: number,
  stageHeight: number
): Quad {
  if (videoWidth <= 0 || videoHeight <= 0 || stageWidth <= 0 || stageHeight <= 0) return quad
  const scale = Math.max(stageWidth / videoWidth, stageHeight / videoHeight)
  const drawWidth = videoWidth * scale
  const drawHeight = videoHeight * scale
  const offsetX = (stageWidth - drawWidth) / 2
  const offsetY = (stageHeight - drawHeight) / 2
  return quad.map((point) => ({
    x: (offsetX + point.x * drawWidth) / stageWidth,
    y: (offsetY + point.y * drawHeight) / stageHeight
  })) as Quad
}

const HEX_PATTERN = /^[0-9a-f]+$/i

/** 两个十六进制 dHash 之间的汉明距离；格式不合法时返回 64（视为不相似） */
export function hammingDistance(a: string, b: string): number {
  if (a.length !== b.length || !HEX_PATTERN.test(a) || !HEX_PATTERN.test(b)) return 64
  let distanceValue = 0
  for (let index = 0; index < a.length; index += 1) {
    let value = parseInt(a[index], 16) ^ parseInt(b[index], 16)
    while (value > 0) {
      distanceValue += value & 1
      value >>= 1
    }
  }
  return distanceValue
}

export function isSimilarHash(a: string, b: string, threshold = 8): boolean {
  return hammingDistance(a, b) <= threshold
}
