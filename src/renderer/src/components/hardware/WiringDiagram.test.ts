import { describe, expect, it } from 'vitest'
import type { HardwarePart, HardwareWire } from '@shared/hardware'
import { layoutWiring, wireColor } from './WiringDiagram'

const wire = (boardPin: string, partPin = 'OUT'): HardwareWire => ({ partId: 'sensor', partPin, boardPin })

describe('硬件接线图', () => {
  it('按电源与协议使用固定颜色', () => {
    expect(wireColor(wire('独立 5V 正极'))).toBe('#dc3545')
    expect(wireColor(wire('3V3'))).toBe('#e67e22')
    expect(wireColor(wire('GND'))).toBe('#20242a')
    expect(wireColor(wire('GPIO4'))).toBe('#2e8b57')
    expect(wireColor(wire('GPIO21', 'SDA'))).toBe('#2775c7')
    expect(wireColor(wire('GPIO18', 'SCK'))).toBe('#7d4cc4')
  })

  it('每根 wire 都有唯一引脚行且保留未知器件名称', () => {
    const parts: HardwarePart[] = [{ id: 'sensor', name: '传感器', qty: 1, keyword: 'sensor' }]
    const wires = [wire('3V3', 'VCC'), wire('GND'), { ...wire('GPIO21', 'SDA'), partId: 'display' }]
    const layouts = layoutWiring(parts, wires)
    expect(layouts).toHaveLength(2)
    expect(layouts.flatMap((layout) => layout.pinY)).toHaveLength(3)
    expect(new Set(layouts.flatMap((layout) => layout.pinY)).size).toBe(3)
    expect(layouts[1].part.name).toBe('display')
    expect(Math.max(...layouts.flatMap((layout) => layout.pinY))).toBeLessThan(720)
  })
})
