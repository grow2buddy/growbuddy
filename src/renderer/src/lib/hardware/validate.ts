import type { EpicPack, EpicStage } from '@shared/epic'
import type { HardwareTutorial } from '@shared/hardware'
import { getFirmwareFiles } from './firmware'

export const HARDWARE_MAIN_IDS = [
  'hw_light_1', 'hw_light_2', 'hw_light_3',
  'hw_sense_1', 'hw_sense_2', 'hw_sense_3', 'hw_sense_4',
  'hw_talk_1', 'hw_talk_2', 'hw_talk_3', 'hw_talk_4',
  'hw_net_1', 'hw_net_2', 'hw_net_3', 'hw_net_4',
  'hw_ai_1', 'hw_ai_2', 'hw_ai_3', 'hw_ai_4',
  'hw_make_1', 'hw_make_2', 'hw_make_3',
  'hw_fusion_1', 'hw_fusion_2'
] as const

export const HARDWARE_OPTIONAL_IDS = [
  'hw_opt_dice', 'hw_opt_music', 'hw_opt_level', 'hw_opt_color',
  'hw_opt_temp', 'hw_opt_cam', 'hw_hidden_ir', 'hw_hidden_rainbow'
] as const

export const HARDWARE_OSHW_IDS = [
  'hw_oshw_1', 'hw_oshw_2', 'hw_oshw_3', 'hw_oshw_4', 'hw_oshw_5', 'hw_oshw_6'
] as const

const ALL_AGES = ['lower', 'middle', 'upper', 'junior']
const AI_MODES: Record<string, 'intent' | 'story' | 'vision' | 'analysis'> = {
  hw_ai_1: 'intent', hw_ai_2: 'story', hw_ai_3: 'vision', hw_ai_4: 'analysis'
}
const OSHW_LICENSES = new Set(['CERN-OHL-P-2.0', 'CERN-OHL-S-2.0', 'CC-BY-NC-SA-4.0', 'MIT', 'reserved'])

