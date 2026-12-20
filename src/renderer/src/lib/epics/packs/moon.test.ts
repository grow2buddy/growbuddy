import { describe, expect, it } from 'vitest'
import { moonPack } from './moon'
import { MOON_GRID, MOON_PEOPLE, MOON_XIAONIAN, slotStageId } from '@shared/moon'

describe('同一轮月亮下 · 内容包', () => {
  it('登记为 12 册 24 格，每册两格', () => {
    expect(moonPack.formatVersion).toBe(2)
    expect(moonPack.id).toBe('moon')
    expect(moonPack.chapters).toHaveLength(12)
    expect(moonPack.stages).toHaveLength(24)
    for (const chapter of moonPack.chapters) {
      expect(chapter.stageIds).toHaveLength(2)
    }
  })

  it('每格四个人，一格不漏', () => {
    const stageIds = new Set(moonPack.stages.map((stage) => stage.id))
    for (const slot of MOON_GRID) {
      expect(stageIds.has(slotStageId(slot.code))).toBe(true)
    }
    for (const stage of moonPack.stages) {
      const people = stage.game.data.guess?.people ?? []
      expect(people, stage.id).toHaveLength(4)
      expect(new Set(people.map((person) => person.id)).size).toBe(4)
    }
  })

  it('九十六个人各出现一次，没有重复也没有漏', () => {
    const ids = moonPack.stages.flatMap((stage) => (stage.game.data.guess?.people ?? []).map((p) => p.id))
    expect(ids).toHaveLength(96)
    expect(new Set(ids).size).toBe(96)
    const allDataIds = new Set(MOON_PEOPLE.map((person) => person.id))
    for (const id of ids) expect(allDataIds.has(id)).toBe(true)
  })

  it('每张卡都有三行谜面、三档提示、真假与出处', () => {
    for (const stage of moonPack.stages) {
      for (const person of stage.game.data.guess?.people ?? []) {
        expect(person.riddles, person.name).toHaveLength(3)
        expect(person.hints, person.name).toHaveLength(3)
        expect(person.truth, person.name).toBeTruthy()
        expect(['传说', '存疑', '确有其事']).toContain(person.truth?.verdict)
        expect(person.source?.title, person.name).toBeTruthy()
        expect(person.twist, person.name).toBeTruthy()
      }
    }
  })

  it('谜面里不写自己的名字', () => {
    for (const stage of moonPack.stages) {
      for (const person of stage.game.data.guess?.people ?? []) {
        for (const line of person.riddles) {
          expect(line.includes(person.name), `${person.name}：${line}`).toBe(false)
        }
      }
    }
  })

  it('每关都是认人玩法，四个人全部猜出才算过', () => {
    for (const stage of moonPack.stages) {
      expect(stage.game.template).toBe('guessWho')
      expect(stage.game.win.type).toBe('allGuessed')
      // 卡面上写的是格名，编号留在 stage.code 与游戏数据的 slot 里
      expect(stage.game.data.guess?.slot).toBe(stage.code)
      expect(stage.title).not.toBe(stage.code)
      expect(stage.cover, stage.id).toContain('moon/moments/')
    }
  })

  it('二十四格各对应一只小年形态，收集品一个不少', () => {
    expect(moonPack.collectibles).toHaveLength(MOON_XIAONIAN.length)
    const ids = new Set(moonPack.collectibles?.map((item) => item.id))
    for (const stage of moonPack.stages) {
      expect(stage.collectibleId, stage.id).toBeTruthy()
      expect(ids.has(stage.collectibleId as string), stage.id).toBe(true)
    }
  })

  it('称号含通关称号，勋章只有一个', () => {
    expect(moonPack.titles.some((title) => title.condition.type === 'epicDone')).toBe(true)
    expect(moonPack.titles.filter((title) => title.condition.type === 'chapterDone')).toHaveLength(12)
    expect(moonPack.badge?.id).toBe('moon_keeper')
  })

  it('三到九年级适用，主学科是历史', () => {
    for (const stage of moonPack.stages) {
      expect(stage.ageBands).toEqual(['middle', 'upper', 'junior'])
      expect(stage.primarySubject).toBe('history')
    }
  })
})
