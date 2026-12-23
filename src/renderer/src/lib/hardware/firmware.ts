import type { EpicStage } from '@shared/epic'
import l01 from './firmware/hw_light_1/main.py?raw'
import l02 from './firmware/hw_light_2/main.py?raw'
import l03 from './firmware/hw_light_3/main.py?raw'
import l04 from './firmware/hw_sense_1/main.py?raw'
import l05 from './firmware/hw_sense_2/main.py?raw'
import l06 from './firmware/hw_sense_3/main.py?raw'
import l07 from './firmware/hw_sense_4/main.py?raw'
import l08 from './firmware/hw_talk_1/main.py?raw'
import l09 from './firmware/hw_talk_2/main.py?raw'
import l10 from './firmware/hw_talk_3/main.py?raw'
import l11 from './firmware/hw_talk_4/main.py?raw'
import l12 from './firmware/hw_net_1/main.py?raw'
import l13 from './firmware/hw_net_2/main.py?raw'
import l14 from './firmware/hw_net_3/main.py?raw'
import l15 from './firmware/hw_net_4/main.py?raw'
import a01 from './firmware/hw_ai_1/main.py?raw'
import a02 from './firmware/hw_ai_2/main.py?raw'
import a03 from './firmware/hw_ai_3/main.py?raw'
import a04 from './firmware/hw_ai_4/main.py?raw'
import l16 from './firmware/hw_make_1/main.py?raw'
import l17 from './firmware/hw_make_2/main.py?raw'
import l18 from './firmware/hw_make_3/main.py?raw'
import l19 from './firmware/hw_fusion_1/main.py?raw'
import l20 from './firmware/hw_fusion_2/main.py?raw'
import dice from './firmware/hw_opt_dice/main.py?raw'
import music from './firmware/hw_opt_music/main.py?raw'
import level from './firmware/hw_opt_level/main.py?raw'
import color from './firmware/hw_opt_color/main.py?raw'
import temp from './firmware/hw_opt_temp/main.py?raw'
import cam from './firmware/hw_opt_cam/main.py?raw'
import hiddenIr from './firmware/hw_hidden_ir/main.py?raw'
import hiddenIrCodes from './firmware/hw_hidden_ir/codes.py?raw'
import rainbow from './firmware/hw_hidden_rainbow/main.py?raw'
import home from './firmware/shared/home.py?raw'
import ssd1306 from './firmware/shared/ssd1306.py?raw'
import mfrc522 from './firmware/shared/mfrc522.py?raw'
import nec from './firmware/shared/nec.py?raw'
import max7219 from './firmware/shared/max7219.py?raw'
import schematicTemplate from './firmware/templates/schematic_template.txt?raw'
import pcbTemplate from './firmware/templates/pcb_template.txt?raw'
import bomTemplate from './firmware/templates/bom_template.csv?raw'
import costTemplate from './firmware/templates/cost_template.csv?raw'
import licenseTemplate from './firmware/templates/LICENSE_TEMPLATE.txt?raw'
import publishTemplate from './firmware/templates/publish_checklist.txt?raw'
import b01Readme from './firmware/templates/b01_README.txt?raw'
import b02Readme from './firmware/templates/b02_README.txt?raw'
import b03Readme from './firmware/templates/b03_README.txt?raw'
import b04Readme from './firmware/templates/b04_README.txt?raw'
import b05Readme from './firmware/templates/b05_README.txt?raw'
import b06Readme from './firmware/templates/b06_README.txt?raw'

export interface FirmwareFile {
  /** 下载到 MicroPython 设备或工程包时使用的相对路径 */
  path: string
  /** Vite 在构建时内嵌的完整离线文本 */
  content: string
}

type FirmwareStage = string | Pick<EpicStage, 'id'>
type LibraryId = 'home' | 'ssd1306' | 'mfrc522' | 'nec' | 'max7219'

/** Windows 的 Git 自动换行不能改变固件版本头、缩进和下载内容 */
function normalizeNewlines(file: FirmwareFile): FirmwareFile {
  return { ...file, content: file.content.replace(/\r\n?/g, '\n') }
}

const LIBRARIES: Record<LibraryId, FirmwareFile> = {
  home: { path: 'lib/home.py', content: home },
  ssd1306: { path: 'lib/ssd1306.py', content: ssd1306 },
  mfrc522: { path: 'lib/mfrc522.py', content: mfrc522 },
  nec: { path: 'lib/nec.py', content: nec },
  max7219: { path: 'lib/max7219.py', content: max7219 }
}

