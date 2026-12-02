import { useMemo, useState } from 'react'
import type { HardwarePart, HardwareWire } from '@shared/hardware'

export type WireColor = '#dc3545' | '#e67e22' | '#20242a' | '#2e8b57' | '#2775c7' | '#7d4cc4'

export function wireColor(wire: HardwareWire): WireColor {
  const board = wire.boardPin.toUpperCase().replace(/\s/g, '')
  const signal = `${wire.partPin} ${wire.boardPin} ${wire.note ?? ''}`.toUpperCase()
  if (board.includes('5V') || board === 'VIN' || board === 'VBUS') return '#dc3545'
  if (board === '3V3' || board === '3.3V' || board === '3V') return '#e67e22'
  if (board.includes('GND')) return '#20242a'
  if (/SDA|SCL|I2C/.test(signal)) return '#2775c7'
  if (/MOSI|MISO|SCK|\bCS\b|\bSS\b|SPI/.test(signal)) return '#7d4cc4'
  return '#2e8b57'
}

interface PartLayout {
  part: HardwarePart
  wires: HardwareWire[]
  y: number
  height: number
  pinY: number[]
}

export function layoutWiring(parts: HardwarePart[], wires: HardwareWire[]): PartLayout[] {
  const byId = new Map(parts.map((part) => [part.id, part]))
  const ids = [...new Set(wires.map((wire) => wire.partId))]
  const gap = ids.length ? Math.min(38, Math.max(12, (420 - ids.length * 50) / Math.max(1, wires.length))) : 38
  let cursor = 160
  return ids.map((id) => {
    const partWires = wires.filter((wire) => wire.partId === id)
    const height = 50 + partWires.length * gap
    const layout: PartLayout = {
      part: byId.get(id) ?? { id, name: id, qty: 1, keyword: id },
      wires: partWires,
      y: cursor,
      height,
      pinY: partWires.map((_, index) => cursor + 48 + index * gap)
    }
    cursor += height + 12
    return layout
  })
}

interface WiringDiagramProps {
  parts: HardwarePart[]
  wires: HardwareWire[]
}

export function WiringDiagram({ parts, wires }: WiringDiagramProps) {
  const [zoom, setZoom] = useState(1)
  const layouts = useMemo(() => layoutWiring(parts, wires), [parts, wires])
  const rows = layouts.flatMap((layout) =>
    layout.wires.map((wire, index) => ({ wire, part: layout.part, y: layout.pinY[index] }))
  )

  return (
    <div className="hw-wiring">
      <div className="hw-wiring-toolbar" aria-label="接线图缩放">
        <span>原理接线图 · 1280×720 · 非实物照片</span>
        <div>
          <button type="button" className="btn ghost small" onClick={() => setZoom((value) => Math.max(0.75, value - 0.25))} aria-label="缩小接线图">−</button>
          <button type="button" className="btn ghost small" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="btn ghost small" onClick={() => setZoom((value) => Math.min(2.5, value + 0.25))} aria-label="放大接线图">＋</button>
        </div>
      </div>
      <div className="hw-wiring-scroll">
        <svg
          className="hw-wiring-svg"
          style={{ width: `${zoom * 100}%` }}
          viewBox="0 0 1280 720"
          role="img"
          aria-label="ESP32 与器件的原理接线图；红色5V、橙色3V3、黑色GND、绿色信号、蓝色I2C、紫色SPI"
          preserveAspectRatio="xMidYMid meet"
        >
          <rect width="1280" height="720" rx="22" fill="#fffdf8" />
          <text x="52" y="45" className="hw-svg-title">ESP32 DevKit V1 · 断电接线示意</text>
          <rect x="52" y="82" width="310" height="560" rx="22" className="hw-svg-board" />
          <text x="207" y="118" textAnchor="middle" className="hw-svg-board-title">ESP32</text>
          <text x="207" y="140" textAnchor="middle" className="hw-svg-muted">按 GPIO 编号，不按板子丝印位置</text>
          {rows.map(({ wire, y }, index) => {
            const boardY = 160 + index * (420 / Math.max(1, rows.length - 1))
            const lane = Math.max(430, 700 - index * 18)
            return (
            <g key={`${wire.partId}-${wire.partPin}-${wire.boardPin}-${index}`}>
              <circle cx="362" cy={boardY} r="6" fill={wireColor(wire)} />
              <text x="340" y={boardY + 5} textAnchor="end" className="hw-svg-pin">{wire.boardPin}</text>
              <path d={`M 362 ${boardY} H ${lane} V ${y} H 828`} fill="none" stroke={wireColor(wire)} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="828" cy={y} r="6" fill={wireColor(wire)} />
              <title>{`${wire.partId}.${wire.partPin} → ESP32.${wire.boardPin}${wire.note ? `；${wire.note}` : ''}`}</title>
            </g>
            )
          })}
          {layouts.map((layout) => (
            <g key={layout.part.id}>
              <rect x="828" y={layout.y} width="398" height={layout.height - 8} rx="15" className="hw-svg-part" />
              <text x="1226" y={layout.y + 26} textAnchor="end" className="hw-svg-part-title">{layout.part.name}</text>
              {layout.wires.map((wire, index) => (
                <text key={`${wire.partPin}-${index}`} x="850" y={layout.pinY[index] + 5} className="hw-svg-pin">
                  {wire.partPin} → {wire.boardPin}
                </text>
              ))}
            </g>
          ))}
          {!rows.length ? <text x="640" y="360" textAnchor="middle" className="hw-svg-muted">本关没有电气接线，按步骤完成图纸或作品</text> : null}
          <g transform="translate(52 666)">
            <text className="hw-svg-legend" x="0" y="0"><tspan fill="#dc3545">● 5V</tspan><tspan dx="18" fill="#e67e22">● 3V3</tspan><tspan dx="18" fill="#20242a">● GND</tspan><tspan dx="18" fill="#2e8b57">● 信号</tspan><tspan dx="18" fill="#2775c7">● I2C</tspan><tspan dx="18" fill="#7d4cc4">● SPI</tspan></text>
            <text className="hw-svg-danger" x="1174" y="0" textAnchor="end">⚠ GPIO 不可输入 5V · 上电前核对正负极</text>
          </g>
        </svg>
      </div>
      <p className="hw-wiring-note">接线图用于预习和核对，不能代替实物检查。先拔 USB，确认限流、共地、独立供电与正负极后再上电。</p>
    </div>
  )
}
