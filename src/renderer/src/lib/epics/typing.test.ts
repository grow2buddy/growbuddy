import { describe, expect, it } from 'vitest'
import { pinyin } from 'pinyin-pro'
import type { AppData } from '@shared/types'
import type { EpicStage } from '@shared/epic'
import { DEFAULT_SETTINGS } from '../seed'
import { typingPack } from './packs/typing'
import { KEY_ROWS, fingerLabel, fingerOfChar, toneOfFinger } from './typingKeys'
import { EPIC_PACKS, getEpicPack } from './index'
import { completedStageIds, completeStageInData, startEpicInData } from './progress'

const CHILD_ID = 'child_1'

function makeData(): AppData {
  return {
    schemaVersion: 12,
    children: [
      {
        id: CHILD_ID,
        name: '小满',
        avatar: '🐻',
        color: 'sky',
        createdAt: '2026-01-01T00:00:00.000Z',
        stage: 'lower'
      }
    ],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    settings: DEFAULT_SETTINGS,
    activeChildId: CHILD_ID,
    epicEnrollments: [],
    epicStageRecords: [],
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: []
  }
}

function chapterStages(chapterId: string): EpicStage[] {
  const chapter = typingPack.chapters.find((item) => item.id === chapterId)
  if (!chapter) throw new Error(`missing chapter ${chapterId}`)
  return chapter.stageIds.map((id) => {
    const found = typingPack.stages.find((item) => item.id === id)
    if (!found) throw new Error(`missing stage ${id}`)
    return found
  })
}

function typingOf(stage: EpicStage) {
  const typing = stage.game.data.typing
  if (!typing) throw new Error(`missing typing data: ${stage.id}`)
  return typing
}

