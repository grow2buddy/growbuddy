import type { ChildStage, EpicStage } from '@shared/epic'
import type { HardwarePart, HardwarePrerequisites, HardwareTutorial } from '@shared/hardware'

export const HARDWARE_VERSION = '1.0.0'
export const ALL_AGES: ChildStage[] = ['lower', 'middle', 'upper', 'junior']

export const ESP32: HardwarePart = {
  id: 'esp32', name: 'ESP32 DevKit V1（已焊排针）', qty: 1,
  keyword: 'ESP32 DevKit V1 排针', priceRange: [25, 40],
  substitute: 'NodeMCU-32S；按 GPIO 编号重核位置，不按板子丝印位置'
}
export const BREADBOARD: HardwarePart = {
  id: 'breadboard', name: '830 孔面包板', qty: 1, keyword: '830 面包板',
  priceRange: [8, 15], substitute: '小块面包板；把模块分开固定并保留接线标签'
}
export const JUMPERS: HardwarePart = {
  id: 'jumpers', name: '杜邦线与标签', qty: 1, spec: '20cm 彩色一套',
  keyword: '杜邦线 20cm 彩色', priceRange: [8, 15], substitute: '家中完好杜邦线；松动或破皮的线不重复使用'
}
export const LED: HardwarePart = {
  id: 'led', name: '5mm LED', qty: 1, keyword: 'LED 发光二极管 5mm 包',
  priceRange: [3, 6], substitute: '同规格直插 LED；必须另配 220Ω–1kΩ 限流电阻'
}
export const RESISTOR_220: HardwarePart = {
  id: 'r220', name: '220Ω 电阻', qty: 1, keyword: '电阻包 220Ω',
  substitute: '330Ω–1kΩ；阻值越大灯越暗，不可省掉限流电阻'
}
export const BUTTON: HardwarePart = {
  id: 'button', name: '轻触按键', qty: 1, keyword: '轻触按键 6mm',
  substitute: '已焊排针按键模块；核对 OUT/S 与供电，不用裸导线当开关'
}
export const OLED: HardwarePart = {
  id: 'oled', name: '0.96 寸 I2C OLED', qty: 1, spec: '128×64，SSD1306，常见地址 0x3C',
  keyword: 'OLED 0.96 I2C 4针', priceRange: [10, 15], substitute: '同驱动 128×64 I2C 屏；0.91 寸 128×32 需另改驱动'
}
export const DHT22: HardwarePart = {
  id: 'dht22', name: 'DHT22 温湿度模块', qty: 1, keyword: 'DHT22 温湿度模块',
  priceRange: [15, 25], substitute: 'DHT11；代码改用 DHT11，采样仍至少间隔 2 秒'
}
export const RING: HardwarePart = {
  id: 'ring', name: 'WS2812B 灯环', qty: 1, spec: '12 灯，独立 5V',
  keyword: 'WS2812B 灯环 12位', priceRange: [10, 20], substitute: '短款 WS2812B 灯条；同步修改灯数并核算独立 5V 电流'
}
export const PAPER: HardwarePart = {
  id: 'paper', name: '纸板、彩笔与标签纸', qty: 1, keyword: '家中已有纸盒彩笔',
  substitute: '干净废纸盒与铅笔；不用刀具时可请家长预先裁切'
}

export function wire(partId: string, rows: [string, string, string?][]): HardwareTutorial['wires'] {
  return rows.map(([partPin, boardPin, note]) => ({ partId, partPin, boardPin, note }))
}

export function explanation(
  runSteps: string[],
  segments: [string, string, string][],
  errors: [string, string][]
): HardwareTutorial['codeExplain'] {
  return {
    runSteps,
    segments: segments.map(([label, role, effect]) => ({ label, role, effect })),
    errors: errors.map(([symptom, fix]) => ({ symptom, fix }))
  }
}

export function troubleshooting(
  rows: [string, string, string][]
): HardwareTutorial['troubleshoot'] {
  return rows.map(([symptom, cause, fix]) => ({ symptom, cause, fix }))
}

export interface HardwareStageSeed extends Omit<EpicStage, 'ageBands' | 'verify' | 'game' | 'hardware' | 'work' | 'kind' | 'primarySubject' | 'subjects' | 'collectibleId' | 'prerequisites'> {
  kind?: EpicStage['kind']
  primarySubject?: EpicStage['primarySubject']
  subjects?: EpicStage['subjects']
  collectibleId?: string
  durationMin: number
  safety: HardwareTutorial['safety']
  parts: HardwarePart[]
  wires: HardwareTutorial['wires']
  steps: HardwareTutorial['steps']
  entry: string
  files?: string[]
  params?: HardwareTutorial['code']['params']
  codeExplain: HardwareTutorial['codeExplain']
  ai?: HardwareTutorial['ai']
  oshw?: HardwareTutorial['oshw']
  phenomenon: string[]
  troubleshoot: HardwareTutorial['troubleshoot']
  evidenceNote: string
  video?: boolean
  photos?: number
  extension: string[]
  noHardwarePath: string
  parentNote: string
  prerequisites?: HardwarePrerequisites
  hints?: string[]
}

