import { describe, expect, it } from 'vitest'
import {
  classifyQuality,
  hammingDistance,
  isPlausibleQuad,
  isSimilarHash,
  mapQuadToCover,
  orderCorners,
  quadAspectRatio,
  smoothQuad,
  type Point,
  type Quad
} from './analysis'

function quad(points: Point[]): Quad {
  return orderCorners(points)
}

describe('orderCorners', () => {
  it('把乱序四点排成左上、右上、右下、左下', () => {
    const ordered = orderCorners([
      { x: 10, y: 10 },
      { x: 0, y: 0 },
      { x: 0, y: 10 },
      { x: 10, y: 0 }
    ])
    expect(ordered).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 }
    ])
  })

  it('旋转后的四边形仍能保持稳定方向', () => {
    const ordered = orderCorners([
      { x: 20, y: 30 },
      { x: 30, y: 20 },
      { x: 20, y: 10 },
      { x: 10, y: 20 }
    ])
    expect(ordered[0]).toEqual({ x: 20, y: 10 })
    expect(ordered[1]).toEqual({ x: 30, y: 20 })
    expect(ordered[2]).toEqual({ x: 20, y: 30 })
    expect(ordered[3]).toEqual({ x: 10, y: 20 })
  })
})

describe('quadAspectRatio', () => {
  it('横向纸张得到大于 1 的比例，竖向纸张小于 1', () => {
    const landscape = quad([
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 20 },
      { x: 0, y: 20 }
    ])
    const portrait = quad([
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 20, y: 40 },
      { x: 0, y: 40 }
    ])
    expect(quadAspectRatio(landscape)).toBeCloseTo(2)
    expect(quadAspectRatio(portrait)).toBeCloseTo(0.5)
  })
})

describe('isPlausibleQuad', () => {
  it('面积占比边界值', () => {
    expect(isPlausibleQuad(0.12, 1)).toBe(true)
    expect(isPlausibleQuad(0.119, 1)).toBe(false)
    expect(isPlausibleQuad(0.95, 1)).toBe(true)
    expect(isPlausibleQuad(0.951, 1)).toBe(false)
  })

  it('长宽比边界值', () => {
    expect(isPlausibleQuad(0.5, 0.15)).toBe(true)
    expect(isPlausibleQuad(0.5, 0.149)).toBe(false)
    expect(isPlausibleQuad(0.5, 6)).toBe(true)
    expect(isPlausibleQuad(0.5, 6.1)).toBe(false)
  })
})

describe('classifyQuality', () => {
  it('正常画面没有提示', () => {
    const quality = classifyQuality({
      brightness: 140,
      sharpness: 200,
      quadAreaRatio: 0.5,
      requireDocument: true
    })
    expect(quality.level).toBe('good')
    expect(quality.issues).toEqual([])
  })

  it('按暗、亮、模糊、远、无边缘的顺序输出', () => {
    expect(
      classifyQuality({ brightness: 40, sharpness: 10, quadAreaRatio: 0.05, requireDocument: true })
        .issues
    ).toEqual(['dark', 'blurry', 'far'])
    expect(
      classifyQuality({ brightness: 250, sharpness: 10, quadAreaRatio: null, requireDocument: true })
        .issues
    ).toEqual(['bright', 'blurry', 'no-edge'])
  })

  it('非文档场景不提示纸张相关的问题', () => {
    const quality = classifyQuality({
      brightness: 140,
      sharpness: 200,
      quadAreaRatio: null
    })
    expect(quality.level).toBe('good')
    expect(quality.issues).toEqual([])
  })
})

describe('smoothQuad', () => {
  it('按 alpha 做加权平均', () => {
    const previous = quad([
      { x: 0, y: 0 },
      { x: 0.4, y: 0 },
      { x: 0.4, y: 0.4 },
      { x: 0, y: 0.4 }
    ])
    const next = quad([
      { x: 0.2, y: 0.2 },
      { x: 0.6, y: 0.2 },
      { x: 0.6, y: 0.6 },
      { x: 0.2, y: 0.6 }
    ])
    expect(smoothQuad(previous, next, 0.5)).toEqual([
      { x: 0.1, y: 0.1 },
      { x: 0.5, y: 0.1 },
      { x: 0.5, y: 0.5 },
      { x: 0.1, y: 0.5 }
    ])
  })

  it('没有上一帧时直接返回新四边形', () => {
    const next = quad([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 }
    ])
    expect(smoothQuad(null, next)).toBe(next)
  })
})

describe('mapQuadToCover', () => {
  it('4:3 视频铺进 16:9 舞台时上下被裁掉', () => {
    const mapped = mapQuadToCover(
      quad([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 }
      ]),
      400,
      300,
      1600,
      900
    )
    expect(mapped[0].x).toBeCloseTo(0)
    expect(mapped[0].y).toBeCloseTo(-1 / 6)
    expect(mapped[2].x).toBeCloseTo(1)
    expect(mapped[2].y).toBeCloseTo(7 / 6)
  })

  it('尺寸不合法时原样返回', () => {
    const source = quad([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 }
    ])
    expect(mapQuadToCover(source, 0, 0, 100, 100)).toEqual(source)
  })
})

describe('dHash 相似度', () => {
  it('相同哈希距离为 0', () => {
    expect(hammingDistance('0000000000000000', '0000000000000000')).toBe(0)
  })

  it('按位统计差异', () => {
    expect(hammingDistance('0000000000000000', '0000000000000001')).toBe(1)
    expect(hammingDistance('0000000000000000', '00000000000000ff')).toBe(8)
    expect(hammingDistance('0000000000000000', '00000000000001ff')).toBe(9)
    expect(hammingDistance('ffffffffffffffff', '0000000000000000')).toBe(64)
  })

  it('格式不合法时不判为相似', () => {
    expect(isSimilarHash('zzzzzzzzzzzzzzzz', '0000000000000000')).toBe(false)
    expect(isSimilarHash('0000', '0000000000000000')).toBe(false)
  })

  it('阈值 8 的边界', () => {
    expect(isSimilarHash('0000000000000000', '00000000000000ff')).toBe(true)
    expect(isSimilarHash('0000000000000000', '00000000000001ff')).toBe(false)
  })
})
