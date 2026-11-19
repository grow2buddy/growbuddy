import { describe, expect, it } from 'vitest'
import type { EpicTemplateId, EpicWinType } from '@shared/epic'
import { pythonPack } from './packs/python'
import { EPIC_PACKS, getEpicPack } from './index'
import {
  availability,
  chaptersForBand,
  requiredStageIds,
  stagesForBand,
  titleStates
} from './progress'

const STAGE_TEMPLATES: EpicTemplateId[] = [
  'story',
  'assemble',
  'sortLine',
  'groupBoard',
  'matchScene',
  'findHidden',
  'simulate',
  'buildMap',
  'pathPlan',
  'rhythmTap',
  'flowWire',
  'codeBlocks',
  'puzzleArt'
]

const WIN_BY_TEMPLATE: Partial<Record<EpicTemplateId, EpicWinType>> = {
  matchScene: 'allMatched',
  buildMap: 'allPlaced',
  findHidden: 'allFound',
  rhythmTap: 'comboReached',
  flowWire: 'flowComplete',
  codeBlocks: 'outputMatched',
  puzzleArt: 'artSaved',
  story: 'storySeen'
}

describe('Python 入门内容包结构', () => {
  it('注册在史诗列表里，可按 id 取到', () => {
    expect(EPIC_PACKS).toContain(pythonPack)
    expect(getEpicPack('python')).toBe(pythonPack)
    expect(pythonPack.license).toContain('Blockly')
    expect(pythonPack.sources?.map((item) => item.name)).toEqual(['Blockly', 'Skulpt'])
    expect(pythonPack.badge?.id).toBe('py_badge_mage')
  })

  it('九章齐全，关卡归属一致', () => {
    expect(pythonPack.chapters.map((chapter) => chapter.id)).toEqual([
      'print',
      'var',
      'branch',
      'loop',
      'list',
      'func',
      'project',
      'toolbox',
      'show'
    ])
    const stageIds = new Set(pythonPack.stages.map((stage) => stage.id))
    expect(stageIds.size).toBe(pythonPack.stages.length)
    for (const chapter of pythonPack.chapters) {
      expect(chapter.summary.length).toBeGreaterThan(0)
      expect(chapter.stageIds.length).toBeGreaterThan(0)
      for (const id of chapter.stageIds) {
        expect(stageIds.has(id)).toBe(true)
        expect(pythonPack.stages.find((stage) => stage.id === id)?.chapterId).toBe(chapter.id)
      }
    }
    for (const stage of pythonPack.stages) {
      const chapter = pythonPack.chapters.find((item) => item.id === stage.chapterId)
      expect(chapter?.stageIds).toContain(stage.id)
    }
  })

  it('必做关数量与文档一致：高年级 28、初中 34', () => {
    expect(requiredStageIds(pythonPack, 'upper')).toHaveLength(28)
    expect(requiredStageIds(pythonPack, 'junior')).toHaveLength(34)
    expect(stagesForBand(pythonPack, 'upper').length).toBe(28 + 7)
    expect(stagesForBand(pythonPack, 'junior').length).toBe(44)
  })

  it('模板与判定方式匹配，没有答题关', () => {
    for (const stage of pythonPack.stages) {
      expect(STAGE_TEMPLATES).toContain(stage.game.template)
      const expected = WIN_BY_TEMPLATE[stage.game.template]
      if (expected) expect(stage.game.win.type).toBe(expected)
      expect(['game', 'gameWork']).toContain(stage.verify)
      expect(stage.summary.trim().length).toBeGreaterThan(0)
      expect(stage.game.taskCard.trim().length).toBeGreaterThan(0)
      expect(stage.game.hints.length).toBeGreaterThan(0)
    }
  })

  it('作品关都声明了作品要求，代码关允许保存代码', () => {
    for (const stage of pythonPack.stages.filter((item) => item.verify === 'gameWork')) {
      expect(stage.work?.minImages ?? 0).toBeGreaterThanOrEqual(1)
    }
    for (const stage of pythonPack.stages.filter((item) => item.work?.allowCode)) {
      expect(['project', 'fusion', 'boss']).toContain(stage.kind)
    }
  })

  it('26 枚代码符文与带符文的关卡一一对应', () => {
    const runes = pythonPack.stages
      .map((stage) => stage.collectibleId)
      .filter((id): id is string => Boolean(id && id.startsWith('py_rune_')))
    expect(runes).toHaveLength(26)
    expect(new Set(runes).size).toBe(26)
    const runeStages = pythonPack.stages.filter((stage) =>
      Boolean(stage.collectibleId?.startsWith('py_rune_'))
    )
    const shapes = runeStages.reduce<Record<string, number>>((acc, stage) => {
      acc[stage.game.template] = (acc[stage.game.template] ?? 0) + 1
      return acc
    }, {})
    expect(shapes).toEqual({ codeBlocks: 23, flowWire: 1, buildMap: 1, matchScene: 1 })
  })

  it('所有代码关都有白名单与预期输出', () => {
    for (const stage of pythonPack.stages.filter((item) => item.game.template === 'codeBlocks')) {
      const blocks = stage.game.data.allowedBlocks
      expect(Array.isArray(blocks)).toBe(true)
      expect((blocks as string[]).length).toBeGreaterThan(0)
      const output = stage.game.data.expectedOutput
      const template = stage.game.data.expectedTemplate
      expect((Array.isArray(output) && output.length > 0) || Array.isArray(template)).toBe(true)
    }
  })

  it('列表关与字典关的配对数据完整', () => {
    const listStage = pythonPack.stages.find((stage) => stage.id === 'py_list_1')
    expect(listStage?.game.data.slots).toHaveLength(5)
    expect(listStage?.game.data.pieces).toHaveLength(5)
    const dictStage = pythonPack.stages.find((stage) => stage.id === 'py_dict_1')
    expect(dictStage?.game.data.left).toHaveLength(3)
    expect(dictStage?.game.data.right).toHaveLength(3)
    expect(dictStage?.game.data.pairs).toHaveLength(3)
  })

  it('支线不阻塞主线，隐藏关按完成数解锁', () => {
    const open = availability(pythonPack, 'upper', new Set())
    expect(open.get('py_print_1')).toBe(true)
    expect(open.get('py_opt_bug')).toBe(false)
    expect(open.get('py_opt_hidden')).toBeFalsy()

    const firstTen = new Set(requiredStageIds(pythonPack, 'upper').slice(0, 10))
    const tenDone = availability(pythonPack, 'upper', firstTen)
    expect(tenDone.get('py_opt_hidden')).toBe(true)
    expect(tenDone.has('py_opt_map')).toBe(false)

    const firstTwenty = new Set(requiredStageIds(pythonPack, 'upper').slice(0, 20))
    expect(availability(pythonPack, 'upper', firstTwenty).get('py_opt_map')).toBe(true)
  })

  it('隐藏关在解锁前不出现在章节列表里', () => {
    const before = chaptersForBand(pythonPack, 'upper', new Set())
    const after = chaptersForBand(
      pythonPack,
      'upper',
      new Set(requiredStageIds(pythonPack, 'upper').slice(0, 10))
    )
    expect(before.some((chapter) => chapter.stageIds.includes('py_opt_hidden'))).toBe(false)
    expect(after.some((chapter) => chapter.stageIds.includes('py_opt_hidden'))).toBe(true)
  })

  it('七个称号都绑定了可达成的条件', () => {
    const titles = titleStates(pythonPack, 'upper', new Set())
    expect(titles.map((item) => item.title.id)).toEqual([
      'py_title_apprentice',
      'py_title_resident',
      'py_title_looper',
      'py_title_func',
      'py_title_project',
      'py_title_maker',
      'py_title_mage'
    ])
    expect(titles.every((item) => item.target > 0)).toBe(true)
  })
})
