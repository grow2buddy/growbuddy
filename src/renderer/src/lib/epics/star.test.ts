import { describe, expect, it } from 'vitest'
import type { EpicTemplateId, EpicWinType } from '@shared/epic'
import { starPack } from './packs/star'
import { EPIC_PACKS, getEpicPack } from './index'
import {
  availability,
  requiredStageIds,
  stagesForBand,
  titleStates
} from './progress'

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
  'puzzleArt'
]

const WIN_BY_TEMPLATE: Partial<Record<EpicTemplateId, EpicWinType>> = {
  assemble: 'allPlaced',
  matchScene: 'allMatched',
  sortLine: 'allSorted',
  buildMap: 'allPlaced',
  findHidden: 'allFound',
  simulate: 'targetReached',
  flowWire: 'flowComplete',
  puzzleArt: 'artSaved',
  story: 'storySeen'
}

describe('星空探索内容包结构', () => {
  it('注册在史诗列表里，可按 id 取到', () => {
    expect(EPIC_PACKS).toContain(starPack)
    expect(getEpicPack('star')).toBe(starPack)
    expect(starPack.skin).toBe('star')
    expect(starPack.badge?.id).toBe('star_badge_navigator')
  })

  it('章节与关卡归属一致', () => {
    const stageIds = new Set(starPack.stages.map((stage) => stage.id))
    expect(stageIds.size).toBe(starPack.stages.length)
    for (const chapter of starPack.chapters) {
      expect(chapter.stageIds.length).toBeGreaterThan(0)
      for (const id of chapter.stageIds) {
        expect(stageIds.has(id)).toBe(true)
        expect(starPack.stages.find((stage) => stage.id === id)?.chapterId).toBe(chapter.id)
      }
    }
    for (const stage of starPack.stages) {
      const chapter = starPack.chapters.find((item) => item.id === stage.chapterId)
      expect(chapter?.stageIds).toContain(stage.id)
    }
  })

  it('各学段必做关数量与文档一致', () => {
    expect(requiredStageIds(starPack, 'lower')).toHaveLength(6)
    expect(requiredStageIds(starPack, 'middle')).toHaveLength(9)
    expect(requiredStageIds(starPack, 'upper')).toHaveLength(15)
    expect(requiredStageIds(starPack, 'junior')).toHaveLength(15)
    expect(stagesForBand(starPack, 'upper').length).toBe(15 + 5)
  })

  it('每关都有任务卡、提示与合法模板', () => {
    for (const stage of starPack.stages) {
      expect(TEMPLATES).toContain(stage.game.template)
      expect(stage.game.taskCard.trim().length).toBeGreaterThan(0)
      expect(stage.game.hints.length).toBeGreaterThan(0)
      expect(stage.summary.trim().length).toBeGreaterThan(0)
      expect(stage.emoji).toBeTruthy()
      expect(['game', 'gameWork']).toContain(stage.verify)
      const expected = WIN_BY_TEMPLATE[stage.game.template]
      if (expected) expect(stage.game.win.type).toBe(expected)
    }
  })

  it('作品关都声明了必须提交的作品要求', () => {
    for (const stage of starPack.stages.filter((item) => item.verify === 'gameWork')) {
      expect(stage.work?.required).toBe(true)
      expect(stage.work?.minImages ?? 0).toBeGreaterThanOrEqual(1)
    }
  })

  it('收集品与称号 id 唯一，且都能在收集册里找到', () => {
    const ids = (starPack.collectibles ?? []).map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const stage of starPack.stages) {
      if (stage.collectibleId) expect(ids).toContain(stage.collectibleId)
    }

    const titles = starPack.titles.map((title) => title.id)
    expect(new Set(titles).size).toBe(titles.length)
    for (const title of starPack.titles) {
      const condition = title.condition
      if (condition.type === 'chapterDone') {
        expect(starPack.chapters.some((chapter) => chapter.id === condition.chapterId)).toBe(true)
      }
      if (condition.type === 'fusionDone') {
        expect(starPack.stages.some((stage) => stage.kind === 'fusion')).toBe(true)
      }
    }
  })

  it('每关的玩法数据足以完成判定', () => {
    for (const stage of starPack.stages) {
      const data = stage.game.data
      switch (stage.game.template) {
        case 'assemble':
        case 'buildMap': {
          const slots = data.slots ?? []
          expect(slots.length).toBeGreaterThan(0)
          expect(data.pieces?.length ?? 0).toBe(slots.length)
          if (data.launchWindow) {
            expect(data.launchWindow.min).toBeLessThan(data.launchWindow.max)
            expect(data.launchWindow.target[0]).toBeGreaterThanOrEqual(data.launchWindow.min)
            expect(data.launchWindow.target[1]).toBeLessThanOrEqual(data.launchWindow.max)
          }
          break
        }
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
        case 'simulate':
          expect(data.controls?.length ?? 0).toBeGreaterThan(0)
          expect(Boolean(data.target)).toBe(true)
          break
        case 'puzzleArt':
          expect(data.palette?.length ?? 0).toBeGreaterThan(0)
          expect(data.stickers?.length ?? 0).toBeGreaterThan(0)
          break
        case 'flowWire': {
          const starMap = data.starMap
          expect(starMap?.order.length ?? 0).toBeGreaterThan(1)
          const pointIds = new Set((starMap?.points ?? []).map((point) => point.id))
          for (const id of starMap?.order ?? []) expect(pointIds.has(id)).toBe(true)
          break
        }
        case 'story':
          expect(data.scenes?.length ?? 0).toBeGreaterThan(0)
          break
        default:
          break
      }
    }
  })

  it('隐藏关在完成 8 关前不出现，支线不阻塞主线', () => {
    const open = availability(starPack, 'upper', new Set())
    expect(open.get('star_solar_1')).toBe(true)
    expect(open.get('star_opt_hidden')).toBeFalsy()
    expect(open.get('star_opt_postcard')).toBe(false)

    const firstEight = new Set(requiredStageIds(starPack, 'upper').slice(0, 8))
    expect(availability(starPack, 'upper', firstEight).get('star_opt_hidden')).toBe(true)
  })

  it('五个称号都有可到达的进度目标', () => {
    const states = titleStates(starPack, 'upper', new Set())
    expect(states.map((item) => item.title.id)).toEqual([
      'star_title_1',
      'star_title_2',
      'star_title_3',
      'star_title_4',
      'star_title_5'
    ])
    expect(states.every((item) => item.target > 0)).toBe(true)
    expect(states.every((item) => !item.unlocked)).toBe(true)
  })
})