export function hardwareStage(seed: HardwareStageSeed): EpicStage {
  const {
    durationMin, safety, parts, wires, steps, entry, files, params, codeExplain,
    ai, oshw, phenomenon, troubleshoot, evidenceNote, video, photos, extension,
    noHardwarePath, parentNote, hints, kind, primarySubject, subjects, collectibleId, ...stage
  } = seed
  return {
    ...stage,
    ageBands: [...ALL_AGES],
    kind: kind ?? 'project',
    verify: 'build',
    primarySubject: primarySubject ?? 'cs',
    subjects: subjects ?? ['science', 'labor'],
    collectibleId: collectibleId ?? `card_${stage.id}`,
    prerequisites: seed.prerequisites,
    game: {
      template: 'story',
      skin: 'code',
      taskCard: stage.summary,
      hints: hints ?? ['先断电并按引脚表检查。', '一次只改一个参数，再观察现象。', '卡住时先看代码报错，再查接线。'],
      data: { physicalBuild: true },
      win: { type: 'storySeen' }
    },
    hardware: {
      version: HARDWARE_VERSION,
      board: 'esp32-devkit-v1',
      durationMin,
      safety,
      parts,
      wires,
      steps,
      code: { entry, files: files ?? [], params },
      codeExplain,
      ai,
      oshw,
      phenomenon,
      troubleshoot,
      evidence: { photos: photos ?? 1, video, note: evidenceNote },
      extension,
      noHardwarePath,
      parentNote
    },
    work: { required: true, minImages: photos ?? 1, minNote: 1, allowCode: true }
  }
}

export const AI_SCHEMAS = {
  intent: JSON.stringify({
    type: 'object', required: ['color', 'bright'], additionalProperties: false,
    properties: {
      color: { enum: ['red', 'green', 'blue', 'warm', 'off'] },
      bright: { type: 'number', minimum: 0, maximum: 1 }
    }
  }),
  story: JSON.stringify({
    type: 'object', required: ['title', 'segments'], additionalProperties: false,
    properties: {
      title: { type: 'string', maxLength: 40 },
      segments: {
        type: 'array', minItems: 3, maxItems: 3,
        items: {
          type: 'object', required: ['text', 'mood'], additionalProperties: false,
          properties: {
            text: { type: 'string', maxLength: 60 },
            mood: { enum: ['calm', 'happy', 'curious'] }
          }
        }
      }
    }
  }),
  vision: JSON.stringify({
    type: 'object', required: ['problem', 'confidence', 'action'], additionalProperties: false,
    properties: {
      problem: { enum: ['healthy', 'dry', 'overwatered', 'pests', 'light', 'unclear'] },
      confidence: { type: 'number', minimum: 0, maximum: 1 },
      action: { enum: ['none', 'water', 'check', 'retake'] }
    }
  }),
  analysis: JSON.stringify({
    type: 'object', required: ['suggestions'], additionalProperties: false,
    properties: {
      suggestions: {
        type: 'array', maxItems: 3,
        items: {
          type: 'object', required: ['condition', 'action', 'expected', 'risk'], additionalProperties: false,
          properties: {
            condition: { type: 'string', maxLength: 120 },
            action: { enum: ['announce', 'light', 'record'] },
            expected: { type: 'string', maxLength: 120 },
            risk: { enum: ['low', 'medium'] }
          }
        }
      }
    }
  })
} as const

export function aiMeta(mode: keyof typeof AI_SCHEMAS): NonNullable<HardwareTutorial['ai']> {
  return { mode, promptId: `hardware.${mode}.v1`, schema: AI_SCHEMAS[mode], dailyLimit: 20 }
}

export const PUBLISH_CHECKLIST = [
  '简介写清用途、适用器件与限制',
  'BOM 含规格、封装、数量、替代件与成本',
  '原理图、接线图和可选 Gerber 均来自真实工程并核对版本',
  '固件入口、依赖、参数和运行步骤完整',
  '照片与视频经隐私复核，无人脸、学校、地址和私密对话',
  '硬件、代码、文档分别附许可证正式全文',
  '第三方原作者、原许可证和改造点完整署名',
  '已知问题、未实机验证项与安全边界如实标注',
  '另一位家庭成员按说明复现主要步骤',
  '家长使用自己的账号逐项复核并批准发布'
]

export function oshwFileList(index: number): string[] {
  const base = `hw/B0${index}`
  return [
    `${base}/README.txt`, `${base}/schematic_template.txt`, `${base}/pcb_template.txt`,
    `${base}/bom_template.csv`, `${base}/cost_template.csv`,
    `${base}/LICENSE_TEMPLATE.txt`, `${base}/publish_checklist.txt`
  ]
}

export function oshwMeta(
  index: number,
  deliverable: NonNullable<HardwareTutorial['oshw']>['deliverable'],
  license: NonNullable<HardwareTutorial['oshw']>['license'] = 'CERN-OHL-P-2.0'
): NonNullable<HardwareTutorial['oshw']> {
  return { eda: 'lceda', deliverable, files: oshwFileList(index), license, publishChecklist: [...PUBLISH_CHECKLIST] }
}