interface SchemaNode {
  type?: string
  required?: string[]
  additionalProperties?: boolean
  enum?: unknown[]
  minimum?: number
  maximum?: number
  maxLength?: number
  minItems?: number
  maxItems?: number
  properties?: Record<string, SchemaNode>
  items?: SchemaNode
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function sameMembers(actual: unknown, expected: string[]): boolean {
  return Array.isArray(actual) && actual.length === expected.length &&
    expected.every((item) => actual.includes(item)) && new Set(actual).size === actual.length
}

function sameIds(actual: string[], expected: readonly string[]): boolean {
  return sameMembers(actual, [...expected])
}

function dependencyIds(stage: EpicStage): string[] {
  return [...(stage.requires ?? []), ...(stage.prerequisites?.all ?? []), ...(stage.prerequisites?.any ?? [])]
}

function validateAi(stage: EpicStage, tutorial: HardwareTutorial, errors: string[]): void {
  const expectedMode = AI_MODES[stage.id]
  const ai = tutorial.ai
  if (!expectedMode) {
    if (ai) errors.push(`${stage.id}: 非 A01–A04 不得携带 ai 元数据`)
    return
  }
  if (!ai) {
    errors.push(`${stage.id}: 缺少 ai 元数据`)
    return
  }
  if (ai.mode !== expectedMode) errors.push(`${stage.id}: AI mode 应为 ${expectedMode}`)
  if (ai.promptId !== `hardware.${expectedMode}.v1`) errors.push(`${stage.id}: promptId 未锁定教程版本`)
  if (ai.dailyLimit !== 20) errors.push(`${stage.id}: AI 每日限额必须为 20`)
  let schema: SchemaNode
  try {
    schema = JSON.parse(ai.schema) as SchemaNode
  } catch {
    errors.push(`${stage.id}: AI schema 不是合法 JSON`)
    return
  }
  if (schema.type !== 'object' || schema.additionalProperties !== false) {
    errors.push(`${stage.id}: AI schema 根对象必须拒绝未知字段`)
  }
  const properties = schema.properties ?? {}
  if (expectedMode === 'intent') {
    if (!sameMembers(properties.color?.enum, ['red', 'green', 'blue', 'warm', 'off'])) {
      errors.push(`${stage.id}: A01 颜色白名单不符`)
    }
    if (properties.bright?.minimum !== 0 || properties.bright?.maximum !== 1) {
      errors.push(`${stage.id}: A01 亮度范围必须为 0–1`)
    }
  } else if (expectedMode === 'story') {
    const segments = properties.segments
    if (segments?.minItems !== 3 || segments.maxItems !== 3 || segments.items?.properties?.text?.maxLength !== 60) {
      errors.push(`${stage.id}: A02 必须为三段且每段至多 60 字`)
    }
    if (!sameMembers(segments?.items?.properties?.mood?.enum, ['calm', 'happy', 'curious'])) {
      errors.push(`${stage.id}: A02 情绪白名单不符`)
    }
  } else if (expectedMode === 'vision') {
    if (!sameMembers(properties.problem?.enum, ['healthy', 'dry', 'overwatered', 'pests', 'light', 'unclear'])) {
      errors.push(`${stage.id}: A03 问题白名单不符`)
    }
    if (!sameMembers(properties.action?.enum, ['none', 'water', 'check', 'retake'])) {
      errors.push(`${stage.id}: A03 动作白名单不符`)
    }
    if (properties.confidence?.minimum !== 0 || properties.confidence?.maximum !== 1) {
      errors.push(`${stage.id}: A03 置信度范围必须为 0–1`)
    }
    if (!tutorial.steps.some((step) => `${step.title}${step.detail}`.includes('0.6'))) {
      errors.push(`${stage.id}: A03 步骤必须执行 0.6 低置信度拦截`)
    }
  } else {
    const suggestions = properties.suggestions?.items?.properties
    if (properties.suggestions?.maxItems !== 3 || !sameMembers(suggestions?.action?.enum, ['announce', 'light', 'record'])) {
      errors.push(`${stage.id}: A04 最多三条建议且动作白名单不符`)
    }
    if (!sameMembers(suggestions?.risk?.enum, ['low', 'medium'])) {
      errors.push(`${stage.id}: A04 风险白名单不符`)
    }
  }
}

function validateTutorial(stage: EpicStage, packVersion: string, errors: string[]): void {
  const tutorial = stage.hardware
  if (!tutorial) {
    errors.push(`${stage.id}: build 关缺少 hardware 教程`)
    return
  }
  if (tutorial.version !== packVersion) errors.push(`${stage.id}: 教程版本与内容包不一致`)
  if (tutorial.board !== 'esp32-devkit-v1') errors.push(`${stage.id}: 主控标识不受支持`)
  if (!Number.isFinite(tutorial.durationMin) || tutorial.durationMin <= 0) errors.push(`${stage.id}: 时长无效`)
  if (!['low', 'medium'].includes(tutorial.safety)) errors.push(`${stage.id}: 安全等级无效`)
  if (tutorial.parts.length === 0) errors.push(`${stage.id}: 材料为空`)
  const partIds = new Set<string>()
  for (const part of tutorial.parts) {
    if (!nonEmpty(part.id) || partIds.has(part.id)) errors.push(`${stage.id}: 材料 id 为空或重复 ${part.id}`)
    partIds.add(part.id)
    if (!nonEmpty(part.name) || !nonEmpty(part.keyword) || part.qty <= 0) errors.push(`${stage.id}: 材料名称/关键词/数量不完整`)
  }
  if (!tutorial.parts.some((part) => nonEmpty(part.substitute))) errors.push(`${stage.id}: 缺少替代件`)
  if (tutorial.wires.length === 0) errors.push(`${stage.id}: 引脚表为空`)
  for (const wire of tutorial.wires) {
    if (!partIds.has(wire.partId) || !nonEmpty(wire.partPin) || !nonEmpty(wire.boardPin)) {
      errors.push(`${stage.id}: 引脚表引用了未知材料或空引脚 ${wire.partId}`)
    }
  }
  if (tutorial.steps.length < 3) errors.push(`${stage.id}: 搭建步骤少于 3 步`)
  if (!tutorial.steps.some((step) => `${step.title}${step.detail}`.includes('断电'))) errors.push(`${stage.id}: 缺少断电接线步骤`)
  for (const step of tutorial.steps) {
    if (!nonEmpty(step.title) || !nonEmpty(step.detail)) errors.push(`${stage.id}: 存在空步骤`)
  }
  const firmwareFiles = getFirmwareFiles(stage.id)
  const paths = new Set(firmwareFiles.map((file) => file.path))
  const entry = firmwareFiles.find((file) => file.path === tutorial.code.entry)
  if (!entry) errors.push(`${stage.id}: 固件入口未映射 ${tutorial.code.entry}`)
  for (const path of tutorial.code.files) {
    if (!paths.has(path)) errors.push(`${stage.id}: 依赖文件未映射 ${path}`)
  }
  if (!tutorial.oshw && !tutorial.code.entry.endsWith('/main.py')) errors.push(`${stage.id}: 电子关入口必须是完整 main.py`)
  if (tutorial.oshw && stage.id !== 'hw_oshw_4' && tutorial.code.entry !== `hw/B0${stage.id.slice(-1)}/README.txt`) {
    errors.push(`${stage.id}: 无新固件的 B 轨道必须使用明确模板入口`)
  }
  for (const file of firmwareFiles) {
    if (!file.content.startsWith(`# version: ${tutorial.version}\n`)) errors.push(`${stage.id}: 文件版本顶部不一致 ${file.path}`)
    if (file.path.endsWith('.py')) {
      if (/\.\.\.|……|\bTODO\b|待补|伪代码/.test(file.content)) errors.push(`${stage.id}: Python 文件含占位内容 ${file.path}`)
      if (file.path.endsWith('/main.py') && file.content.trim().length < 40) errors.push(`${stage.id}: Python 文件不完整 ${file.path}`)
    }
    if (/\.(gbr|ger|gtl|gbl|drl|zip)$/i.test(file.path)) errors.push(`${stage.id}: 不得内置伪造 Gerber/打样包 ${file.path}`)
  }
  if (entry?.path.endsWith('/main.py') && !entry.content.includes('while True:')) {
    errors.push(`${stage.id}: 装置入口缺少持续运行主循环`)
  }
  if (tutorial.codeExplain.runSteps.length < 3) errors.push(`${stage.id}: 运行步骤少于 3 条`)
  if (tutorial.codeExplain.segments.length < 3) errors.push(`${stage.id}: 代码解释少于 3 段`)
  if (tutorial.codeExplain.errors.length < 1) errors.push(`${stage.id}: 缺少代码层报错处理`)
  for (const segment of tutorial.codeExplain.segments) {
    if (!nonEmpty(segment.label) || !nonEmpty(segment.role) || !nonEmpty(segment.effect)) errors.push(`${stage.id}: 代码解释字段不完整`)
  }
  for (const error of tutorial.codeExplain.errors) {
    if (!nonEmpty(error.symptom) || !nonEmpty(error.fix)) errors.push(`${stage.id}: 代码报错字段不完整`)
  }
  if (tutorial.phenomenon.filter(nonEmpty).length < 2) errors.push(`${stage.id}: 预期现象少于 2 条`)
  if (tutorial.troubleshoot.length < 3) errors.push(`${stage.id}: 排查少于 3 条`)
  for (const item of tutorial.troubleshoot) {
    if (!nonEmpty(item.symptom) || !nonEmpty(item.cause) || !nonEmpty(item.fix)) errors.push(`${stage.id}: 排查字段不完整`)
  }
  if (tutorial.evidence.photos < 1 || !nonEmpty(tutorial.evidence.note)) errors.push(`${stage.id}: 证据要求不完整`)
  if (!nonEmpty(tutorial.noHardwarePath)) errors.push(`${stage.id}: 缺少无硬件路径`)
  if (!nonEmpty(tutorial.parentNote)) errors.push(`${stage.id}: 缺少家长提示`)
  if (tutorial.safety === 'medium' && !tutorial.parentNote?.includes('家长')) errors.push(`${stage.id}: medium 关必须明确家长安全要求`)
  if (stage.id === 'hw_oshw_4' && (!tutorial.parentNote?.includes('家长主焊') || !tutorial.parentNote.includes('烙铁'))) {
    errors.push(`${stage.id}: B04 必须标明家长主焊和烙铁安全`)
  }
  validateAi(stage, tutorial, errors)
  const oshw = tutorial.oshw
  if (oshw) {
    if (!HARDWARE_OSHW_IDS.includes(stage.id as (typeof HARDWARE_OSHW_IDS)[number])) errors.push(`${stage.id}: 非 B 轨道不得带 oshw`)
    if (!stage.optional) errors.push(`${stage.id}: B 轨道必须 optional`)
    if (oshw.eda !== 'lceda' || !OSHW_LICENSES.has(oshw.license)) errors.push(`${stage.id}: OSHW EDA 或许可证无效`)
    if (oshw.publishChecklist.length !== 10 || oshw.publishChecklist.some((item) => !nonEmpty(item))) {
      errors.push(`${stage.id}: OSHW 发布检查必须与 UI 一致为 10 项`)
    }
    const categories = ['schematic', 'pcb', 'bom', 'cost', 'LICENSE', 'publish_checklist']
    for (const category of categories) {
      if (!oshw.files.some((path) => path.includes(category))) errors.push(`${stage.id}: OSHW 缺少 ${category} 模板`)
    }
    for (const path of oshw.files) {
      if (!paths.has(path)) errors.push(`${stage.id}: OSHW 文件未映射 ${path}`)
    }
  } else if (HARDWARE_OSHW_IDS.includes(stage.id as (typeof HARDWARE_OSHW_IDS)[number])) {
    errors.push(`${stage.id}: B 轨道缺少 oshw 元数据`)
  }
}

function validateDependencyGraph(pack: EpicPack, errors: string[]): void {
  const ids = new Set(pack.stages.map((stage) => stage.id))
  const byId = new Map(pack.stages.map((stage) => [stage.id, stage]))
  for (const stage of pack.stages) {
    for (const dependency of dependencyIds(stage)) {
      if (!ids.has(dependency)) errors.push(`${stage.id}: 前置关卡不存在 ${dependency}`)
      if (dependency === stage.id) errors.push(`${stage.id}: 不能依赖自身`)
    }
    const any = stage.prerequisites?.any ?? []
    if (stage.prerequisites?.anyMin !== undefined && (stage.prerequisites.anyMin < 1 || stage.prerequisites.anyMin > any.length)) {
      errors.push(`${stage.id}: anyMin 超出 ANY 列表`)
    }
    if (stage.prerequisites?.minCompleted !== undefined && (stage.prerequisites.minCompleted < 0 || stage.prerequisites.minCompleted > 24)) {
      errors.push(`${stage.id}: minCompleted 超出主线范围`)
    }
  }
  const visiting = new Set<string>()
  const visited = new Set<string>()
  function visit(id: string): void {
    if (visiting.has(id)) {
      errors.push(`依赖图存在环: ${id}`)
      return
    }
    if (visited.has(id)) return
    visiting.add(id)
    const stage = byId.get(id)
    for (const dependency of stage ? dependencyIds(stage) : []) {
      if (byId.has(dependency)) visit(dependency)
    }
    visiting.delete(id)
    visited.add(id)
  }
  for (const id of ids) visit(id)
}

export function validateHardwarePack(pack: EpicPack): string[] {
  const errors: string[] = []
  if (pack.id !== 'hardware') errors.push('EpicPack.id 必须为 hardware')
  if (pack.track !== 'physical') errors.push('hardware 必须使用 physical 轨道')
  if (pack.formatVersion !== 2 || !nonEmpty(pack.version)) errors.push('内容包格式或版本无效')
  const ids = pack.stages.map((stage) => stage.id)
  if (new Set(ids).size !== ids.length) errors.push('关卡 id 必须唯一')
  const main = pack.stages.filter((stage) => !stage.optional && !stage.hardware?.oshw)
  const optional = pack.stages.filter((stage) => stage.optional && !stage.hardware?.oshw)
  const oshw = pack.stages.filter((stage) => stage.optional && stage.hardware?.oshw)
  if (pack.stages.length !== 38 || main.length !== 24 || optional.length !== 8 || oshw.length !== 6) {
    errors.push(`关卡数量应为 38=24+8+6，实际 ${pack.stages.length}=${main.length}+${optional.length}+${oshw.length}`)
  }
  if (!sameIds(main.map((stage) => stage.id), HARDWARE_MAIN_IDS)) errors.push('24 个主线 ID 集合不符')
  if (!sameIds(optional.map((stage) => stage.id), HARDWARE_OPTIONAL_IDS)) errors.push('8 个支线/彩蛋 ID 集合不符')
  if (!sameIds(oshw.map((stage) => stage.id), HARDWARE_OSHW_IDS)) errors.push('6 个 B 轨道 ID 集合不符')
  const chapterById = new Map(pack.chapters.map((chapter) => [chapter.id, chapter]))
  const referenced = new Set<string>()
  for (const chapter of pack.chapters) {
    if (new Set(chapter.stageIds).size !== chapter.stageIds.length) errors.push(`${chapter.id}: 章节重复引用关卡`)
    for (const id of chapter.stageIds) {
      referenced.add(id)
      const stage = pack.stages.find((item) => item.id === id)
      if (!stage) errors.push(`${chapter.id}: 章节引用不存在的关卡 ${id}`)
      else if (stage.chapterId !== chapter.id) errors.push(`${id}: chapterId 与所属章节不一致`)
    }
  }
  for (const stage of pack.stages) {
    if (!chapterById.has(stage.chapterId)) errors.push(`${stage.id}: 章节不存在 ${stage.chapterId}`)
    if (!referenced.has(stage.id)) errors.push(`${stage.id}: 未被所属章节引用`)
    if (!sameMembers(stage.ageBands, ALL_AGES)) errors.push(`${stage.id}: 必须包含全部四学段`)
    if (stage.verify !== 'build') errors.push(`${stage.id}: 实物关必须使用 build 验证`)
    if (!nonEmpty(stage.title) || !nonEmpty(stage.summary) || !nonEmpty(stage.game?.taskCard)) errors.push(`${stage.id}: 标题/摘要/任务卡不完整`)
    validateTutorial(stage, pack.version, errors)
  }
  validateDependencyGraph(pack, errors)
  const byId = new Map(pack.stages.map((stage) => [stage.id, stage]))
  const l16 = byId.get('hw_make_1')
  if ((l16?.prerequisites?.any?.length ?? 0) < 4 || l16?.prerequisites?.anyMin !== 3) errors.push('L16 必须至少四项中完成三项')
  for (const id of ['hw_fusion_1', 'hw_fusion_2']) {
    const stage = byId.get(id)
    if ((stage?.prerequisites?.minCompleted ?? 0) < 12 || !stage?.prerequisites?.all?.includes('hw_ai_1')) {
      errors.push(`${id}: 必须至少完成 12 个主线且包含 A01`)
    }
  }
  if (byId.get('hw_hidden_rainbow')?.prerequisites?.firstTryStreak !== 3) errors.push('彩虹彩蛋必须 firstTryStreak=3')
  if (!byId.get('hw_hidden_rainbow')?.hidden || !byId.get('hw_hidden_ir')?.hidden) errors.push('两个彩蛋必须 hidden')
  return [...new Set(errors)]
}

export function assertValidHardwarePack(pack: EpicPack): void {
  const errors = validateHardwarePack(pack)
  if (errors.length) throw new Error(`智能硬件内容校验失败:\n${errors.join('\n')}`)
}
