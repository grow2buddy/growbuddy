import { describe, expect, it } from 'vitest'
import type { EpicStage } from '@shared/epic'
import type { HardwareTutorial } from '@shared/hardware'
import {
  OSHW_PUBLISH_CHECKLIST,
  oshwAttributionCard,
  oshwBomCsv,
  oshwCostCsv,
  oshwEngineeringNotes,
  oshwPublishChecklist
} from './oshw'

const tutorial = {
  version: 'test-v1',
  board: 'esp32-devkit-v1',
  durationMin: 60,
  safety: 'low',
  parts: [
    { id: 'board', name: 'ESP32, 开发板', qty: 1, keyword: 'ESP32 "DevKit"', priceRange: [25, 40] },
    { id: 'led', name: 'LED', qty: 2, keyword: 'LED 5mm', priceRange: [1, 2] }
  ],
  steps: [{ title: '断电接线', detail: '先拔 USB' }],
  wires: [],
  codeExplain: { runSteps: ['离线查看'], segments: [], errors: [] },
  code: { entry: 'hw/B01/main.py', files: [] },
  oshw: { eda: 'lceda', deliverable: 'schematic', files: [' schematic.pdf '], license: 'CERN-OHL-P-2.0', publishChecklist: [] },
  phenomenon: ['图纸可复刻'],
  troubleshoot: [],
  evidence: { photos: 1 },
  extension: [],
  noHardwarePath: '只画不做'
} satisfies HardwareTutorial

const stage: EpicStage = {
  id: 'hw_oshw_1',
  chapterId: 'oshw',
  title: '从面包板到原理图',
  emoji: '📐',
  ageBands: ['lower', 'middle', 'upper', 'junior'],
  kind: 'project',
  verify: 'build',
  primarySubject: 'cs',
  summary: '画出可复刻的原理图',
  game: { template: 'story', skin: 'code', taskCard: '画图', hints: [], data: {}, win: { type: 'storySeen' } },
  hardware: tutorial
}

describe('OSHW 本地工程导出', () => {
  it('BOM 正确转义 CSV，成本按数量计算且保留实际花费栏', () => {
    const bom = oshwBomCsv(tutorial)
    expect(bom).toContain('"ESP32, 开发板"')
    expect(bom).toContain('"ESP32 ""DevKit"""')
    const cost = oshwCostCsv(tutorial)
    expect(cost).toContain('参考合计（不含打样/运费）')
    expect(cost).toContain('27,44')
    expect(cost).toContain('实际花费(元)')
  })

  it('工程说明不冒充打样或实机验收，署名卡保留改造字段', () => {
    const notes = oshwEngineeringNotes(stage)
    expect(notes).toContain('不代表已经打样、焊接、发布或通过实机验收')
    expect(notes).toContain('CERN-OHL-P-2.0')
    expect(oshwAttributionCard(stage)).toContain('我改了什么')
  })

  it('始终给出产品规定的十项发布检查', () => {
    expect(OSHW_PUBLISH_CHECKLIST).toHaveLength(10)
    expect(oshwPublishChecklist(stage)).toHaveLength(10)
    expect(oshwPublishChecklist(stage).at(-1)).toContain('隐私')
  })
})