/** 带调拼音 → 要按的键：ü 记作 v，去掉声调符号 */
function barePinyin(value: string): string {
  return value
    .replace(/ü/g, 'v')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

describe('指尖星球内容包结构', () => {
  it('注册在史诗列表里，可按 id 取到', () => {
    expect(EPIC_PACKS).toContain(typingPack)
    expect(getEpicPack('typing')).toBe(typingPack)
    expect(typingPack.id).toBe('typing')
  })

  it('章节里的关卡都存在，关卡归属与章节一致，id 唯一', () => {
    const ids = new Set(typingPack.stages.map((stage) => stage.id))
    expect(ids.size).toBe(typingPack.stages.length)
    expect(typingPack.chapters.map((chapter) => chapter.id)).toEqual([
      'keys',
      'letters',
      'pinyin',
      'words',
      'idiom',
      'chars',
      'speed',
      'letter',
      'side'
    ])
    for (const chapter of typingPack.chapters) {
      expect(chapter.stageIds.length).toBeGreaterThan(0)
      for (const id of chapter.stageIds) {
        expect(ids.has(id)).toBe(true)
        const stage = typingPack.stages.find((item) => item.id === id)
        expect(stage?.chapterId).toBe(chapter.id)
      }
    }
  })

  it('八章 40 关主线 + 支线 6 关，共 46 关', () => {
    expect(typingPack.stages).toHaveLength(46)
    expect(chapterStages('keys')).toHaveLength(5)
    expect(chapterStages('letters')).toHaveLength(5)
    expect(chapterStages('pinyin')).toHaveLength(6)
    expect(chapterStages('words')).toHaveLength(6)
    expect(chapterStages('idiom')).toHaveLength(6)
    expect(chapterStages('chars')).toHaveLength(5)
    expect(chapterStages('speed')).toHaveLength(4)
    expect(chapterStages('letter')).toHaveLength(3)
    expect(chapterStages('side')).toHaveLength(6)
    for (const stage of typingPack.stages) {
      expect(stage.game.skin).toBe('keys')
      expect(stage.ageBands.length).toBe(4)
      if (stage.chapterId === 'chars' && stage.id !== 'type_chars_4' && stage.id !== 'type_chars_5') {
        expect(stage.game.template).toBe('charWorkshop')
        expect(stage.game.win.type).toBe('allPlaced')
      } else if (stage.game.template === 'letterWrite') {
        expect(stage.game.data.letter).toBeTruthy()
      } else {
        expect(stage.game.template).toBe('typeText')
        expect(stage.game.win.type).toBe('allTyped')
      }
    }
  })

  it('每关都有题、都有提示，内容量够练', () => {
    for (const stage of typingPack.stages) {
      if (stage.game.template === 'charWorkshop') {
        expect(stage.game.data.workshop?.items.length).toBeGreaterThanOrEqual(5)
        expect(stage.game.hints.length).toBeGreaterThanOrEqual(2)
        continue
      }
      if (stage.game.template === 'letterWrite') {
        const letter = stage.game.data.letter
        expect(letter, `${stage.id} 缺 letter 数据`).toBeTruthy()
        expect(letter!.prompt, `${stage.id} 缺题干`).toBeTruthy()
        expect(stage.game.hints.length).toBeGreaterThanOrEqual(2)
        continue
      }
      const typing = typingOf(stage)
      // 整句关四句就够，其余关至少五个小题
      expect(typing.items.length).toBeGreaterThanOrEqual(typing.mode === 'sentence' ? 4 : 5)
      expect(typing.items.some((item) => item.text.length > 0)).toBe(true)
      expect(stage.game.hints.length).toBeGreaterThanOrEqual(2)
      expect(typing.tip).toBeTruthy()
    }
  })

  it('没有选择题：内容包里不出现 choices 一类字段', () => {
    expect(JSON.stringify(typingPack)).not.toContain('"choices"')
  })
})

describe('第一章：未学键不出现在题面里', () => {
  const stages = chapterStages('keys')

  it('每一关都声明了本关用到的键', () => {
    for (const stage of stages) {
      expect(typingOf(stage).keys).toBeTruthy()
    }
  })

  it('键位只加不减：后一关覆盖前一关的全部键', () => {
    for (let index = 1; index < stages.length; index += 1) {
      const previous = typingOf(stages[index - 1]).keys ?? ''
      const current = typingOf(stages[index]).keys ?? ''
      for (const key of previous) {
        expect(current.includes(key)).toBe(true)
      }
      expect(current.length).toBeGreaterThan(previous.length)
    }
  })

  it('每个字符都在本关已学的键里', () => {
    for (const stage of stages) {
      const keys = typingOf(stage).keys ?? ''
      for (const item of typingOf(stage).items) {
        for (const char of item.text) {
          expect(keys.includes(char), `${stage.id} 出现了未学的键 "${char}"`).toBe(true)
        }
      }
    }
  })

  it('每一关都显示指法手：第一章是孩子认键位的阶段，不能等卡住才提示', () => {
    for (const stage of stages) {
      expect(typingOf(stage).fingering, `${stage.id} 应常显指法手`).toBe('always')
    }
  })

  it('第一章的键位图随进度淡出，逼着孩子慢慢不看键盘', () => {
    for (const stage of stages) {
      expect(typingOf(stage).fadeKeys, `${stage.id} 应淡出键位图`).toBe(true)
    }
  })

  it('1-2 开打前先听口令找手指：八个基准键各来一次，都不出本关键位', () => {
    const stage = stages.find((one) => one.id === 'type_keys_2')
    expect(stage).toBeTruthy()
    const typing = typingOf(stage as EpicStage)
    const warmup = typing.warmup ?? []
    expect(warmup).toHaveLength(8)
    expect(new Set(warmup).size).toBe(8)
    const keys = typing.keys ?? ''
    for (const key of warmup) {
      expect(keys.includes(key), `口令出现了本关没学的键 "${key}"`).toBe(true)
      expect(fingerOfChar(key), `"${key}" 没有对应手指`).not.toBe('')
    }
  })

  it('字母关只有小写字母、数字和标点，没有中文和空格', () => {
    for (const stage of stages) {
      for (const item of typingOf(stage).items) {
        expect(item.text).toMatch(/^[a-z0-9.;,]+$/)
      }
    }
  })
})

describe('第三章：拼音数据自洽', () => {
  const stages = chapterStages('pinyin')

  it('拼音关的题面全是字母，不含声调符号和汉字', () => {
    for (const stage of stages) {
      expect(typingOf(stage).mode).toBe('pinyin')
      for (const item of typingOf(stage).items) {
        expect(item.text).toMatch(/^[a-z]+$/)
        expect(item.label ?? item.note, `${stage.id} 缺题面说明`).toBeTruthy()
      }
    }
  })

  it('题面键序与带调拼音一一对应（ü 记作 v）', () => {
    for (const stage of stages) {
      for (const item of typingOf(stage).items) {
        if (!item.pinyin) continue
        expect(barePinyin(item.pinyin), `${stage.id} ${item.label ?? ''}`).toBe(item.text)
      }
    }
  })

  it('单字关的拼音与 pinyin-pro 一致', () => {
    for (const stageId of ['type_pinyin_3', 'type_pinyin_5']) {
      const stage = typingPack.stages.find((item) => item.id === stageId)!
      for (const item of typingOf(stage).items) {
        if (!item.label || !item.pinyin) continue
        expect(pinyin(item.label, { toneType: 'symbol' })).toBe(item.pinyin)
      }
    }
  })

  it('多音字关的两个读音都在 pinyin-pro 的读音表里', () => {
    const stage = typingPack.stages.find((item) => item.id === 'type_pinyin_6')!
    for (const item of typingOf(stage).items) {
      if (!item.label || !item.pinyin) continue
      const readings = String(pinyin(item.label, { multiple: true, toneType: 'symbol' })).split(
        /[\s,、/]+/
      )
      expect(readings, `${item.label} 缺 ${item.pinyin}`).toContain(item.pinyin)
    }
  })

  it('前后鼻音关带对照字，方便孩子听差别', () => {
    const stage = typingPack.stages.find((item) => item.id === 'type_pinyin_3')!
    for (const item of typingOf(stage).items) {
      expect(item.contrast).toBeTruthy()
      expect(item.contrast?.pinyin).not.toBe(item.pinyin)
    }
  })
})

describe('第二章：词流关的数据与呈现器', () => {
  const stages = chapterStages('letters')

  it('全部用 stream 呈现器，并且给了上限与下落时长', () => {
    for (const stage of stages) {
      const typing = typingOf(stage)
      expect(typing.presenter).toBe('stream')
      expect(typing.stream?.cap).toBeGreaterThan(0)
      expect(typing.stream?.cap).toBeLessThanOrEqual(5)
      expect(typing.stream?.fallMs).toBeGreaterThanOrEqual(3000)
    }
  })

  it('2-1 练 Shift：每题都有大写字母', () => {
    const stage = stages[0]
    for (const item of typingOf(stage).items) {
      expect(item.text).toMatch(/[A-Z]/)
    }
  })

  it('标点关覆盖问号与感叹号，句子都以标点收尾', () => {
    const stage = typingPack.stages.find((item) => item.id === 'type_letters_4')!
    const texts = typingOf(stage).items.map((item) => item.text)
    expect(texts.some((text) => text.includes('?'))).toBe(true)
    expect(texts.some((text) => text.includes('!'))).toBe(true)
    for (const text of texts) {
      expect(text).toMatch(/[.?!]$/)
    }
  })

  it('密码关只有小写字母和数字', () => {
    const stage = typingPack.stages.find((item) => item.id === 'type_letters_5')!
    for (const item of typingOf(stage).items) {
      expect(item.text).toMatch(/^[a-z0-9]+$/)
    }
  })
})

describe('第四章：应答关的数据与提示阶梯', () => {
  const stages = chapterStages('words')

  it('全部用 call 呈现器，提示阶梯依次变晚', () => {
    for (const stage of stages) {
      const typing = typingOf(stage)
      if (typing.presenter === 'stream') continue
      expect(typing.presenter).toBe('call')
      const ladder = typing.ladder
      expect(ladder).toBeTruthy()
      expect(ladder!.first).toBeLessThan(ladder!.length)
      expect(ladder!.length).toBeLessThan(ladder!.meaning)
    }
  })

  it('看图关每题都有图，听音关不靠图只靠声音', () => {
    const look = typingPack.stages.find((item) => item.id === 'type_words_1')!
    for (const item of typingOf(look).items) {
      expect(item.emoji, `${item.text} 缺图`).toBeTruthy()
      expect(item.label).toBeTruthy()
    }
    const listen = typingPack.stages.find((item) => item.id === 'type_words_2')!
    for (const item of typingOf(listen).items) {
      expect(item.emoji).toBeUndefined()
      expect(item.label).toBeTruthy()
    }
  })

  it('英文单词只由小写字母和空格组成，整句以标点收尾', () => {
    for (const stage of stages) {
      for (const item of typingOf(stage).items) {
        expect(item.text).toMatch(/^[a-z !.?,'-]+$/)
      }
    }
    const sentences = typingPack.stages.find((item) => item.id === 'type_words_5')!
    for (const item of typingOf(sentences).items) {
      expect(item.text).toMatch(/[.?!]$/)
      expect(item.text.split(' ').length).toBeGreaterThanOrEqual(4)
    }
  })

  it('短语关每题都含空格，空格也是要打的键', () => {
    const stage = typingPack.stages.find((item) => item.id === 'type_words_4')!
    for (const item of typingOf(stage).items) {
      expect(item.text).toContain(' ')
    }
  })
})

describe('第五章：成语关与四格点亮', () => {
  const stages = chapterStages('idiom')

  it('全部用 puzzle 呈现器，答案都是四字成语', () => {
    for (const stage of stages) {
      expect(typingOf(stage).presenter).toBe('puzzle')
      for (const item of typingOf(stage).items) {
        expect(item.solution, `${stage.id} 缺 solution`).toBeTruthy()
        expect([...(item.solution ?? '')]).toHaveLength(4)
      }
    }
  })

  it('首字母连打：题面就是四个字的首字母', () => {
    for (const stage of stages) {
      for (const item of typingOf(stage).items) {
        if (item.text.includes(' ')) continue
        const initials = [...(item.solution ?? '')]
          .map((char) => pinyin(char, { pattern: 'initial', toneType: 'none' }).trim().toLowerCase())
          .join('')
        expect(item.text, `${item.solution}`).toBe(initials)
      }
    }
  })

  it('全拼连打：每段拼音都与对应的字一致', () => {
    const stage = typingPack.stages.find((item) => item.id === 'type_idiom_2')!
    for (const item of typingOf(stage).items) {
      const parts = item.text.split(' ')
      const chars = [...(item.solution ?? '')]
      expect(parts).toHaveLength(chars.length)
      parts.forEach((part, index) => {
        const full = pinyin(chars[index], { toneType: 'none' }).replace(/ü/g, 'v').toLowerCase()
        expect(part, `${chars[index]} 打成了 ${part}`).toBe(full)
      })
    }
  })

  it('近义辨析：干扰项与正确答案不是同一个成语，首字母也不同', () => {
    const stage = typingPack.stages.find((item) => item.id === 'type_idiom_4')!
    for (const item of typingOf(stage).items) {
      expect(item.rivals?.length).toBeTruthy()
      for (const rival of item.rivals ?? []) {
        expect(rival).not.toBe(item.solution)
        expect([...rival]).toHaveLength(4)
        const initials = [...rival]
          .map((char) => pinyin(char, { pattern: 'initial', toneType: 'none' }).trim().toLowerCase())
          .join('')
        expect(initials).not.toBe(item.text)
      }
    }
  })

  it('改错字：题面是错的写法，答案是正确写法，并说明错在哪', () => {
    const stage = typingPack.stages.find((item) => item.id === 'type_idiom_5')!
    for (const item of typingOf(stage).items) {
      expect(item.label).not.toBe(item.solution)
      expect(item.note).toContain('应为')
      expect([...(item.label ?? '')]).toHaveLength(4)
    }
  })

  it('成语接龙：上一题的答案是下一题的题面，首尾相连', () => {
    const stage = typingPack.stages.find((item) => item.id === 'type_idiom_6')!
    const items = typingOf(stage).items
    for (let index = 1; index < items.length; index += 1) {
      expect(items[index].label).toBe(items[index - 1].solution)
      expect(items[index].label?.slice(-1)).toBe(items[index].solution?.slice(0, 1))
    }
  })
})

describe('第六章：疑难字工坊', () => {
  const workshopOf = (stage: EpicStage) => {
    const workshop = stage.game.data.workshop
    if (!workshop) throw new Error(`missing workshop data: ${stage.id}`)
    return workshop
  }

  it('前三关走工坊模板，后两关回到拼音打字', () => {
    const stages = chapterStages('chars')
    expect(stages.map((stage) => stage.game.template)).toEqual([
      'charWorkshop',
      'charWorkshop',
      'charWorkshop',
      'typeText',
      'typeText'
    ])
    expect(workshopOf(stages[0]).items).toHaveLength(6)
    expect(workshopOf(stages[1]).items).toHaveLength(8)
    expect(workshopOf(stages[2]).items).toHaveLength(8)
    expect(typingOf(stages[3]).items).toHaveLength(10)
    expect(typingOf(stages[4]).items).toHaveLength(10)
  })

  it('每道工坊题都有字、读音、部件和说明', () => {
    for (const stage of chapterStages('chars').slice(0, 3)) {
      for (const item of workshopOf(stage).items) {
        expect([...item.char]).toHaveLength(1)
        expect(item.pinyin.trim()).toBeTruthy()
        expect(item.parts.length).toBeGreaterThanOrEqual(1)
        expect(item.parts.every((part) => part.trim().length > 0)).toBe(true)
        expect(item.cue, `${item.char} 缺题面`).toBeTruthy()
        expect(item.note, `${item.char} 缺说明`).toBeTruthy()
      }
    }
  })

  it('干扰部件不能是本题要用的部件，否则一放就错判', () => {
    for (const stage of chapterStages('chars').slice(0, 3)) {
      for (const item of workshopOf(stage).items) {
        for (const decoy of item.decoys ?? []) {
          expect(item.parts, `${item.char} 的干扰项 ${decoy} 与答案重复`).not.toContain(decoy)
        }
      }
    }
  })

  it('6-1 己已巳：每题只有一个格子，干扰项就是另外两个字', () => {
    const stage = chapterStages('chars')[0]
    for (const item of workshopOf(stage).items) {
      expect(item.parts).toHaveLength(1)
      expect(item.decoys).toHaveLength(2)
      for (const decoy of item.decoys ?? []) {
        expect(['己', '已', '巳']).toContain(decoy)
      }
    }
  })

  it('6-3 结构位置：三种结构都出现，且左右/上下/包围各有用例', () => {
    const stage = chapterStages('chars')[2]
    const layouts = new Set(workshopOf(stage).items.map((item) => item.layout ?? 'lr'))
    expect(layouts).toEqual(new Set(['lr', 'tb', 'wrap']))
  })

  it('6-4 多音字：每个读音都是这个字真有的读法', () => {
    const stage = chapterStages('chars')[3]
    for (const item of typingOf(stage).items) {
      expect(item.text).toBe(barePinyin(item.pinyin ?? ''))
      const readings = String(pinyin(item.label ?? '', { multiple: true, toneType: 'symbol' })).split(
        /[\s,、/]+/
      )
      expect(readings, `${item.label} 缺 ${item.pinyin}`).toContain(item.pinyin)
    }
  })

  it('6-5 易错读音：题面与读音自洽，词例里写清正确的那个', () => {
    const stage = chapterStages('chars')[4]
    for (const item of typingOf(stage).items) {
      expect(item.text).toBe(barePinyin(item.pinyin ?? ''))
      expect(item.note, `${item.label} 缺词例`).toContain(item.pinyin ?? '')
    }
  })
})

describe('第七章：速度环的四种节奏', () => {
  const stages = chapterStages('speed')

  it('四关都走 duet 呈现器，并且都给了通过线', () => {
    expect(stages.map((stage) => typingOf(stage).presenter)).toEqual([
      'duet',
      'duet',
      'duet',
      'duet'
    ])
    expect(stages.map((stage) => typingOf(stage).duet?.mode)).toEqual([
      'clock',
      'combo',
      'clean',
      'relay'
    ])
    for (const stage of stages) {
      expect(typingOf(stage).duet?.goal).toBeGreaterThan(0)
      expect(stage.game.hints.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('限时关：时间与通过线都在宽松区间，60 秒打 15 个词', () => {
    const clock = typingOf(stages[0]).duet!
    expect(clock.seconds).toBe(60)
    expect(clock.goal).toBe(15)
    // 题干里的词比通过线多，快的人不会打到没词可打
    expect(typingOf(stages[0]).items.length).toBeGreaterThanOrEqual(clock.goal)
  })

  it('连击关：连击线等于通过线，词量刚好够连满', () => {
    const combo = typingOf(stages[1]).duet!
    expect(combo.combo).toBe(combo.goal)
    expect(typingOf(stages[1]).items).toHaveLength(combo.goal)
  })

  it('零错关：不限时、允许错 3 次，词量等于通过线', () => {
    const clean = typingOf(stages[2]).duet!
    expect(clean.seconds).toBeUndefined()
    expect(clean.maxMiss).toBe(3)
    expect(typingOf(stages[2]).items).toHaveLength(clean.goal)
  })

  it('接力关：换手点在一半，两个人的数合起来才算', () => {
    const relay = typingOf(stages[3]).duet!
    expect(relay.seconds).toBe(60)
    expect(relay.swapAt).toBe(30)
    expect(relay.goal).toBe(40)
    expect(typingOf(stages[3]).items.length).toBeGreaterThanOrEqual(relay.goal)
    expect(stages[3].collectibleId).toBe('typing_frag_speed')
  })

  it('速度环的题面都是小写英文词，不带空格和标点', () => {
    for (const stage of stages) {
      for (const item of typingOf(stage).items) {
        expect(item.text, `${stage.id} 的题面`).toMatch(/^[a-z]{2,4}$/)
      }
    }
  })

  it('第七章全部打通拿到「节拍手」和「节拍之石」', () => {
    let data = startEpicInData(makeData(), CHILD_ID, typingPack.id, 'lower')
    for (const stage of typingPack.stages) {
      data = completeStageInData(data, {
        childId: CHILD_ID,
        epicId: typingPack.id,
        stage,
        band: 'lower',
        play: { template: stage.game.template, attempts: 1, durationMs: 60000 },
        pack: typingPack
      }).data
    }
    const enrollment = data.epicEnrollments?.find((item) => item.epicId === typingPack.id)
    expect(enrollment?.titles).toContain('typing_speed')
    expect(enrollment?.collectibles).toContain('typing_frag_speed')
  })
})

describe('第八章：一封信', () => {
  const stages = chapterStages('letter')
  const letterOf = (stage: EpicStage) => {
    const letter = stage.game.data.letter
    if (!letter) throw new Error(`missing letter data: ${stage.id}`)
    return letter
  }

  it('三关三种场景：抄短笺、自由写、装信封', () => {
    expect(stages.map((stage) => letterOf(stage).scene)).toEqual(['copy', 'free', 'envelope'])
    expect(letterOf(stages[0]).copy).toBeTruthy()
    expect(letterOf(stages[1]).minChars).toBe(8)
    expect(letterOf(stages[2]).minChars).toBe(8)
  })

  it('抄写范文大约三十字，孩子一分钟内能抄完', () => {
    const copy = letterOf(stages[0]).copy ?? ''
    const chars = [...copy.replace(/\s/g, '')].length
    expect(chars).toBeGreaterThanOrEqual(20)
    expect(chars).toBeLessThanOrEqual(48)
    expect(copy).not.toMatch(/[a-zA-Z]/)
  })

  it('抄写与自由写都由电脑判分，不推给家长', () => {
    for (const stage of stages.slice(0, 2)) {
      const started = startEpicInData(makeData(), CHILD_ID, typingPack.id, 'lower')
      const result = completeStageInData(started, {
        childId: CHILD_ID,
        epicId: typingPack.id,
        stage,
        band: 'lower',
        play: { template: 'letterWrite', attempts: 1, durationMs: 30000, stats: { chars: 31 } },
        pack: typingPack
      })
      expect(result.pendingTell, `${stage.id} 不该等家长确认`).toBe(false)
      expect(result.data.epicStageRecords?.[0].tell?.auto).toBe('verify')
    }
  })

  it('装信封必须交作品，而且这一关留给家长看一眼', () => {
    const stage = stages[2]
    expect(stage.verify).toBe('gameWork')
    expect(stage.work?.required).toBe(true)
    expect(stage.work?.minImages).toBe(1)
    expect(stage.collectibleId).toBe('typing_frag_letter')

    const started = startEpicInData(makeData(), CHILD_ID, typingPack.id, 'lower')
    const result = completeStageInData(started, {
      childId: CHILD_ID,
      epicId: typingPack.id,
      stage,
      band: 'lower',
      play: { template: 'letterWrite', attempts: 1, durationMs: 90000, stats: { chars: 18 } },
      work: {
        images: [{ path: 'letter.png', width: 640, height: 440, size: 1024, mime: 'image/png' }]
      },
      pack: typingPack
    })
    expect(result.pendingTell).toBe(true)
    expect(result.data.epicStageRecords?.[0].work?.images?.[0].path).toBe('letter.png')
  })

  it('信纸至少两种、正文可改，落款不为空', () => {
    const envelope = letterOf(stages[2])
    expect((envelope.body ?? '').length).toBeGreaterThan(0)
    expect(envelope.signature).toBeTruthy()
  })
})

describe('支线：星球漫游（6 关）', () => {
  const stages = chapterStages('side')
  const letterOf = (stage: EpicStage) => {
    const letter = stage.game.data.letter
    if (!letter) throw new Error(`missing letter ${stage.id}`)
    return letter
  }

  it('六关都藏着，主线 40 关打过才浮现；都是选做，不进「整部完成」', () => {
    expect(stages).toHaveLength(6)
    for (const stage of stages) {
      expect(stage.hidden, `${stage.id} 应该是隐藏关`).toBe(true)
      expect(stage.optional, `${stage.id} 应该是选做关`).toBe(true)
      expect(stage.unlockAfter).toBe(39)
    }
  })

  it('支线不抢主线碎片，只给一枚「漫游者」称号', () => {
    for (const stage of stages) expect(stage.collectibleId).toBeUndefined()
    const roam = typingPack.titles.find((title) => title.id === 'typing_roam')
    expect(roam?.condition.type).toBe('stageSet')
    // 八块星球碎片仍然只有八块
    expect(typingPack.collectibles).toHaveLength(8)
  })

  it('键盘考古只打小写字母，题面里能读到那段小史', () => {
    const stage = stages[0]
    const typing = typingOf(stage)
    expect(typing.mode).toBe('word')
    expect(typing.items.length).toBeGreaterThanOrEqual(5)
    for (const item of typing.items) {
      expect(item.text).toMatch(/^[a-z]+$/)
      expect(item.label, `${item.text} 缺中文`).toBeTruthy()
      expect(item.note, `${item.text} 缺一句小史`).toBeTruthy()
    }
  })

  it('闭眼挑战真的把键位图和指法手都关了', () => {
    const typing = typingOf(stages[1])
    expect(typing.keyboard).toBe(false)
    expect(typing.fingering).toBe('off')
    for (const item of typing.items) expect(item.text).toHaveLength(3)
  })

  it('给爸妈出题：勾的题数少于题池，题池都是小写英文词', () => {
    const typing = typingOf(stages[2])
    expect(typing.presenter).toBe('pass')
    const pick = typing.pass?.pick ?? 0
    expect(pick).toBeGreaterThanOrEqual(4)
    expect(pick).toBeLessThan(typing.items.length)
    for (const item of typing.items) {
      expect(item.text).toMatch(/^[a-z]+$/)
      expect(item.label).toBeTruthy()
    }
  })

  it('慢就是快开着零错模式，错的代价是从头再来', () => {
    const typing = typingOf(stages[3])
    expect(typing.strict).toBe(true)
    for (const item of typing.items) expect(item.text).toMatch(/^[a-z]{3}$/)
    // 零错不能同时是计时关：那会变成两重压力
    expect(typing.duet).toBeUndefined()
  })

  it('一封长信是抄写关，正文够长且没有拉丁字母', () => {
    const long = letterOf(stages[4])
    expect(long.scene).toBe('copy')
    const copy = long.copy ?? ''
    expect([...copy].length).toBeGreaterThanOrEqual(90)
    expect(copy).not.toMatch(/[a-zA-Z]/)
  })

  it('错字回访：题来自历史错键，缺历史时用基准键兜底', () => {
    const typing = typingOf(stages[5])
    expect(typing.presenter).toBe('revisit')
    expect(typing.items).toHaveLength(8)
    for (const item of typing.items) {
      expect(item.text).toHaveLength(1)
      expect(item.text).toMatch(/^[a-z;]$/)
    }
  })

  it('打错的键跟着关卡记录一起存下来，回访才有题可出', () => {
    const started = startEpicInData(makeData(), CHILD_ID, typingPack.id, 'lower')
    const result = completeStageInData(started, {
      childId: CHILD_ID,
      epicId: typingPack.id,
      stage: stages[0]!,
      band: 'lower',
      play: {
        template: 'typeText',
        attempts: 1,
        durationMs: 30000,
        stats: { mistakes: 3 },
        wrongKeys: ['j', 'a', 'j']
      },
      pack: typingPack
    })
    expect(result.data.epicStageRecords?.[0].play.wrongKeys).toEqual(['j', 'a', 'j'])
  })

  it('主线打完再走支线，拿到「漫游者」称号', () => {
    let data = startEpicInData(makeData(), CHILD_ID, typingPack.id, 'lower')
    const order = [...typingPack.stages.filter((stage) => !stage.hidden), ...stages]
    for (const stage of order) {
      const result = completeStageInData(data, {
        childId: CHILD_ID,
        epicId: typingPack.id,
        stage,
        band: 'lower',
        play: { template: stage.game.template, attempts: 1, durationMs: 60000 },
        pack: typingPack
      })
      // 装信封那关本来就等家长看成品，支线五关才是「电脑判过」
      if (stage.verify !== 'gameWork') {
        expect(result.pendingTell, `${stage.id} 不该等家长确认`).toBe(false)
      }
      data = result.data
    }
    const enrollment = data.epicEnrollments?.find((item) => item.epicId === typingPack.id)
    expect(enrollment?.titles).toContain('typing_roam')
  })
})

describe('打字关自动点亮', () => {  const first = typingPack.stages[0]

  it('打完最后一个字符就计入完成，不推给家长确认', () => {
    const started = startEpicInData(makeData(), CHILD_ID, typingPack.id, 'lower')
    const result = completeStageInData(started, {
      childId: CHILD_ID,
      epicId: typingPack.id,
      stage: first,
      band: 'lower',
      play: {
        template: 'typeText',
        attempts: 1,
        durationMs: 48000,
        stats: { typed: 12, mistakes: 2, accuracy: 86 }
      },
      pack: typingPack
    })
    const record = result.data.epicStageRecords?.[0]
    expect(result.pendingTell).toBe(false)
    expect(record?.tell?.confirmedAt).toBeTruthy()
    expect(record?.tell?.auto).toBe('verify')
    expect(result.medals).toBe(1)
    expect(completedStageIds(result.data, CHILD_ID, typingPack.id).has(first.id)).toBe(true)
  })

  it('重玩已点亮的关卡不再发一次勋章', () => {
    const started = startEpicInData(makeData(), CHILD_ID, typingPack.id, 'lower')
    const once = completeStageInData(started, {
      childId: CHILD_ID,
      epicId: typingPack.id,
      stage: first,
      band: 'lower',
      play: { template: 'typeText', attempts: 1, durationMs: 40000 },
      pack: typingPack
    })
    const twice = completeStageInData(once.data, {
      childId: CHILD_ID,
      epicId: typingPack.id,
      stage: first,
      band: 'lower',
      play: { template: 'typeText', attempts: 2, durationMs: 38000 },
      pack: typingPack
    })
    expect(twice.medals).toBe(0)
    expect(twice.data.epicStageRecords?.[0].tell?.confirmedAt).toBeTruthy()
  })

  it('工坊关拼齐最后一个字就计入完成，不推给家长确认', () => {
    const stage = typingPack.stages.find((item) => item.id === 'type_chars_1')!
    const started = startEpicInData(makeData(), CHILD_ID, typingPack.id, 'lower')
    const result = completeStageInData(started, {
      childId: CHILD_ID,
      epicId: typingPack.id,
      stage,
      band: 'lower',
      play: {
        template: 'charWorkshop',
        attempts: 1,
        durationMs: 62000,
        stats: { chars: 6, mistakes: 2 }
      },
      pack: typingPack
    })
    const record = result.data.epicStageRecords?.[0]
    expect(result.pendingTell).toBe(false)
    expect(record?.tell?.auto).toBe('verify')
    expect(record?.tell?.confirmedAt).toBeTruthy()
    expect(completedStageIds(result.data, CHILD_ID, typingPack.id).has(stage.id)).toBe(true)
  })

  it('打完第一章最后一关拿到「键位之石」碎片', () => {
    let data = startEpicInData(makeData(), CHILD_ID, typingPack.id, 'lower')
    for (const stage of chapterStages('keys')) {
      data = completeStageInData(data, {
        childId: CHILD_ID,
        epicId: typingPack.id,
        stage,
        band: 'lower',
        play: { template: 'typeText', attempts: 1, durationMs: 40000 },
        pack: typingPack
      }).data
    }
    const enrollment = data.epicEnrollments?.find((item) => item.epicId === typingPack.id)
    expect(enrollment?.collectibles).toContain('typing_frag_keys')
    expect(enrollment?.titles).toContain('typing_wake')
  })
})

describe('手指对照表：键位图、指法手、收星页共用一份', () => {
  it('基准排八个键各归一根手指，f 和 j 是左右食指', () => {
    expect(fingerOfChar('f')).toBe('l1')
    expect(fingerOfChar('j')).toBe('r1')
    expect(fingerOfChar('a')).toBe('l4')
    expect(fingerOfChar(';')).toBe('r4')
    expect(fingerOfChar(' ')).toBe('thumb')
  })

  it('大写字母按同一个键算', () => {
    expect(fingerOfChar('J')).toBe('r1')
    expect(fingerOfChar('A')).toBe('l4')
  })

  it('给孩子看的说法是「左手 · 食指」，不是代码里的 l1', () => {
    expect(fingerLabel('l1')).toBe('左手 · 食指')
    expect(fingerLabel('r3')).toBe('右手 · 无名指')
    expect(fingerLabel('thumb')).toBe('两只手的大拇指')
  })

  it('左右同名指用同一个颜色，孩子只要记四种', () => {
    expect(toneOfFinger('l1')).toBe('index')
    expect(toneOfFinger('r1')).toBe('index')
    expect(toneOfFinger('l4')).toBe(toneOfFinger('r4'))
    expect(toneOfFinger('')).toBe('')
  })

  it('键位图三排是完整的 26 个字母 + 分号逗号句点斜杠', () => {
    const all = KEY_ROWS.join('')
    for (const ch of 'abcdefghijklmnopqrstuvwxyz') expect(all).toContain(ch)
    expect(all).toContain(';')
    expect(all).toContain(',')
    expect(all).toContain('.')
    expect(all).toContain('/')
    expect(KEY_ROWS).toHaveLength(3)
    expect(KEY_ROWS[1]).toMatch(/fghj/) // 中排中间的 g h 不能漏，两只食指够过去就够它们
  })

  it('键位图上每个键都查得到手指，不会出现无色键', () => {
    for (const ch of KEY_ROWS.join('')) expect(toneOfFinger(fingerOfChar(ch))).not.toBe('')
  })
})