const MAIN: Record<string, { entry: string; content: string }> = {
  hw_light_1: { entry: 'hw/L01/main.py', content: l01 },
  hw_light_2: { entry: 'hw/L02/main.py', content: l02 },
  hw_light_3: { entry: 'hw/L03/main.py', content: l03 },
  hw_sense_1: { entry: 'hw/L04/main.py', content: l04 },
  hw_sense_2: { entry: 'hw/L05/main.py', content: l05 },
  hw_sense_3: { entry: 'hw/L06/main.py', content: l06 },
  hw_sense_4: { entry: 'hw/L07/main.py', content: l07 },
  hw_talk_1: { entry: 'hw/L08/main.py', content: l08 },
  hw_talk_2: { entry: 'hw/L09/main.py', content: l09 },
  hw_talk_3: { entry: 'hw/L10/main.py', content: l10 },
  hw_talk_4: { entry: 'hw/L11/main.py', content: l11 },
  hw_net_1: { entry: 'hw/L12/main.py', content: l12 },
  hw_net_2: { entry: 'hw/L13/main.py', content: l13 },
  hw_net_3: { entry: 'hw/L14/main.py', content: l14 },
  hw_net_4: { entry: 'hw/L15/main.py', content: l15 },
  hw_ai_1: { entry: 'hw/A01/main.py', content: a01 },
  hw_ai_2: { entry: 'hw/A02/main.py', content: a02 },
  hw_ai_3: { entry: 'hw/A03/main.py', content: a03 },
  hw_ai_4: { entry: 'hw/A04/main.py', content: a04 },
  hw_make_1: { entry: 'hw/L16/main.py', content: l16 },
  hw_make_2: { entry: 'hw/L17/main.py', content: l17 },
  hw_make_3: { entry: 'hw/L18/main.py', content: l18 },
  hw_fusion_1: { entry: 'hw/L19/main.py', content: l19 },
  hw_fusion_2: { entry: 'hw/L20/main.py', content: l20 },
  hw_opt_dice: { entry: 'hw/opt_dice/main.py', content: dice },
  hw_opt_music: { entry: 'hw/opt_music/main.py', content: music },
  hw_opt_level: { entry: 'hw/opt_level/main.py', content: level },
  hw_opt_color: { entry: 'hw/opt_color/main.py', content: color },
  hw_opt_temp: { entry: 'hw/opt_temp/main.py', content: temp },
  hw_opt_cam: { entry: 'hw/opt_cam/main.py', content: cam },
  hw_hidden_ir: { entry: 'hw/hidden_ir/main.py', content: hiddenIr },
  hw_hidden_rainbow: { entry: 'hw/hidden_rainbow/main.py', content: rainbow }
}

const LIBRARY_USE: Record<string, LibraryId[]> = {
  hw_sense_1: ['ssd1306'],
  hw_sense_4: ['ssd1306'],
  hw_talk_1: ['ssd1306', 'mfrc522', 'home'],
  hw_talk_2: ['nec'],
  hw_net_1: ['home'],
  hw_net_2: ['ssd1306', 'home'],
  hw_net_3: ['home'],
  hw_net_4: ['home'],
  hw_ai_1: ['home'],
  hw_ai_2: ['home'],
  hw_ai_3: ['home'],
  hw_ai_4: ['home'],
  hw_make_1: ['ssd1306', 'home'],
  hw_make_2: ['max7219', 'home'],
  hw_make_3: ['home'],
  hw_fusion_1: ['home'],
  hw_opt_temp: ['ssd1306'],
  hw_hidden_ir: ['nec']
}

const OSHW_READMES = [b01Readme, b02Readme, b03Readme, b04Readme, b05Readme, b06Readme]

function withBase(base: string, file: FirmwareFile): FirmwareFile {
  return { path: `${base}/${file.path}`, content: file.content }
}

function oshwFiles(index: number): FirmwareFile[] {
  const base = `hw/B0${index}`
  return [
    { path: `${base}/README.txt`, content: OSHW_READMES[index - 1] },
    { path: `${base}/schematic_template.txt`, content: schematicTemplate },
    { path: `${base}/pcb_template.txt`, content: pcbTemplate },
    { path: `${base}/bom_template.csv`, content: bomTemplate },
    { path: `${base}/cost_template.csv`, content: costTemplate },
    { path: `${base}/LICENSE_TEMPLATE.txt`, content: licenseTemplate },
    { path: `${base}/publish_checklist.txt`, content: publishTemplate }
  ]
}

/**
 * 返回某关完整、可复制或下载的离线文件。入口固件放在设备根目录的 main.py，
 * 库放入 lib/；B 轨道文件保持 hw/Bxx/ 工程目录结构，不运行时访问文件系统。
 */
export function getFirmwareFiles(stage: FirmwareStage): FirmwareFile[] {
  const id = typeof stage === 'string' ? stage : stage.id
  if (id.startsWith('hw_oshw_')) {
    const index = Number(id.slice('hw_oshw_'.length))
    if (!Number.isInteger(index) || index < 1 || index > 6) return []
    const files = oshwFiles(index)
    if (index === 4) files.unshift({ path: 'hw/B04/main.py', content: l01 })
    return files.map(normalizeNewlines)
  }
  const main = MAIN[id]
  if (!main) return []
  const files = [{ path: main.entry, content: main.content }]
  for (const library of LIBRARY_USE[id] ?? []) {
    files.push(withBase(main.entry.split('/').slice(0, 2).join('/'), LIBRARIES[library]))
  }
  if (id === 'hw_hidden_ir') {
    files.push({ path: 'hw/hidden_ir/codes.py', content: hiddenIrCodes })
  }
  return files.map(normalizeNewlines)
}

export function getFirmwareEntry(stage: FirmwareStage): FirmwareFile | undefined {
  const id = typeof stage === 'string' ? stage : stage.id
  const files = getFirmwareFiles(id)
  if (id.startsWith('hw_oshw_')) {
    const index = Number(id.slice('hw_oshw_'.length))
    const entry = index === 4 ? `hw/B0${index}/main.py` : `hw/B0${index}/README.txt`
    return files.find((file) => file.path === entry)
  }
  return files.find((file) => file.path === MAIN[id]?.entry)
}
