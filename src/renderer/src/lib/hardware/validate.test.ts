import { describe, expect, it } from 'vitest'
import type { EpicPack } from '@shared/epic'
import { hardwarePack } from '../epics/packs/hardware'
import { assertValidHardwarePack, validateHardwarePack } from './validate'

function clonePack(): EpicPack {
  return JSON.parse(JSON.stringify(hardwarePack)) as EpicPack
}

describe('硬件内容校验器', () => {
  it('接受完整 38 关内容包', () => {
    expect(validateHardwarePack(hardwarePack)).toEqual([])
    expect(() => assertValidHardwarePack(hardwarePack)).not.toThrow()
  })

  it('发现 24+8+6 数量与依赖闭合错误', () => {
    const removed = clonePack()
    removed.stages = removed.stages.filter((stage) => stage.id !== 'hw_opt_dice')
    expect(validateHardwarePack(removed).join('\n')).toContain('38=24+8+6')

    const broken = clonePack()
    const stage = broken.stages.find((item) => item.id === 'hw_light_2')
    stage!.requires = ['hw_missing']
    expect(validateHardwarePack(broken).join('\n')).toContain('前置关卡不存在 hw_missing')

    const cycle = clonePack()
    cycle.stages.find((item) => item.id === 'hw_light_1')!.requires = ['hw_light_2']
    expect(validateHardwarePack(cycle).join('\n')).toContain('依赖图存在环')
  })

  it('发现教程必填、排查和安全要求缺失', () => {
    const pack = clonePack()
    const tutorial = pack.stages.find((stage) => stage.id === 'hw_sense_3')!.hardware!
    tutorial.troubleshoot = tutorial.troubleshoot.slice(0, 2)
    tutorial.codeExplain.segments = tutorial.codeExplain.segments.slice(0, 2)
    tutorial.parentNote = '注意水泵。'
    tutorial.noHardwarePath = ''
    const messages = validateHardwarePack(pack).join('\n')
    expect(messages).toContain('排查少于 3 条')
    expect(messages).toContain('代码解释少于 3 段')
    expect(messages).toContain('medium 关必须明确家长安全要求')
    expect(messages).toContain('缺少无硬件路径')
  })

  it('发现固件入口、依赖和版本不一致', () => {
    const pack = clonePack()
    const stage = pack.stages.find((item) => item.id === 'hw_sense_1')!
    stage.hardware!.code.entry = 'hw/L04/missing.py'
    stage.hardware!.code.files = ['hw/L04/lib/missing.py']
    stage.hardware!.version = '9.9.9'
    const messages = validateHardwarePack(pack).join('\n')
    expect(messages).toContain('固件入口未映射')
    expect(messages).toContain('依赖文件未映射')
    expect(messages).toContain('教程版本与内容包不一致')
    expect(messages).toContain('文件版本顶部不一致')
  })

  it('拒绝越界 AI 白名单和错误发布元数据', () => {
    const pack = clonePack()
    const ai = pack.stages.find((stage) => stage.id === 'hw_ai_1')!.hardware!.ai!
    const schema = JSON.parse(ai.schema)
    schema.properties.color.enum = ['red', 'anything']
    ai.schema = JSON.stringify(schema)
    const b04 = pack.stages.find((stage) => stage.id === 'hw_oshw_4')!.hardware!
    b04.oshw!.publishChecklist.pop()
    b04.oshw!.license = 'unknown' as never
    b04.parentNote = '孩子自己焊接。'
    const messages = validateHardwarePack(pack).join('\n')
    expect(messages).toContain('A01 颜色白名单不符')
    expect(messages).toContain('发布检查必须与 UI 一致为 10 项')
    expect(messages).toContain('OSHW EDA 或许可证无效')
    expect(messages).toContain('B04 必须标明家长主焊和烙铁安全')
  })

  it('assert 对无效内容抛出可读错误', () => {
    const pack = clonePack()
    pack.stages[0].hardware = undefined
    expect(() => assertValidHardwarePack(pack)).toThrow(/build 关缺少 hardware 教程/)
  })
})
