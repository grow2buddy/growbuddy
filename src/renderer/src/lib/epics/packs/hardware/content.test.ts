import { describe, expect, it } from 'vitest'
import { getFirmwareEntry, getFirmwareFiles } from '../../../hardware/firmware'
import { HARDWARE_MAIN_IDS, HARDWARE_OPTIONAL_IDS, HARDWARE_OSHW_IDS, validateHardwarePack } from '../../../hardware/validate'
import { hardwarePack } from './index'

const ALL_AGES = ['lower', 'middle', 'upper', 'junior']

describe('史诗 07 硬件内容完整性', () => {
  it('严格由 24 主线、8 选做彩蛋和 6 个可选 B 轨道组成', () => {
    const main = hardwarePack.stages.filter((stage) => !stage.optional && !stage.hardware?.oshw)
    const optional = hardwarePack.stages.filter((stage) => stage.optional && !stage.hardware?.oshw)
    const oshw = hardwarePack.stages.filter((stage) => stage.optional && stage.hardware?.oshw)
    expect(hardwarePack.id).toBe('hardware')
    expect(hardwarePack.track).toBe('physical')
    expect(hardwarePack.stages).toHaveLength(38)
    expect(main.map((stage) => stage.id).sort()).toEqual([...HARDWARE_MAIN_IDS].sort())
    expect(optional.map((stage) => stage.id).sort()).toEqual([...HARDWARE_OPTIONAL_IDS].sort())
    expect(oshw.map((stage) => stage.id).sort()).toEqual([...HARDWARE_OSHW_IDS].sort())
    for (const stage of hardwarePack.stages) {
      expect(stage.verify).toBe('build')
      expect([...stage.ageBands].sort()).toEqual([...ALL_AGES].sort())
    }
  })

  it('章节只引用存在的关卡且每关恰好归属一次', () => {
    const references = hardwarePack.chapters.flatMap((chapter) => chapter.stageIds)
    expect(new Set(references).size).toBe(38)
    expect(references.sort()).toEqual(hardwarePack.stages.map((stage) => stage.id).sort())
    for (const chapter of hardwarePack.chapters) {
      for (const id of chapter.stageIds) {
        expect(hardwarePack.stages.find((stage) => stage.id === id)?.chapterId).toBe(chapter.id)
      }
    }
    expect(validateHardwarePack(hardwarePack)).toEqual([])
  })

  it('关键 ALL/ANY/anyMin/minCompleted/彩蛋依赖与文档一致', () => {
    const byId = new Map(hardwarePack.stages.map((stage) => [stage.id, stage]))
    expect(byId.get('hw_make_1')?.prerequisites).toMatchObject({
      any: ['hw_light_1', 'hw_sense_1', 'hw_net_1', 'hw_net_2'], anyMin: 3
    })
    for (const id of ['hw_fusion_1', 'hw_fusion_2']) {
      expect(byId.get(id)?.prerequisites?.minCompleted).toBe(12)
      expect(byId.get(id)?.prerequisites?.all).toContain('hw_ai_1')
    }
    expect(byId.get('hw_hidden_rainbow')?.prerequisites?.firstTryStreak).toBe(3)
    expect(byId.get('hw_hidden_rainbow')?.hidden).toBe(true)
    expect(byId.get('hw_oshw_5')?.prerequisites).toMatchObject({ any: ['hw_oshw_4', 'hw_sense_1'], anyMin: 1 })
    expect(byId.get('hw_oshw_6')?.prerequisites?.any).toEqual(['hw_oshw_5', 'hw_make_1', 'hw_make_2', 'hw_make_3'])
  })

  it('每关入口和依赖都能离线取得，版本一致且没有占位固件', () => {
    for (const stage of hardwarePack.stages) {
      const tutorial = stage.hardware!
      const files = getFirmwareFiles(stage)
      const paths = files.map((file) => file.path)
      expect(new Set(paths).size).toBe(paths.length)
      expect(paths).toContain(tutorial.code.entry)
      expect(getFirmwareEntry(stage)?.path).toBe(tutorial.code.entry)
      for (const path of tutorial.code.files) expect(paths).toContain(path)
      for (const file of files) {
        expect(file.content.startsWith(`# version: ${tutorial.version}\n`)).toBe(true)
        expect(file.content).not.toMatch(/\.\.\.|……|\bTODO\b|待补|伪代码/)
        if (file.path.endsWith('/main.py')) expect(file.content).toContain('while True:')
      }
      expect(tutorial.codeExplain.segments.length).toBeGreaterThanOrEqual(3)
      expect(tutorial.troubleshoot.length).toBeGreaterThanOrEqual(3)
      expect(tutorial.steps.some((step) => `${step.title}${step.detail}`.includes('断电'))).toBe(true)
    }
    expect(getFirmwareFiles('unknown')).toEqual([])
    expect(getFirmwareEntry('unknown')).toBeUndefined()
  })

  it('A01–A04 使用锁定提示词、严格 schema 和文档白名单', () => {
    const expected = { hw_ai_1: 'intent', hw_ai_2: 'story', hw_ai_3: 'vision', hw_ai_4: 'analysis' }
    for (const stage of hardwarePack.stages) {
      const ai = stage.hardware!.ai
      if (!(stage.id in expected)) {
        expect(ai).toBeUndefined()
        continue
      }
      const mode = expected[stage.id as keyof typeof expected]
      expect(ai).toMatchObject({ mode, promptId: `hardware.${mode}.v1`, dailyLimit: 20 })
      const schema = JSON.parse(ai!.schema)
      expect(schema.additionalProperties).toBe(false)
    }
    const a01 = JSON.parse(hardwarePack.stages.find((stage) => stage.id === 'hw_ai_1')!.hardware!.ai!.schema)
    expect(a01.properties.color.enum).toEqual(['red', 'green', 'blue', 'warm', 'off'])
    const a04 = JSON.parse(hardwarePack.stages.find((stage) => stage.id === 'hw_ai_4')!.hardware!.ai!.schema)
    expect(a04.properties.suggestions.items.properties.action.enum).toEqual(['announce', 'light', 'record'])
  })

  it('B 轨道只有明确模板、十项检查与许可证，不含伪 Gerber', () => {
    for (const id of HARDWARE_OSHW_IDS) {
      const stage = hardwarePack.stages.find((item) => item.id === id)!
      const oshw = stage.hardware!.oshw!
      expect(stage.optional).toBe(true)
      expect(oshw.eda).toBe('lceda')
      expect(oshw.publishChecklist).toHaveLength(10)
      expect(oshw.license).toMatch(/CERN|CC-BY|MIT|reserved/)
      for (const file of getFirmwareFiles(id)) {
        expect(file.path).not.toMatch(/\.(gbr|ger|gtl|gbl|drl|zip)$/i)
        if (file.path.endsWith('README.txt')) expect(file.content).toMatch(/未打样|未选择项目|未焊接|草稿/)
      }
    }
    expect(getFirmwareEntry('hw_oshw_4')?.content).toBe(getFirmwareEntry('hw_light_1')?.content)
  })

  it('十二个称号的名称和条件与文档 3.4 一致', () => {
    expect(hardwarePack.titles.map((title) => title.name)).toEqual([
      '点灯人', '接线学徒', '传感器侦探', '装置制造者', '家庭物联师', 'AI 训练师',
      '电路设计师', '手焊学徒', '复刻师', '开源发明家', '独立发明家', '工坊主理人'
    ])
    const byName = new Map(hardwarePack.titles.map((title) => [title.name, title.condition]))
    expect(byName.get('接线学徒')).toEqual({ type: 'stageCount', value: 5 })
    expect(byName.get('装置制造者')).toEqual({ type: 'stageCount', value: 10 })
    expect(byName.get('传感器侦探')).toEqual({ type: 'chapterDone', chapterId: 'sense' })
    expect(byName.get('家庭物联师')).toEqual({ type: 'chapterDone', chapterId: 'net' })
    expect(byName.get('独立发明家')).toEqual({ type: 'independentCount', value: 10 })
    expect(byName.get('工坊主理人')).toEqual({ type: 'epicDone' })
    expect(hardwarePack.stages.filter((stage) => !stage.optional).some((stage) => stage.id === 'hw_fusion_2')).toBe(true)
  })
})
