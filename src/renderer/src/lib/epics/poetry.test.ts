import { describe, expect, it } from 'vitest'
import type { EpicTemplateId, EpicWinType } from '@shared/epic'
import { poetryPack } from './packs/poetry'
import { EPIC_PACKS, getEpicPack } from './index'
import { annotateLine } from './pinyin'

const TEMPLATES: EpicTemplateId[] = [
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
  'puzzleArt',
  'linkChars'
]

const WIN_BY_TEMPLATE: Partial<Record<EpicTemplateId, EpicWinType>> = {
  assemble: 'allPlaced',
  matchScene: 'allMatched',
  sortLine: 'allSorted',
  buildMap: 'allPlaced',
  findHidden: 'allFound',
  pathPlan: 'pathConnected',
  rhythmTap: 'comboReached',
  simulate: 'targetReached',
  puzzleArt: 'artSaved',
  linkChars: 'allLinked'
}

describe('古诗词内容包结构', () => {
  it('注册在史诗列表里，可按 id 取到', () => {
    expect(EPIC_PACKS).toContain(poetryPack)
    expect(getEpicPack('poetry')).toBe(poetryPack)
    expect(getEpicPack('unknown')).toBeUndefined()
  })

  it('章节里的关卡都存在，关卡归属与章节一致', () => {
    const stageIds = new Set(poetryPack.stages.map((stage) => stage.id))
    expect(stageIds.size).toBe(poetryPack.stages.length)
    for (const chapter of poetryPack.chapters) {
      expect(chapter.stageIds.length).toBeGreaterThan(0)
      for (const id of chapter.stageIds) {
        expect(stageIds.has(id)).toBe(true)
        expect(poetryPack.stages.find((stage) => stage.id === id)?.chapterId).toBe(chapter.id)
      }
    }
    for (const stage of poetryPack.stages) {
      expect(poetryPack.chapters.some((chapter) => chapter.id === stage.chapterId)).toBe(true)
    }
  })

  it('每一关都出现在所属章节的关卡列表里', () => {
    for (const stage of poetryPack.stages) {
      const chapter = poetryPack.chapters.find((item) => item.id === stage.chapterId)
      expect(chapter?.stageIds).toContain(stage.id)
    }
  })

  it('模板与判定方式匹配，不使用题库形式', () => {
    for (const stage of poetryPack.stages) {
      expect(TEMPLATES).toContain(stage.game.template)
      expect(stage.game.template).not.toBe('story')
      const expected = WIN_BY_TEMPLATE[stage.game.template]
      if (expected) expect(stage.game.win.type).toBe(expected)
      expect(['game', 'gameWork']).toContain(stage.verify)
    }
  })

  it('作品关必须有作品要求', () => {
    for (const stage of poetryPack.stages.filter((item) => item.verify === 'gameWork')) {
      expect(stage.work?.minImages ?? 0).toBeGreaterThanOrEqual(1)
    }
  })

  it('收集品与称号 id 都不重复', () => {
    const collectibles = poetryPack.stages
      .map((stage) => stage.collectibleId)
      .filter((id): id is string => Boolean(id))
    expect(new Set(collectibles).size).toBe(collectibles.length)

    const titles = poetryPack.titles.map((title) => title.id)
    expect(new Set(titles).size).toBe(titles.length)
    for (const title of poetryPack.titles) {
      const condition = title.condition
      if (condition.type === 'chapterDone') {
        expect(poetryPack.chapters.some((chapter) => chapter.id === condition.chapterId)).toBe(true)
      }
      if (condition.type === 'fusionDone') {
        expect(poetryPack.stages.some((stage) => stage.kind === 'fusion')).toBe(true)
      }
    }
  })

  it('每个关卡都有任务卡与至少一条提示', () => {
    for (const stage of poetryPack.stages) {
      expect(stage.game.taskCard.trim().length).toBeGreaterThan(0)
      expect(stage.game.hints.length).toBeGreaterThan(0)
      expect(stage.emoji).toBeTruthy()
    }
  })

  it('各学段诗词关卡都比扩充前多一半以上', () => {
    const count = (band: 'lower' | 'middle' | 'upper' | 'junior'): number =>
      poetryPack.stages.filter((stage) => stage.ageBands.includes(band)).length
    expect(count('lower')).toBeGreaterThanOrEqual(11)
    expect(count('middle')).toBeGreaterThanOrEqual(19)
    expect(count('upper')).toBeGreaterThanOrEqual(30)
    expect(count('junior')).toBeGreaterThanOrEqual(30)
  })

  it('所有诗句都能标注拼音', () => {
    for (const stage of poetryPack.stages) {
      const poem = stage.game.data.poem
      if (!poem) continue
      expect(poem.title).toBeTruthy()
      expect(poem.author).toBeTruthy()
      expect(poem.lines.length).toBeGreaterThan(0)
      for (const line of poem.lines) {
        const annotated = annotateLine(line, poem.pinyin)
        expect(annotated.filter((item) => item.isHan).every((item) => item.py.length > 0)).toBe(true)
      }
      for (const key of Object.keys(poem.pinyin ?? {})) {
        expect(poem.lines.some((line) => line.includes(key))).toBe(true)
      }
    }
  })

  it('多字词注音能覆盖默认读音', () => {
    const poem = poetryPack.stages.find((stage) => stage.id === 'poem_home_1')?.game.data.poem
    expect(poem?.pinyin).toEqual({ 茱萸: 'zhū yú' })
    const annotated = annotateLine(poem?.lines[3] ?? '', poem?.pinyin)
    const chars = annotated.map((item) => item.char).join('')
    expect(chars).toBe('遍插茱萸少一人')
    expect(annotated[2].py).toBe('zhū')
    expect(annotated[3].py).toBe('yú')
  })

  it('每关的玩法数据足以完成判定', () => {
    for (const stage of poetryPack.stages) {
      const data = stage.game.data
      switch (stage.game.template) {
        case 'assemble':
        case 'buildMap':
          expect(data.slots?.length ?? 0).toBeGreaterThan(0)
          expect(data.pieces?.length ?? 0).toBe(data.slots?.length ?? 0)
          break
        case 'matchScene':
          expect(data.left?.length ?? 0).toBe(data.right?.length ?? 0)
          expect(data.pairs?.length ?? 0).toBe(data.left?.length ?? 0)
          break
        case 'sortLine':
          expect(data.cards?.length ?? 0).toBeGreaterThan(1)
          break
        case 'findHidden':
          expect(data.hotspots?.length ?? 0).toBe(data.targetCount ?? -1)
          break
        case 'pathPlan':
          expect(data.grid?.cols ?? 0).toBeGreaterThan(0)
          expect(data.grid?.rows ?? 0).toBeGreaterThan(0)
          break
        case 'rhythmTap':
          expect(data.sequence?.length ?? 0).toBe(stage.game.win.value ?? -1)
          break
        case 'simulate':
          expect(data.controls?.length ?? 0).toBeGreaterThan(0)
          expect(Boolean(data.target)).toBe(true)
          break
        case 'puzzleArt':
          expect(data.palette?.length ?? 0).toBeGreaterThan(0)
          expect(data.stickers?.length ?? 0).toBeGreaterThan(0)
          break
        default:
          break
      }
    }
  })

  it('拼诗关的碎片与槽位一一对应', () => {
    for (const stage of poetryPack.stages.filter((item) => item.game.template === 'assemble')) {
      const slots = stage.game.data.slots ?? []
      const pieces = stage.game.data.pieces ?? []
      const slotIds = new Set(slots.map((slot) => slot.id))
      for (const piece of pieces) {
        const slotId = piece.slot ?? ''
        expect(slotIds.has(slotId)).toBe(true)
        expect(slots.find((item) => item.id === slotId)?.accept).toBe(piece.id)
      }
    }
  })
})
